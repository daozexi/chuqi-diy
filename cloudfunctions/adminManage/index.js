const cloud = require('wx-server-sdk');

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();

const COLLECTIONS = {
  appConfig: 'app_config',
  stickerCategories: 'sticker_categories',
  galleryImages: 'gallery_images'
};

function now() {
  return Date.now();
}

function cleanString(value) {
  return String(value || '').trim();
}

function removePrivateFields(item) {
  const next = {};
  Object.keys(item || {}).forEach((key) => {
    if (key.charAt(0) !== '_' && item[key] !== undefined) {
      next[key] = item[key];
    }
  });
  return next;
}

function normalizeCategory(category) {
  const raw = removePrivateFields(category);
  return {
    id: cleanString(raw.id) || 'cat-' + now(),
    name: cleanString(raw.name),
    sort: Number(raw.sort) || 0,
    createdAt: Number(raw.createdAt) || now(),
    updatedAt: now()
  };
}

function normalizeImage(image) {
  const raw = removePrivateFields(image);
  const type = raw.type === 'sticker' ? 'sticker' : 'case';
  return {
    id: cleanString(raw.id) || 'img-' + now(),
    type,
    categoryId: type === 'sticker' ? cleanString(raw.categoryId) : '',
    fileID: cleanString(raw.fileID || raw.url),
    url: cleanString(raw.fileID || raw.url),
    width: Number(raw.width) || 0,
    height: Number(raw.height) || 0,
    size: Number(raw.size) || 0,
    sort: Number(raw.sort) || now(),
    createdAt: Number(raw.createdAt) || now(),
    updatedAt: now()
  };
}

async function getAppConfig() {
  try {
    const res = await db.collection(COLLECTIONS.appConfig).doc('default').get();
    return res.data || {};
  } catch (error) {
    const res = await db.collection(COLLECTIONS.appConfig).where({
      key: 'default'
    }).limit(1).get().catch(() => ({ data: [] }));
    return res.data && res.data[0] ? res.data[0] : {};
  }
}

async function ensureCollection(collectionName) {
  if (typeof db.createCollection !== 'function') {
    return;
  }
  await db.createCollection(collectionName).catch(() => null);
}

async function isAdmin(openid) {
  const config = await getAppConfig();
  const adminOpenids = Array.isArray(config.adminOpenids) ? config.adminOpenids : [];
  return adminOpenids.includes(openid);
}

async function fetchAll(collectionName, orderField, direction) {
  await ensureCollection(collectionName);
  const limit = 100;
  let skip = 0;
  let result = [];

  while (true) {
    const query = db.collection(collectionName);
    let res;
    try {
      res = await query.skip(skip).limit(limit).get();
    } catch (error) {
      return [];
    }
    const list = res.data || [];
    result = result.concat(list);
    if (list.length < limit) {
      break;
    }
    skip += limit;
  }

  if (orderField) {
    const factor = direction === 'desc' ? -1 : 1;
    result = result.sort((left, right) => {
      const leftValue = Number(left[orderField] || 0);
      const rightValue = Number(right[orderField] || 0);
      return (leftValue - rightValue) * factor;
    });
  }

  return result;
}

async function withTempUrls(images) {
  const fileList = images.map((item) => item.fileID || item.url).filter(Boolean);
  if (!fileList.length) {
    return images;
  }

  const tempRes = await cloud.getTempFileURL({
    fileList
  });
  const urlMap = {};
  (tempRes.fileList || []).forEach((item) => {
    if (item.status === 0) {
      urlMap[item.fileID] = item.tempFileURL;
    }
  });

  return images.map((item) => ({
    ...item,
    displayUrl: urlMap[item.fileID] || item.fileID || item.url,
    url: urlMap[item.fileID] || item.fileID || item.url
  }));
}

