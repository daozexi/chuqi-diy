const store = require('../../utils/store');
const cloudStore = require('../../utils/cloud-store');

Page({
  data: {
    categories: [],
    hotProducts: [],
    showcases: [],
    isLoading: true,
    loadError: ''
  },

  onShow() {
    this.loadData();
  },

  async onPullDownRefresh() {
    await this.loadData();
    wx.stopPullDownRefresh();
  },

  onShareAppMessage() {
    return {
      title: '初七定制 diy | 手机壳和贴纸自由搭配',
      path: '/pages/home/index'
    };
  },

  async loadData() {
    this.setData({
      isLoading: true,
      loadError: ''
    });

    try {
      const { categories, products, showcases } = await cloudStore.getCatalogSnapshot();
      const topCategories = (categories || []).filter((item) => !item.parentId);
      const categoriesWithChildren = topCategories.map((category) => ({
        ...category,
        subcategories: (categories || []).filter((item) => item.parentId === category.id)
      }));
      const normalizedProducts = products || [];
      const featuredProducts = normalizedProducts
        .filter((item) => {
          const tags = Array.isArray(item.tags) ? item.tags : [];
          return tags.includes('热门') || tags.includes('爆款') || tags.includes('新品');
        });
      const hotProducts = (featuredProducts.length ? featuredProducts : normalizedProducts)
        .slice(0, 4);
      const cartCount = store.getCartCount();

      this.setData({
        categories: categoriesWithChildren,
        hotProducts,
        showcases: showcases || [],
        isLoading: false
      });

      if (cartCount > 0) {
        wx.setTabBarBadge({
          index: 2,
          text: String(cartCount)
        });
      } else {
        wx.removeTabBarBadge({
          index: 2
        });
      }
    } catch (error) {
      this.setData({
        isLoading: false,
        loadError: '内容加载失败，下拉刷新试试'
      });
      wx.showToast({
        title: '云数据加载失败',
        icon: 'none'
      });
    }
  },

  goCategory(event) {
    const { id } = event.currentTarget.dataset;
    wx.navigateTo({
      url: '/pages/list/index?categoryId=' + id
    });
  },

  goSubcategory(event) {
    const { categoryId, id } = event.currentTarget.dataset;
    wx.navigateTo({
      url: '/pages/list/index?categoryId=' + categoryId + '&subcategoryId=' + id
    });
  },

  openProduct(event) {
    const product = event.detail.product;
    wx.navigateTo({
      url: '/pages/detail/index?id=' + product.id
    });
  },

  goList() {
    wx.navigateTo({
      url: '/pages/list/index'
    });
  },

  goDIY() {
    wx.switchTab({
      url: '/pages/diy/index'
    });
  }
});
