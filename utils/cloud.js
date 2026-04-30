let initializedEnv = null;

function supportsCloud() {
  return !!(wx.cloud && typeof wx.cloud.init === 'function');
}

function resolveEnv() {
  const settings = wx.getStorageSync('chuqi.imageSettings') || {};
  return settings.cloudEnvId || wx.cloud.DYNAMIC_CURRENT_ENV;
}

function initCloud() {
  if (!supportsCloud()) {
    return false;
  }

  const env = resolveEnv();
  const envKey = typeof env === 'string' ? env : '__dynamic__';

  if (initializedEnv === envKey) {
    return true;
  }

  wx.cloud.init({
    env,
    traceUser: true
  });
  initializedEnv = envKey;
  return true;
}

function getDB() {
  if (!initCloud() || !wx.cloud.database) {
    return null;
  }
  return wx.cloud.database();
}

function callFunction(options) {
  if (!initCloud() || !wx.cloud.callFunction) {
    return Promise.reject(new Error('云函数不可用'));
  }

  return new Promise((resolve, reject) => {
    wx.cloud.callFunction({
      ...options,
      success: resolve,
      fail: reject
    });
  });
}

module.exports = {
  supportsCloud,
  initCloud,
  getDB,
  callFunction
};
