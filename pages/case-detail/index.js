const galleryStore = require('../../utils/gallery-store');

function imageForView(image) {
  return {
    ...image,
    imageSrc: image.fileID || image.url || image.displayUrl || '',
    fallbackSrc: image.url || image.displayUrl || ''
  };
}

Page({
  data: {
    caseId: '',
    caseItem: null,
    images: [],
    isLoading: true,
    loadError: ''
  },

  onLoad(options) {
    this.setData({
      caseId: options.id || ''
    });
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
      title: 'RR-diy 手机壳详情',
      path: '/pages/case-detail/index?id=' + this.data.caseId
    };
  },

  applyCaseDetailData(data) {
    const caseItem = data.caseItem || null;
    this.setData({
      caseItem,
      images: caseItem ? (caseItem.images || []).map(imageForView) : [],
      isLoading: false,
      loadError: caseItem ? '' : '未找到手机壳'
    });
  },

  async loadData(options) {
    if (!this.data.caseId) {
      this.setData({
        isLoading: false,
        loadError: '未找到手机壳'
      });
      return;
    }

    const preferCache = !options || options.preferCache !== false;
    const cached = preferCache ? galleryStore.getCachedCaseDetail(this.data.caseId) : null;
    const hasCache = !!(cached && cached.data);
    if (hasCache) {
      this.applyCaseDetailData(cached.data);
      if (!cached.expired) {
        return;
      }
    } else {
      this.setData({
        isLoading: true,
        loadError: ''
      });
    }

    try {
      const data = await galleryStore.getCaseDetail(this.data.caseId);
      this.applyCaseDetailData(data);
    } catch (error) {
      console.error('load case detail failed:', error);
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
