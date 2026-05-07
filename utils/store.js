const STORAGE_KEYS = {
  categories: 'chuqi.categories',
  products: 'chuqi.products',
  showcases: 'chuqi.showcases',
  cart: 'chuqi.cart',
  favorites: 'chuqi.favorites',
  history: 'chuqi.history',
  contact: 'chuqi.contact'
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

const DEFAULT_CATEGORIES = [
  {
    id: 'case',
    name: '手机壳',
    parentId: '',
    description: '软壳、透明壳、镜面壳等定制款式',
    sort: 1
  },
  {
    id: 'sticker',
    name: '贴纸',
    parentId: '',
    description: '可和手机壳自由搭配的 DIY 贴纸',
    sort: 2
  },
  {
    id: 'sticker-flat',
    name: '平面贴',
    parentId: 'sticker',
    description: '平面风格，适合简约拼贴',
    sort: 1
  },
  {
    id: 'sticker-emboss',
    name: '立体浮雕贴',
    parentId: 'sticker',
    description: '立体层次更明显，适合做重点装饰',
    sort: 2
  }
];

const DEFAULT_PRODUCTS = [
  {
    id: 'case-cloud',
    name: '云朵奶油壳',
    categoryId: 'case',
    subcategoryId: '',
    description: '透明奶油底，适合搭配小面积点缀贴纸，整体清爽柔和。',
    guidePrice: '参考价 ¥39 起',
    image: '',
    coverImage: '',
    coverAssetId: '',
    galleryImages: [],
    galleryAssetIds: [],
    tags: ['新品', '热门'],
    phoneModels: DEFAULT_PHONE_MODELS,
    sort: 1
  },
  {
    id: 'case-garden',
    name: '花园立体壳',
    categoryId: 'case',
    subcategoryId: '',
    description: '偏治愈感花朵主题，适合搭配珠光、立体贴纸。',
    guidePrice: '参考价 ¥46 起',
    image: '',
    coverImage: '',
    coverAssetId: '',
    galleryImages: [],
    galleryAssetIds: [],
    tags: ['爆款'],
    phoneModels: DEFAULT_PHONE_MODELS,
    sort: 2
  },
  {
    id: 'case-wave',
    name: '果冻波纹壳',
    categoryId: 'case',
    subcategoryId: '',
    description: '边框有层次感，适合做年轻感 DIY 搭配。',
    guidePrice: '参考价 ¥42 起',
    image: '',
    coverImage: '',
    coverAssetId: '',
    galleryImages: [],
    galleryAssetIds: [],
    tags: ['热门'],
    phoneModels: DEFAULT_PHONE_MODELS,
    sort: 3
  },
  {
    id: 'sticker-bow',
    name: '奶油蝴蝶结贴',
    categoryId: 'sticker',
    subcategoryId: 'sticker-flat',
    description: '轻甜系平面贴，适合贴在相机模组附近。',
    guidePrice: '参考价 ¥12 起',
    image: '',
    coverImage: '',
    coverAssetId: '',
    galleryImages: [],
    galleryAssetIds: [],
    tags: ['新品'],
    phoneModels: [],
    sort: 4
  },
  {
    id: 'sticker-star',
    name: '珠光星点贴',
    categoryId: 'sticker',
    subcategoryId: 'sticker-flat',
    description: '平面亮片视觉，适合做留白感组合。',
    guidePrice: '参考价 ¥9 起',
    image: '',
    coverImage: '',
    coverAssetId: '',
    galleryImages: [],
    galleryAssetIds: [],
    tags: ['热门'],
    phoneModels: [],
    sort: 5
  },
  {
    id: 'sticker-flower',
    name: '小花浮雕贴',
    categoryId: 'sticker',
    subcategoryId: 'sticker-emboss',
    description: '轻立体花朵，适合做主视觉点缀。',
    guidePrice: '参考价 ¥15 起',
    image: '',
    coverImage: '',
    coverAssetId: '',
    galleryImages: [],
    galleryAssetIds: [],
    tags: ['爆款'],
    phoneModels: [],
    sort: 6
  },
  {
    id: 'sticker-heart',
    name: '软糖爱心浮雕贴',
    categoryId: 'sticker',
    subcategoryId: 'sticker-emboss',
    description: '体积感更明显，适合局部堆叠搭配。',
    guidePrice: '参考价 ¥16 起',
    image: '',
    coverImage: '',
    coverAssetId: '',
    galleryImages: [],
    galleryAssetIds: [],
    tags: ['热门'],
    phoneModels: [],
    sort: 7
  }
];

const DEFAULT_SHOWCASES = [
  {
    id: 'showcase-1',
    title: '糖霜花园',
    description: '奶白壳 + 小花浮雕贴，适合温柔日常风。',
    image: '',
    imageList: [],
    imageAssetIds: []
  },
  {
    id: 'showcase-2',
    title: '果冻电波',
    description: '波纹壳 + 星点贴，轻亮感更突出。',
    image: '',
    imageList: [],
    imageAssetIds: []
  },
  {
    id: 'showcase-3',
    title: '奶油蝴蝶结',
    description: '透明底 + 蝴蝶结贴，适合少女系搭配。',
    image: '',
    imageList: [],
    imageAssetIds: []
  }
];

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

function sortBySort(list) {
  return list.slice().sort((a, b) => {
    const aSort = a.sort || 0;
    const bSort = b.sort || 0;
    return aSort - bSort;
  });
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

function normalizeProduct(product) {
  const baseCover = product.coverImage || product.image || '';
  const baseGallery = normalizeStringArray(product.galleryImages);
  const baseGalleryAssetIds = normalizeAssetIdArray(product.galleryAssetIds);
  const coverImage = baseCover || baseGallery[0] || '';
  const galleryImages = coverImage
    ? [coverImage].concat(baseGallery.filter((item) => item !== coverImage))
    : baseGallery;

  return {
    phoneModels: product.categoryId === 'case'
      ? (product.phoneModels && product.phoneModels.length ? product.phoneModels : DEFAULT_PHONE_MODELS)
      : [],
    tags: [],
    image: coverImage,
    coverImage,
    coverAssetId: product.coverAssetId || '',
    galleryImages,
    galleryAssetIds: baseGalleryAssetIds,
    guidePrice: '参考价 ¥0',
    description: '',
    subcategoryId: '',
    ...product,
    image: coverImage,
    coverImage,
    galleryImages
  };
}

function normalizeShowcase(showcase) {
  const imageList = normalizeStringArray(showcase.imageList);
  const image = showcase.image || imageList[0] || '';
  const normalizedList = image
    ? [image].concat(imageList.filter((item) => item !== image))
    : imageList;

  return {
    image: image,
    imageList: normalizedList,
    imageAssetIds: normalizeAssetIdArray(showcase.imageAssetIds),
    description: '',
    ...showcase,
    image,
    imageList: normalizedList
  };
}

function ensureSeedData() {
  if (!wx.getStorageSync(STORAGE_KEYS.categories)) {
    write(STORAGE_KEYS.categories, DEFAULT_CATEGORIES);
  }
  if (!wx.getStorageSync(STORAGE_KEYS.products)) {
    write(STORAGE_KEYS.products, DEFAULT_PRODUCTS);
  }
  if (!wx.getStorageSync(STORAGE_KEYS.showcases)) {
    write(STORAGE_KEYS.showcases, DEFAULT_SHOWCASES);
  }
  if (!wx.getStorageSync(STORAGE_KEYS.cart)) {
    write(STORAGE_KEYS.cart, []);
  }
  if (!wx.getStorageSync(STORAGE_KEYS.favorites)) {
    write(STORAGE_KEYS.favorites, []);
  }
  if (!wx.getStorageSync(STORAGE_KEYS.history)) {
    write(STORAGE_KEYS.history, []);
  }
  if (!wx.getStorageSync(STORAGE_KEYS.contact)) {
    write(STORAGE_KEYS.contact, 'chuqi_diy_shop');
  }
}

function makeId(prefix) {
  return prefix + '-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
}

function getCategories() {
  ensureSeedData();
  return sortBySort(read(STORAGE_KEYS.categories, DEFAULT_CATEGORIES));
}

function saveCategories(categories) {
  write(STORAGE_KEYS.categories, categories);
}

function getTopCategories() {
  return getCategories().filter((item) => !item.parentId);
}

function getSubcategories(parentId) {
  return getCategories().filter((item) => item.parentId === parentId);
}

function getProducts() {
  ensureSeedData();
  return sortBySort(read(STORAGE_KEYS.products, DEFAULT_PRODUCTS)).map(normalizeProduct);
}

function saveProducts(products) {
  write(STORAGE_KEYS.products, products.map(normalizeProduct));
}

function getProductById(productId) {
  return getProducts().find((item) => item.id === productId) || null;
}

function getProductsMap() {
  const map = {};
  getProducts().forEach((item) => {
    map[item.id] = item;
  });
  return map;
}

function getProductsByCategory(categoryId, subcategoryId) {
  return getProducts().filter((item) => {
    if (item.categoryId !== categoryId) {
      return false;
    }
    if (subcategoryId && item.subcategoryId !== subcategoryId) {
      return false;
    }
    return true;
  });
}

function getShowcases() {
  ensureSeedData();
  return read(STORAGE_KEYS.showcases, DEFAULT_SHOWCASES).map(normalizeShowcase);
}

function saveShowcases(showcases) {
  write(STORAGE_KEYS.showcases, showcases.map(normalizeShowcase));
}

function getCart() {
  ensureSeedData();
  return read(STORAGE_KEYS.cart, []);
}

function saveCart(cartItems) {
  write(STORAGE_KEYS.cart, cartItems);
}

function addCartItem(item) {
  const cart = getCart();
  const quantity = Number(item.quantity) || 1;
  const uniqueKey = item.type === 'combo'
    ? ['combo', item.caseProductId, item.stickerProductId, item.phoneModel].join(':')
    : ['single', item.productId, item.phoneModel].join(':');
  const index = cart.findIndex((cartItem) => cartItem.uniqueKey === uniqueKey);

  if (index > -1) {
    cart[index].quantity += quantity;
    if (item.note) {
      cart[index].note = item.note;
    }
  } else {
    cart.unshift({
      id: makeId('cart'),
      quantity,
      note: item.note || '',
      createdAt: Date.now(),
      ...item,
      uniqueKey
    });
  }

  saveCart(cart);
  return cart;
}

function updateCartItem(itemId, patch) {
  const cart = getCart().map((item) => {
    if (item.id !== itemId) {
      return item;
    }
    return {
      ...item,
      ...patch
    };
  });
  saveCart(cart);
  return cart;
}

function removeCartItem(itemId) {
  const cart = getCart().filter((item) => item.id !== itemId);
  saveCart(cart);
  return cart;
}

function getCartCount() {
  return getCart().reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
}

function getFavoriteIds() {
  ensureSeedData();
  return read(STORAGE_KEYS.favorites, []);
}

function toggleFavorite(productId) {
  const favorites = getFavoriteIds();
  const index = favorites.indexOf(productId);
  if (index > -1) {
    favorites.splice(index, 1);
  } else {
    favorites.unshift(productId);
  }
  write(STORAGE_KEYS.favorites, favorites);
  return favorites;
}

function isFavorite(productId) {
  return getFavoriteIds().includes(productId);
}

function removeFavorite(productId) {
  const favorites = getFavoriteIds().filter((item) => item !== productId);
  write(STORAGE_KEYS.favorites, favorites);
  return favorites;
}

function addHistory(productId) {
  const history = read(STORAGE_KEYS.history, []);
  const next = [productId].concat(history.filter((item) => item !== productId)).slice(0, 20);
  write(STORAGE_KEYS.history, next);
  return next;
}

function getHistoryIds() {
  ensureSeedData();
  return read(STORAGE_KEYS.history, []);
}

function removeHistory(productId) {
  const history = getHistoryIds().filter((item) => item !== productId);
  write(STORAGE_KEYS.history, history);
  return history;
}

function clearHistory() {
  write(STORAGE_KEYS.history, []);
  return [];
}

function getContact() {
  ensureSeedData();
  return wx.getStorageSync(STORAGE_KEYS.contact) || 'chuqi_diy_shop';
}

function saveContact(wechat) {
  write(STORAGE_KEYS.contact, wechat);
}

function buildOrderText(cartItems, productsMapOverride, contactWechatOverride) {
  const productsMap = productsMapOverride || getProductsMap();
  const contactWechat = contactWechatOverride || getContact();
  const lines = [
    '你好，想咨询以下选款清单：',
    ''
  ];

  cartItems.forEach((item, index) => {
    lines.push((index + 1) + '. ' + (item.type === 'combo' ? 'DIY 组合' : '单品') + ' x' + item.quantity);
    lines.push('手机型号：' + (item.phoneModel || '未填写'));

    if (item.type === 'combo') {
      const caseProduct = productsMap[item.caseProductId] || {};
      const stickerProduct = productsMap[item.stickerProductId] || {};
      lines.push('手机壳：' + (caseProduct.name || '商品已下架'));
      lines.push('贴纸：' + (stickerProduct.name || '商品已下架'));
    } else {
      const product = productsMap[item.productId] || {};
      lines.push('商品：' + (product.name || '商品已下架'));
    }

    if (item.note) {
      lines.push('定制要求：' + item.note);
    }

    lines.push('');
  });

  lines.push('请通过微信与我确认款式细节和参考价格。');
  lines.push('联系微信：' + contactWechat);
  return lines.join('\n');
}

module.exports = {
  DEFAULT_CATEGORIES,
  DEFAULT_PHONE_MODELS,
  DEFAULT_PRODUCTS,
  DEFAULT_SHOWCASES,
  ensureSeedData,
  makeId,
  getCategories,
  saveCategories,
  getTopCategories,
  getSubcategories,
  getProducts,
  saveProducts,
  getProductById,
  getProductsMap,
  getProductsByCategory,
  getShowcases,
  saveShowcases,
  getCart,
  saveCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  getCartCount,
  getFavoriteIds,
  toggleFavorite,
  isFavorite,
  removeFavorite,
  addHistory,
  getHistoryIds,
  removeHistory,
  clearHistory,
  getContact,
  saveContact,
  buildOrderText
};
