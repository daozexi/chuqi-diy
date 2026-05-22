const store = require('./store');
const cloud = require('./cloud');

const COLLECTIONS = {
  categories: 'categories',
  products: 'products',
  showcases: 'showcases',
  appConfig: 'app_config'
};

const CACHE_KEYS = {
  categories: 'chuqi.cloud.categories',
  products: 'chuqi.cloud.products',
  showcases: 'chuqi.cloud.showcases',
  appConfig: 'chuqi.cloud.appConfig'
};

const DEFAULT_APP_CONFIG = {
  key: 'default',
  contactWechat: 'chuqi_diy_shop',
  adminOpenids: [],
  createdAt: 0,
  updatedAt: 0
};

let seedPromise = null;
let catalogSnapshotCache = null;
let catalogSnapshotAt = 0;
const SNAPSHOT_TTL = 30 * 1000;

function clone(data) {
  return JSON.parse(JSON.stringify(data));
}

function readCache(key, fallback) {
  const data = wx.getStorageSync(key);
  if (data === '' || data === undefined || data === null) {
    return clone(fallback);
  }
  return clone(data);
}

function writeCache(key, value) {
  wx.setStorageSync(key, clone(value));
}

function hasUsableCache(key) {
  const data = wx.getStorageSync(key);
  return Array.isArray(data) ? data.length > 0 : !!data;
}

function invalidateCatalogSnapshot() {
  catalogSnapshotCache = null;
  catalogSnapshotAt = 0;
}

function removeUndefinedFields(payload) {
  const next = {};
  Object.keys(payload || {}).forEach((key) => {
    if (key.charAt(0) === '_' || key === 'palette') {
      return;
    }
    if (payload[key] !== undefined) {
      next[key] = payload[key];
    }
  });
  return next;
}

function normalizeStringArray(list) {
  return (Array.isArray(list) ? list : [])
    .map((item) => String(item || '').trim())
    .filter(Boolean);
}

function normalizeAssetIdArray(list) {
  return (Array.isArray(list) ? list : [])
    .map((item) => String(item || '').trim())
    .filter(Boolean);
}

function normalizeCategory(category) {
  return {
    id: '',
    name: '',
    parentId: '',
    description: '',
    sort: 0,
    ...removeUndefinedFields(category)
  };
}

function normalizeProduct(product) {
  const raw = removeUndefinedFields(product);
  const baseCover = raw.coverImage || raw.image || '';
  const baseGallery = normalizeStringArray(raw.galleryImages);
  const coverImage = baseCover || baseGallery[0] || '';
  const galleryImages = coverImage
    ? [coverImage].concat(baseGallery.filter((item) => item !== coverImage))
    : baseGallery;
  const phoneModels = normalizeStringArray(raw.phoneModels);

  return {
    id: '',
    name: '',
    categoryId: '',
    subcategoryId: '',
    description: '',
    guidePrice: '参考价待确认',
    tags: [],
    phoneModels: [],
    sort: 0,
    ...raw,
    image: coverImage,
    coverImage,
    coverAssetId: raw.coverAssetId || '',
    galleryImages,
    galleryAssetIds: normalizeAssetIdArray(raw.galleryAssetIds),
    tags: normalizeStringArray(raw.tags),
    phoneModels: raw.categoryId === 'case'
      ? (phoneModels.length ? phoneModels : store.DEFAULT_PHONE_MODELS)
      : [],
    sort: Number(raw.sort) || 0
  };
}

function normalizeProductList(products) {
  return (Array.isArray(products) ? products : [])
    .map(normalizeProduct)
    .filter((item) => {
      const isValid = !!(item.id && item.name && item.categoryId);
      if (!isValid) {
        console.warn('skip invalid product:', item);
      }
      return isValid;
    });
}

function normalizeShowcase(showcase) {
  const raw = removeUndefinedFields(showcase);
  const imageList = normalizeStringArray(raw.imageList);
  const image = raw.image || imageList[0] || '';

  return {
    id: '',
    title: '',
    description: '',
    ...raw,
    image,
    imageList: image ? [image].concat(imageList.filter((item) => item !== image)) : imageList,
    imageAssetIds: normalizeAssetIdArray(raw.imageAssetIds)
  };
}

function normalizeAppConfig(config) {
  const raw = removeUndefinedFields(config);
  return {
    ...DEFAULT_APP_CONFIG,
    ...raw,
    contactWechat: String(raw.contactWechat || DEFAULT_APP_CONFIG.contactWechat).trim() || DEFAULT_APP_CONFIG.contactWechat,
    adminOpenids: normalizeStringArray(raw.adminOpenids)
  };
}

