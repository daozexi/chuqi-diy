const store = require('./utils/store');
const cloud = require('./utils/cloud');
const cloudStore = require('./utils/cloud-store');
const imageManager = require('./utils/image-manager');

App({
  globalData: {
    brandName: '初七定制 diy',
    contactWechat: '',
    adminAuthorized: false
  },

  onLaunch() {
    store.ensureSeedData();
    imageManager.ensureSeedData();
    cloud.initCloud();
    this.bootstrapPromise = this.bootstrap();
  },

  async bootstrap() {
    try {
      await cloudStore.ensureCloudSeedData();
      await this.syncContact();
    } catch (error) {
      console.warn('cloud bootstrap failed', error);
      this.globalData.contactWechat = store.getContact();
    }
  },

  ensureReady() {
    return this.bootstrapPromise || Promise.resolve();
  },

  async syncContact() {
    try {
      this.globalData.contactWechat = await cloudStore.getContact();
    } catch (error) {
      this.globalData.contactWechat = store.getContact();
    }
  }
});
