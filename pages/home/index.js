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
    images: [],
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
      title: 'RR-diy 手机壳展示',
      path: '/pages/home/index'
    };
  },

  syncTabBar() {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar && typeof tabBar.setSelected === 'function') {
      tabBar.setSelected('pages/home/index');
    }
  },

  async loadData() {
    this.setData({
      isLoading: true,
      loadError: ''
    });

    try {
      const data = await galleryStore.listPublic();
      this.setData({
        images: (data.images || [])
          .filter((item) => item.type === galleryStore.IMAGE_TYPES.CASE)
          .map(imageForView),
        isLoading: false
      });
    } catch (error) {
      console.error('load case gallery failed:', error);
      this.setData({
        isLoading: false,
        loadError: '图片加载失败，下拉重试'
      });
    }
  },

  previewImage(event) {
    const current = event.currentTarget.dataset.url;
    wx.previewImage({
      current,
      urls: this.data.images.map((item) => item.imageSrc || item.url || item.fileID).filter(Boolean)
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
  }
});
