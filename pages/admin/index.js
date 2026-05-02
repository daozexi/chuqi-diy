const cloud = require('../../utils/cloud');
const store = require('../../utils/store');
const cloudStore = require('../../utils/cloud-store');
const imageManager = require('../../utils/image-manager');

const TAG_OPTIONS = ['新品', '热门', '爆款'];
const EMPTY_SUBCATEGORY_LABEL = '不选择';

function getEmptyCategoryForm() {
  return {
    id: '',
    name: '',
    parentId: '',
    description: ''
  };
}

function getEmptyProductForm(defaultCategoryId) {
  return {
    id: '',
    name: '',
    categoryId: defaultCategoryId || 'case',
    subcategoryId: '',
    description: '',
    guidePrice: '参考价 ¥39 起',
    phoneModelsText: store.DEFAULT_PHONE_MODELS.join('\n'),
    tags: [],
    coverImage: '',
    coverAssetId: '',
    galleryImages: [],
    galleryAssetIds: []
  };
}

function getEmptyShowcaseForm() {
  return {
    id: '',
    title: '',
    description: '',
    imageList: [],
    imageAssetIds: []
  };
}

function ensureProductForm(form, defaultCategoryId) {
  return {
    ...getEmptyProductForm(defaultCategoryId),
    ...(form || {})
  };
}

function ensureShowcaseForm(form) {
  return {
    ...getEmptyShowcaseForm(),
    ...(form || {})
  };
}

function getTagOptions(tags) {
  const selectedTags = Array.isArray(tags) ? tags : [];
  return TAG_OPTIONS.map((name) => ({
    name,
    checked: selectedTags.indexOf(name) > -1
  }));
}

function mergeAssetSelection(currentIds, currentUrls, assets) {
  const nextIds = (currentIds || []).slice();
  const nextUrls = (currentUrls || []).slice();

  assets.forEach((asset) => {
    if (!asset || !asset.id || nextIds.includes(asset.id)) {
      return;
    }
    nextIds.push(asset.id);
    nextUrls.push(asset.url);
  });

  return {
    ids: nextIds,
    urls: nextUrls
  };
}

function moveItemToFront(list, index) {
  const next = list.slice();
  const target = next.splice(index, 1)[0];
  if (target !== undefined) {
    next.unshift(target);
  }
  return next;
}

function normalizeAssetForView(asset) {
  return {
    ...asset,
    providerLabel: asset.provider === 'cloud' ? '云存储' : '本地',
    usageLabel: asset.usageCount ? ('已引用 ' + asset.usageCount + ' 次') : '未引用'
  };
}

function isCloudUrl(url) {
  return String(url || '').indexOf('cloud://') === 0;
}

function hasOnlyCloudImages(urls) {
  return (urls || []).every((url) => !url || isCloudUrl(url));
}

