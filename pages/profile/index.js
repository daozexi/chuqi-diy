const store = require('../../utils/store');
const cloudStore = require('../../utils/cloud-store');

function mapIdsToProducts(ids, productsMap) {
  return ids.map((id) => productsMap[id]).filter(Boolean);
}

Page({
  data: {
    contactWechat: '',
    favorites: [],
    history: []
  },

  onShow() {
    this.loadData();
  },

  onShareAppMessage() {
    return {
      title: '初七定制 diy | 收藏和浏览记录',
      path: '/pages/profile/index'
    };
  },

  async loadData() {
    try {
      const [contactWechat, productsMap] = await Promise.all([
        cloudStore.getContact(),
        cloudStore.getProductsMap()
      ]);

      this.setData({
        contactWechat,
        favorites: mapIdsToProducts(store.getFavoriteIds(), productsMap),
        history: mapIdsToProducts(store.getHistoryIds(), productsMap)
      });
    } catch (error) {
      wx.showToast({
        title: '个人页数据加载失败',
        icon: 'none'
      });
    }
  },

  openProduct(event) {
    const product = event.detail.product;
    wx.navigateTo({
      url: '/pages/detail/index?id=' + product.id
    });
  },

  removeFavorite(event) {
    const { id } = event.currentTarget.dataset;
    store.removeFavorite(id);
    this.loadData();
    wx.showToast({
      title: '已取消收藏',
      icon: 'none'
    });
  },

  removeHistory(event) {
    const { id } = event.currentTarget.dataset;
    store.removeHistory(id);
    this.loadData();
    wx.showToast({
      title: '已删除记录',
      icon: 'none'
    });
  },

  clearHistory() {
    store.clearHistory();
    this.loadData();
    wx.showToast({
      title: '浏览记录已清空',
      icon: 'none'
    });
  },

  copyWechat() {
    wx.setClipboardData({
      data: this.data.contactWechat,
      success: () => {
        wx.showToast({
          title: '微信号已复制',
          icon: 'none'
        });
      }
    });
  },

  goAdmin() {
    wx.navigateTo({
      url: '/pages/admin/index'
    });
  }
});
