const galleryStore = require('../../utils/gallery-store');

function imageForView(image) {
  return {
    ...image,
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
    this.loadData();
  },

  async onPullDownRefresh() {
    await this.loadData();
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

  async loadData() {
    this.setData({
      isLoading: true,
      loadError: ''
    });

    try {
      const data = await galleryStore.listPublic();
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
        isLoading: false
      });
      this.applyFilter();
    } catch (error) {
      console.error('load sticker gallery failed:', error);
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
      : this.data.images.filter((item) => item.categoryId === activeCategoryId);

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