function supportsCloudDatabase() {
  return !!cloud.getDB();
}

async function fetchCollection(collectionName, orderField) {
  const db = cloud.getDB();
  if (!db) {
    throw new Error('云数据库不可用');
  }

  const limit = 100;
  let skip = 0;
  let result = [];

  const runQuery = async (useOrder) => {
    skip = 0;
    result = [];

    while (true) {
      let query = db.collection(collectionName);
      if (useOrder && orderField) {
        query = query.orderBy(orderField, 'asc');
      }
      const res = await query.skip(skip).limit(limit).get();
      const list = (res.data || []).slice();
      result = result.concat(list);
      if (list.length < limit) {
        break;
      }
      skip += limit;
    }
  };

  try {
    await runQuery(!!orderField);
  } catch (error) {
    const message = String((error && error.message) || error || '').toLowerCase();
    const shouldFallback = !!orderField && (
      message.includes('timeout') ||
      message.includes('index') ||
      message.includes('order by')
    );

    if (!shouldFallback) {
      throw error;
    }

    console.warn('fetchCollection fallback without orderBy:', collectionName, orderField, error);
    await runQuery(false);
  }

  if (orderField) {
    result = result.sort((left, right) => {
      const leftValue = Number(left[orderField] || 0);
      const rightValue = Number(right[orderField] || 0);
      return leftValue - rightValue;
    });
  }

  return result;
}