async function listData() {
  const [categories, images] = await Promise.all([
    fetchAll(COLLECTIONS.stickerCategories, 'sort', 'asc'),
    fetchAll(COLLECTIONS.galleryImages, 'sort', 'desc')
  ]);

  return {
    success: true,
    categories: categories.map(normalizeCategory),
    images: await withTempUrls(images.map(normalizeImage))
  };
}

async function findDocByBusinessId(collectionName, id) {
  await ensureCollection(collectionName);
  const res = await db.collection(collectionName).where({
    id
  }).limit(1).get().catch(() => ({ data: [] }));
  return res.data && res.data[0] ? res.data[0] : null;
}

async function saveCategory(data) {
  await ensureCollection(COLLECTIONS.stickerCategories);
  const category = normalizeCategory(data);
  if (!category.name) {
    return {
      success: false,
      message: '请填写分类名称'
    };
  }

  const existing = await findDocByBusinessId(COLLECTIONS.stickerCategories, category.id);
  if (existing && existing._id) {
    await db.collection(COLLECTIONS.stickerCategories).doc(existing._id).set({
      data: {
        ...category,
        createdAt: existing.createdAt || category.createdAt
      }
    });
  } else {
    await db.collection(COLLECTIONS.stickerCategories).add({
      data: category
    });
  }

  return {
    success: true
  };
}

async function deleteCategory(categoryId) {
  const id = cleanString(categoryId);
  const existing = await findDocByBusinessId(COLLECTIONS.stickerCategories, id);
  if (existing && existing._id) {
    await db.collection(COLLECTIONS.stickerCategories).doc(existing._id).remove();
  }

  await db.collection(COLLECTIONS.galleryImages).where({
    type: 'sticker',
    categoryId: id
  }).update({
    data: {
      categoryId: '',
      updatedAt: now()
    }
  }).catch(() => null);

  return {
    success: true
  };
}

async function createImages(data) {
  await ensureCollection(COLLECTIONS.galleryImages);
  const images = Array.isArray(data && data.images) ? data.images : [];
  for (let index = 0; index < images.length; index += 1) {
    const image = normalizeImage({
      ...images[index],
      sort: now() + index
    });
    if (!image.fileID) {
      continue;
    }
    await db.collection(COLLECTIONS.galleryImages).add({
      data: image
    });
  }

  return {
    success: true
  };
}

async function deleteImage(imageId) {
  const image = await findDocByBusinessId(COLLECTIONS.galleryImages, cleanString(imageId));
  if (!image) {
    return {
      success: true
    };
  }

  if (image.fileID) {
    await cloud.deleteFile({
      fileList: [image.fileID]
    }).catch(() => null);
  }

  await db.collection(COLLECTIONS.galleryImages).doc(image._id).remove();
  return {
    success: true
  };
}

exports.main = async (event) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;
  const action = event && event.action;
  const data = event && event.data;

  try {
    if (action === 'listPublic') {
      return listData();
    }

    const authorized = await isAdmin(openid);
    if (!authorized) {
      return {
        success: false,
        openid,
        message: '当前账号没有管理员权限'
      };
    }

    switch (action) {
      case 'adminList':
        return {
          ...(await listData()),
          openid,
          isAdmin: true
        };
      case 'saveStickerCategory':
        return saveCategory(data);
      case 'deleteStickerCategory':
        return deleteCategory(data && data.categoryId);
      case 'createImages':
        return createImages(data);
      case 'deleteImage':
        return deleteImage(data && data.imageId);
      case 'saveAppConfig': {
        await ensureCollection(COLLECTIONS.appConfig);
        const current = await getAppConfig();
        await db.collection(COLLECTIONS.appConfig).doc('default').set({
          data: {
            ...current,
            ...removePrivateFields(data || {}),
            key: 'default',
            updatedAt: now(),
            createdAt: current.createdAt || now()
          }
        });
        return {
          success: true
        };
      }
      default:
        return {
          success: false,
          message: '未知操作: ' + action
        };
    }
  } catch (error) {
    console.error('adminManage failed:', error);
    return {
      success: false,
      message: error.message || '操作失败',
      error: String(error)
    };
  }
};
