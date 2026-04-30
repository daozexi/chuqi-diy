const store = require('./store');
const cloud = require('./cloud');
const cloudStore = require('./cloud-store');

const STORAGE_KEYS = {
  settings: 'chuqi.imageSettings',
  assetsCache: 'chuqi.imageAssetsCache'
};

const COLLECTION_NAME = 'assets';

const DEFAULT_SETTINGS = {
  provider: 'auto',
  cloudEnvId: '',
  cloudRoot: 'chuqi-diy'
};

function clone(data) {
  return JSON.parse(JSON.stringify(data));
}

function read(key, fallback) {
  const data = wx.getStorageSync(key);
  if (data === '' || data === undefined || data === null) {
    return clone(fallback);
  }
  return clone(data);
}

function write(key, value) {
  wx.setStorageSync(key, clone(value));
}

function ensureSeedData() {
  if (!wx.getStorageSync(STORAGE_KEYS.settings)) {
    write(STORAGE_KEYS.settings, DEFAULT_SETTINGS);
  }
  if (!wx.getStorageSync(STORAGE_KEYS.assetsCache)) {
    write(STORAGE_KEYS.assetsCache, []);
  }
}

function getSettings() {
  ensureSeedData();
  return {
    ...DEFAULT_SETTINGS,
    ...read(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
  };
}

function saveSettings(settings) {
  ensureSeedData();
  write(STORAGE_KEYS.settings, {
    ...DEFAULT_SETTINGS,
    ...settings
  });
  cloud.initCloud();
  return getSettings();
}

function supportsCloud() {
  return !!(wx.cloud && typeof wx.cloud.init === 'function' && typeof wx.cloud.uploadFile === 'function');
}

function getProviderState() {
  const settings = getSettings();
  const cloudAvailable = supportsCloud();
  const cloudConfigured = !!(settings.cloudEnvId || (wx.cloud && wx.cloud.DYNAMIC_CURRENT_ENV));
  const cloudReady = cloudAvailable && cloudConfigured;
  let activeProvider = 'local';

  if (settings.provider === 'cloud' && cloudReady) {
    activeProvider = 'cloud';
  } else if (settings.provider === 'auto' && cloudReady) {
    activeProvider = 'cloud';
  }

  return {
    ...settings,
    cloudAvailable,
    cloudConfigured,
    cloudReady,
    activeProvider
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
    ...asset
  };
}

function getFileExtension(filePath) {
  const match = String(filePath || '').match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
  return match ? match[1].toLowerCase() : 'jpg';
}

function chooseMediaFiles(count) {
  return new Promise((resolve, reject) => {
    wx.chooseMedia({
      count: count || 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => resolve(res.tempFiles || []),
      fail: reject
    });
  });
}

function saveLocalFile(tempFilePath) {
  return new Promise((resolve) => {
    wx.saveFile({
      tempFilePath,
      success: (res) => resolve(res.savedFilePath),
      fail: () => resolve(tempFilePath)
    });
  });
}

function uploadCloudFile(cloudPath, filePath) {
  return new Promise((resolve, reject) => {
    wx.cloud.uploadFile({
      cloudPath,
      filePath,
      success: resolve,
      fail: reject
    });
  });
}

function deleteCloudFile(fileList) {
  return new Promise((resolve, reject) => {
    wx.cloud.deleteFile({
      fileList,
      success: resolve,
      fail: reject
    });
  });
}

function removeSavedFile(filePath) {
  return new Promise((resolve) => {
    wx.removeSavedFile({
      filePath,
      complete: resolve
    });
  });
}

async function fetchAssets() {
  const db = cloud.getDB();
  if (!db) {
    return read(STORAGE_KEYS.assetsCache, []).map(normalizeAsset);
  }

  const limit = 100;
  let skip = 0;
  let result = [];

  while (true) {
    const res = await db.collection(COLLECTION_NAME)
      .skip(skip)
      .limit(limit)
      .get();
    const list = (res.data || []).map(normalizeAsset);
    result = result.concat(list);
    if (list.length < limit) {
      break;
    }
    skip += limit;
  }

  result = result.sort((left, right) => (right.createdAt || 0) - (left.createdAt || 0));

  write(STORAGE_KEYS.assetsCache, result);
  return result;
}

async function getAssetById(assetId) {
  const list = await fetchAssets();
  return list.find((item) => item.id === assetId) || null;
}

async function saveAssetRecord(asset) {
  const db = cloud.getDB();
  if (!db) {
    const list = read(STORAGE_KEYS.assetsCache, []).map(normalizeAsset);
    list.unshift(asset);
    write(STORAGE_KEYS.assetsCache, list);
    return asset;
  }

  await db.collection(COLLECTION_NAME).add({
    data: normalizeAsset(asset)
  });
  return asset;
}

async function updateAssetRecord(assetId, patch) {
  const db = cloud.getDB();
  if (!db) {
    const list = read(STORAGE_KEYS.assetsCache, []).map(normalizeAsset).map((item) => {
      if (item.id !== assetId) {
        return item;
      }
      return normalizeAsset({
        ...item,
        ...patch,
        updatedAt: Date.now()
      });
    });
    write(STORAGE_KEYS.assetsCache, list);
    return list.find((item) => item.id === assetId) || null;
  }

  const res = await db.collection(COLLECTION_NAME).where({
    id: assetId
  }).limit(1).get();

  if (!(res.data && res.data.length)) {
    return null;
  }

  const current = normalizeAsset(res.data[0]);
  const payload = normalizeAsset({
    ...current,
    ...patch,
    updatedAt: Date.now()
  });

  await db.collection(COLLECTION_NAME).doc(res.data[0]._id).set({
    data: payload
  });
  return payload;
}

async function removeAssetRecord(assetId) {
  const db = cloud.getDB();
  if (!db) {
    write(STORAGE_KEYS.assetsCache, read(STORAGE_KEYS.assetsCache, []).filter((item) => item.id !== assetId));
    return;
  }

  const res = await db.collection(COLLECTION_NAME).where({
    id: assetId
  }).limit(1).get();
  if (res.data && res.data.length) {
    await db.collection(COLLECTION_NAME).doc(res.data[0]._id).remove();
  }
}

async function persistTempFile(tempFile, folder) {
  const providerState = getProviderState();
  const extension = getFileExtension(tempFile.tempFilePath);
  const fileName = store.makeId(folder.replace(/\//g, '-')) + '.' + extension;
  let provider = 'local';
  let url = '';
  let fileID = '';
  let localPath = '';

  if (providerState.activeProvider === 'cloud') {
    cloud.initCloud();
    const cloudPath = [providerState.cloudRoot, folder, fileName].filter(Boolean).join('/');
    const uploadResult = await uploadCloudFile(cloudPath, tempFile.tempFilePath);
    provider = 'cloud';
    fileID = uploadResult.fileID;
    url = uploadResult.fileID;
  } else {
    localPath = await saveLocalFile(tempFile.tempFilePath);
    provider = 'local';
    url = localPath;
  }

  const asset = normalizeAsset({
    id: store.makeId('asset'),
    provider,
    url,
    fileID,
    localPath,
    folder,
    size: tempFile.size || 0,
    width: tempFile.width || 0,
    height: tempFile.height || 0,
    fileType: tempFile.fileType || extension,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    usageCount: 0,
    references: []
  });

  await saveAssetRecord(asset);
  return asset;
}

async function uploadImages(options) {
  const count = (options && options.count) || 1;
  const folder = (options && options.folder) || 'library';
  const tempFiles = await chooseMediaFiles(count);
  const uploaded = [];

  for (let index = 0; index < tempFiles.length; index += 1) {
    uploaded.push(await persistTempFile(tempFiles[index], folder));
  }

  write(STORAGE_KEYS.assetsCache, normalizeAssetList([].concat(uploaded, read(STORAGE_KEYS.assetsCache, []))));
  return uploaded;
}

function normalizeAssetList(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .map(normalizeAsset)
    .filter((item) => {
      if (seen.has(item.id)) {
        return false;
      }
      seen.add(item.id);
      return true;
    })
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

function collectReferences(products, showcases) {
  const referenceMap = {};

  (products || []).forEach((product) => {
    if (product.coverAssetId) {
      referenceMap[product.coverAssetId] = referenceMap[product.coverAssetId] || [];
      referenceMap[product.coverAssetId].push({
        type: 'product-cover',
        refId: product.id,
        label: product.name
      });
    }

    (product.galleryAssetIds || []).forEach((assetId) => {
      referenceMap[assetId] = referenceMap[assetId] || [];
      referenceMap[assetId].push({
        type: 'product-gallery',
        refId: product.id,
        label: product.name
      });
    });
  });

  (showcases || []).forEach((showcase) => {
    (showcase.imageAssetIds || []).forEach((assetId) => {
      referenceMap[assetId] = referenceMap[assetId] || [];
      referenceMap[assetId].push({
        type: 'showcase',
        refId: showcase.id,
        label: showcase.title
      });
    });
  });

  return referenceMap;
}

async function listAssets() {
  return fetchAssets();
}

async function getRecentAssets(limit) {
  return (await fetchAssets()).slice(0, limit || 12);
}

async function refreshUsage(products, showcases, options) {
  const shouldPersist = !!(options && options.persist);
  const assets = await fetchAssets();
  const referenceMap = collectReferences(products || [], showcases || []);
  const next = [];

  for (let index = 0; index < assets.length; index += 1) {
    const asset = assets[index];
    const references = referenceMap[asset.id] || [];
    const nextAsset = normalizeAsset({
      ...asset,
      usageCount: references.length,
      references,
      updatedAt: Date.now()
    });
    next.push(nextAsset);

    const referencesChanged = JSON.stringify(asset.references || []) !== JSON.stringify(references);
    if (shouldPersist && ((asset.usageCount || 0) !== references.length || referencesChanged)) {
      await updateAssetRecord(asset.id, {
        usageCount: references.length,
        references
      });
    }
  }

  write(STORAGE_KEYS.assetsCache, next);
  return next;
}

async function deleteAsset(assetId) {
  const asset = await getAssetById(assetId);
  if (!asset) {
    return;
  }

  const [products, showcases] = await Promise.all([
    cloudStore.getProducts(),
    cloudStore.getShowcases()
  ]);
  const referenceMap = collectReferences(products, showcases);
  const references = referenceMap[assetId] || [];

  if (references.length > 0) {
    throw new Error('该素材仍在使用中，请先从商品或买家秀中移除');
  }

  if (asset.provider === 'cloud' && asset.fileID && supportsCloud()) {
    cloud.initCloud();
    await deleteCloudFile([asset.fileID]);
  }

  if (asset.provider === 'local' && asset.localPath) {
    await removeSavedFile(asset.localPath);
  }

  await removeAssetRecord(assetId);
  write(STORAGE_KEYS.assetsCache, read(STORAGE_KEYS.assetsCache, []).filter((item) => item.id !== assetId));
}

module.exports = {
  ensureSeedData,
  getSettings,
  saveSettings,
  getProviderState,
  getAssetById,
  getRecentAssets,
  listAssets,
  uploadImages,
  refreshUsage,
  deleteAsset
};