async function ensureDefaultCollection(collectionName, list, normalizer) {
  const existing = await fetchCollection(collectionName);
  if (existing.length) {
    return existing;
  }

  for (let index = 0; index < list.length; index += 1) {
    const item = normalizer({
      ...list[index],
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    await cloud.getDB().collection(collectionName).add({
      data: item
    });
  }

  return fetchCollection(collectionName);
}

async function ensureAppConfig() {
  const db = cloud.getDB();
  if (!db) {
    throw new Error('cloud database unavailable');
  }

  const docId = DEFAULT_APP_CONFIG.key;
  const payload = normalizeAppConfig({
    ...DEFAULT_APP_CONFIG,
    createdAt: Date.now(),
    updatedAt: Date.now()
  });

  try {
    const docRes = await db.collection(COLLECTIONS.appConfig).doc(docId).get();
    const config = normalizeAppConfig(docRes.data || payload);
    writeCache(CACHE_KEYS.appConfig, config);
    return config;
  } catch (error) {
    const message = String((error && error.message) || error || '').toLowerCase();
    const isMissingDoc = message.includes('not found') || message.includes('cannot find');
    if (!isMissingDoc) {
      throw error;
    }
  }

  const res = await db.collection(COLLECTIONS.appConfig).where({
    key: DEFAULT_APP_CONFIG.key
  }).limit(1).get();

  if (res.data && res.data.length) {
    const config = normalizeAppConfig(res.data[0]);
    await db.collection(COLLECTIONS.appConfig).doc(docId).set({
      data: config
    });
    writeCache(CACHE_KEYS.appConfig, config);
    return config;
  }

  await db.collection(COLLECTIONS.appConfig).doc(docId).set({
    data: payload
  });
  writeCache(CACHE_KEYS.appConfig, payload);
  return payload;
}

async function ensureCloudSeedData() {
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = (async () => {
    if (!supportsCloudDatabase()) {
      return false;
    }

    await ensureDefaultCollection(COLLECTIONS.categories, store.DEFAULT_CATEGORIES, normalizeCategory);
    await ensureDefaultCollection(COLLECTIONS.products, store.DEFAULT_PRODUCTS, normalizeProduct);
    await ensureDefaultCollection(COLLECTIONS.showcases, store.DEFAULT_SHOWCASES, normalizeShowcase);
    await ensureAppConfig();
    return true;
  })().catch((error) => {
    seedPromise = null;
    throw error;
  });

  return seedPromise;
}

async function getCategories(options) {
  const useCache = options && options.useCache;
  if (useCache) {
    return readCache(CACHE_KEYS.categories, store.DEFAULT_CATEGORIES).map(normalizeCategory);
  }

  try {
    const list = (await fetchCollection(COLLECTIONS.categories, 'sort')).map(normalizeCategory);
    writeCache(CACHE_KEYS.categories, list);
    return list;
  } catch (error) {
    console.warn('getCategories fallback to cache:', error);
    if (hasUsableCache(CACHE_KEYS.categories)) {
      return readCache(CACHE_KEYS.categories, store.DEFAULT_CATEGORIES).map(normalizeCategory);
    }
    throw error;
  }
}

async function getTopCategories() {
  return (await getCategories()).filter((item) => !item.parentId);
}

async function getSubcategories(parentId) {
  return (await getCategories()).filter((item) => item.parentId === parentId);
}

async function getProducts(options) {
  const useCache = options && options.useCache;
  if (useCache) {
    return normalizeProductList(readCache(CACHE_KEYS.products, store.DEFAULT_PRODUCTS));
  }

  try {
    const list = normalizeProductList(await fetchCollection(COLLECTIONS.products, 'sort'));
    writeCache(CACHE_KEYS.products, list);
    return list;
  } catch (error) {
    console.warn('getProducts fallback to cache:', error);
    if (hasUsableCache(CACHE_KEYS.products)) {
      return normalizeProductList(readCache(CACHE_KEYS.products, store.DEFAULT_PRODUCTS));
    }
    throw error;
  }
}

async function getProductsMap() {
  const map = {};
  (await getProducts()).forEach((item) => {
    map[item.id] = item;
  });
  return map;
}

async function getProductById(productId) {
  return (await getProducts()).find((item) => item.id === productId) || null;
}

async function getProductsByCategory(categoryId, subcategoryId) {
  return (await getProducts()).filter((item) => {
    if (item.categoryId !== categoryId) {
      return false;
    }
    if (subcategoryId && item.subcategoryId !== subcategoryId) {
      return false;
    }
    return true;
  });
}

async function getShowcases(options) {
  const useCache = options && options.useCache;
  if (useCache) {
    return readCache(CACHE_KEYS.showcases, store.DEFAULT_SHOWCASES).map(normalizeShowcase);
  }

  try {
    const list = (await fetchCollection(COLLECTIONS.showcases)).map(normalizeShowcase);
    writeCache(CACHE_KEYS.showcases, list);
    return list;
  } catch (error) {
    console.warn('getShowcases fallback to cache:', error);
    if (hasUsableCache(CACHE_KEYS.showcases)) {
      return readCache(CACHE_KEYS.showcases, store.DEFAULT_SHOWCASES).map(normalizeShowcase);
    }
    throw error;
  }
}

async function getAppConfig() {
  try {
    const db = cloud.getDB();
    const docId = DEFAULT_APP_CONFIG.key;
    let config;

    try {
      const docRes = await db.collection(COLLECTIONS.appConfig).doc(docId).get();
      config = normalizeAppConfig(docRes.data || DEFAULT_APP_CONFIG);
    } catch (docError) {
      const message = String((docError && docError.message) || docError || '').toLowerCase();
      const isMissingDoc = message.includes('not found') || message.includes('cannot find');
      if (!isMissingDoc) {
        throw docError;
      }

      const res = await db.collection(COLLECTIONS.appConfig).where({
        key: DEFAULT_APP_CONFIG.key
      }).limit(1).get();
      config = normalizeAppConfig((res.data && res.data[0]) || DEFAULT_APP_CONFIG);
      await db.collection(COLLECTIONS.appConfig).doc(docId).set({
        data: config
      });
    }

    writeCache(CACHE_KEYS.appConfig, config);
    return config;
  } catch (error) {
    console.warn('getAppConfig fallback to cache:', error);
    return normalizeAppConfig(readCache(CACHE_KEYS.appConfig, DEFAULT_APP_CONFIG));
  }
}

async function saveAppConfigDirect(patch) {
  const db = cloud.getDB();
  const current = await getAppConfig();
  const payload = normalizeAppConfig({
    ...current,
    ...patch,
    updatedAt: Date.now(),
    createdAt: current.createdAt || Date.now()
  });

  await db.collection(COLLECTIONS.appConfig).doc(DEFAULT_APP_CONFIG.key).set({
    data: payload
  });

  writeCache(CACHE_KEYS.appConfig, payload);
  return payload;
}

async function saveAppConfig(patch) {
  try {
    const res = await cloud.callFunction({
      name: 'adminManage',
      data: {
        action: 'saveAppConfig',
        data: patch
      }
    });
    const result = res.result || {};
    if (!result.success) {
      throw new Error(result.message || '云函数操作失败');
    }

    const refreshed = await getAppConfig();
    return refreshed;
  } catch (error) {
    const message = String((error && error.message) || error || '').toLowerCase();
    const isCloudFunctionError = message.includes('云函数') || message.includes('function') || message.includes('cloud');

    if (isCloudFunctionError) {
      console.warn('adminManage 云函数调用失败，回退到前端直接写入:', error);
      return saveAppConfigDirect(patch);
    }

    throw error;
  }
}

async function getContact() {
  return (await getAppConfig()).contactWechat;
}

async function saveContact(contactWechat) {
  return saveAppConfig({
    contactWechat
  });
}

async function syncCollectionDirect(collectionName, items, normalizer, cacheKey) {
  const db = cloud.getDB();
  const existingDocs = await fetchCollection(collectionName);
  const existingMap = {};
  existingDocs.forEach((doc) => {
    existingMap[doc.id] = doc;
  });

  for (let index = 0; index < items.length; index += 1) {
    const normalized = normalizer({
      ...items[index],
      sort: Number(items[index].sort) || index + 1,
      updatedAt: Date.now(),
      createdAt: existingMap[items[index].id] ? existingMap[items[index].id].createdAt || Date.now() : Date.now()
    });
    const existing = existingMap[normalized.id];

    if (existing && existing._id) {
      await db.collection(collectionName).doc(existing._id).set({
        data: normalized
      });
    } else {
      await db.collection(collectionName).add({
        data: normalized
      });
    }
  }

  const nextIds = new Set(items.map((item) => item.id));
  const removedDocs = existingDocs.filter((doc) => !nextIds.has(doc.id));
  for (let index = 0; index < removedDocs.length; index += 1) {
    await db.collection(collectionName).doc(removedDocs[index]._id).remove();
  }

  const refreshed = (await fetchCollection(collectionName, collectionName === COLLECTIONS.showcases ? '' : 'sort'))
    .map(normalizer);
  writeCache(cacheKey, refreshed);
  return refreshed;
}

async function syncCollection(collectionName, items, normalizer, cacheKey) {
  const actionMap = {
    [COLLECTIONS.categories]: 'saveCategories',
    [COLLECTIONS.products]: 'saveProducts',
    [COLLECTIONS.showcases]: 'saveShowcases'
  };
  const action = actionMap[collectionName];

  if (!action) {
    return syncCollectionDirect(collectionName, items, normalizer, cacheKey);
  }

  try {
    const res = await cloud.callFunction({
      name: 'adminManage',
      data: {
        action,
        data: items
      }
    });
    const result = res.result || {};
    if (!result.success) {
      throw new Error(result.message || '云函数操作失败');
    }

    const refreshed = (await fetchCollection(collectionName, collectionName === COLLECTIONS.showcases ? '' : 'sort'))
      .map(normalizer);
    writeCache(cacheKey, refreshed);
    invalidateCatalogSnapshot();
    return refreshed;
  } catch (error) {
    const message = String((error && error.message) || error || '').toLowerCase();
    const isCloudFunctionError = message.includes('云函数') || message.includes('function') || message.includes('cloud');

    if (isCloudFunctionError) {
      console.warn('adminManage 云函数调用失败，回退到前端直接写入:', error);
      return syncCollectionDirect(collectionName, items, normalizer, cacheKey);
    }

    throw error;
  }
}

async function saveCategories(categories) {
  invalidateCatalogSnapshot();
  return syncCollection(COLLECTIONS.categories, categories, normalizeCategory, CACHE_KEYS.categories);
}

async function saveProducts(products) {
  invalidateCatalogSnapshot();
  return syncCollection(COLLECTIONS.products, normalizeProductList(products), normalizeProduct, CACHE_KEYS.products);
}

async function saveShowcases(showcases) {
  invalidateCatalogSnapshot();
  return syncCollection(COLLECTIONS.showcases, showcases, normalizeShowcase, CACHE_KEYS.showcases);
}

async function getCatalogSnapshot(options) {
  const includeShowcases = !options || options.includeShowcases !== false;
  const includeContact = !options || options.includeContact !== false;
  const cacheKey = JSON.stringify({
    includeShowcases,
    includeContact
  });

  if (
    catalogSnapshotCache &&
    catalogSnapshotCache.cacheKey === cacheKey &&
    Date.now() - catalogSnapshotAt < SNAPSHOT_TTL
  ) {
    return clone(catalogSnapshotCache.data);
  }

  const [categories, products, showcases, contactWechat] = await Promise.all([
    getCategories(),
    getProducts(),
    includeShowcases ? getShowcases() : Promise.resolve([]),
    includeContact ? getContact() : Promise.resolve('')
  ]);

  const data = {
    categories,
    products,
    showcases,
    contactWechat
  };

  catalogSnapshotCache = {
    cacheKey,
    data
  };
  catalogSnapshotAt = Date.now();
  return clone(data);
}

module.exports = {
  COLLECTIONS,
  DEFAULT_APP_CONFIG,
  ensureCloudSeedData,
  getCategories,
  getTopCategories,
  getSubcategories,
  getProducts,
  getProductsMap,
  getProductById,
  getProductsByCategory,
  getShowcases,
  getAppConfig,
  saveAppConfig,
  getContact,
  saveContact,
  saveCategories,
  saveProducts,
  saveShowcases,
  getCatalogSnapshot
};
