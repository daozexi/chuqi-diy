const store = require('../../utils/store');
const cloudStore = require('../../utils/cloud-store');

function extractPrice(priceText) {
  const match = String(priceText || '').match(/(\d+(?:\.\d+)?)/);
  if (!match) {
    return null;
  }
  return Number(match[1]);
}

function buildDisplayItems(cartItems, productsMap, selectedIds) {
  const selectedIdSet = new Set(selectedIds || []);

  return cartItems.map((item) => {
    let title = '商品已删除';
    let subtitle = '待确认';
    let desc = '参考价待确认';
    let image = '';
    let unitEstimate = null;
    let linkedProducts = [];

    if (item.type === 'combo') {
      const caseProduct = productsMap[item.caseProductId] || {};
      const stickerProduct = productsMap[item.stickerProductId] || {};
      const casePrice = extractPrice(caseProduct.guidePrice);
      const stickerPrice = extractPrice(stickerProduct.guidePrice);

      title = (caseProduct.name || '商品已删除') + ' + ' + (stickerProduct.name || '商品已删除');
      subtitle = 'DIY 组合 / ' + (item.phoneModel || '未选型号');
      desc = '手机壳：' + (caseProduct.guidePrice || '待确认') + ' · 贴纸：' + (stickerProduct.guidePrice || '待确认');
      image = caseProduct.image || stickerProduct.image || '';
      unitEstimate = casePrice !== null && stickerPrice !== null ? casePrice + stickerPrice : null;
      linkedProducts = [
        {
          role: '手机壳',
          productId: caseProduct.id || '',
          name: caseProduct.name || '商品已删除',
          image: caseProduct.image || '',
          priceText: caseProduct.guidePrice || '待确认'
        },
        {
          role: '贴纸',
          productId: stickerProduct.id || '',
          name: stickerProduct.name || '商品已删除',
          image: stickerProduct.image || '',
          priceText: stickerProduct.guidePrice || '待确认'
        }
      ];
    } else {
      const product = productsMap[item.productId] || {};
      title = product.name || '商品已删除';
      subtitle = (product.categoryId === 'case' ? '手机壳' : '贴纸') + ' / ' + (item.phoneModel || '未选型号');
      desc = product.guidePrice || '参考价待确认';
      image = product.image || '';
      unitEstimate = extractPrice(product.guidePrice);
      linkedProducts = [
        {
          role: product.categoryId === 'case' ? '手机壳' : '贴纸',
          productId: product.id || '',
          name: product.name || '商品已删除',
          image: product.image || '',
          priceText: product.guidePrice || '待确认'
        }
      ];
    }

    return {
      ...item,
      checked: selectedIdSet.has(item.id),
      title,
      subtitle,
      desc,
      image,
      linkedProducts,
      unitEstimate,
      subtotalEstimate: unitEstimate !== null ? unitEstimate * item.quantity : null
    };
  });
}

function buildSummary(items) {
  const selectedItems = items.filter((item) => item.checked);
  const selectedCount = selectedItems.reduce((sum, item) => sum + item.quantity, 0);
  const estimatedTotal = selectedItems.reduce((sum, item) => {
    if (item.subtotalEstimate === null) {
      return sum;
    }
    return sum + item.subtotalEstimate;
  }, 0);
  const hasUnknownPrice = selectedItems.some((item) => item.subtotalEstimate === null);

  return {
    selectedCount,
    selectedIds: selectedItems.map((item) => item.id),
    allSelected: !!items.length && selectedItems.length === items.length,
    estimatedTotalText: selectedItems.length
      ? ('预估合计 ¥' + estimatedTotal)
      : '请选择商品',
    priceHint: hasUnknownPrice
      ? '部分商品无法自动估价，最终以微信沟通确认为准'
      : '仅作展示预估，最终以微信沟通确认为准'
  };
}

