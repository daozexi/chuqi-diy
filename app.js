const cloud = require('./utils/cloud');

App({
  globalData: {
    brandName: 'RR-diy',
    adminAuthorized: false,
    adminCheckedAt: 0
  },

  onLaunch() {
    cloud.initCloud();
  }
});
