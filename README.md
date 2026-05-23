# RR-diy 小程序

展示型微信原生小程序，仅用于展示手机壳和贴纸图片。

## 页面

- 手机壳：展示全部手机壳款式，并支持按管理员维护的手机壳分类筛选。
- 手机壳详情：手机壳首页只展示封面图，点击后下滑查看该款式的全部详情图。
- 贴纸：展示全部贴纸，并支持按管理员维护的贴纸分类筛选。
- 管理：仅管理员账号会在底部导航中看到，可批量上传图片、维护手机壳封面和详情图、维护手机壳/贴纸分类、删除图片。

## 云资源

云环境 ID：

```txt
cloud1-d8gtmb04v46335d17
```

云数据库集合：

- `app_config`：全局配置和管理员白名单。
- `case_items`：手机壳款式，包含封面图和详情图。
- `case_categories`：手机壳分类。
- `gallery_images`：贴纸图片记录。
- `sticker_categories`：贴纸分类。

管理员配置文档建议固定为 `app_config/default`：

```js
{
  _id: 'default',
  key: 'default',
  adminOpenids: [
    '你的管理员 openid'
  ],
  createdAt: Date.now(),
  updatedAt: Date.now()
}
```

新增管理员时，把对应 openid 加入 `adminOpenids` 数组。后台新增分类、删除分类、创建图片记录、删除图片都走云函数校验，因此数据库中新增的管理员也可以管理。

## 数据字段

`case_items`

```js
{
  id: 'case-...',
  categoryId: '', // 兼容旧字段：第一个手机壳分类 id
  categoryIds: [], // 手机壳分类 id 数组，未分类为空数组
  coverImageId: 'case-img-...',
  coverFileID: 'cloud://...',
  coverUrl: 'cloud://...',
  images: [
    {
      id: 'case-img-...',
      fileID: 'cloud://...',
      url: 'cloud://...',
      width: 0,
      height: 0,
      size: 0,
      sort: 1,
      createdAt: 0
    }
  ],
  imageCount: 1,
  sort: 0,
  createdAt: 0,
  updatedAt: 0
}
```

`gallery_images` 目前只用于贴纸图片。

```js
{
  id: 'img-...',
  type: 'sticker',
  categoryId: '', // 兼容旧字段：第一个贴纸分类 id
  categoryIds: [], // 贴纸分类 id 数组，未分类为空数组
  fileID: 'cloud://...',
  url: 'cloud://...',
  width: 0,
  height: 0,
  size: 0,
  sort: 0,
  createdAt: 0,
  updatedAt: 0
}
```

`case_categories` / `sticker_categories`

```js
{
  id: 'cat-...',
  name: '分类名称',
  sort: 0,
  createdAt: 0,
  updatedAt: 0
}
```

## 部署

1. 在微信开发者工具中打开项目。
2. 右键 `cloudfunctions/adminAuth`，选择“云端安装依赖（不上传 node_modules）”部署。
3. 右键 `cloudfunctions/adminManage`，选择“云端安装依赖（不上传 node_modules）”部署。
4. 确认云数据库存在 `app_config/default`，并已配置管理员 openid。
5. 使用管理员账号扫码体验，进入“管理”批量上传图片。

如果后台报 `Cannot find module 'wx-server-sdk'`，说明云函数没有带依赖部署，需要重新执行第 2、3 步。
