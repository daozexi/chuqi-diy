const cloud = require('./cloud');
const galleryCache = require('./gallery-cache');

const IMAGE_TYPES = {
  CASE: 'case',
  STICKER: 'sticker'
};

const ALL_CATEGORY = {
  id: 'all',
  name: '全部'
};

const RETRYABLE_READ_ACTIONS = ['listPublic', 'listCases', 'listStickers', 'getCaseDetail', 'adminList'];

function makeId(prefix) {
  return prefix + '-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
}

function isTimeoutError(error) {
  const message = String((error && (error.errMsg || error.message)) || error || '');
  return message.includes('-504003') || message.toLowerCase().includes('timed out') || message.includes('timeout');
}

function callManageOnce(action, data) {
  return cloud.callFunction({
    name: 'adminManage',
    data: {
      action,
      data
    }
  }).then((res) => {
    const result = res.result || {};
    if (!result.success) {
      throw new Error(result.message || '操作失败');
    }
    return result;
  });
}

async function callManage(action, data) {
  try {
    return await callManageOnce(action, data);
  } catch (error) {
    if (!RETRYABLE_READ_ACTIONS.includes(action) || !isTimeoutError(error)) {
      throw error;
    }
    return callManageOnce(action, data);
  }
}

function chooseImages(count) {
  return new Promise((resolve, reject) => {
    wx.chooseMedia({
      count: count || 9,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => resolve(res.tempFiles || []),
      fail: (error) => {
        if (String(error && error.errMsg).includes('cancel')) {
          resolve([]);
          return;
        }
        reject(error);
      }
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

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function uploadCloudFileWithRetry(cloudPath, filePath) {
  try {
    return await uploadCloudFile(cloudPath, filePath);
  } catch (error) {
    await wait(300);
    return uploadCloudFile(cloudPath, filePath);
  }
}

function getFileExtension(filePath) {
  const match = String(filePath || '').match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
  return match ? match[1].toLowerCase() : 'jpg';
}

async function runWithConcurrency(items, limit, worker) {
  const results = [];
  let cursor = 0;
  const workerCount = Math.min(Math.max(Number(limit) || 1, 1), items.length);

  async function runNext() {
    const index = cursor;
    cursor += 1;
    if (index >= items.length) {
      return;
    }
    results[index] = await worker(items[index], index);
    await runNext();
  }

  await Promise.all(Array.from({ length: workerCount }, runNext));
  return results;
}

async function uploadFiles(options) {
  const folder = options.folder || 'images';
  const prefix = options.prefix || 'img';
  const concurrency = options.concurrency || 3;
  const files = await chooseImages(options.count || 9);
  if (!files.length) {
    return [];
  }

  const uploaded = await runWithConcurrency(files, concurrency, async (file) => {
    const extension = getFileExtension(file.tempFilePath);
    const cloudPath = [
      'rr-diy',
      folder,
      makeId(prefix) + '.' + extension
    ].join('/');
    const uploadResult = await uploadCloudFileWithRetry(cloudPath, file.tempFilePath);
    return {
      id: makeId(prefix + '-img'),
      fileID: uploadResult.fileID,
      width: file.width || 0,
      height: file.height || 0,
      size: file.size || 0
    };
  });

  return uploaded;
}

async function listPublic() {
  return callManage('listPublic');
}

async function listCases() {
  const data = await callManage('listCases');
  galleryCache.setCases(data);
  return data;
}

async function listStickers() {
  const data = await callManage('listStickers');
  galleryCache.setStickers(data);
  return data;
}

async function getCaseDetail(caseId) {
  const data = await callManage('getCaseDetail', {
    caseId
  });
  galleryCache.setCaseDetail(caseId, data);
  return data;
}

async function getAdminData() {
  return callManage('adminList');
}

async function verifyAdmin() {
  const res = await cloud.callFunction({
    name: 'adminAuth'
  });
  return res.result || {};
}

async function uploadStickerImages(options) {
  const categoryIds = Array.isArray(options.categoryIds)
    ? options.categoryIds
    : (options.categoryId ? [options.categoryId] : []);
  const uploaded = await uploadFiles({
    folder: 'stickers',
    prefix: 'sticker',
    count: options.count || 9,
    concurrency: options.concurrency || 5
  });

  if (!uploaded.length) {
    return [];
  }

  await callManage('createImages', {
    images: uploaded.map((item) => ({
      ...item,
      type: IMAGE_TYPES.STICKER,
      categoryId: categoryIds[0] || '',
      categoryIds
    }))
  });
  galleryCache.clearStickers();
  return uploaded;
}

async function uploadCaseItem(options) {
  const categoryIds = Array.isArray(options.categoryIds)
    ? options.categoryIds
    : (options.categoryId ? [options.categoryId] : []);
  const uploaded = await uploadFiles({
    folder: 'cases',
    prefix: 'case',
    count: options.count || 9,
    concurrency: options.concurrency || 3
  });

  if (!uploaded.length) {
    return [];
  }

  await callManage('createCaseItem', {
    categoryIds,
    images: uploaded
  });
  galleryCache.clearCases();
  return uploaded;
}

async function appendCaseImages(caseId, options) {
  const uploaded = await uploadFiles({
    folder: 'cases',
    prefix: 'case',
    count: (options && options.count) || 9,
    concurrency: (options && options.concurrency) || 3
  });

  if (!uploaded.length) {
    return [];
  }

  await callManage('appendCaseImages', {
    caseId,
    images: uploaded
  });
  galleryCache.clearCases();
  galleryCache.clearCaseDetail(caseId);
  return uploaded;
}

function uploadImages(options) {
  if (options.type === IMAGE_TYPES.CASE) {
    return uploadCaseItem(options);
  }
  return uploadStickerImages(options);
}

function saveStickerCategory(payload) {
  return callManage('saveStickerCategory', payload).then((result) => {
    galleryCache.clearStickers();
    return result;
  });
}

function saveCaseCategory(payload) {
  return callManage('saveCaseCategory', payload).then((result) => {
    galleryCache.clearCases();
    return result;
  });
}

function deleteStickerCategory(categoryId) {
  return callManage('deleteStickerCategory', {
    categoryId
  }).then((result) => {
    galleryCache.clearStickers();
    return result;
  });
}

function deleteCaseCategory(categoryId) {
  return callManage('deleteCaseCategory', {
    categoryId
  }).then((result) => {
    galleryCache.clearCases();
    return result;
  });
}

function deleteImage(imageId) {
  return callManage('deleteImage', {
    imageId
  }).then((result) => {
    galleryCache.clearStickers();
    return result;
  });
}

function updateStickerCategories(imageId, categoryIds) {
  return callManage('updateStickerCategories', {
    imageId,
    categoryIds: Array.isArray(categoryIds) ? categoryIds : []
  }).then((result) => {
    galleryCache.clearStickers();
    return result;
  });
}

function updateCaseCategories(caseId, categoryIds) {
  return callManage('updateCaseCategories', {
    caseId,
    categoryIds: Array.isArray(categoryIds) ? categoryIds : []
  }).then((result) => {
    galleryCache.clearCases();
    galleryCache.clearCaseDetail(caseId);
    return result;
  });
}

function setCaseCover(caseId, imageId) {
  return callManage('setCaseCover', {
    caseId,
    imageId
  }).then((result) => {
    galleryCache.clearCases();
    galleryCache.clearCaseDetail(caseId);
    return result;
  });
}

function deleteCaseItem(caseId) {
  return callManage('deleteCaseItem', {
    caseId
  }).then((result) => {
    galleryCache.clearCases();
    galleryCache.clearCaseDetail(caseId);
    return result;
  });
}

function deleteCaseImage(caseId, imageId) {
  return callManage('deleteCaseImage', {
    caseId,
    imageId
  }).then((result) => {
    galleryCache.clearCases();
    galleryCache.clearCaseDetail(caseId);
    return result;
  });
}

function getCachedCases() {
  return galleryCache.getCases();
}

function getCachedStickers() {
  return galleryCache.getStickers();
}

function getCachedCaseDetail(caseId) {
  return galleryCache.getCaseDetail(caseId);
}

function syncCacheFromAdminData(data) {
  const cases = (data.cases || []).map((item) => ({
    ...item,
    images: [],
    imageCount: Number(item.imageCount) || (Array.isArray(item.images) ? item.images.length : 0)
  }));
  const stickers = (data.images || []).filter((item) => item.type === IMAGE_TYPES.STICKER);

  galleryCache.setCases({
    success: true,
    categories: data.caseCategories || [],
    cases
  });
  galleryCache.setStickers({
    success: true,
    categories: data.categories || [],
    images: stickers
  });
}

function clearGalleryCache() {
  galleryCache.clearAll();
}

module.exports = {
  IMAGE_TYPES,
  ALL_CATEGORY,
  listPublic,
  listCases,
  listStickers,
  getCaseDetail,
  getCachedCases,
  getCachedStickers,
  getCachedCaseDetail,
  syncCacheFromAdminData,
  clearGalleryCache,
  getAdminData,
  verifyAdmin,
  uploadImages,
  uploadStickerImages,
  uploadCaseItem,
  appendCaseImages,
  saveCaseCategory,
  saveStickerCategory,
  deleteCaseCategory,
  deleteStickerCategory,
  deleteImage,
  updateCaseCategories,
  updateStickerCategories,
  setCaseCover,
  deleteCaseItem,
  deleteCaseImage
};
