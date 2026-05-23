const galleryStore = require('../../utils/gallery-store');

function imageForView(image) {
  const categoryIds = Array.isArray(image.categoryIds)
    ? image.categoryIds
    : (image.categoryId ? [image.categoryId] : []);
  return {
    ...image,
    categoryIds,
    categoryId: image.categoryId || categoryIds[0] || '',
    imageSrc: image.fileID || image.url || '',
    fallbackSrc: image.url || ''
  };
}

Page({
  data: {
    categories: [galleryStore.ALL_CATEGORY],
    images: [],
    filteredImages: [],
    activeCategoryId: galleryStore.ALL_CATEGORY.id,
    isLoading: true,
    loadError: ''
  },

  onShow() {
    this.syncTabBar();
    this.loadData({
      preferCache: true
    });
  },

  async onPullDownRefresh() {
    await this.loadData({
      preferCache: false
    });
    wx.stopPullDownRefresh();
  },

  onShareAppMessage() {
    return {
      title: 'RR-diy 贴纸展示',
      path: '/pages/list/index'
    };
  },

  syncTabBar() {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar && typeof tabBar.setSelected === 'function') {
      tabBar.setSelected('pages/list/index');
    }
  },

  applyStickerData(data) {
    const categories = [galleryStore.ALL_CATEGORY].concat(data.categories || []);
    const images = (data.images || [])
      .filter((item) => item.type === galleryStore.IMAGE_TYPES.STICKER)
      .map(imageForView);
    const activeCategoryId = categories.some((item) => item.id === this.data.activeCategoryId)
      ? this.data.activeCategoryId
      : galleryStore.ALL_CATEGORY.id;

    this.setData({
      categories,
      images,
      activeCategoryId,
      isLoading: false,
      loadError: ''
    });
    this.applyFilter();
  },

  async loadData(options) {
    const preferCache = !options || options.preferCache !== false;
    const cached = preferCache ? galleryStore.getCachedStickers() : null;
    const hasCache = !!(cached && cached.data);
    if (hasCache) {
      this.applyStickerData(cached.data);
    } else {
      this.setData({
        isLoading: true,
        loadError: ''
      });
    }

    try {
      const data = await galleryStore.listStickers();
      this.applyStickerData(data);
    } catch (error) {
      console.error('load sticker gallery failed:', error);
      if (hasCache) {
        this.setData({
          isLoading: false,
          loadError: ''
        });
        return;
      }
      this.setData({
        isLoading: false,
        loadError: '图片加载失败，下拉重试'
      });
    }
  },

  switchCategory(event) {
    this.setData({
      activeCategoryId: event.currentTarget.dataset.id
    });
    this.applyFilter();
  },

  applyFilter() {
    const activeCategoryId = this.data.activeCategoryId;
    const filteredImages = activeCategoryId === galleryStore.ALL_CATEGORY.id
      ? this.data.images
      : this.data.images.filter((item) => (item.categoryIds || []).includes(activeCategoryId));

    this.setData({
      filteredImages
    });
  },

  previewImage(event) {
    const current = event.currentTarget.dataset.url;
    wx.previewImage({
      current,
      urls: this.data.filteredImages.map((item) => item.imageSrc || item.url || item.fileID).filter(Boolean)
    });
  },

  handleImageError(event) {
    const imageId = event.currentTarget.dataset.id;
    const images = this.data.images.slice();
    const index = images.findIndex((item) => item.id === imageId);
    const target = images[index];
    if (!target || !target.fallbackSrc || target.imageSrc === target.fallbackSrc) {
      return;
    }

    images[index] = {
      ...target,
      imageSrc: target.fallbackSrc
    };
    this.setData({
      images
    });
    this.applyFilter();
  }
});
