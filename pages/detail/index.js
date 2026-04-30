const store = require('../../utils/store');
const cloudStore = require('../../utils/cloud-store');

Page({
  data: {
    product: null,
    relatedProducts: [],
    galleryImages: [],
    modelOptions: [],
    selectedModel: '',
    customModelInput: '',
    customModelExpanded: false,
    note: '',
    favorite: false,
    subcategoryName: '',
    notFound: false
  },

  onLoad(options) {
    this.productId = options.id || '';
    wx.showShareMenu({
      menus: ['shareAppMessage']
    });
  },

  onShow() {
    this.loadData();
  },

  onShareAppMessage() {
    const product = this.data.product || {};
    return {
      title: '初七定制 diy | ' + (product.name || '商品详情'),
      path: '/pages/detail/index?id=' + this.productId
    };
  },

  async loadData() {
    try {
      const product = await cloudStore.getProductById(this.productId);
      if (!product) {
        this.setData({
          notFound: true
        });
        return;
      }

      const categories = await cloudStore.getCategories();
      const relatedProducts = (await cloudStore.getProducts())
        .filter((item) => item.categoryId === product.categoryId && item.id !== product.id)
        .slice(0, 3);
      const galleryImages = product.galleryImages && product.galleryImages.length
        ? product.galleryImages
        : (product.image ? [product.image] : []);
      const modelOptions = product.phoneModels && product.phoneModels.length
        ? product.phoneModels
        : store.DEFAULT_PHONE_MODELS;

      let selectedModel = this.data.selectedModel;
      if (!selectedModel) {
        selectedModel = modelOptions[0] || '';
      }

      const customModelInput = modelOptions.includes(selectedModel) ? '' : selectedModel;
      const subcategoryName = product.subcategoryId
        ? ((categories.find((item) => item.id === product.subcategoryId) || {}).name || '')
        : '';

      store.addHistory(product.id);

      this.setData({
        product,
        relatedProducts,
        galleryImages,
        modelOptions,
        selectedModel,
        customModelInput,
        customModelExpanded: !!customModelInput,
        favorite: store.isFavorite(product.id),
        subcategoryName,
        notFound: false
      });
    } catch (error) {
      this.setData({
        notFound: true
      });
      wx.showToast({
        title: '商品详情加载失败',
        icon: 'none'
      });
    }
  },

  selectModel(event) {
    const { model } = event.currentTarget.dataset;
    this.setData({
      selectedModel: model,
      customModelInput: '',
      customModelExpanded: false
    });
  },

  toggleCustomModel() {
    const nextExpanded = !this.data.customModelExpanded;
    this.setData({
      customModelExpanded: nextExpanded
    });

    if (nextExpanded) {
      return;
    }

    if (!this.data.customModelInput.trim()) {
      this.setData({
        selectedModel: this.data.modelOptions[0] || ''
      });
    }
  },

  inputCustomModel(event) {
    const value = event.detail.value;
    this.setData({
      customModelInput: value,
      selectedModel: value.trim(),
      customModelExpanded: true
    });
  },

  inputNote(event) {
    this.setData({
      note: event.detail.value
    });
  },

  toggleFavorite() {
    const favorites = store.toggleFavorite(this.productId);
    const favorite = favorites.includes(this.productId);
    this.setData({
      favorite
    });
    wx.showToast({
      title: favorite ? '已加入收藏' : '已取消收藏',
      icon: 'none'
    });
  },

  addToCart() {
    store.addCartItem({
      type: 'single',
      productId: this.productId,
      phoneModel: this.data.selectedModel,
      note: this.data.note
    });

    wx.showToast({
      title: '已加入选款清单',
      icon: 'none'
    });

    wx.setTabBarBadge({
      index: 2,
      text: String(store.getCartCount())
    });
  },

  previewGallery(event) {
    const current = event.currentTarget.dataset.url;
    wx.previewImage({
      current,
      urls: this.data.galleryImages
    });
  },

  goDIY() {
    wx.switchTab({
      url: '/pages/diy/index'
    });
  },

  openRelated(event) {
    const product = event.detail.product;
    wx.navigateTo({
      url: '/pages/detail/index?id=' + product.id
    });
  }
});
