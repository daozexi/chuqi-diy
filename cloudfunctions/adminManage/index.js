const cloud = require('wx-server-sdk');

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();

const COLLECTIONS = {
  categories: 'categories',
  products: 'products',
  showcases: 'showcases',
  appConfig: 'app_config'
};

const DEFAULT_PHONE_MODELS = [
  'iPhone 15 Pro',
  'iPhone 15 Pro Max',
  'iPhone 16',
  'iPhone 16 Pro',
  '华为 Mate 60',
  '小米 14',
  'OPPO Find X7'
];

const DEFAULT_APP_CONFIG = {
  key: 'default',
  contactWechat: 'chuqi_diy_shop',
  adminOpenids: [],
  createdAt: 0,
  updatedAt: 0
};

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
      ? (phoneModels.length ? phoneModels : DEFAULT_PHONE_MODELS)
      : [],
    sort: Number(raw.sort) || 0
  };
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

function normalizeAsset(asset) {
  return {
    id: '',
    provider: 'local',
    url: '',
    fileID: '',
    localPath: '',
    folder: 'library',
    size: 0,
    width: 0,
    height: 0,
    fileType: 'jpg',
    createdAt: 0,
    updatedAt: 0,
    usageCount: 0,
    references: [],
    ...removeUndefinedFields(asset)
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

async function fetchCollection(collectionName, orderField) {
  const limit = 100;
  let skip = 0;
  let result = [];

  while (true) {
    let query = db.collection(collectionName);
    if (orderField) {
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

  if (orderField) {
    result = result.sort((left, right) => {
      const leftValue = Number(left[orderField] || 0);
      const rightValue = Number(right[orderField] || 0);
      return leftValue - rightValue;
    });
  }

  return result;
}

async function syncCollection(collectionName, items, normalizer) {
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
}

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  let config = {};
  try {
    const docRes = await db.collection(COLLECTIONS.appConfig).doc('default').get();
    config = docRes.data || {};
  } catch (docError) {
    const configRes = await db.collection(COLLECTIONS.appConfig).where({
      key: 'default'
    }).limit(1).get();
    config = (configRes.data && configRes.data[0]) || {};
  }

  const adminOpenids = Array.isArray(config.adminOpenids) ? config.adminOpenids : [];
  if (!adminOpenids.includes(openid)) {
    return {
      success: false,
      message: '当前账号没有管理员权限'
    };
  }

  const { action, data } = event;

  try {
    switch (action) {
      case 'saveCategories':
        await syncCollection(COLLECTIONS.categories, data, normalizeCategory);
        return { success: true };
      case 'saveProducts':
        await syncCollection(COLLECTIONS.products, data, normalizeProduct);
        return { success: true };
      case 'saveShowcases':
        await syncCollection(COLLECTIONS.showcases, data, normalizeShowcase);
        return { success: true };
      case 'saveAppConfig': {
        const currentRes = await db.collection(COLLECTIONS.appConfig).doc('default').get().catch(() => null);
        const current = currentRes ? currentRes.data : {};
        const payload = normalizeAppConfig({
          ...current,
          ...data,
          updatedAt: Date.now(),
          createdAt: current.createdAt || Date.now()
        });
        await db.collection(COLLECTIONS.appConfig).doc('default').set({
          data: payload
        });
        return { success: true };
      }
      case 'saveAsset': {
        await db.collection('assets').add({
          data: normalizeAsset(data)
        });
        return { success: true };
      }
      case 'updateAsset': {
        const { assetId, patch } = data;
        const assetRes = await db.collection('assets').where({ id: assetId }).limit(1).get();
        if (assetRes.data && assetRes.data.length) {
          const current = normalizeAsset(assetRes.data[0]);
          const payload = normalizeAsset({
            ...current,
            ...patch,
            updatedAt: Date.now()
          });
          await db.collection('assets').doc(assetRes.data[0]._id).set({
            data: payload
          });
        }
        return { success: true };
      }
      case 'removeAsset': {
        const assetRes = await db.collection('assets').where({ id: data }).limit(1).get();
        if (assetRes.data && assetRes.data.length) {
          await db.collection('assets').doc(assetRes.data[0]._id).remove();
        }
        return { success: true };
      }
      default:
        return { success: false, message: '未知操作: ' + action };
    }
  } catch (error) {
    console.error('adminManage error:', error);
    return {
      success: false,
      message: error.message || '操作失败',
      error: String(error)
    };
  }
};
