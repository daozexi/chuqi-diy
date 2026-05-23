const galleryStore = require('../../utils/gallery-store');

function caseForView(item) {
  const categoryIds = Array.isArray(item.categoryIds)
    ? item.categoryIds
    : (item.categoryId ? [item.categoryId] : []);
  return {
    ...item,
    categoryIds,
    categoryId: item.categoryId || categoryIds[0] || '',
    imageSrc: item.coverFileID || item.coverUrl || item.displayUrl || '',
    fallbackSrc: item.coverUrl || item.displayUrl || ''
  };
}

Page({
  data: {
    categories: [galleryStore.ALL_CATEGORY],
    cases: [],
    filteredCases: [],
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

  applyCaseData(data) {
    const categories = [galleryStore.ALL_CATEGORY].concat(data.categories || []);
    const cases = (data.cases || []).map(caseForView);
    const activeCategoryId = categories.some((item) => item.id === this.data.activeCategoryId)
      ? this.data.activeCategoryId
      : galleryStore.ALL_CATEGORY.id;
    this.setData({
      categories,
      cases,
      activeCategoryId,
      isLoading: false,
      loadError: ''
    });
    this.applyFilter();
  },

  async loadData(options) {
    const preferCache = !options || options.preferCache !== false;
    const cached = preferCache ? galleryStore.getCachedCases() : null;
    const hasCache = !!(cached && cached.data);
    if (hasCache) {
      this.applyCaseData(cached.data);
    } else {
      this.setData({
        isLoading: true,
        loadError: ''
      });
    }

    try {
      const data = await galleryStore.listCases();
      this.applyCaseData(data);
    } catch (error) {
      console.error('load case gallery failed:', error);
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

  openCaseDetail(event) {
    const caseId = event.currentTarget.dataset.id;
    if (!caseId) {
      return;
    }
    wx.navigateTo({
      url: '/pages/case-detail/index?id=' + caseId
    });
  },

  switchCategory(event) {
    this.setData({
      activeCategoryId: event.currentTarget.dataset.id
    });
    this.applyFilter();
  },

  applyFilter() {
    const activeCategoryId = this.data.activeCategoryId;
    const filteredCases = activeCategoryId === galleryStore.ALL_CATEGORY.id
      ? this.data.cases
      : this.data.cases.filter((item) => (item.categoryIds || []).includes(activeCategoryId));

    this.setData({
      filteredCases
    });
  },

  handleImageError(event) {
    const caseId = event.currentTarget.dataset.id;
    const cases = this.data.cases.slice();
    const index = cases.findIndex((item) => item.id === caseId);
    const target = cases[index];
    if (!target || !target.fallbackSrc || target.imageSrc === target.fallbackSrc) {
      return;
    }

    cases[index] = {
      ...target,
      imageSrc: target.fallbackSrc
    };
    this.setData({
      cases
    });
    this.applyFilter();
  }
});
