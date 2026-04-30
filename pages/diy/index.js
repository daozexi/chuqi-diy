const store = require('../../utils/store');
const cloudStore = require('../../utils/cloud-store');

const ALL_STICKERS_SUBCATEGORY = {
  id: 'all',
  name: '全部',
  parentId: 'sticker',
  description: '全部贴纸'
};

const ALL_CASES_SUBCATEGORY = {
  id: 'all',
  name: '全部',
  parentId: 'case',
  description: '全部手机壳'
};

Page({
  data: {
    browseTab: 'case',
    hasInitializedSelection: false,
    cases: [],
    displayedCases: [],
    filteredStickers: [],
    displayedStickers: [],
    caseSubcategories: [],
    stickerSubcategories: [],
    caseProduct: null,
    stickerProduct: null,
    selectedCaseId: '',
    selectedStickerId: '',
    activeStickerSubId: '',
    activeCaseSubId: '',
    selectedModel: '',
    customModelInput: '',
    customModelExpanded: false,
    modelOptions: [],
    note: '',
    comboPriceText: '先选手机壳和贴纸，自动汇总组合参考价'
  },

  onShow() {
    this.loadData();
  },

  onShareAppMessage() {
    const caseProduct = this.data.caseProduct || {};
    const stickerProduct = this.data.stickerProduct || {};
    return {
      title: '我在初七定制 diy 选了一个搭配：' + (caseProduct.name || '') + ' + ' + (stickerProduct.name || ''),
      path: '/pages/diy/index'
    };
  },

  async loadData() {
    try {
      const { categories, products } = await cloudStore.getCatalogSnapshot({
        includeShowcases: false,
        includeContact: false
      });
      const caseSubcategories = [ALL_CASES_SUBCATEGORY].concat(
        categories.filter((item) => item.parentId === 'case')
      );
      const stickerSubcategories = [ALL_STICKERS_SUBCATEGORY].concat(
        categories.filter((item) => item.parentId === 'sticker')
      );
      const shouldSeedSelection = !this.data.hasInitializedSelection;
      let activeCaseSubId = this.data.activeCaseSubId || 'all';
      let activeStickerSubId = this.data.activeStickerSubId || 'all';

      if (!caseSubcategories.some((item) => item.id === activeCaseSubId)) {
        activeCaseSubId = 'all';
      }

      if (!stickerSubcategories.some((item) => item.id === activeStickerSubId)) {
        activeStickerSubId = 'all';
      }

      const cases = products.filter((item) => {
        if (item.categoryId !== 'case') {
          return false;
        }
        if (activeCaseSubId !== 'all' && item.subcategoryId !== activeCaseSubId) {
          return false;
        }
        return true;
      });

      const filteredStickers = products.filter((item) => {
        if (item.categoryId !== 'sticker') {
          return false;
        }
        if (activeStickerSubId !== 'all' && item.subcategoryId !== activeStickerSubId) {
          return false;
        }
        return true;
      });

      let selectedCaseId = shouldSeedSelection
        ? (this.data.selectedCaseId || (cases[0] && cases[0].id) || '')
        : this.data.selectedCaseId;
      let selectedStickerId = shouldSeedSelection
        ? (this.data.selectedStickerId || (filteredStickers[0] && filteredStickers[0].id) || '')
        : this.data.selectedStickerId;

      if (selectedCaseId && !cases.some((item) => item.id === selectedCaseId)) {
        selectedCaseId = shouldSeedSelection ? ((cases[0] && cases[0].id) || '') : '';
      }

      if (selectedStickerId && !filteredStickers.some((item) => item.id === selectedStickerId)) {
        selectedStickerId = shouldSeedSelection ? ((filteredStickers[0] && filteredStickers[0].id) || '') : '';
      }

      const caseProduct = cases.find((item) => item.id === selectedCaseId) || null;
      const stickerProduct = filteredStickers.find((item) => item.id === selectedStickerId) || null;
      const modelOptions = caseProduct && caseProduct.phoneModels.length
        ? caseProduct.phoneModels
        : store.DEFAULT_PHONE_MODELS;

      let selectedModel = this.data.selectedModel;
      if (!selectedModel) {
        selectedModel = modelOptions[0] || '';
      }

      const customModelInput = modelOptions.includes(selectedModel) ? '' : selectedModel;
      const displayedCases = this.sortWithSelectedFirst(cases, selectedCaseId);
      const displayedStickers = this.sortWithSelectedFirst(filteredStickers, selectedStickerId);
      const comboPriceText = this.buildComboPriceText(caseProduct, stickerProduct);

      this.setData({
        hasInitializedSelection: true,
        cases,
        displayedCases,
        caseSubcategories,
        stickerSubcategories,
        filteredStickers,
        displayedStickers,
        activeStickerSubId,
        activeCaseSubId,
        selectedCaseId,
        selectedStickerId,
        caseProduct,
        stickerProduct,
        modelOptions,
        selectedModel,
        customModelInput,
        customModelExpanded: !!customModelInput,
        comboPriceText
      });
    } catch (error) {
      console.error('diy loadData failed:', error);
      wx.showToast({
        title: error && error.message ? String(error.message).slice(0, 20) : '搭配数据加载失败',
        icon: 'none'
      });
    }
  },

  switchBrowseTab(event) {
    this.setData({
      browseTab: event.currentTarget.dataset.tab
    });
  },

  switchStickerSub(event) {
    this.setData({
      activeStickerSubId: event.currentTarget.dataset.id,
      selectedStickerId: ''
    });
    this.loadData();
  },

  switchCaseSub(event) {
    this.setData({
      activeCaseSubId: event.currentTarget.dataset.id,
      selectedCaseId: ''
    });
    this.loadData();
  },

  chooseCaseById(event) {
    this.setData({
      selectedCaseId: event.currentTarget.dataset.id,
      browseTab: 'sticker'
    });
    this.loadData();
    this.scrollToBrowserTop();
  },

  chooseStickerById(event) {
    this.setData({
      selectedStickerId: event.currentTarget.dataset.id
    });
    this.loadData();
  },

  openProductFromCard(event) {
    const product = event.detail.product;
    if (!product || !product.id) {
      return;
    }

    wx.navigateTo({
      url: '/pages/detail/index?id=' + product.id
    });
  },

  selectModel(event) {
    this.setData({
      selectedModel: event.currentTarget.dataset.model,
      customModelInput: '',
      customModelExpanded: false
    });
  },

  toggleCustomModel() {
    const nextExpanded = !this.data.customModelExpanded;
    this.setData({
      customModelExpanded: nextExpanded
    });

    if (!nextExpanded && !this.data.customModelInput.trim()) {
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

  sortWithSelectedFirst(list, selectedId) {
    if (!selectedId) {
      return list.slice();
    }

    return list.slice().sort((left, right) => {
      if (left.id === selectedId) {
        return -1;
      }
      if (right.id === selectedId) {
        return 1;
      }
      return 0;
    });
  },

  buildComboPriceText(caseProduct, stickerProduct) {
    if (!caseProduct || !stickerProduct) {
      return '待选择完整搭配';
    }

    const caseAmount = this.extractPrice(caseProduct.guidePrice);
    const stickerAmount = this.extractPrice(stickerProduct.guidePrice);

    if (caseAmount === null || stickerAmount === null) {
      return '微信沟通确认';
    }

    return '¥' + (caseAmount + stickerAmount) + ' 起';
  },

  extractPrice(priceText) {
    const match = String(priceText || '').match(/(\d+(?:\.\d+)?)/);
    if (!match) {
      return null;
    }
    return Number(match[1]);
  },

  clearCombo() {
    this.setData({
      selectedCaseId: '',
      selectedStickerId: '',
      note: '',
      browseTab: 'case',
      hasInitializedSelection: true,
      comboPriceText: '先选手机壳和贴纸，自动汇总组合参考价'
    });
    this.loadData();
  },

  scrollToBrowserTop() {
    wx.nextTick(() => {
      wx.pageScrollTo({
        selector: '#diy-browser',
        duration: 220
      });
    });
  },

  addComboToCart() {
    if (!this.data.caseProduct || !this.data.stickerProduct) {
      wx.showToast({
        title: '请先选完整搭配',
        icon: 'none'
      });
      return;
    }

    store.addCartItem({
      type: 'combo',
      caseProductId: this.data.caseProduct.id,
      stickerProductId: this.data.stickerProduct.id,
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

  goCart() {
    wx.switchTab({
      url: '/pages/cart/index'
    });
  }
});
