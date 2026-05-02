# 初七定制 DIY 小程序

这是一个基于微信原生小程序和微信云开发的小程序项目，主要用于展示和管理 DIY 手机壳、贴纸、买家秀和咨询清单。当前项目已经接入云数据库、云存储和云函数，适合个人定制类小程序的轻量运营。

## 项目能力

- 首页展示分类、热门商品和买家秀
- 商品分类、二级分类、商品列表和商品详情
- DIY 搭配：手机壳 + 贴纸自由组合
- 清单功能：加入清单、数量调整、批量删除、复制咨询文案
- 我的页面：收藏、浏览记录、联系微信、进入后台
- 后台管理页：分类、商品、买家秀、素材库、联系微信配置
- 图片上传到微信云存储，并在 `assets` 集合中保存素材元数据
- 管理员权限通过云函数 `adminAuth` 校验当前微信用户的 `openid`

## 技术栈

- 微信原生小程序
- 微信云开发
- 云数据库
- 云存储
- 云函数
- 本地缓存：`wx.setStorageSync` / `wx.getStorageSync`

## 目录结构

```text
.
├── app.js                         # 小程序入口，初始化本地数据和云开发
├── app.json                       # 页面、tabBar、全局组件配置
├── app.wxss                       # 全局样式
├── project.config.json            # 微信开发者工具项目配置
├── assets/                        # 本地静态资源，如 tabBar 图标
├── components/                    # 公共组件
│   ├── floating-contact/          # 悬浮联系按钮
│   └── product-card/              # 商品卡片
├── pages/
│   ├── home/                      # 首页
│   ├── list/                      # 商品列表
│   ├── detail/                    # 商品详情
│   ├── diy/                       # DIY 搭配页
│   ├── cart/                      # 咨询清单
│   ├── profile/                   # 我的页面
│   └── admin/                     # 小程序内后台管理页
├── utils/
│   ├── cloud.js                   # 云开发初始化和云函数调用封装
│   ├── cloud-store.js             # 云数据库读写封装
│   ├── image-manager.js           # 图片上传、素材库和云存储管理
│   └── store.js                   # 本地缓存、默认数据和清单逻辑
└── cloudfunctions/
    └── adminAuth/                 # 管理员 openid 校验云函数
```

## 云开发配置

项目默认使用云环境：

```text
cloud1-d8gtmb04v46335d17
```

相关配置位于：

- `utils/cloud.js`
- `utils/image-manager.js`
- `project.config.json`

如果你更换云开发环境，需要同步修改代码中的云环境 ID，并确认微信开发者工具中已绑定对应云环境。

## 云数据库集合

需要提前在云开发控制台创建以下集合：

```text
categories
products
showcases
assets
app_config
```

首次启动时，项目会尝试自动写入默认分类、默认商品、默认买家秀和默认配置。默认配置结构如下：

```json
{
  "key": "default",
  "contactWechat": "chuqi_diy_shop",
  "adminOpenids": [],
  "createdAt": 0,
  "updatedAt": 0
}
```

## 数据说明

### `categories`

用于保存商品分类和二级分类。

```json
{
  "id": "case",
  "name": "手机壳",
  "parentId": "",
  "description": "分类说明",
  "sort": 1
}
```

`parentId` 为空表示顶级分类；如果是二级分类，`parentId` 填写上级分类的 `id`。

### `products`

用于保存商品数据。

```json
{
  "id": "case-cloud",
  "name": "云朵奶油壳",
  "categoryId": "case",
  "subcategoryId": "",
  "description": "商品描述",
  "guidePrice": "参考价 ¥39 起",
  "coverImage": "cloud://...",
  "coverAssetId": "asset-xxx",
  "galleryImages": ["cloud://..."],
  "galleryAssetIds": ["asset-xxx"],
  "tags": ["新品", "热门"],
  "phoneModels": ["iPhone 16 Pro"],
  "sort": 1
}
```

### `showcases`

用于保存买家秀展示内容。

```json
{
  "id": "showcase-1",
  "title": "糖霜花园",
  "description": "买家秀说明",
  "image": "cloud://...",
  "imageList": ["cloud://..."],
  "imageAssetIds": ["asset-xxx"]
}
```

### `assets`

用于保存上传图片的素材信息。

