const galleryStore = require('../../utils/gallery-store');

function emptyCategoryForm() {
  return {
    id: '',
    name: ''
  };
}

function makeLocalId(prefix) {
  return prefix + '-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
}

const UNCATEGORIZED_STICKER_OPTION = {
  id: '',
  name: '全部（不归类）'
};

function imageForView(image) {
  const categoryIds = Array.isArray(image.categoryIds)
    ? image.categoryIds
    : (image.categoryId ? [image.categoryId] : []);
  return {
    ...image,
    categoryIds,
    categoryId: image.categoryId || categoryIds[0] || '',
    imageSrc: image.fileID || image.url || image.displayUrl || '',
    fallbackSrc: image.url || image.displayUrl || ''
  };
}

function caseForView(item) {
  const categoryIds = Array.isArray(item.categoryIds)
    ? item.categoryIds
    : (item.categoryId ? [item.categoryId] : []);
  const images = (item.images || []).map(imageForView);
  const cover = images.find((image) => image.id === item.coverImageId) || images[0] || {};
  return {
    ...item,
    categoryIds,
    categoryId: item.categoryId || categoryIds[0] || '',
    images,
    imageCount: images.length,
    imageSrc: cover.fileID || item.coverFileID || item.coverUrl || item.displayUrl || '',
    fallbackSrc: item.coverUrl || item.displayUrl || ''
  };
}

