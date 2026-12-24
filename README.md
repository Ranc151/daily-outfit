# 今天穿什么 · daily-outfit

本地优先的每日穿搭推荐 MVP。根据当天天气、出行方式与场景，从你自己的衣柜里选出成套搭配并给出理由。没有账号、没有云同步，衣物照片与偏好都只保存在本机。

## 主要功能

- **今日推荐**：四步策略（场景换算 → 硬约束 → 加权打分 → 生成理由），给出主推 + 2 套备选，理由可展开核对依据。
- **天气**：Open-Meteo 城市级天气，支持搜索城市、保存「家 / 公司」、临时城市只对当天生效、逐时天气与紫外线时段。
- **出行与场景**：步行 / 骑行 / 公交 / 驾车每日开关，参与保暖与正式度修正。
- **衣柜**：分类筛选、批量收纳/恢复/删除；单品录入提供「拍照」与「从相册选择」两个入口（APK 内拍照走系统相机，相册支持多选），照片在客户端裁切压缩、自动取主色；单品详情含穿着统计与历史。
- **调整与反馈**：换一件（按槽位）、锁定单品、整身换、接受与「今天穿了」、冷暖/不想穿等反馈，负反馈 7 天内不再进主推。
- **大模型（可选）**：OpenAI 兼容接口在规则引擎筛出的候选里挑选并解释，结构化校验、超时或失败自动降级到规则结果。
- **本地备份**：导出/导入 JSON（可选是否含图片），无云端。
- **PWA 与 Android**：可安装为 PWA；提供 Capacitor Android 工程与 debug APK 构建脚本。

## 技术栈

- Vue 3 + TypeScript + Vite 6
- Pinia、Vue Router
- Dexie（IndexedDB）本地存储
- 推荐引擎为独立纯函数模块（`src/recommend`），Vitest 单测
- vite-plugin-pwa（Workbox 预缓存 + 天气接口 NetworkFirst）
- Capacitor 6（Android 壳，原生 HTTP、状态栏、启动页、返回键）
- 天气代理：Node 原生 HTTP 模块，随开发/生产服务同进程启动，无额外服务

## 目录结构

```
daily-outfit/
├── src/
│   ├── recommend/      # 推荐引擎纯函数：目标换算、硬约束、打分、理由、画像
│   ├── domain/         # 数据模型、分类与文案
│   ├── db/             # Dexie 数据层与序列化
│   ├── services/       # 天气、图片压缩、录入草稿、备份、大模型、HTTP
│   ├── stores/         # today / wardrobe / prefs / ui
│   ├── components/     # 搭配板、天气卡、替换/反馈/城市弹层等
│   └── views/          # 今日、衣柜、批量录入、单品详情、设置
├── server/             # 天气代理 + 生产静态服务（同进程 /api）
├── shared/             # 服务端与 APK 共用的 Open-Meteo 字段映射
├── tests/              # 推荐引擎、大模型输出校验、天气映射单测
├── scripts/            # PWA 图标与 Android 图标/启动页生成（无三方依赖）
├── android/            # Capacitor Android 工程
└── vite.config.ts / capacitor.config.ts / tsconfig.json
```

## 本地运行

要求 Node ≥ 20。

```bash
npm install
npm run dev        # 开发：http://localhost:5173/today
npm run build      # 类型检查 + 生产构建
npm start          # 生产预览：http://localhost:4173/today
npm test           # Vitest 单测
```

开发与生产服务都会在同源挂载 `/api/weather`、`/api/geocode`、`/api/health`，用于代理 Open-Meteo 并规避浏览器跨域。

## 构建 Android APK

需要 JDK 17、Android SDK（platform 34、build-tools 34）与 Gradle 8.2（可用项目自带 Gradle Wrapper）。首次构建前在 `android/local.properties` 写入 `sdk.dir=<你的 Android SDK 路径>`，或设置 `ANDROID_HOME` 环境变量。

```bash
npm install
npm run android:sync            # 构建 web 产物并同步到 android/
cd android
./gradlew assembleDebug        # 产物：app/build/outputs/apk/debug/app-debug.apk
```

- 修改图标或启动页后可执行 `npm run icons:android` 重新生成 Android 资源（纯 Node 脚本，无三方依赖）。
- 仓库不提交 APK 与构建目录；debug 包使用调试签名，仅用于本地安装测试，发布需自行配置正式签名。
- APK 内的天气与城市搜索通过 CapacitorHttp 直连 Open-Meteo，不依赖本地代理。

