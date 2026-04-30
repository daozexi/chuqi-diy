# 初七定制 diy

这是一个微信原生小程序项目，定位为个人主体的 DIY 定制展示与加购工具。

当前已实现：

- 图片文件走微信云存储
- 分类、商品、买家秀、联系方式走微信云数据库
- 购物车、收藏、浏览记录仍保存在本地
- 后台页面通过云函数校验管理员 openid

## 云开发结构

需要准备以下云数据库集合：

- `categories`
- `products`
- `showcases`
- `assets`
- `app_config`

首次启动时，前端会自动尝试向云数据库写入默认分类、默认商品、默认买家秀和默认 `app_config`。

`app_config` 默认会包含：

```json
{
  "key": "default",
  "contactWechat": "chuqi_diy_shop",
  "adminOpenids": []
}
```

## 图片方案

图片文件：

- 上传时调用 `wx.cloud.uploadFile`
- 文件进入云存储目录 `cloudRoot/folder/fileName`

图片元数据：

- 写入 `assets` 集合
- 商品和买家秀通过 `coverAssetId`、`galleryAssetIds`、`imageAssetIds` 建立引用关系

## 管理员校验

项目内已提供云函数：

- `cloudfunctions/adminAuth`

它会读取 `app_config` 集合中 `key = default` 的文档，并校验当前用户的 `openid` 是否在 `adminOpenids` 中。

首次配置管理员时，需要你手动去云数据库里把自己的 openid 填进去，例如：

```json
{
  "key": "default",
  "contactWechat": "chuqi_diy_shop",
  "adminOpenids": [
    "你的openid"
  ]
}
```

## 部署步骤

1. 在微信开发者工具中开通云开发环境
2. 确认当前小程序绑定了可用云环境
3. 部署云函数 `adminAuth`
4. 在云数据库中创建集合：
   - `categories`
   - `products`
   - `showcases`
   - `assets`
   - `app_config`
5. 打开小程序一次，让默认数据自动初始化
6. 在 `app_config` 中补上管理员 `openid`
7. 进入后台管理页，配置图片上传模式和 `cloudEnvId`

## 当前边界

这版已经适合个人小程序正式使用，但仍然有这些边界：

- 没有在线支付
- 没有订单系统
- 没有物流流程
- 没有多角色权限系统
- 用户购物车/收藏/浏览记录还没上云

如果后续继续升级，建议下一步做：

1. 用户侧收藏/浏览记录云同步
2. 管理员列表可视化配置
3. 商品上下架和排序能力
4. 云函数封装后台写入逻辑
