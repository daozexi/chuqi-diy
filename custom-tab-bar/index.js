const galleryStore = require('../utils/gallery-store');

const BASE_TABS = [
  {
    pagePath: 'pages/home/index',
    text: '手机壳',
    iconPath: '/assets/tabbar/home.png',
    selectedIconPath: '/assets/tabbar/home-active.png'
  },
  {
    pagePath: 'pages/list/index',
    text: '贴纸',
    iconPath: '/assets/tabbar/diy.png',
    selectedIconPath: '/assets/tabbar/diy-active.png'
  }
];

const ADMIN_TAB = {
  pagePath: 'pages/admin/index',
  text: '管理',
  iconPath: '/assets/tabbar/profile.png',
  selectedIconPath: '/assets/tabbar/profile-active.png'
};

Component({
  data: {
    selectedPath: 'pages/home/index',
    list: []
  },

  lifetimes: {
    attached() {
      this.setData({
        list: this.buildList(false, this.data.selectedPath)
      });
      this.refresh();
    }
  },

  pageLifetimes: {
    show() {
      this.refresh();
    }
  },

  methods: {
    refresh() {
      this.updateSelected();
      this.refreshAdminStatus();
    },

    buildList(isAdmin, selectedPath) {
      const tabs = isAdmin ? BASE_TABS.concat(ADMIN_TAB) : BASE_TABS;
      return tabs.map((item) => {
        const active = item.pagePath === selectedPath;
        return {
          ...item,
          active,
          currentIconPath: active ? item.selectedIconPath : item.iconPath
        };
      });
    },

    updateSelected(pagePath) {
      const pages = getCurrentPages();
      const current = pagePath || (pages.length ? pages[pages.length - 1].route : this.data.selectedPath);
      const app = getApp();
      this.setData({
        selectedPath: current,
        list: this.buildList(!!app.globalData.adminAuthorized, current)
      });
    },

    setSelected(pagePath) {
      this.updateSelected(pagePath);
    },

    async refreshAdminStatus() {
      if (this.adminChecking) {
        return;
      }

      const app = getApp();
      const now = Date.now();
      if (app.globalData.adminCheckedAt && now - app.globalData.adminCheckedAt < 15000) {
        this.applyAdminStatus(!!app.globalData.adminAuthorized);
        return;
      }

      this.adminChecking = true;
      try {
        const result = await galleryStore.verifyAdmin();
        app.globalData.adminAuthorized = !!result.isAdmin;
        app.globalData.adminCheckedAt = Date.now();
        this.applyAdminStatus(!!result.isAdmin);
      } catch (error) {
        app.globalData.adminAuthorized = false;
        app.globalData.adminCheckedAt = Date.now();
        this.applyAdminStatus(false);
      } finally {
        this.adminChecking = false;
      }
    },

    applyAdminStatus(isAdmin) {
      this.setData({
        list: this.buildList(isAdmin, this.data.selectedPath)
      });
    },

    switchTab(event) {
      const pagePath = event.currentTarget.dataset.path;
      if (!pagePath) {
        return;
      }
      wx.switchTab({
        url: '/' + pagePath
      });
    }
  }
});
