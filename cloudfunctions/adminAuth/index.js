const cloud = require('wx-server-sdk');

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();

async function getAppConfig() {
  try {
    const res = await db.collection('app_config').doc('default').get();
    return res.data || {};
  } catch (error) {
    const res = await db.collection('app_config').where({
      key: 'default'
    }).limit(1).get().catch(() => ({ data: [] }));
    return res.data && res.data[0] ? res.data[0] : {};
  }
}

exports.main = async () => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;
  const config = await getAppConfig();
  const adminOpenids = Array.isArray(config.adminOpenids) ? config.adminOpenids : [];
  const isAdmin = adminOpenids.includes(openid);

  return {
    openid,
    isAdmin,
    message: isAdmin ? '管理员校验通过' : '当前微信号没有后台管理权限'
  };
};
