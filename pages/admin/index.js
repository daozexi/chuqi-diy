const galleryStore = require('../../utils/gallery-store');

function emptyCategoryForm() {
  return {
    id: '',
    name: ''
  };
}

const UNCATEGORIZED_STICKER_OPTION = {
  id: '',
  name: '全部（不归类）'
};

function imageForView(image) {
  return {
    ...image,
    imageSrc: image.fileID || image.url || '',
    fallbackSrc: image.url || ''
  };
}

Page({
  data: {
    authLoading: true,
    isAdminAuthorized: false,
    authMessage: '',
    currentOpenid: '',
    activeTab: 'case',
    categories: [],
    stickerCategoryOptions: [UNCATEGORIZED_STICKER_OPTION],
    caseImages: [],
    stickerImages: [],
    categoryForm: emptyCategoryForm(),
    selectedStickerCategoryId: '',
    selectedStickerCategoryName: '',
    isUploading: false
  },

  onShow() {
    this.syncTabBar();
    this.preparePage();
  },

  syncTabBar() {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar && typeof tabBar.setSelected === 'function') {
      tabBar.setSelected('pages/admin/index');
    }
  },

  async preparePage() {
    await this.verifyAdminAccess();
    if (this.data.isAdminAuthorized) {
      await this.loadAdminData();
    }
  },

  async verifyAdminAccess() {
    this.setData({
      authLoading: true
    });

    try {
      const result = await galleryStore.verifyAdmin();
      const isAdmin = !!result.isAdmin;
      this.setData({
        authLoading: false,
        isAdminAuthorized: isAdmin,
        authMessage: result.message || '',
        currentOpenid: result.openid || ''
      });
      if (getApp && getApp()) {
        getApp().globalData.adminAuthorized = isAdmin;
        getApp().globalData.adminCheckedAt = Date.now();
      }
    } catch (error) {
      console.error('verifyAdminAccess failed:', error);
      this.setData({
        authLoading: false,
        isAdminAuthorized: false,
        authMessage: '管理员校验失败，请稍后重试',
        currentOpenid: ''
      });
      if (getApp && getApp()) {
        getApp().globalData.adminAuthorized = false;
        getApp().globalData.adminCheckedAt = Date.now();
      }
    }
  },

  async loadAdminData() {
    try {
      const data = await galleryStore.getAdminData();
      const images = data.images || [];
      const categories = data.categories || [];
      let selectedStickerCategoryId = this.data.selectedStickerCategoryId || '';
      if (selectedStickerCategoryId && !categories.some((item) => item.id === selectedStickerCategoryId)) {
        selectedStickerCategoryId = '';
      }
      const categoryMap = {};
      categories.forEach((item) => {
        categoryMap[item.id] = item.name;
      });
      this.setData({
        categories,
        stickerCategoryOptions: [UNCATEGORIZED_STICKER_OPTION].concat(categories),
        caseImages: images
          .filter((item) => item.type === galleryStore.IMAGE_TYPES.CASE)
          .map(imageForView),
        stickerImages: images
          .filter((item) => item.type === galleryStore.IMAGE_TYPES.STICKER)
          .map((item) => ({
            ...imageForView(item),
            categoryName: categoryMap[item.categoryId] || '仅全部'
          })),
        selectedStickerCategoryId,
        selectedStickerCategoryName: categoryMap[selectedStickerCategoryId] || UNCATEGORIZED_STICKER_OPTION.name
      });
    } catch (error) {
      console.error('loadAdminData failed:', error);
      wx.showToast({
        title: error.message || '后台数据加载失败',
        icon: 'none'
      });
    }
  },

  switchTab(event) {
    this.setData({
      activeTab: event.currentTarget.dataset.tab
    });
  },

  copyCurrentOpenid() {
    if (!this.data.currentOpenid) {
      wx.showToast({
        title: '暂未获取到 openid',
        icon: 'none'
      });
      return;
    }
    wx.setClipboardData({
      data: this.data.currentOpenid,
      success: () => {
        wx.showToast({
          title: 'openid 已复制',
          icon: 'none'
        });
      }
    });
  },

  inputCategoryName(event) {
    this.setData({
      'categoryForm.name': event.detail.value
    });
  },

  editCategory(event) {
    const category = this.data.categories.find((item) => item.id === event.currentTarget.dataset.id);
    if (!category) {
      return;
    }
    this.setData({
      categoryForm: {
        id: category.id,
        name: category.name
      }
    });
    wx.pageScrollTo({
      scrollTop: 0,
      duration: 180
    });
  },

  resetCategoryForm() {
    this.setData({
      categoryForm: emptyCategoryForm()
    });
  },

  async saveCategory() {
    const name = this.data.categoryForm.name.trim();
    if (!name) {
      wx.showToast({
        title: '请填写分类名称',
        icon: 'none'
      });
      return;
    }

    try {
      await galleryStore.saveStickerCategory({
        ...this.data.categoryForm,
        name,
        sort: this.data.categoryForm.id ? 0 : Date.now()
      });
      this.resetCategoryForm();
      await this.loadAdminData();
      wx.showToast({
        title: '分类已保存',
        icon: 'none'
      });
    } catch (error) {
      wx.showToast({
        title: error.message || '分类保存失败',
        icon: 'none'
      });
    }
  },

  async deleteCategory(event) {
    const categoryId = event.currentTarget.dataset.id;
    const confirmed = await this.confirmAction('删除分类', '删除后图片仍会保留在“全部”。');
    if (!confirmed) {
      return;
    }

    try {
      await galleryStore.deleteStickerCategory(categoryId);
      await this.loadAdminData();
      wx.showToast({
        title: '分类已删除',
        icon: 'none'
      });
    } catch (error) {
      wx.showToast({
        title: error.message || '分类删除失败',
        icon: 'none'
      });
    }
  },

  pickStickerCategory(event) {
    const category = this.data.stickerCategoryOptions[Number(event.detail.value)];
    this.setData({
      selectedStickerCategoryId: category ? category.id : '',
      selectedStickerCategoryName: category ? category.name : UNCATEGORIZED_STICKER_OPTION.name
    });
  },

  async uploadCaseImages() {
    await this.uploadImages(galleryStore.IMAGE_TYPES.CASE);
  },

  async uploadStickerImages() {
    await this.uploadImages(galleryStore.IMAGE_TYPES.STICKER);
  },

  async uploadImages(type) {
    if (this.data.isUploading) {
      return;
    }
    this.setData({
      isUploading: true
    });

    try {
      const uploaded = await galleryStore.uploadImages({
        type,
        categoryId: this.data.selectedStickerCategoryId,
        count: 9
      });
      if (!uploaded.length) {
        return;
      }
      await this.loadAdminData();
      wx.showToast({
        title: '图片已上传',
        icon: 'none'
      });
    } catch (error) {
      console.error('uploadImages failed:', error);
      wx.showToast({
        title: error.message || '图片上传失败',
        icon: 'none'
      });
    } finally {
      this.setData({
        isUploading: false
      });
    }
  },

  async deleteImage(event) {
    const confirmed = await this.confirmAction('删除图片', '删除后会同时移除云存储文件。');
    if (!confirmed) {
      return;
    }

    try {
      await galleryStore.deleteImage(event.currentTarget.dataset.id);
      await this.loadAdminData();
      wx.showToast({
        title: '图片已删除',
        icon: 'none'
      });
    } catch (error) {
      wx.showToast({
        title: error.message || '图片删除失败',
        icon: 'none'
      });
    }
  },

  previewImage(event) {
    const url = event.currentTarget.dataset.url;
    const list = (this.data.activeTab === 'case' ? this.data.caseImages : this.data.stickerImages)
      .map((item) => item.imageSrc || item.url || item.fileID)
      .filter(Boolean);
    wx.previewImage({
      current: url,
      urls: list
    });
  },

  handleImageError(event) {
    const imageId = event.currentTarget.dataset.id;
    if (!imageId) {
      return;
    }

    const listKey = this.data.activeTab === 'case' ? 'caseImages' : 'stickerImages';
    const list = this.data[listKey].slice();
    const index = list.findIndex((item) => item.id === imageId);
    const target = list[index];
    if (!target || !target.fallbackSrc || target.imageSrc === target.fallbackSrc) {
      return;
    }

    list[index] = {
      ...target,
      imageSrc: target.fallbackSrc
    };
    this.setData({
      [listKey]: list
    });
  },

  confirmAction(title, content) {
    return new Promise((resolve) => {
      wx.showModal({
        title,
        content,
        confirmText: '删除',
        confirmColor: '#cc6a9f',
        success: (res) => resolve(!!res.confirm),
        fail: () => resolve(false)
      });
    });
  }
});
