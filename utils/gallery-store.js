const cloud = require('./cloud');

const IMAGE_TYPES = {
  CASE: 'case',
  STICKER: 'sticker'
};

const ALL_CATEGORY = {
  id: 'all',
  name: '全部'
};

function makeId(prefix) {
  return prefix + '-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
}

function callManage(action, data) {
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

function getFileExtension(filePath) {
  const match = String(filePath || '').match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
  return match ? match[1].toLowerCase() : 'jpg';
}

async function listPublic() {
  return callManage('listPublic');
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

async function uploadImages(options) {
  const type = options.type;
  const categoryId = options.categoryId || '';
  const files = await chooseImages(options.count || 9);
  const uploaded = [];

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    const extension = getFileExtension(file.tempFilePath);
    const cloudPath = [
      'rr-diy',
      type === IMAGE_TYPES.CASE ? 'cases' : 'stickers',
      makeId(type) + '.' + extension
    ].join('/');
    const uploadResult = await uploadCloudFile(cloudPath, file.tempFilePath);
    uploaded.push({
      id: makeId('img'),
      type,
      categoryId: type === IMAGE_TYPES.STICKER ? categoryId : '',
      fileID: uploadResult.fileID,
      width: file.width || 0,
      height: file.height || 0,
      size: file.size || 0
    });
  }

  if (!uploaded.length) {
    return [];
  }

  await callManage('createImages', {
    images: uploaded
  });
  return uploaded;
}

function saveStickerCategory(payload) {
  return callManage('saveStickerCategory', payload);
}

function deleteStickerCategory(categoryId) {
  return callManage('deleteStickerCategory', {
    categoryId
  });
}

function deleteImage(imageId) {
  return callManage('deleteImage', {
    imageId
  });
}

module.exports = {
  IMAGE_TYPES,
  ALL_CATEGORY,
  listPublic,
  getAdminData,
  verifyAdmin,
  uploadImages,
  saveStickerCategory,
  deleteStickerCategory,
  deleteImage
};
