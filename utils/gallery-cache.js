const CACHE_PREFIX = 'rr_diy_gallery_cache_';
const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

const KEYS = {
  CASES: 'cases',
  STICKERS: 'stickers',
  CASE_DETAIL_PREFIX: 'case_detail_'
};

function storageKey(key) {
  return CACHE_PREFIX + key;
}

function safeGet(key) {
  try {
    const cache = wx.getStorageSync(storageKey(key));
    if (!cache || !cache.data) {
      return null;
    }
    return {
      data: cache.data,
      expired: Date.now() - Number(cache.updatedAt || 0) > CACHE_MAX_AGE
    };
  } catch (error) {
    return null;
  }
}

function safeSet(key, data) {
  try {
    wx.setStorageSync(storageKey(key), {
      data,
      updatedAt: Date.now()
    });
  } catch (error) {
    // Local storage is only an acceleration layer. Ignore quota or IO failures.
  }
}

function safeRemove(key) {
  try {
    wx.removeStorageSync(storageKey(key));
  } catch (error) {
    // Ignore cache cleanup failures.
  }
}

function getCases() {
  return safeGet(KEYS.CASES);
}

function setCases(data) {
  safeSet(KEYS.CASES, data);
}

function getStickers() {
  return safeGet(KEYS.STICKERS);
}

function setStickers(data) {
  safeSet(KEYS.STICKERS, data);
}

function caseDetailKey(caseId) {
  return KEYS.CASE_DETAIL_PREFIX + caseId;
}

function getCaseDetail(caseId) {
  return safeGet(caseDetailKey(caseId));
}

function setCaseDetail(caseId, data) {
  if (caseId) {
    safeSet(caseDetailKey(caseId), data);
  }
}

function clearCases() {
  safeRemove(KEYS.CASES);
}

function clearStickers() {
  safeRemove(KEYS.STICKERS);
}

function clearCaseDetail(caseId) {
  if (caseId) {
    safeRemove(caseDetailKey(caseId));
  }
}

function clearAll() {
  clearCases();
  clearStickers();
  try {
    const info = wx.getStorageInfoSync();
    (info.keys || [])
      .filter((key) => key.indexOf(storageKey(KEYS.CASE_DETAIL_PREFIX)) === 0)
      .forEach((key) => wx.removeStorageSync(key));
  } catch (error) {
    // Ignore cache cleanup failures.
  }
}

module.exports = {
  getCases,
  setCases,
  getStickers,
  setStickers,
  getCaseDetail,
  setCaseDetail,
  clearCases,
  clearStickers,
  clearCaseDetail,
  clearAll
};