Page({
  data: {
    activeTab: 'products',
    authLoading: true,
    isAdminAuthorized: false,
    authMessage: '',
    currentOpenid: '',
    categories: [],
    topCategories: [],
    products: [],
    showcases: [],
    assets: [],
    recentAssets: [],
    contactWechat: '',
    tagOptions: getTagOptions([]),
    categoryParentRange: ['顶级分类'],
    productCategoryRange: [],
    productSubcategoryRange: [],
    productHasSubcategories: false,
    categoryForm: getEmptyCategoryForm(),
    productForm: getEmptyProductForm('case'),
    showcaseForm: getEmptyShowcaseForm(),
    imageSettings: imageManager.getSettings(),
    imageStatusText: '',
    imageCapabilityText: '',
    categoryParentLabel: '顶级分类',
    productCategoryLabel: '手机壳',
    productSubcategoryLabel: '请选择'
  },

  onShow() {
    this.preparePage();
  },

  async preparePage() {
    const authorized = await this.verifyAdminAccess();
    if (!authorized) {
      return;
    }
    await this.loadData();
  },

  async verifyAdminAccess() {
    this.setData({
      authLoading: true
    });

    try {
      const res = await cloud.callFunction({
        name: 'adminAuth'
      });
      const result = res.result || {};

      this.setData({
        authLoading: false,
        isAdminAuthorized: !!result.isAdmin,
        authMessage: result.message || '',
        currentOpenid: result.openid || ''
      });

      if (getApp && getApp()) {
        getApp().globalData.adminAuthorized = !!result.isAdmin;
      }

      return !!result.isAdmin;
    } catch (error) {
      console.error('verifyAdminAccess failed:', error);
      this.setData({
        authLoading: false,
        isAdminAuthorized: false,
        authMessage: '管理员校验失败，请确认云函数已部署',
        currentOpenid: ''
      });
      return false;
    }
  },

  copyCurrentOpenid() {
    if (!this.data.currentOpenid) {
      wx.showToast({
        title: '当前还没有获取到 openid',
        icon: 'none'
      });
      return;
    }

    wx.setClipboardData({
      data: this.data.currentOpenid,
      success: () => {
        wx.showToast({
          title: 'openid 已复制',
          icon: 'none'
        });
      }
    });
  },

  async loadData() {
    try {
      const providerState = imageManager.getProviderState();
      const activeTab = this.data.activeTab || 'products';
      let categories = [];
      let rawProducts = [];
      let rawShowcases = [];
      let rawAssets = [];
      let contactWechat = this.data.contactWechat || '';

      if (activeTab === 'categories') {
        categories = await cloudStore.getCategories();
      } else if (activeTab === 'products') {
        [categories, rawProducts, rawAssets] = await Promise.all([
          cloudStore.getCategories(),
          cloudStore.getProducts(),
          imageManager.listAssets()
        ]);
      } else if (activeTab === 'showcases') {
        [rawShowcases, rawAssets] = await Promise.all([
          cloudStore.getShowcases(),
          imageManager.listAssets()
        ]);
      } else if (activeTab === 'images') {
        rawAssets = await imageManager.listAssets();
      } else if (activeTab === 'contact') {
        contactWechat = await cloudStore.getContact();
      }

      if (!categories.length && (activeTab === 'products' || activeTab === 'categories')) {
        categories = await cloudStore.getCategories();
      }

      const topCategories = categories.filter((item) => !item.parentId);
      const categoryNameMap = {};

      categories.forEach((item) => {
        categoryNameMap[item.id] = item.name;
      });

      const defaultCategoryId = (topCategories[0] && topCategories[0].id) || 'case';
      const currentCategoryForm = this.data.categoryForm || getEmptyCategoryForm();
      const currentProductForm = ensureProductForm(this.data.productForm, defaultCategoryId);
      const currentShowcaseForm = ensureShowcaseForm(this.data.showcaseForm);

      const normalizedProductForm = {
        ...currentProductForm,
        categoryId: topCategories.some((item) => item.id === currentProductForm.categoryId)
          ? currentProductForm.categoryId
          : defaultCategoryId
      };

      const productSubcategories = categories.filter((item) => item.parentId === normalizedProductForm.categoryId);
      if (!productSubcategories.length || !productSubcategories.some((item) => item.id === normalizedProductForm.subcategoryId)) {
        normalizedProductForm.subcategoryId = '';
      }

      const categoryParentRange = ['顶级分类'].concat(topCategories.map((item) => item.name));
      const productCategoryRange = topCategories.map((item) => item.name);
      const productSubcategoryRange = productSubcategories.length
        ? [EMPTY_SUBCATEGORY_LABEL].concat(productSubcategories.map((item) => item.name))
        : [];
      const assets = rawAssets.map(normalizeAssetForView);

      this.setData({
        categories: categories.map((item) => ({
          ...item,
          parentName: item.parentId ? (categoryNameMap[item.parentId] || '顶级分类') : '顶级分类'
        })),
        topCategories,
        products: rawProducts.map((item) => ({
          ...item,
          categoryName: categoryNameMap[item.categoryId] || '',
          subcategoryName: categoryNameMap[item.subcategoryId] || ''
        })),
        showcases: rawShowcases,
        assets,
        recentAssets: assets.slice(0, 12),
        contactWechat,
        tagOptions: getTagOptions(normalizedProductForm.tags),
        imageSettings: providerState,
        imageStatusText: providerState.cloudReady
          ? '当前上传会进入云存储'
          : '云存储暂不可用',
        imageCapabilityText: providerState.cloudReady
          ? '已固定使用正式云环境 cloud1-d8gtmb04v46335d17'
          : '请确认云开发环境和云存储权限已开通',
        categoryParentRange,
        productCategoryRange,
        productSubcategoryRange,
        productHasSubcategories: productSubcategories.length > 0,
        categoryForm: currentCategoryForm,
        productForm: normalizedProductForm,
        showcaseForm: currentShowcaseForm,
        categoryParentLabel: currentCategoryForm.parentId
          ? (categoryNameMap[currentCategoryForm.parentId] || '顶级分类')
          : '顶级分类',
        productCategoryLabel: categoryNameMap[normalizedProductForm.categoryId] || '请选择',
        productSubcategoryLabel: normalizedProductForm.subcategoryId
          ? (categoryNameMap[normalizedProductForm.subcategoryId] || EMPTY_SUBCATEGORY_LABEL)
          : EMPTY_SUBCATEGORY_LABEL
      });
    } catch (error) {
      console.error('admin loadData failed:', error);
      wx.showToast({
        title: error && error.message ? String(error.message).slice(0, 20) : '后台数据加载失败',
        icon: 'none'
      });
    }
  },

  async refreshAssetsState() {
    try {
      const assets = (await imageManager.listAssets()).map(normalizeAssetForView);
      this.setData({
        assets,
        recentAssets: assets.slice(0, 12)
      });
    } catch (error) {
      console.warn('refreshAssetsState failed:', error);
    }
  },

  ensureAuthorized() {
    if (!this.data.isAdminAuthorized) {
      wx.showToast({
        title: '当前微信号无后台权限',
        icon: 'none'
      });
      return false;
    }
    return true;
  },

  findAssetById(assetId) {
    return (this.data.assets || []).find((item) => item.id === assetId) || null;
  },

  scrollToForm(selector) {
    wx.nextTick(() => {
      wx.pageScrollTo({
        selector,
        duration: 220
      });
    });
  },

  switchTab(event) {
    this.setData({
      activeTab: event.currentTarget.dataset.tab
    }, () => {
      if (this.data.isAdminAuthorized) {
        this.loadData();
      }
    });
  },

  inputCategoryField(event) {
    const { field } = event.currentTarget.dataset;
    this.setData({
      ['categoryForm.' + field]: event.detail.value
    });
  },

  pickCategoryParent(event) {
    const index = Number(event.detail.value);
    const topCategories = this.data.topCategories;
    this.setData({
      'categoryForm.parentId': index === 0 ? '' : topCategories[index - 1].id,
      categoryParentLabel: index === 0 ? '顶级分类' : topCategories[index - 1].name
    });
  },

  async saveCategory() {
    if (!this.ensureAuthorized()) {
      return;
    }

    const form = this.data.categoryForm;
    if (!form.name.trim()) {
      wx.showToast({
        title: '请填写分类名称',
        icon: 'none'
      });
      return;
    }

    if ((form.coverImage && !isCloudUrl(form.coverImage)) || !hasOnlyCloudImages(form.galleryImages)) {
      wx.showToast({
        title: '请重新上传云存储图片',
        icon: 'none'
      });
      return;
    }

    try {
      const categories = await cloudStore.getCategories();
      if (form.id) {
        await cloudStore.saveCategories(categories.map((item) => (item.id === form.id ? {
          ...item,
          name: form.name.trim(),
          parentId: form.parentId,
          description: form.description.trim()
        } : item)));
      } else {
        categories.push({
          id: store.makeId('cat'),
          name: form.name.trim(),
          parentId: form.parentId,
          description: form.description.trim(),
          sort: categories.length + 1
        });
        await cloudStore.saveCategories(categories);
      }

      this.setData({
        categoryForm: getEmptyCategoryForm(),
        categoryParentLabel: '顶级分类'
      });
      await this.loadData();
      wx.showToast({
        title: '分类已保存',
        icon: 'none'
      });
    } catch (error) {
      console.error('saveCategory failed:', error);
      wx.showToast({
        title: '分类保存失败',
        icon: 'none'
      });
    }
  },

  editCategory(event) {
    const category = this.data.categories.find((item) => item.id === event.currentTarget.dataset.id);
    if (!category) {
      return;
    }

    this.setData({
      categoryForm: {
        id: category.id,
        name: category.name,
        parentId: category.parentId,
        description: category.description || ''
      },
      categoryParentLabel: category.parentId
        ? ((this.data.categories.find((item) => item.id === category.parentId) || {}).name || '顶级分类')
        : '顶级分类',
      activeTab: 'categories'
    }, () => {
      this.scrollToForm('#category-form');
    });
  },

  resetCategoryForm() {
    this.setData({
      categoryForm: getEmptyCategoryForm(),
      categoryParentLabel: '顶级分类'
    });
  },

  async deleteCategory(event) {
    if (!this.ensureAuthorized()) {
      return;
    }

    const id = event.currentTarget.dataset.id;
    const categories = await cloudStore.getCategories();
    const products = await cloudStore.getProducts();

    if (categories.some((item) => item.parentId === id)) {
      wx.showToast({
        title: '请先删除子分类',
        icon: 'none'
      });
      return;
    }

    if (products.some((item) => item.categoryId === id || item.subcategoryId === id)) {
      wx.showToast({
        title: '请先删除该分类下商品',
        icon: 'none'
      });
      return;
    }

    try {
      await cloudStore.saveCategories(categories.filter((item) => item.id !== id));
      await this.loadData();
      wx.showToast({
        title: '分类已删除',
        icon: 'none'
      });
    } catch (error) {
      console.error('deleteCategory failed:', error);
      wx.showToast({
        title: '分类删除失败',
        icon: 'none'
      });
    }
  },

  inputProductField(event) {
    const { field } = event.currentTarget.dataset;
    this.setData({
      ['productForm.' + field]: event.detail.value
    });
  },

  pickProductCategory(event) {
    const index = Number(event.detail.value);
    const category = this.data.topCategories[index];
    const categoryId = category ? category.id : '';
    const subcategories = this.data.categories.filter((item) => item.parentId === categoryId);

    this.setData({
      'productForm.categoryId': categoryId,
      'productForm.subcategoryId': '',
      productSubcategoryRange: subcategories.length
        ? [EMPTY_SUBCATEGORY_LABEL].concat(subcategories.map((item) => item.name))
        : [],
      productHasSubcategories: subcategories.length > 0,
      productCategoryLabel: category ? category.name : '请选择',
      productSubcategoryLabel: EMPTY_SUBCATEGORY_LABEL
    });
  },

  pickProductSubcategory(event) {
    const subcategories = this.data.categories.filter((item) => item.parentId === this.data.productForm.categoryId);
    const index = Number(event.detail.value);
    if (index === 0) {
      this.setData({
        'productForm.subcategoryId': '',
        productSubcategoryLabel: EMPTY_SUBCATEGORY_LABEL
      });
      return;
    }

    const subcategory = subcategories[index - 1];
    if (!subcategory) {
      return;
    }

    this.setData({
      'productForm.subcategoryId': subcategory.id,
      productSubcategoryLabel: subcategory.name
    });
  },

  toggleProductTag(event) {
    const tag = event.currentTarget.dataset.tag;
    if (!tag) {
      return;
    }
    const tags = this.data.productForm.tags.slice();
    const index = tags.indexOf(tag);

    if (index > -1) {
      tags.splice(index, 1);
    } else {
      tags.push(tag);
    }

    this.setData({
      'productForm.tags': tags,
      tagOptions: getTagOptions(tags)
    });
  },

  async uploadProductCover() {
    if (!this.ensureAuthorized()) {
      return;
    }

    try {
      const assets = await imageManager.uploadImages({
        count: 1,
        folder: 'products/cover'
      });
      const asset = assets[0];
      this.setData({
        'productForm.coverImage': asset.url,
        'productForm.coverAssetId': asset.id
      });
      await this.refreshAssetsState();
    } catch (error) {
      console.error('uploadProductCover failed:', error);
      wx.showToast({
        title: error && error.message ? String(error.message).slice(0, 20) : '上传封面图失败',
        icon: 'none'
      });
    }
  },

  async uploadProductGallery() {
    if (!this.ensureAuthorized()) {
      return;
    }

    try {
      const assets = await imageManager.uploadImages({
        count: 6,
        folder: 'products/gallery'
      });
      const merged = mergeAssetSelection(
        this.data.productForm.galleryAssetIds,
        this.data.productForm.galleryImages,
        assets
      );

      this.setData({
        'productForm.galleryAssetIds': merged.ids,
        'productForm.galleryImages': merged.urls
      });
      await this.refreshAssetsState();
    } catch (error) {
      console.error('uploadProductGallery failed:', error);
      wx.showToast({
        title: error && error.message ? String(error.message).slice(0, 20) : '上传详情图失败',
        icon: 'none'
      });
    }
  },

  useAssetAsProductCover(event) {
    const asset = this.findAssetById(event.currentTarget.dataset.id);
    if (!asset) {
      return;
    }

    this.setData({
      'productForm.coverImage': asset.url,
      'productForm.coverAssetId': asset.id
    });
  },

  useAssetAsProductGallery(event) {
    const asset = this.findAssetById(event.currentTarget.dataset.id);
    if (!asset) {
      return;
    }

    const merged = mergeAssetSelection(
      this.data.productForm.galleryAssetIds,
      this.data.productForm.galleryImages,
      [asset]
    );

    this.setData({
      'productForm.galleryAssetIds': merged.ids,
      'productForm.galleryImages': merged.urls
    });
  },

  removeProductCover() {
    this.setData({
      'productForm.coverImage': '',
      'productForm.coverAssetId': ''
    });
  },

  removeProductGalleryImage(event) {
    const index = Number(event.currentTarget.dataset.index);
    const galleryImages = this.data.productForm.galleryImages.slice();
    const galleryAssetIds = this.data.productForm.galleryAssetIds.slice();
    galleryImages.splice(index, 1);
    galleryAssetIds.splice(index, 1);
    this.setData({
      'productForm.galleryImages': galleryImages,
      'productForm.galleryAssetIds': galleryAssetIds
    });
  },

  async saveProduct() {
    if (!this.ensureAuthorized()) {
      return;
    }

    const form = this.data.productForm;
    if (!form.name.trim()) {
      wx.showToast({
        title: '请填写商品名称',
        icon: 'none'
      });
      return;
    }

    try {
      const products = await cloudStore.getProducts();
      const phoneModels = form.categoryId === 'case'
        ? form.phoneModelsText.split(/[\n,，、]/).map((item) => item.trim()).filter(Boolean)
        : [];

      const payload = {
        id: form.id || store.makeId('product'),
        name: form.name.trim(),
        categoryId: form.categoryId,
        subcategoryId: form.subcategoryId || '',
        description: form.description.trim(),
        guidePrice: form.guidePrice.trim() || '参考价待确认',
        phoneModels,
        tags: form.tags,
        coverImage: form.coverImage,
        image: form.coverImage,
        coverAssetId: form.coverAssetId,
        galleryImages: form.galleryImages,
        galleryAssetIds: form.galleryAssetIds,
        sort: form.id
          ? ((products.find((item) => item.id === form.id) || {}).sort || products.length + 1)
          : products.length + 1
      };

      if (form.id) {
        await cloudStore.saveProducts(products.map((item) => (item.id === form.id ? payload : item)));
      } else {
        products.push(payload);
        await cloudStore.saveProducts(products);
      }

      const defaultCategoryId = (this.data.topCategories[0] && this.data.topCategories[0].id) || 'case';
      const defaultSubcategories = this.data.categories.filter((item) => item.parentId === defaultCategoryId);
      this.setData({
        productForm: getEmptyProductForm(defaultCategoryId),
        tagOptions: getTagOptions([]),
        productCategoryLabel: (this.data.topCategories[0] && this.data.topCategories[0].name) || '请选择',
        productSubcategoryRange: defaultSubcategories.length
          ? [EMPTY_SUBCATEGORY_LABEL].concat(defaultSubcategories.map((item) => item.name))
          : [],
        productHasSubcategories: defaultSubcategories.length > 0,
        productSubcategoryLabel: EMPTY_SUBCATEGORY_LABEL
      });
      await this.loadData();
      wx.showToast({
        title: '商品已保存',
        icon: 'none'
      });
    } catch (error) {
      console.error('saveProduct failed:', error);
      wx.showToast({
        title: '商品保存失败',
        icon: 'none'
      });
    }
  },

  editProduct(event) {
    const product = this.data.products.find((item) => item.id === event.currentTarget.dataset.id);
    if (!product) {
      return;
    }
    const subcategories = this.data.categories.filter((item) => item.parentId === product.categoryId);

    this.setData({
      productForm: {
        id: product.id,
        name: product.name,
        categoryId: product.categoryId,
        subcategoryId: product.subcategoryId,
        description: product.description || '',
        guidePrice: product.guidePrice || '',
        phoneModelsText: product.phoneModels && product.phoneModels.length ? product.phoneModels.join('\n') : '',
        tags: product.tags || [],
        coverImage: product.coverImage || product.image || '',
        coverAssetId: product.coverAssetId || '',
        galleryImages: product.galleryImages || [],
        galleryAssetIds: product.galleryAssetIds || []
      },
      tagOptions: getTagOptions(product.tags),
      productCategoryLabel: ((this.data.topCategories.find((item) => item.id === product.categoryId) || {}).name || '请选择'),
      productSubcategoryRange: subcategories.length
        ? [EMPTY_SUBCATEGORY_LABEL].concat(subcategories.map((item) => item.name))
        : [],
      productHasSubcategories: subcategories.length > 0,
      productSubcategoryLabel: product.subcategoryId
        ? ((this.data.categories.find((item) => item.id === product.subcategoryId) || {}).name || EMPTY_SUBCATEGORY_LABEL)
        : EMPTY_SUBCATEGORY_LABEL,
      activeTab: 'products'
    }, () => {
      this.scrollToForm('#product-form');
    });
  },

  resetProductForm() {
    const defaultCategoryId = (this.data.topCategories[0] && this.data.topCategories[0].id) || 'case';
    const subcategories = this.data.categories.filter((item) => item.parentId === defaultCategoryId);
    this.setData({
      productForm: getEmptyProductForm(defaultCategoryId),
      tagOptions: getTagOptions([]),
      productCategoryLabel: (this.data.topCategories[0] && this.data.topCategories[0].name) || '请选择',
      productSubcategoryRange: subcategories.length
        ? [EMPTY_SUBCATEGORY_LABEL].concat(subcategories.map((item) => item.name))
        : [],
      productHasSubcategories: subcategories.length > 0,
      productSubcategoryLabel: EMPTY_SUBCATEGORY_LABEL
    });
  },

  async deleteProduct(event) {
    if (!this.ensureAuthorized()) {
      return;
    }

    try {
      await cloudStore.saveProducts(this.data.products.filter((item) => item.id !== event.currentTarget.dataset.id));
      await this.loadData();
      wx.showToast({
        title: '商品已删除',
        icon: 'none'
      });
    } catch (error) {
      console.error('deleteProduct failed:', error);
      wx.showToast({
        title: '商品删除失败',
        icon: 'none'
      });
    }
  },

  inputShowcaseField(event) {
    const { field } = event.currentTarget.dataset;
    this.setData({
      ['showcaseForm.' + field]: event.detail.value
    });
  },

  async uploadShowcaseImages() {
    if (!this.ensureAuthorized()) {
      return;
    }

    try {
      const assets = await imageManager.uploadImages({
        count: 6,
        folder: 'showcases'
      });
      const merged = mergeAssetSelection(
        this.data.showcaseForm.imageAssetIds,
        this.data.showcaseForm.imageList,
        assets
      );

      this.setData({
        'showcaseForm.imageAssetIds': merged.ids,
        'showcaseForm.imageList': merged.urls
      });
      await this.refreshAssetsState();
    } catch (error) {
      console.error('uploadShowcaseImages failed:', error);
      wx.showToast({
        title: error && error.message ? String(error.message).slice(0, 20) : '上传买家秀失败',
        icon: 'none'
      });
    }
  },

  useAssetAsShowcase(event) {
    const asset = this.findAssetById(event.currentTarget.dataset.id);
    if (!asset) {
      return;
    }

    const merged = mergeAssetSelection(
      this.data.showcaseForm.imageAssetIds,
      this.data.showcaseForm.imageList,
      [asset]
    );

    this.setData({
      'showcaseForm.imageAssetIds': merged.ids,
      'showcaseForm.imageList': merged.urls
    });
  },

  makeShowcasePrimary(event) {
    const index = Number(event.currentTarget.dataset.index);
    this.setData({
      'showcaseForm.imageList': moveItemToFront(this.data.showcaseForm.imageList, index),
      'showcaseForm.imageAssetIds': moveItemToFront(this.data.showcaseForm.imageAssetIds, index)
    });
  },

  removeShowcaseImage(event) {
    const index = Number(event.currentTarget.dataset.index);
    const imageList = this.data.showcaseForm.imageList.slice();
    const imageAssetIds = this.data.showcaseForm.imageAssetIds.slice();
    imageList.splice(index, 1);
    imageAssetIds.splice(index, 1);
    this.setData({
      'showcaseForm.imageList': imageList,
      'showcaseForm.imageAssetIds': imageAssetIds
    });
  },

  async saveShowcase() {
    if (!this.ensureAuthorized()) {
      return;
    }

    const form = this.data.showcaseForm;
    if (!form.title.trim()) {
      wx.showToast({
        title: '请填写展示标题',
        icon: 'none'
      });
      return;
    }

    if (!hasOnlyCloudImages(form.imageList)) {
      wx.showToast({
        title: '请重新上传云存储图片',
        icon: 'none'
      });
      return;
    }

    try {
      const showcases = await cloudStore.getShowcases();
      const payload = {
        id: form.id || store.makeId('showcase'),
        title: form.title.trim(),
        description: form.description.trim(),
        image: form.imageList[0] || '',
        imageList: form.imageList,
        imageAssetIds: form.imageAssetIds
      };

      if (form.id) {
        await cloudStore.saveShowcases(showcases.map((item) => (item.id === form.id ? payload : item)));
      } else {
        showcases.unshift(payload);
        await cloudStore.saveShowcases(showcases);
      }

      this.setData({
        showcaseForm: getEmptyShowcaseForm()
      });
      await this.loadData();
      wx.showToast({
        title: '买家秀已保存',
        icon: 'none'
      });
    } catch (error) {
      console.error('saveShowcase failed:', error);
      wx.showToast({
        title: '买家秀保存失败',
        icon: 'none'
      });
    }
  },

  editShowcase(event) {
    const showcase = this.data.showcases.find((item) => item.id === event.currentTarget.dataset.id);
    if (!showcase) {
      return;
    }

    this.setData({
      showcaseForm: {
        id: showcase.id,
        title: showcase.title,
        description: showcase.description || '',
        imageList: showcase.imageList || (showcase.image ? [showcase.image] : []),
        imageAssetIds: showcase.imageAssetIds || []
      },
      activeTab: 'showcases'
    }, () => {
      this.scrollToForm('#showcase-form');
    });
  },

  resetShowcaseForm() {
    this.setData({
      showcaseForm: getEmptyShowcaseForm()
    });
  },

  async deleteShowcase(event) {
    if (!this.ensureAuthorized()) {
      return;
    }

    try {
      await cloudStore.saveShowcases(this.data.showcases.filter((item) => item.id !== event.currentTarget.dataset.id));
      await this.loadData();
      wx.showToast({
        title: '买家秀已删除',
        icon: 'none'
      });
    } catch (error) {
      console.error('deleteShowcase failed:', error);
      wx.showToast({
        title: '买家秀删除失败',
        icon: 'none'
      });
    }
  },

  inputImageSetting(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({
      ['imageSettings.' + field]: event.detail.value
    });
  },

  saveImageSettings() {
    imageManager.saveSettings({
      cloudRoot: this.data.imageSettings.cloudRoot.trim() || 'chuqi-diy'
    });
    this.loadData();
    wx.showToast({
      title: '图片配置已保存',
      icon: 'none'
    });
  },

  async uploadLibraryImages() {
    if (!this.ensureAuthorized()) {
      return;
    }

    try {
      await imageManager.uploadImages({
        count: 9,
        folder: 'library'
      });
      await this.refreshAssetsState();
      wx.showToast({
        title: '素材已上传',
        icon: 'none'
      });
    } catch (error) {
      console.error('uploadLibraryImages failed:', error);
      wx.showToast({
        title: error && error.message ? String(error.message).slice(0, 20) : '上传素材失败',
        icon: 'none'
      });
    }
  },

  previewAsset(event) {
    const current = event.currentTarget.dataset.url;
    const urls = this.data.assets.map((item) => item.url).filter(Boolean);
    wx.previewImage({
      current,
      urls
    });
  },

  async deleteAsset(event) {
    if (!this.ensureAuthorized()) {
      return;
    }

    try {
      await imageManager.deleteAsset(event.currentTarget.dataset.id);
      await this.loadData();
      wx.showToast({
        title: '素材已删除',
        icon: 'none'
      });
    } catch (error) {
      console.error('deleteAsset failed:', error);
      wx.showToast({
        title: error.message || '删除失败',
        icon: 'none'
      });
    }
  },

  inputContact(event) {
    this.setData({
      contactWechat: event.detail.value
    });
  },

  async saveContact() {
    if (!this.ensureAuthorized()) {
      return;
    }

    if (!this.data.contactWechat.trim()) {
      wx.showToast({
        title: '请填写微信号',
        icon: 'none'
      });
      return;
    }

    try {
      await cloudStore.saveContact(this.data.contactWechat.trim());
      if (getApp && getApp()) {
        await getApp().syncContact();
      }
      wx.showToast({
        title: '微信号已更新',
        icon: 'none'
      });
    } catch (error) {
      console.error('saveContact failed:', error);
      wx.showToast({
        title: '微信号更新失败',
        icon: 'none'
      });
    }
  }
});