### Android 权限与拍照

- `android.permission.CAMERA`：录入页「拍照」通过 `@capacitor/camera` 调起系统相机，首次使用会请求授权；拒绝后可在系统设置中重新开启。
- `<uses-feature android:name="android.hardware.camera" android:required="false" />`：没有相机的设备仍可安装，使用相册入口。
- FileProvider：`${applicationId}.fileprovider` 已在 `AndroidManifest.xml` 声明，路径配置在 `res/xml/file_paths.xml`，用于把拍照产生的临时文件安全交给系统相机应用。
- 「从相册选择」使用系统文件选择器（WebView 文件选择），不申请存储/媒体权限；照片只在本地压缩（长边 1024、方形裁切）后存入 IndexedDB，不上传。

## 大模型配置（可选）

打开「设置 → 大模型推荐」：

设置页内置常用平台预设，选中后只会自动填入 Base URL 与模型名，**API Key 始终需要手动填写**：

| 预设 | Base URL | 模型名 | 来源 |
| --- | --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` | OpenAI API 文档 |
| DeepSeek | `https://api.deepseek.com` | `deepseek-flash` | [DeepSeek API Docs](https://api-docs.deepseek.com/) |
| MiniMax（国内） | `https://api.minimax.cn/v1` | `MiniMax-M3` | [MiniMax 开放平台 · OpenAI SDK](https://platform.minimaxi.com/docs/api-reference/text-openai-api) |
| MiniMax（国际） | `https://api.minimax.io/v1` | `MiniMax-M4` | [MiniMax API Docs · OpenAI SDK](https://platform.minimax.io/docs/api-reference/text-openai-api) |

- 预设信息核对时间为 2026-12，模型名会随平台更新，过时后直接在「模型名」里改即可；手动修改 Base URL 或模型名会自动切回「自定义」，不选预设时保持原有默认值不变。
- **Base URL**：OpenAI 兼容地址，可填官方地址或自建网关（填到 `/v1` 即可）。
- **模型名**：对应平台的模型 ID，以官方文档为准。
- **API Key**：仅写入本机 IndexedDB 的 `meta` 表，不进入导出备份，也不会打包进 APK 或提交到仓库；请求只直接发往你填写的 Base URL。
- 保存后可用「测试连接」确认接口可用；今日页会标记「大模型参与挑选」，失败时显示降级原因。

工作方式：规则引擎先做硬约束与打分，产出前 8 套合规候选；大模型只在这 8 套中选择一套并给出 1–3 条中文理由，返回必须为 `{"pick": 序号, "reasons": [...]}`，序号越界、JSON 非法、网络错误或超过 9 秒都会自动回退到规则引擎结果。

## 天气数据与隐私

- 天气与城市搜索来自 [Open-Meteo](https://open-meteo.com/)（CC BY 4.0），无需 API Key。
- 浏览器端通过本项目的同源代理请求；APK 内使用原生 HTTP 直连。请求只包含城市经纬度与日期，不含设备标识。
- 衣物照片、衣柜、偏好、反馈、每日搭配全部存储在本机 IndexedDB；没有账号体系、没有埋点、没有云同步。
- 导出备份是纯本地文件，是否含图片可自选；导入备份会覆盖本机数据。
- 启用大模型后，会把当天天气摘要、出行与场景、候选搭配中的单品名称与属性发往你配置的接口；除此之外不会外发任何数据。

## 已知限制

- 推荐规则为 Demo 级实现，仅供参考，不构成专业穿搭或健康建议。
- 大模型只做「候选选择 + 解释」，不会生成衣柜之外的单品；调用超时为 9 秒，期间界面保持生成中状态。
- 浏览器直连大模型接口可能被对方的 CORS 策略拦截（此时会降级）；APK 内使用原生请求不受此限制。
- PWA 与 APK 属于不同的本地源，IndexedDB 数据互不相通，需要迁移时请用备份导入导出。
- 天气离线时使用最近缓存，超过 6 小时按季节估算并在界面标注。
- 未上架应用商店，仅提供 debug 构建流程；真机兼容性以 Android 8.0+ 为目标，未做多机型回归。
