const cloudStore = require('../../utils/cloud-store');

const ALL_SUBCATEGORY_ID = 'all';

function makeAllSubcategory(parentId) {
  return {
    id: ALL_SUBCATEGORY_ID,
    name: '全部',
    parentId,
    description: '全部商品'
  };
}

const ALL_STICKERS_SUBCATEGORY = {
  id: 'all',
  name: '全部',
  parentId: 'sticker',
  description: '全部贴纸'
};

Page({
  data: {
    topCategories: [],
    subcategories: [],
    products: [],
    activeCategoryId: '',
    activeSubcategoryId: '',
    pendingCategoryId: '',
    pendingSubcategoryId: ''
  },

  onLoad(options) {
    this.setData({
      pendingCategoryId: options.categoryId || '',
      pendingSubcategoryId: options.subcategoryId || ''
    });
  },

  onShow() {
    this.loadData();
  },

  onShareAppMessage() {
    return {
      title: '初七定制 diy | 逛逛精选手机壳和贴纸',
      path: '/pages/list/index?categoryId=' + this.data.activeCategoryId
    };
  },

  async loadData() {
    try {
      const { categories, products: allProducts } = await cloudStore.getCatalogSnapshot({
        includeShowcases: false,
        includeContact: false
      });
      const topCategories = categories.filter((item) => !item.parentId);
      let activeCategoryId = this.data.activeCategoryId || this.data.pendingCategoryId || (topCategories[0] && topCategories[0].id) || '';

      if (!topCategories.some((item) => item.id === activeCategoryId)) {
        activeCategoryId = (topCategories[0] && topCategories[0].id) || '';
      }

      const rawSubcategories = categories.filter((item) => item.parentId === activeCategoryId);
      const subcategories = rawSubcategories.length
        ? [activeCategoryId === 'sticker' ? ALL_STICKERS_SUBCATEGORY : makeAllSubcategory(activeCategoryId)].concat(rawSubcategories)
        : [];
      let activeSubcategoryId = subcategories.length
        ? (this.data.activeSubcategoryId || this.data.pendingSubcategoryId || ALL_SUBCATEGORY_ID)
        : '';

      if (subcategories.length && !subcategories.some((item) => item.id === activeSubcategoryId)) {
        activeSubcategoryId = ALL_SUBCATEGORY_ID;
      }

      const products = activeCategoryId
        ? allProducts.filter((item) => {
            if (item.categoryId !== activeCategoryId) {
              return false;
            }
            if (activeSubcategoryId && activeSubcategoryId !== ALL_SUBCATEGORY_ID && item.subcategoryId !== activeSubcategoryId) {
              return false;
            }
            return true;
          })
        : [];

      this.setData({
        topCategories,
        subcategories,
        products,
        activeCategoryId,
        activeSubcategoryId,
        pendingCategoryId: '',
        pendingSubcategoryId: ''
      });
    } catch (error) {
      console.error('list loadData failed:', error);
      wx.showToast({
        title: error && error.message ? String(error.message).slice(0, 20) : '商品数据加载失败',
        icon: 'none'
      });
    }
  },

  switchCategory(event) {
    const { id } = event.currentTarget.dataset;
    this.setData({
      activeCategoryId: id,
      activeSubcategoryId: ''
    });
    this.loadData();
  },

  switchSubcategory(event) {
    const { id } = event.currentTarget.dataset;
    this.setData({
      activeSubcategoryId: id
    });
    this.loadData();
  },

  openProduct(event) {
    const product = event.detail.product;
    wx.navigateTo({
      url: '/pages/detail/index?id=' + product.id
    });
  },

  goDIY() {
    wx.switchTab({
      url: '/pages/diy/index'
    });
  }
});