Page({
  data: {
    authLoading: true,
    isAdminAuthorized: false,
    authMessage: '',
    currentOpenid: '',
    activeTab: 'case',
    caseCategories: [],
    caseUploadCategoryOptions: [],
    categories: [],
    uploadCategoryOptions: [],
    stickerCategoryOptions: [UNCATEGORIZED_STICKER_OPTION],
    caseItems: [],
    stickerImages: [],
    caseCategoryForm: emptyCategoryForm(),
    categoryForm: emptyCategoryForm(),
    selectedCaseCategoryIds: [],
    selectedCaseCategoryName: UNCATEGORIZED_STICKER_OPTION.name,
    selectedStickerCategoryIds: [],
    selectedStickerCategoryName: UNCATEGORIZED_STICKER_OPTION.name,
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
      galleryStore.syncCacheFromAdminData(data);
      const images = data.images || [];
      const caseCategories = data.caseCategories || [];
      const categories = data.categories || [];
      const caseCategoryMap = {};
      caseCategories.forEach((item) => {
        caseCategoryMap[item.id] = item.name;
      });
      const categoryMap = {};
      categories.forEach((item) => {
        categoryMap[item.id] = item.name;
      });
      const selectedCaseCategoryIds = (this.data.selectedCaseCategoryIds || [])
        .filter((categoryId) => caseCategories.some((item) => item.id === categoryId));
      const selectedCaseCategoryName = selectedCaseCategoryIds.length
        ? selectedCaseCategoryIds.map((categoryId) => caseCategoryMap[categoryId]).filter(Boolean).join('、')
        : UNCATEGORIZED_STICKER_OPTION.name;
      const selectedStickerCategoryIds = (this.data.selectedStickerCategoryIds || [])
        .filter((categoryId) => categories.some((item) => item.id === categoryId));
      const selectedStickerCategoryName = selectedStickerCategoryIds.length
        ? selectedStickerCategoryIds.map((categoryId) => categoryMap[categoryId]).filter(Boolean).join('、')
        : UNCATEGORIZED_STICKER_OPTION.name;
      this.setData({
        caseCategories,
        caseUploadCategoryOptions: caseCategories.map((category) => ({
          ...category,
          selected: selectedCaseCategoryIds.includes(category.id)
        })),
        categories,
        uploadCategoryOptions: categories.map((category) => ({
          ...category,
          selected: selectedStickerCategoryIds.includes(category.id)
        })),
        stickerCategoryOptions: [UNCATEGORIZED_STICKER_OPTION].concat(categories),
        caseItems: (data.cases || []).map((item) => {
          const caseItem = caseForView(item);
          const categoryNames = caseItem.categoryIds.map((categoryId) => caseCategoryMap[categoryId]).filter(Boolean);
          return {
            ...caseItem,
            categoryName: categoryNames.length ? categoryNames.join('、') : '仅全部',
            categoryOptions: caseCategories.map((category) => ({
              ...category,
              selected: caseItem.categoryIds.includes(category.id)
            }))
          };
        }),
        stickerImages: images
          .filter((item) => item.type === galleryStore.IMAGE_TYPES.STICKER)
          .map((item) => {
            const image = imageForView(item);
            const categoryNames = image.categoryIds.map((categoryId) => categoryMap[categoryId]).filter(Boolean);
            return {
              ...image,
              categoryName: categoryNames.length ? categoryNames.join('、') : '仅全部',
              categoryOptions: categories.map((category) => ({
                ...category,
                selected: image.categoryIds.includes(category.id)
              }))
            };
          }),
        selectedCaseCategoryIds,
        selectedCaseCategoryName,
        selectedStickerCategoryIds,
        selectedStickerCategoryName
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

  inputCaseCategoryName(event) {
    this.setData({
      'caseCategoryForm.name': event.detail.value
    });
  },

  editCaseCategory(event) {
    const category = this.data.caseCategories.find((item) => item.id === event.currentTarget.dataset.id);
    if (!category) {
      return;
    }
    this.setData({
      caseCategoryForm: {
        id: category.id,
        name: category.name
      }
    });
    wx.pageScrollTo({
      scrollTop: 0,
      duration: 180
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

  resetCaseCategoryForm() {
    this.setData({
      caseCategoryForm: emptyCategoryForm()
    });
  },

  async saveCaseCategory() {
    const name = this.data.caseCategoryForm.name.trim();
    const categoryId = this.data.caseCategoryForm.id;
    if (!name) {
      wx.showToast({
        title: '请填写分类名称',
        icon: 'none'
      });
      return;
    }

    try {
      await galleryStore.saveCaseCategory({
        id: categoryId || makeLocalId('case-cat'),
        name,
        sort: categoryId ? 0 : Date.now(),
        mode: categoryId ? 'update' : 'create'
      });
      this.resetCaseCategoryForm();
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

  async saveCategory() {
    const name = this.data.categoryForm.name.trim();
    const categoryId = this.data.categoryForm.id;
    if (!name) {
      wx.showToast({
        title: '请填写分类名称',
        icon: 'none'
      });
      return;
    }

    try {
      await galleryStore.saveStickerCategory({
        id: categoryId || makeLocalId('cat'),
        name,
        sort: categoryId ? 0 : Date.now(),
        mode: categoryId ? 'update' : 'create'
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

  async deleteCaseCategory(event) {
    const categoryId = event.currentTarget.dataset.id;
    const confirmed = await this.confirmAction('删除分类', '删除后手机壳仍会保留在“全部”。');
    if (!confirmed) {
      return;
    }

    try {
      await galleryStore.deleteCaseCategory(categoryId);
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

  toggleUploadCaseCategory(event) {
    const categoryId = event.currentTarget.dataset.id;
    let selectedCaseCategoryIds = this.data.selectedCaseCategoryIds.slice();
    if (!categoryId) {
      selectedCaseCategoryIds = [];
    } else if (selectedCaseCategoryIds.includes(categoryId)) {
      selectedCaseCategoryIds = selectedCaseCategoryIds.filter((item) => item !== categoryId);
    } else {
      selectedCaseCategoryIds.push(categoryId);
    }
    const categoryMap = {};
    this.data.caseCategories.forEach((item) => {
      categoryMap[item.id] = item.name;
    });
    this.setData({
      selectedCaseCategoryIds,
      caseUploadCategoryOptions: this.data.caseCategories.map((category) => ({
        ...category,
        selected: selectedCaseCategoryIds.includes(category.id)
      })),
      selectedCaseCategoryName: selectedCaseCategoryIds.length
        ? selectedCaseCategoryIds.map((item) => categoryMap[item]).filter(Boolean).join('、')
        : UNCATEGORIZED_STICKER_OPTION.name
    });
  },

  toggleUploadStickerCategory(event) {
    const categoryId = event.currentTarget.dataset.id;
    let selectedStickerCategoryIds = this.data.selectedStickerCategoryIds.slice();
    if (!categoryId) {
      selectedStickerCategoryIds = [];
    } else if (selectedStickerCategoryIds.includes(categoryId)) {
      selectedStickerCategoryIds = selectedStickerCategoryIds.filter((item) => item !== categoryId);
    } else {
      selectedStickerCategoryIds.push(categoryId);
    }
    const categoryMap = {};
    this.data.categories.forEach((item) => {
      categoryMap[item.id] = item.name;
    });
    this.setData({
      selectedStickerCategoryIds,
      uploadCategoryOptions: this.data.categories.map((category) => ({
        ...category,
        selected: selectedStickerCategoryIds.includes(category.id)
      })),
      selectedStickerCategoryName: selectedStickerCategoryIds.length
        ? selectedStickerCategoryIds.map((item) => categoryMap[item]).filter(Boolean).join('、')
        : UNCATEGORIZED_STICKER_OPTION.name
    });
  },

  async uploadCaseImages() {
    if (this.data.isUploading) {
      return;
    }
    this.setData({
      isUploading: true
    });

    try {
      const uploaded = await galleryStore.uploadCaseItem({
        categoryIds: this.data.selectedCaseCategoryIds,
        count: 9
      });
      if (!uploaded.length) {
        return;
      }
      await this.loadAdminData();
      wx.showToast({
        title: '手机壳已上传',
        icon: 'none'
      });
    } catch (error) {
      console.error('uploadCaseImages failed:', error);
      wx.showToast({
        title: error.message || '上传失败',
        icon: 'none'
      });
    } finally {
      this.setData({
        isUploading: false
      });
    }
  },

  async appendCaseImages(event) {
    const caseId = event.currentTarget.dataset.id;
    if (this.data.isUploading || !caseId) {
      return;
    }
    this.setData({
      isUploading: true
    });

    try {
      const uploaded = await galleryStore.appendCaseImages(caseId, {
        count: 9
      });
      if (!uploaded.length) {
        return;
      }
      await this.loadAdminData();
      wx.showToast({
        title: '详情图已添加',
        icon: 'none'
      });
    } catch (error) {
      wx.showToast({
        title: error.message || '添加失败',
        icon: 'none'
      });
    } finally {
      this.setData({
        isUploading: false
      });
    }
  },

  previewCaseImages(event) {
    const caseId = event.currentTarget.dataset.id;
    const item = this.data.caseItems.find((caseItem) => caseItem.id === caseId);
    const urls = item ? item.images.map((image) => image.imageSrc || image.url || image.fileID).filter(Boolean) : [];
    if (!urls.length) {
      return;
    }
    wx.previewImage({
      current: urls[0],
      urls
    });
  },

  async setCaseCoverFromThumb(event) {
    const caseId = event.currentTarget.dataset.caseId;
    const imageId = event.currentTarget.dataset.imageId;
    const item = this.data.caseItems.find((caseItem) => caseItem.id === caseId);
    if (!item || !imageId || imageId === item.coverImageId) {
      return;
    }

    try {
      await galleryStore.setCaseCover(item.id, imageId);
      await this.loadAdminData();
      wx.showToast({
        title: '封面已更新',
        icon: 'none'
      });
    } catch (error) {
      wx.showToast({
        title: error.message || '封面更新失败',
        icon: 'none'
      });
    }
  },

  async deleteCaseItem(event) {
    const caseId = event.currentTarget.dataset.id;
    const confirmed = await this.confirmAction('删除手机壳', '会删除这组手机壳的封面和详情图。');
    if (!confirmed) {
      return;
    }

    try {
      await galleryStore.deleteCaseItem(caseId);
      await this.loadAdminData();
      wx.showToast({
        title: '手机壳已删除',
        icon: 'none'
      });
    } catch (error) {
      wx.showToast({
        title: error.message || '删除失败',
        icon: 'none'
      });
    }
  },

  async deleteCaseImage(event) {
    const { caseId, imageId } = event.currentTarget.dataset;
    const confirmed = await this.confirmAction('删除详情图', '只删除这张图片；如果它是封面，会自动改用剩余第一张图。');
    if (!confirmed) {
      return;
    }

    try {
      await galleryStore.deleteCaseImage(caseId, imageId);
      await this.loadAdminData();
      wx.showToast({
        title: '详情图已删除',
        icon: 'none'
      });
    } catch (error) {
      wx.showToast({
        title: error.message || '删除失败',
        icon: 'none'
      });
    }
  },

  async toggleCaseItemCategory(event) {
    const { caseId, categoryId } = event.currentTarget.dataset;
    const item = this.data.caseItems.find((caseItem) => caseItem.id === caseId);
    if (!item || !categoryId) {
      return;
    }
    const categoryIds = item.categoryIds.includes(categoryId)
      ? item.categoryIds.filter((id) => id !== categoryId)
      : item.categoryIds.concat(categoryId);

    try {
      await galleryStore.updateCaseCategories(caseId, categoryIds);
      await this.loadAdminData();
      wx.showToast({
        title: '分类已更新',
        icon: 'none'
      });
    } catch (error) {
      wx.showToast({
        title: error.message || '分类更新失败',
        icon: 'none'
      });
    }
  },

  async uploadStickerImages() {
    await this.uploadStickerImagesWithState();
  },

  async uploadStickerImagesWithState() {
    if (this.data.isUploading) {
      return;
    }
    this.setData({
      isUploading: true
    });

    try {
      const uploaded = await galleryStore.uploadStickerImages({
        categoryIds: this.data.selectedStickerCategoryIds,
        count: 9
      });
      if (!uploaded.length) {
        return;
      }
      await this.loadAdminData();
      wx.showToast({
        title: '贴纸已上传',
        icon: 'none'
      });
    } catch (error) {
      console.error('uploadStickerImages failed:', error);
      wx.showToast({
        title: error.message || '上传失败',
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

  async toggleStickerImageCategory(event) {
    const { imageId, categoryId } = event.currentTarget.dataset;
    const image = this.data.stickerImages.find((item) => item.id === imageId);
    if (!image || !categoryId) {
      return;
    }
    const categoryIds = image.categoryIds.includes(categoryId)
      ? image.categoryIds.filter((item) => item !== categoryId)
      : image.categoryIds.concat(categoryId);

    try {
      await galleryStore.updateStickerCategories(imageId, categoryIds);
      await this.loadAdminData();
      wx.showToast({
        title: '分类已更新',
        icon: 'none'
      });
    } catch (error) {
      wx.showToast({
        title: error.message || '分类更新失败',
        icon: 'none'
      });
    }
  },

  previewStickerImage(event) {
    const url = event.currentTarget.dataset.url;
    const list = this.data.stickerImages
      .map((item) => item.imageSrc || item.url || item.fileID)
      .filter(Boolean);
    wx.previewImage({
      current: url,
      urls: list
    });
  },

  handleCaseImageError(event) {
    const caseId = event.currentTarget.dataset.id;
    const list = this.data.caseItems.slice();
    const index = list.findIndex((item) => item.id === caseId);
    const target = list[index];
    if (!target || !target.fallbackSrc || target.imageSrc === target.fallbackSrc) {
      return;
    }

    list[index] = {
      ...target,
      imageSrc: target.fallbackSrc
    };
    this.setData({
      caseItems: list
    });
  },

  handleStickerImageError(event) {
    const imageId = event.currentTarget.dataset.id;
    const list = this.data.stickerImages.slice();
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
      stickerImages: list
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
