const cloud = require('wx-server-sdk');

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();

const COLLECTIONS = {
  appConfig: 'app_config',
  caseItems: 'case_items',
  caseCategories: 'case_categories',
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

function makeId(prefix) {
  return prefix + '-' + now() + '-' + Math.floor(Math.random() * 100000);
}

function cleanStringList(value) {
  const list = Array.isArray(value) ? value : (cleanString(value) ? [value] : []);
  return Array.from(new Set(list.map(cleanString).filter(Boolean)));
}

function cleanCategoryIds(item) {
  return Array.from(new Set(
    cleanStringList(item && item.categoryIds).concat(cleanStringList(item && item.categoryId))
  ));
}

function normalizeGalleryImage(image) {
  const raw = removePrivateFields(image);
  const type = raw.type === 'sticker' ? 'sticker' : 'case';
  const categoryIds = cleanCategoryIds(raw);
  return {
    id: cleanString(raw.id) || makeId('img'),
    type,
    categoryId: categoryIds[0] || '',
    categoryIds,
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

function normalizeCaseImage(image, index) {
  const raw = removePrivateFields(image);
  return {
    id: cleanString(raw.id) || makeId('case-img'),
    fileID: cleanString(raw.fileID || raw.url),
    url: cleanString(raw.fileID || raw.url),
    width: Number(raw.width) || 0,
    height: Number(raw.height) || 0,
    size: Number(raw.size) || 0,
    sort: Number(raw.sort) || index + 1,
    createdAt: Number(raw.createdAt) || now()
  };
}

function normalizeCaseItem(item) {
  const raw = removePrivateFields(item);
  const categoryIds = cleanCategoryIds(raw);
  const images = (Array.isArray(raw.images) ? raw.images : [])
    .map(normalizeCaseImage)
    .filter((image) => image.fileID);
  const coverImageId = cleanString(raw.coverImageId) || (images[0] && images[0].id) || '';
  const coverImage = images.find((image) => image.id === coverImageId) || images[0] || {};

  return {
    id: cleanString(raw.id) || makeId('case'),
    categoryId: categoryIds[0] || '',
    categoryIds,
    coverImageId: coverImage.id || '',
    coverFileID: cleanString(raw.coverFileID) || coverImage.fileID || '',
    coverUrl: cleanString(raw.coverFileID || raw.coverUrl) || coverImage.fileID || '',
    images,
    imageCount: images.length,
    sort: Number(raw.sort) || now(),
    createdAt: Number(raw.createdAt) || now(),
    updatedAt: now()
  };
}

function legacyCaseFromGalleryImage(item) {
  return normalizeCaseItem({
    id: 'legacy-' + item.id,
    categoryId: item.categoryId,
    categoryIds: item.categoryIds,
    images: [{
      id: item.id,
      fileID: item.fileID,
      width: item.width,
      height: item.height,
      size: item.size,
      sort: 1,
      createdAt: item.createdAt
    }],
    coverImageId: item.id,
    coverFileID: item.fileID,
    sort: item.sort,
    createdAt: item.createdAt,
    legacyImageId: item.id
  });
}

function normalizeCategory(category) {
  const raw = removePrivateFields(category);
  return {
    id: cleanString(raw.id) || makeId('cat'),
    name: cleanString(raw.name),
    sort: Number(raw.sort) || 0,
    createdAt: Number(raw.createdAt) || now(),
    updatedAt: now()
  };
}

function makeCategorySort(index) {
  return (index + 1) * 1000;
}

async function ensureCollection(collectionName) {
  if (typeof db.createCollection !== 'function') {
    return;
  }
  await db.createCollection(collectionName).catch(() => null);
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

async function getTempUrlMap(fileIDs) {
  const fileList = Array.from(new Set((fileIDs || []).filter(Boolean)));
  if (!fileList.length) {
    return {};
  }

  const urlMap = {};
  const batchSize = 50;
  for (let index = 0; index < fileList.length; index += batchSize) {
    const batch = fileList.slice(index, index + batchSize);
    const tempRes = await cloud.getTempFileURL({ fileList: batch });
    (tempRes.fileList || []).forEach((item) => {
      if (item.status === 0) {
        urlMap[item.fileID] = item.tempFileURL;
      }
    });
  }
  return urlMap;
}

function applyImageUrls(image, urlMap) {
  return {
    ...image,
    displayUrl: urlMap[image.fileID] || image.fileID || image.url,
    url: urlMap[image.fileID] || image.fileID || image.url
  };
}

async function withStickerUrls(images) {
  const urlMap = await getTempUrlMap(images.map((item) => item.fileID || item.url));
  return images.map((item) => applyImageUrls(item, urlMap));
}

async function withCaseUrls(cases) {
  const fileIDs = [];
  cases.forEach((item) => {
    if (item.coverFileID) {
      fileIDs.push(item.coverFileID);
    }
    (item.images || []).forEach((image) => fileIDs.push(image.fileID));
  });
  const urlMap = await getTempUrlMap(fileIDs);

  return cases.map((item) => {
    const images = (item.images || []).map((image) => applyImageUrls(image, urlMap));
    const coverImage = images.find((image) => image.id === item.coverImageId) || images[0] || {};
    return {
      ...item,
      images,
      imageCount: images.length,
      coverFileID: coverImage.fileID || item.coverFileID,
      coverUrl: urlMap[coverImage.fileID] || coverImage.fileID || item.coverUrl,
      displayUrl: urlMap[coverImage.fileID] || coverImage.fileID || item.coverUrl
    };
  });
}

function withoutDetailImages(caseItem) {
  const item = normalizeCaseItem(caseItem);
  return {
    ...item,
    images: [],
    imageCount: item.images.length
  };
}

async function queryStickerPage(categoryId, offset, pageSize) {
  await ensureCollection(COLLECTIONS.galleryImages);
  const normalizedOffset = Math.max(Number(offset) || 0, 0);
  const normalizedPageSize = Math.min(Math.max(Number(pageSize) || 24, 1), 50);
  const id = cleanString(categoryId);

  if (id) {
    const images = await fetchAll(COLLECTIONS.galleryImages, 'sort', 'desc');
    const stickers = images
      .map(normalizeGalleryImage)
      .filter((item) => item.type === 'sticker')
      .filter((item) => cleanCategoryIds(item).includes(id));
    return {
      images: stickers.slice(normalizedOffset, normalizedOffset + normalizedPageSize),
      total: stickers.length
    };
  }

  const where = {
    type: 'sticker'
  };
  try {
    const [res, countRes] = await Promise.all([
      db.collection(COLLECTIONS.galleryImages)
        .where(where)
        .orderBy('sort', 'desc')
        .skip(normalizedOffset)
        .limit(normalizedPageSize)
        .get(),
      db.collection(COLLECTIONS.galleryImages).where(where).count()
    ]);

    return {
      images: (res.data || []).map(normalizeGalleryImage).filter((item) => item.type === 'sticker'),
      total: Number(countRes.total) || 0
    };
  } catch (error) {
    const images = await fetchAll(COLLECTIONS.galleryImages, 'sort', 'desc');
    const stickers = images
      .map(normalizeGalleryImage)
      .filter((item) => item.type === 'sticker');
    return {
      images: stickers.slice(normalizedOffset, normalizedOffset + normalizedPageSize),
      total: stickers.length
    };
  }
}

async function listCases() {
  const [caseCategories, cases, images] = await Promise.all([
    fetchAll(COLLECTIONS.caseCategories, 'sort', 'asc'),
    fetchAll(COLLECTIONS.caseItems, 'sort', 'desc'),
    fetchAll(COLLECTIONS.galleryImages, 'sort', 'desc')
  ]);
  const legacyCases = images
    .map(normalizeGalleryImage)
    .filter((item) => item.type === 'case' && item.fileID)
    .map(legacyCaseFromGalleryImage);
  const normalizedCases = cases.map(normalizeCaseItem).concat(legacyCases);

  return {
    success: true,
    categories: caseCategories.map(normalizeCategory),
    cases: normalizedCases.map(withoutDetailImages)
  };
}

async function listStickers() {
  const [categories, images] = await Promise.all([
    fetchAll(COLLECTIONS.stickerCategories, 'sort', 'asc'),
    fetchAll(COLLECTIONS.galleryImages, 'sort', 'desc')
  ]);
  const stickers = images
    .map(normalizeGalleryImage)
    .filter((item) => item.type === 'sticker');

  return {
    success: true,
    categories: categories.map(normalizeCategory),
    images: stickers
  };
}

async function listStickersPage(data) {
  const categoryId = cleanString(data && data.categoryId);
  const offset = Math.max(Number(data && data.offset) || 0, 0);
  const pageSize = Math.min(Math.max(Number(data && data.pageSize) || 24, 1), 50);
  const [categories, page] = await Promise.all([
    fetchAll(COLLECTIONS.stickerCategories, 'sort', 'asc'),
    queryStickerPage(categoryId === 'all' ? '' : categoryId, offset, pageSize)
  ]);

  return {
    success: true,
    categories: categories.map(normalizeCategory),
    images: page.images,
    total: page.total,
    hasMore: offset + page.images.length < page.total
  };
}

async function listData() {
  const [caseCategories, categories, images, cases] = await Promise.all([
    fetchAll(COLLECTIONS.caseCategories, 'sort', 'asc'),
    fetchAll(COLLECTIONS.stickerCategories, 'sort', 'asc'),
    fetchAll(COLLECTIONS.galleryImages, 'sort', 'desc'),
    fetchAll(COLLECTIONS.caseItems, 'sort', 'desc')
  ]);

  const stickers = images
    .map(normalizeGalleryImage)
    .filter((item) => item.type === 'sticker');
  const legacyCases = images
    .map(normalizeGalleryImage)
    .filter((item) => item.type === 'case' && item.fileID)
    .map(legacyCaseFromGalleryImage);

  return {
    success: true,
    caseCategories: caseCategories.map(normalizeCategory),
    categories: categories.map(normalizeCategory),
    images: stickers,
    cases: cases.map(normalizeCaseItem).concat(legacyCases)
  };
}

async function findDocByBusinessId(collectionName, id) {
  await ensureCollection(collectionName);
  const res = await db.collection(collectionName).where({
    id
  }).limit(1).get().catch(() => ({ data: [] }));
  return res.data && res.data[0] ? res.data[0] : null;
}

async function findCaseDoc(caseId) {
  return findDocByBusinessId(COLLECTIONS.caseItems, cleanString(caseId));
}

async function runWithConcurrency(items, limit, worker) {
  let cursor = 0;
  const workerCount = Math.min(Math.max(Number(limit) || 1, 1), items.length);

  async function runNext() {
    const index = cursor;
    cursor += 1;
    if (index >= items.length) {
      return;
    }
    await worker(items[index], index);
    await runNext();
  }

  await Promise.all(Array.from({ length: workerCount }, runNext));
}

async function addDocuments(collectionName, docs, concurrency) {
  if (!docs.length) {
    return;
  }

  await runWithConcurrency(docs, concurrency || 10, (item) => db.collection(collectionName).add({
    data: item
  }));
}

async function saveCategory(data, collectionName) {
  const targetCollection = collectionName || COLLECTIONS.stickerCategories;
  await ensureCollection(targetCollection);
  const category = normalizeCategory(data);
  const isCreateMode = cleanString(data && data.mode) === 'create';
  if (!category.name) {
    return {
      success: false,
      message: '请填写分类名称'
    };
  }

  const existing = await findDocByBusinessId(targetCollection, category.id);
  if (!isCreateMode && existing && existing._id) {
    const existingSort = Number(existing.sort);
    await db.collection(targetCollection).doc(existing._id).set({
      data: {
        ...category,
        sort: Number.isFinite(existingSort) ? existingSort : category.sort,
        createdAt: existing.createdAt || category.createdAt
      }
    });
  } else {
    const categoryToCreate = existing && existing._id
      ? {
        ...category,
        id: makeId('cat')
      }
      : category;
    await db.collection(targetCollection).add({
      data: categoryToCreate
    });
  }

  return {
    success: true
  };
}

async function reorderCategories(data, collectionName) {
  const categoryIds = cleanStringList(data && data.categoryIds);
  if (!categoryIds.length) {
    return {
      success: false,
      message: '请先选择要排序的分类'
    };
  }

  const categories = await fetchAll(collectionName, 'sort', 'asc');
  const categoryMap = {};
  categories.forEach((item) => {
    if (item && item.id) {
      categoryMap[item.id] = item;
    }
  });

  const orderedIds = categoryIds.filter((id) => categoryMap[id]);
  const missingIds = categories
    .map((item) => item.id)
    .filter((id) => !orderedIds.includes(id));
  const nextIds = orderedIds.concat(missingIds);

  const updates = nextIds
    .map((id, index) => ({
      category: categoryMap[id],
      sort: makeCategorySort(index)
    }))
    .filter((item) => {
      const currentSort = Number(item.category && item.category.sort);
      return item.category && item.category._id && currentSort !== item.sort;
    });

  await runWithConcurrency(updates, 10, (item) => (
    db.collection(collectionName).doc(item.category._id).update({
      data: {
        sort: item.sort,
        updatedAt: now()
      }
    })
  ));

  return {
    success: true
  };
}

function saveStickerCategory(data) {
  return saveCategory(data, COLLECTIONS.stickerCategories);
}

function saveCaseCategory(data) {
  return saveCategory(data, COLLECTIONS.caseCategories);
}

function reorderStickerCategories(data) {
  return reorderCategories(data, COLLECTIONS.stickerCategories);
}

function reorderCaseCategories(data) {
  return reorderCategories(data, COLLECTIONS.caseCategories);
}

async function deleteCategory(categoryId) {
  const id = cleanString(categoryId);
  const existing = await findDocByBusinessId(COLLECTIONS.stickerCategories, id);
  if (existing && existing._id) {
    await db.collection(COLLECTIONS.stickerCategories).doc(existing._id).remove();
  }

  const images = await fetchAll(COLLECTIONS.galleryImages, 'sort', 'desc');
  const stickers = images
    .filter((item) => item.type === 'sticker')
    .filter((item) => cleanCategoryIds(item).includes(id));
  for (let index = 0; index < stickers.length; index += 1) {
    const sticker = stickers[index];
    const categoryIds = cleanCategoryIds(sticker).filter((item) => item !== id);
    await db.collection(COLLECTIONS.galleryImages).doc(sticker._id).update({
      data: {
        categoryId: categoryIds[0] || '',
        categoryIds,
        updatedAt: now()
      }
    }).catch(() => null);
  }

  return {
    success: true
  };
}

async function deleteCaseCategory(categoryId) {
  const id = cleanString(categoryId);
  const existing = await findDocByBusinessId(COLLECTIONS.caseCategories, id);
  if (existing && existing._id) {
    await db.collection(COLLECTIONS.caseCategories).doc(existing._id).remove();
  }

  const [cases, images] = await Promise.all([
    fetchAll(COLLECTIONS.caseItems, 'sort', 'desc'),
    fetchAll(COLLECTIONS.galleryImages, 'sort', 'desc')
  ]);
  const affected = cases.filter((item) => cleanCategoryIds(item).includes(id));
  for (let index = 0; index < affected.length; index += 1) {
    const caseItem = affected[index];
    const categoryIds = cleanCategoryIds(caseItem).filter((item) => item !== id);
    await db.collection(COLLECTIONS.caseItems).doc(caseItem._id).update({
      data: {
        categoryId: categoryIds[0] || '',
        categoryIds,
        updatedAt: now()
      }
    }).catch(() => null);
  }

  const legacyCases = images
    .filter((item) => item.type !== 'sticker')
    .filter((item) => cleanCategoryIds(item).includes(id));
  for (let index = 0; index < legacyCases.length; index += 1) {
    const legacyCase = legacyCases[index];
    const categoryIds = cleanCategoryIds(legacyCase).filter((item) => item !== id);
    await db.collection(COLLECTIONS.galleryImages).doc(legacyCase._id).update({
      data: {
        categoryId: categoryIds[0] || '',
        categoryIds,
        updatedAt: now()
      }
    }).catch(() => null);
  }

  return {
    success: true
  };
}

async function createStickerImages(data) {
  await ensureCollection(COLLECTIONS.galleryImages);
  const images = Array.isArray(data && data.images) ? data.images : [];
  const baseSort = now();
  const normalizedImages = images
    .map((item, index) => normalizeGalleryImage({
      ...item,
      type: 'sticker',
      sort: baseSort + index
    }))
    .filter((image) => image.fileID);

  await addDocuments(COLLECTIONS.galleryImages, normalizedImages, 10);

  return {
    success: true,
    images: normalizedImages
  };
}

async function updateStickerCategories(data) {
  const imageId = cleanString(data && data.imageId);
  const image = await findDocByBusinessId(COLLECTIONS.galleryImages, imageId);
  if (!image) {
    return {
      success: false,
      message: '未找到贴纸图片'
    };
  }

  const categoryIds = cleanStringList(data && data.categoryIds);
  await db.collection(COLLECTIONS.galleryImages).doc(image._id).update({
    data: {
      categoryId: categoryIds[0] || '',
      categoryIds,
      updatedAt: now()
    }
  });

  return {
    success: true
  };
}

async function deleteStickerImage(imageId) {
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

async function createCaseItem(data) {
  await ensureCollection(COLLECTIONS.caseItems);
  const images = (Array.isArray(data && data.images) ? data.images : [])
    .map(normalizeCaseImage)
    .filter((image) => image.fileID);
  const categoryIds = cleanStringList(data && data.categoryIds);

  if (!images.length) {
    return {
      success: false,
      message: '请先上传手机壳图片'
    };
  }

  const coverImage = images[0];
  const item = normalizeCaseItem({
    id: data && data.id,
    categoryId: categoryIds[0] || '',
    categoryIds,
    images,
    coverImageId: coverImage.id,
    coverFileID: coverImage.fileID,
    sort: now(),
    createdAt: now()
  });

  await db.collection(COLLECTIONS.caseItems).add({
    data: item
  });

  return {
    success: true,
    caseItem: item
  };
}

async function updateCaseCategories(data) {
  const caseId = cleanString(data && data.caseId);
  const existing = await findCaseDoc(caseId);
  const categoryIds = cleanStringList(data && data.categoryIds);

  if (!existing && caseId.indexOf('legacy-') === 0) {
    const legacyImageId = caseId.replace('legacy-', '');
    const legacyDoc = await findDocByBusinessId(COLLECTIONS.galleryImages, legacyImageId);
    if (!legacyDoc || !legacyDoc._id) {
      return {
        success: false,
        message: '未找到手机壳'
      };
    }

    await db.collection(COLLECTIONS.galleryImages).doc(legacyDoc._id).update({
      data: {
        categoryId: categoryIds[0] || '',
        categoryIds,
        updatedAt: now()
      }
    });

    return {
      success: true
    };
  }

  if (!existing || !existing._id) {
    return {
      success: false,
      message: '未找到手机壳'
    };
  }

  await db.collection(COLLECTIONS.caseItems).doc(existing._id).update({
    data: {
      categoryId: categoryIds[0] || '',
      categoryIds,
      updatedAt: now()
    }
  });

  return {
    success: true
  };
}

async function appendCaseImages(data) {
  const caseId = cleanString(data && data.caseId);
  const existing = await findCaseDoc(caseId);
  const oldImages = Array.isArray(existing && existing.images) ? existing.images.map(normalizeCaseImage) : [];
  let legacyCategoryIds = [];
  if (!existing || !existing._id) {
    if (caseId.indexOf('legacy-') !== 0) {
      return {
        success: false,
        message: '未找到手机壳'
      };
    }

    const legacyImageId = caseId.replace('legacy-', '');
    const legacyDoc = await findDocByBusinessId(COLLECTIONS.galleryImages, legacyImageId);
    if (!legacyDoc || !legacyDoc._id) {
      return {
        success: false,
        message: '未找到手机壳'
      };
    }

    legacyCategoryIds = cleanCategoryIds(legacyDoc);
    oldImages.push(normalizeCaseImage({
      id: legacyDoc.id,
      fileID: legacyDoc.fileID,
      width: legacyDoc.width,
      height: legacyDoc.height,
      size: legacyDoc.size,
      sort: 1,
      createdAt: legacyDoc.createdAt
    }));
  }

  const newImages = (Array.isArray(data && data.images) ? data.images : [])
    .map((image, index) => normalizeCaseImage({
      ...image,
      sort: oldImages.length + index + 1
    }))
    .filter((image) => image.fileID);

  if (!newImages.length) {
    return {
      success: false,
      message: '请先选择详情图'
    };
  }

  const next = normalizeCaseItem({
    ...(existing || {}),
    id: existing ? existing.id : makeId('case'),
    categoryId: existing ? existing.categoryId : legacyCategoryIds[0] || '',
    categoryIds: existing ? existing.categoryIds : legacyCategoryIds,
    images: oldImages.concat(newImages),
    coverImageId: existing ? existing.coverImageId : oldImages[0].id,
    updatedAt: now()
  });

  if (existing && existing._id) {
    await db.collection(COLLECTIONS.caseItems).doc(existing._id).set({
      data: next
    });
  } else {
    await db.collection(COLLECTIONS.caseItems).add({
      data: next
    });
    const legacyImageId = caseId.replace('legacy-', '');
    const legacyDoc = await findDocByBusinessId(COLLECTIONS.galleryImages, legacyImageId);
    if (legacyDoc && legacyDoc._id) {
      await db.collection(COLLECTIONS.galleryImages).doc(legacyDoc._id).remove();
    }
  }

  return {
    success: true,
    caseItem: next,
    images: newImages
  };
}

async function setCaseCover(data) {
  const caseId = cleanString(data && data.caseId);
  const imageId = cleanString(data && data.imageId);
  const existing = await findCaseDoc(caseId);
  if (!existing || !existing._id) {
    return {
      success: false,
      message: '未找到手机壳'
    };
  }

  const images = Array.isArray(existing.images) ? existing.images.map(normalizeCaseImage) : [];
  const cover = images.find((image) => image.id === imageId);
  if (!cover) {
    return {
      success: false,
      message: '未找到封面图'
    };
  }

  const next = normalizeCaseItem({
    ...existing,
    images,
    coverImageId: cover.id,
    coverFileID: cover.fileID,
    updatedAt: now()
  });

  await db.collection(COLLECTIONS.caseItems).doc(existing._id).set({
    data: next
  });

  return {
    success: true
  };
}

async function deleteCaseItem(caseId) {
  const id = cleanString(caseId);
  if (id.indexOf('legacy-') === 0) {
    return deleteStickerImage(id.replace('legacy-', ''));
  }

  const existing = await findCaseDoc(id);
  if (!existing || !existing._id) {
    return {
      success: true
    };
  }

  const fileList = (Array.isArray(existing.images) ? existing.images : [])
    .map((image) => image.fileID)
    .filter(Boolean);
  if (fileList.length) {
    await cloud.deleteFile({
      fileList
    }).catch(() => null);
  }

  await db.collection(COLLECTIONS.caseItems).doc(existing._id).remove();
  return {
    success: true
  };
}

async function deleteCaseImage(data) {
  const caseId = cleanString(data && data.caseId);
  const imageId = cleanString(data && data.imageId);
  const existing = await findCaseDoc(caseId);
  if (!existing || !existing._id) {
    return {
      success: false,
      message: '未找到手机壳'
    };
  }

  const images = Array.isArray(existing.images) ? existing.images.map(normalizeCaseImage) : [];
  const target = images.find((image) => image.id === imageId);
  if (!target) {
    return {
      success: false,
      message: '未找到详情图'
    };
  }

  if (images.length <= 1) {
    return {
      success: false,
      message: '至少保留一张图，可删除整个款式'
    };
  }

  const nextImages = images.filter((image) => image.id !== imageId);
  const nextCover = existing.coverImageId === imageId ? nextImages[0] : nextImages.find((image) => image.id === existing.coverImageId) || nextImages[0];
  const next = normalizeCaseItem({
    ...existing,
    images: nextImages,
    coverImageId: nextCover.id,
    coverFileID: nextCover.fileID,
    updatedAt: now()
  });

  await db.collection(COLLECTIONS.caseItems).doc(existing._id).set({
    data: next
  });

  if (target.fileID) {
    await cloud.deleteFile({
      fileList: [target.fileID]
    }).catch(() => null);
  }

  return {
    success: true
  };
}

async function getCaseDetail(caseId) {
  const id = cleanString(caseId);
  const existing = await findCaseDoc(id);
  let caseItem = existing ? normalizeCaseItem(existing) : null;

  if (!caseItem && id.indexOf('legacy-') === 0) {
    const legacyImageId = id.replace('legacy-', '');
    const legacyDoc = await findDocByBusinessId(COLLECTIONS.galleryImages, legacyImageId);
    if (legacyDoc) {
      const legacyImage = normalizeGalleryImage(legacyDoc);
      caseItem = legacyCaseFromGalleryImage({
        ...legacyImage,
        id: legacyImage.id
      });
    }
  }

  const normalizedCaseItem = caseItem ? normalizeCaseItem(caseItem) : null;
  return {
    success: !!normalizedCaseItem,
    caseItem: normalizedCaseItem,
    message: normalizedCaseItem ? '' : '未找到手机壳'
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
    if (action === 'listCases') {
      return listCases();
    }
    if (action === 'listStickers') {
      return listStickers();
    }
    if (action === 'listStickersPage') {
      return listStickersPage(data);
    }
    if (action === 'getCaseDetail') {
      return getCaseDetail(data && data.caseId);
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
        return saveStickerCategory(data);
      case 'saveCaseCategory':
        return saveCaseCategory(data);
      case 'reorderStickerCategories':
        return reorderStickerCategories(data);
      case 'reorderCaseCategories':
        return reorderCaseCategories(data);
      case 'deleteStickerCategory':
        return deleteCategory(data && data.categoryId);
      case 'deleteCaseCategory':
        return deleteCaseCategory(data && data.categoryId);
      case 'createImages':
        return createStickerImages(data);
      case 'updateStickerCategories':
        return updateStickerCategories(data);
      case 'deleteImage':
        return deleteStickerImage(data && data.imageId);
      case 'createCaseItem':
        return createCaseItem(data);
      case 'updateCaseCategories':
        return updateCaseCategories(data);
      case 'appendCaseImages':
        return appendCaseImages(data);
      case 'setCaseCover':
        return setCaseCover(data);
      case 'deleteCaseItem':
        return deleteCaseItem(data && data.caseId);
      case 'deleteCaseImage':
        return deleteCaseImage(data);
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
