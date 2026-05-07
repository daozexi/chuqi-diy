const cloud = require('wx-server-sdk');

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();

exports.main = async () => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  let config = {};

  try {
    const docRes = await db.collection('app_config').doc('default').get();
    config = docRes.data || {};
  } catch (docError) {
    const configRes = await db.collection('app_config').where({
      key: 'default'
    }).limit(1).get();
    config = (configRes.data && configRes.data[0]) || {};
  }
  const adminOpenids = Array.isArray(config.adminOpenids) ? config.adminOpenids : [];
  const isAdmin = adminOpenids.includes(openid);

  return {
    openid,
    isAdmin,
    message: isAdmin
      ? '管理员校验通过'
      : '当前微信号没有后台管理权限'
  };
};
