const galleryStore = require('../../utils/gallery-store');
const PAGE_SIZE = 24;

function imageForView(image) {
  const categoryIds = Array.isArray(image.categoryIds)
    ? image.categoryIds
    : (image.categoryId ? [image.categoryId] : []);
  return {
    ...image,
    categoryIds,
    categoryId: image.categoryId || categoryIds[0] || '',
    imageSrc: image.fileID || image.url || '',
    fallbackSrc: image.url || ''
  };
}

Page({
  allImages: [],
  filteredAllImages: [],
  hasFullDataset: false,
  isPreviewingImage: false,
  pendingPreviewData: null,
  lastScrollTop: 0,

  data: {
    categories: [galleryStore.ALL_CATEGORY],
    filteredImages: [],
    totalCount: 0,
    hasMore: false,
    isLoadingMore: false,
    activeCategoryId: galleryStore.ALL_CATEGORY.id,
    isLoading: true,
    loadError: ''
  },

  onLoad() {
    this.loadData({
      preferCache: true
    });
  },

  onShow() {
    this.syncTabBar();
    if (this.isPreviewingImage) {
      this.isPreviewingImage = false;
      this.restoreScrollPosition();
    }
  },

  onPageScroll(event) {
    if (!this.isPreviewingImage) {
      this.lastScrollTop = event.scrollTop || 0;
    }
  },

  async onPullDownRefresh() {
    await this.loadData({
      preferCache: false
    });
    wx.stopPullDownRefresh();
  },

  onShareAppMessage() {
    return {
      title: 'RR-diy 贴纸展示',
      path: '/pages/list/index'
    };
  },

  onReachBottom() {
    this.appendNextImages();
  },

  syncTabBar() {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar && typeof tabBar.setSelected === 'function') {
      tabBar.setSelected('pages/list/index');
    }
  },

  applyStickerData(data) {
    if (this.isPreviewingImage) {
      this.pendingPreviewData = {
        type: 'full',
        data
      };
      return;
    }

    const categories = [galleryStore.ALL_CATEGORY].concat(data.categories || []);
    const images = (data.images || [])
      .filter((item) => item.type === galleryStore.IMAGE_TYPES.STICKER)
      .map(imageForView);
    const activeCategoryId = categories.some((item) => item.id === this.data.activeCategoryId)
      ? this.data.activeCategoryId
      : galleryStore.ALL_CATEGORY.id;

    this.allImages = images;
    this.hasFullDataset = true;
    this.setData({
      categories,
      activeCategoryId,
      hasMore: false,
      isLoadingMore: false,
      isLoading: false,
      loadError: ''
    });
    this.applyFilter();
  },

  applyStickerPageData(data, options) {
    if (this.isPreviewingImage) {
      this.pendingPreviewData = {
        type: 'page',
        data,
        options
      };
      return;
    }

    const append = !!(options && options.append);
    const categories = [galleryStore.ALL_CATEGORY].concat(data.categories || []);
    const images = (data.images || [])
      .filter((item) => item.type === galleryStore.IMAGE_TYPES.STICKER)
      .map(imageForView);
    const activeCategoryId = categories.some((item) => item.id === this.data.activeCategoryId)
      ? this.data.activeCategoryId
      : galleryStore.ALL_CATEGORY.id;
    const nextImages = append ? this.allImages.concat(images) : images;

    this.allImages = nextImages;
    this.filteredAllImages = nextImages;
    this.hasFullDataset = false;
    this.setData({
      categories,
      activeCategoryId,
      filteredImages: nextImages,
      totalCount: Number(data.total) || nextImages.length,
      hasMore: !!data.hasMore,
      isLoading: false,
      isLoadingMore: false,
      loadError: ''
    });
  },

  async loadData(options) {
    const preferCache = !options || options.preferCache !== false;
    const cached = preferCache ? galleryStore.getCachedStickers() : null;
    const hasCache = !!(cached && cached.data);
    if (hasCache) {
      this.applyStickerData(cached.data);
      return;
    } else {
      this.setData({
        isLoading: true,
        loadError: ''
      });
    }

    try {
      const data = await galleryStore.listStickersPage({
        categoryId: this.data.activeCategoryId,
        offset: 0,
        pageSize: PAGE_SIZE
      });
      this.applyStickerPageData(data);
    } catch (error) {
      console.error('load sticker gallery failed:', error);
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

  switchCategory(event) {
    this.setData({
      activeCategoryId: event.currentTarget.dataset.id
    });
    if (!this.hasFullDataset) {
      this.loadStickerPage({
        append: false
      });
      return;
    }
    this.applyFilter({
      reset: true
    });
  },

  applyFilter(options) {
    const activeCategoryId = this.data.activeCategoryId;
    const filteredImages = activeCategoryId === galleryStore.ALL_CATEGORY.id
      ? this.allImages
      : this.allImages.filter((item) => (item.categoryIds || []).includes(activeCategoryId));
    const renderCount = options && options.reset
      ? PAGE_SIZE
      : Math.max(this.data.filteredImages.length || 0, PAGE_SIZE);

    this.filteredAllImages = filteredImages;
    this.setData({
      filteredImages: filteredImages.slice(0, renderCount),
      totalCount: filteredImages.length
    });
  },

  appendNextImages() {
    if (!this.hasFullDataset) {
      this.loadStickerPage({
        append: true
      });
      return;
    }
    if (!this.filteredAllImages.length || this.data.filteredImages.length >= this.filteredAllImages.length) {
      return;
    }
    const nextImages = this.filteredAllImages.slice(
      this.data.filteredImages.length,
      this.data.filteredImages.length + PAGE_SIZE
    );
    this.setData({
      filteredImages: this.data.filteredImages.concat(nextImages)
    });
  },

  async loadStickerPage(options) {
    const append = !!(options && options.append);
    if (append && (!this.data.hasMore || this.data.isLoadingMore)) {
      return;
    }
    this.setData(append ? {
      isLoadingMore: true
    } : {
      isLoading: true,
      loadError: '',
      hasMore: false
    });

    try {
      const data = await galleryStore.listStickersPage({
        categoryId: this.data.activeCategoryId,
        offset: append ? this.allImages.length : 0,
        pageSize: PAGE_SIZE
      });
      this.applyStickerPageData(data, {
        append
      });
    } catch (error) {
      console.error('load sticker page failed:', error);
      this.setData(append ? {
        isLoadingMore: false
      } : {
        isLoading: false,
        loadError: '图片加载失败，下拉重试'
      });
    }
  },

  restoreScrollPosition() {
    const scrollTop = this.lastScrollTop || 0;
    wx.nextTick(() => {
      wx.pageScrollTo({
        scrollTop,
        duration: 0,
        complete: () => {
          this.applyPendingPreviewData();
          wx.nextTick(() => {
            wx.pageScrollTo({
              scrollTop,
              duration: 0
            });
          });
        }
      });
    });
  },

  applyPendingPreviewData() {
    const pending = this.pendingPreviewData;
    if (!pending) {
      return;
    }
    this.pendingPreviewData = null;
    if (pending.type === 'full') {
      this.applyStickerData(pending.data);
      return;
    }
    this.applyStickerPageData(pending.data, pending.options);
  },

  previewImage(event) {
    const current = event.currentTarget.dataset.url;
    this.isPreviewingImage = true;
    wx.previewImage({
      current,
      urls: this.filteredAllImages.map((item) => item.imageSrc || item.url || item.fileID).filter(Boolean)
    });
  },

  handleImageError(event) {
    const imageId = event.currentTarget.dataset.id;
    const images = this.allImages.slice();
    const index = images.findIndex((item) => item.id === imageId);
    const target = images[index];
    if (!target || !target.fallbackSrc || target.imageSrc === target.fallbackSrc) {
      return;
    }

    images[index] = {
      ...target,
      imageSrc: target.fallbackSrc
    };
    this.allImages = images;
    this.applyFilter();
  }
});