```json
{
  "id": "asset-xxx",
  "provider": "cloud",
  "url": "cloud://...",
  "fileID": "cloud://...",
  "folder": "products/cover",
  "size": 0,
  "width": 0,
  "height": 0,
  "fileType": "jpg",
  "usageCount": 0,
  "references": [],
  "createdAt": 0,
  "updatedAt": 0
}
```

### `app_config`

用于保存全局配置，例如联系微信和管理员白名单。

```json
{
  "key": "default",
  "contactWechat": "chuqi_diy_shop",
  "adminOpenids": ["你的openid"]
}
```

## 管理员权限配置

后台页面位于：

```text
pages/admin/index
```

管理员校验流程：

1. 小程序进入后台页时调用云函数 `adminAuth`
2. 云函数读取当前微信用户的 `openid`
3. 云函数查询 `app_config` 集合中 `key = default` 的配置
4. 如果当前 `openid` 存在于 `adminOpenids`，则允许进入后台

首次配置管理员：

1. 在微信开发者工具中打开小程序
2. 进入“我的”页面，再进入后台
3. 如果未授权，页面会显示当前账号没有权限
4. 可以通过云函数日志或临时调试方式获取当前 `openid`
5. 在云数据库 `app_config` 集合中，把当前 `openid` 加入 `adminOpenids`
6. 重新进入后台页

示例：

```json
{
  "key": "default",
  "contactWechat": "chuqi_diy_shop",
  "adminOpenids": [
    "你的openid"
  ]
}
```

## 图片和素材库

当前图片方案固定使用微信云存储：

- 商品封面上传目录：`chuqi-diy/products/cover`
- 商品图库上传目录：`chuqi-diy/products/gallery`
- 买家秀上传目录：`chuqi-diy/showcases`
- 素材库上传目录：`chuqi-diy/library`

上传流程：

1. 管理员在后台选择图片
2. 调用 `wx.cloud.uploadFile` 上传到云存储
3. 在 `assets` 集合中写入素材记录
4. 商品或买家秀通过 `coverAssetId`、`galleryAssetIds`、`imageAssetIds` 引用素材

删除素材时，如果素材仍被商品或买家秀引用，会阻止删除。

## 本地缓存

以下数据仍保存在用户本地缓存中：

- 咨询清单
- 收藏
- 浏览记录

对应 key：

```text
chuqi.cart
chuqi.favorites
chuqi.history
```

分类、商品、买家秀和联系微信以云数据库为主，读取失败时会尝试使用缓存兜底。

## 运行和部署

1. 使用微信开发者工具导入项目目录
2. 确认 `project.config.json` 中的 `appid` 是否为当前小程序 AppID
3. 开通并绑定微信云开发环境
4. 创建云数据库集合：
   - `categories`
   - `products`
   - `showcases`
   - `assets`
   - `app_config`
5. 上传并部署云函数 `cloudfunctions/adminAuth`
6. 编译运行小程序，让默认数据完成初始化
7. 在 `app_config.adminOpenids` 中加入管理员 `openid`
8. 进入后台页维护分类、商品、图片和联系微信

## 后台管理扩展建议

当前项目已经有“小程序内后台”。如果后续想做独立的 Web 管理后台，可以使用：

```text
Vue 管理端 -> Java / Spring Boot 后端 -> 微信云开发 API 或云函数 -> 云数据库 / 云存储
```

建议不要让 Vue 直接操作云数据库，也不要把云开发密钥放到前端。更稳妥的方式是：

- Vue 只负责管理页面
- Java 后端负责管理员登录、权限校验、接口鉴权和操作日志
- Java 后端调用云函数或 CloudBase API 读写云数据库
- 重要操作统一经过后端，便于审计和后续迁移

如果业务继续扩大，可以逐步把订单、用户、支付、报表等核心数据迁到 MySQL 或 PostgreSQL，由 Java 后端统一管理，小程序和 Vue 后台都调用同一套后端 API。

## 当前边界

- 暂未接入在线支付
- 暂未实现正式订单系统
- 暂未实现物流流程
- 暂未实现多角色权限系统
- 咨询清单、收藏和浏览记录仍是本地缓存
- 管理后台目前运行在小程序内，还不是独立 Web 后台

## 后续可做

- 用户侧收藏、浏览记录云同步
- 正式订单系统和订单状态流转
- 管理员列表可视化配置
- 商品上下架、排序和批量编辑
- 素材引用关系可视化
- Java + Vue 独立后台
- 后端操作日志和角色权限
- 数据导出和经营统计