Page({
  data: {
    items: [],
    selectedIds: [],
    selectedCount: 0,
    allSelected: false,
    estimatedTotalText: '请选择商品',
    priceHint: '仅作展示预估，最终以微信沟通确认为准'
  },

  onShow() {
    this.loadData();
  },

  async loadData(nextSelectedIds) {
    try {
      const cartItems = store.getCart();
      const productsMap = await cloudStore.getProductsMap();
      const fallbackIds = cartItems.map((item) => item.id);
      const selectedIds = Array.isArray(nextSelectedIds)
        ? nextSelectedIds.filter((id) => fallbackIds.includes(id))
        : (this.data.selectedIds && this.data.selectedIds.length
            ? this.data.selectedIds.filter((id) => fallbackIds.includes(id))
            : fallbackIds);

      const items = buildDisplayItems(cartItems, productsMap, selectedIds);
      const count = store.getCartCount();
      const summary = buildSummary(items);

      this.productsMap = productsMap;

      this.setData({
        items,
        selectedIds: summary.selectedIds,
        selectedCount: summary.selectedCount,
        allSelected: summary.allSelected,
        estimatedTotalText: summary.estimatedTotalText,
        priceHint: summary.priceHint
      });

      if (count > 0) {
        wx.setTabBarBadge({
          index: 2,
          text: String(count)
        });
      } else {
        wx.removeTabBarBadge({
          index: 2
        });
      }
    } catch (error) {
      wx.showToast({
        title: '清单数据加载失败',
        icon: 'none'
      });
    }
  },

  toggleItem(event) {
    const id = event.currentTarget.dataset.id;
    const selectedIds = this.data.selectedIds.slice();
    const index = selectedIds.indexOf(id);

    if (index > -1) {
      selectedIds.splice(index, 1);
    } else {
      selectedIds.push(id);
    }

    this.loadData(selectedIds);
  },

  toggleSelectAll() {
    if (this.data.allSelected) {
      this.loadData([]);
      return;
    }

    this.loadData(this.data.items.map((item) => item.id));
  },

  updateQuantity(event) {
    const { id, action } = event.currentTarget.dataset;
    const item = this.data.items.find((current) => current.id === id);
    if (!item) {
      return;
    }

    const quantity = action === 'plus' ? item.quantity + 1 : Math.max(1, item.quantity - 1);
    store.updateCartItem(id, {
      quantity
    });
    this.loadData(this.data.selectedIds);
  },

  removeItem(event) {
    const id = event.currentTarget.dataset.id;
    store.removeCartItem(id);
    wx.showToast({
      title: '已删除',
      icon: 'none'
    });
    this.loadData(this.data.selectedIds.filter((currentId) => currentId !== id));
  },

  removeSelected() {
    if (!this.data.selectedIds.length) {
      wx.showToast({
        title: '请先勾选商品',
        icon: 'none'
      });
      return;
    }

    this.data.selectedIds.forEach((id) => {
      store.removeCartItem(id);
    });

    wx.showToast({
      title: '已批量删除',
      icon: 'none'
    });
    this.loadData([]);
  },

  updateNote(event) {
    const id = event.currentTarget.dataset.id;
    store.updateCartItem(id, {
      note: event.detail.value
    });
  },

  async copyOrderText() {
    if (!this.data.selectedIds.length) {
      wx.showToast({
        title: '请先勾选商品',
        icon: 'none'
      });
      return;
    }

    const selectedItems = store.getCart().filter((item) => this.data.selectedIds.includes(item.id));
    let contactWechat = '';
    try {
      contactWechat = await cloudStore.getContact();
    } catch (error) {
      contactWechat = '';
    }
    const text = store.buildOrderText(selectedItems, this.productsMap || {}, contactWechat);
    wx.setClipboardData({
      data: text,
      success: () => {
        wx.showToast({
          title: '咨询文案已复制',
          icon: 'none'
        });
      }
    });
  },

  openProductDetail(event) {
    const productId = event.currentTarget.dataset.productId;
    if (!productId) {
      return;
    }

    wx.navigateTo({
      url: '/pages/detail/index?id=' + productId
    });
  },

  goDIY() {
    wx.switchTab({
      url: '/pages/diy/index'
    });
  }
});
