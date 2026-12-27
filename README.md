# AR 圣诞树 · 裸眼 3D + 真实 AR（H5 + 微信小程序）

一棵会发光的圣诞树，两个平台：

- **裸眼 3D 舞台**（手机浏览器直接看）：月下雪地里的圣诞树，地面有真实的树影，远处是林线和弯月。**4 棵可选圣诞树**（写实冷杉 / 雪松银装 / 奶油雪松 / 原版低模）+ **8 个可选场景好物**（雪人、驯鹿、小矮人、胡桃夹子、礼物堆、花环、金铃铛、大彩球）+ **6 个代码绘制的小景**（雪地灯、路灯、木栅栏、雪橇、姜饼屋、企鹅一家，不用下载）+ 程序化彩球 / 双路彩灯 / 枝头挂饰 / 礼物盒 / 光环舞台；镜头可以绕着树转一整圈，四面都有林线、星幕和星座；**自己挂装饰**、4 套夜色主题、摇一摇 / 长按 / 甩动等体感玩法、震动反馈、带水印的拍照 / 录像。
- **真实 AR**（手机后置摄像头）：把树放到真实桌面；打印一张 Hiro 标记卡，树会稳稳「长」在卡片上（AR.js 标记追踪），没有卡片时自动切手动摆放。造型 / 好物 / 主题 / 自己挂的装饰都和舞台页互通，另有补光、水印合成拍照 / 录像。
- **AR 圣诞帽**（`ar-xmas/hat.html`）：前置相机实时戴帽，或上传头像照片自动戴上；帽子可拖动、双指缩放旋转，存成图片。人脸检测在本机浏览器里跑（自带 face-api.js，不走 CDN），照片和视频不上传。
- **微信小程序**：同一套画风的首页 + 裸眼 3D + 真实 AR（Canvas 2D 软件渲染，无 npm 依赖）。

**在线体验：**

- GitHub Pages：https://wf1woi.github.io/ar-xmas-tree/
- WorkBuddy 托管：https://ar-xmas-tree.app.workbuddy.host/?sharecode=IAC7ZI2PJ7 （这次改版没有重新发布，还是旧画面；需要到 WorkBuddy 里对 `ar-xmas/` 重新「发布」）

## 这次改版（2026-12）

**画面**

- 整体换成「暖冬之夜」的美术方向：月下雪地、真实投影的树影、远景林线、弯月与星幕，雾把远处压暗；灯串和星星加了辉光（three.js 后期 Bloom），彩球和金属件按主题环境贴图吃反光。
- 4 套主题重新调过色：暖冬之夜 / 极光冰蓝 / 香槟金 / 莓果玫瑰，每套有自己的天空、地面、雾色、彩球配色、灯色和极光色。
- 界面重做：墨色中性色 + 单一金色强调，底部单行操作栏、彩球造型的快门、可下拉关闭的设置面板；首页主视觉直接是实时 3D 的那棵树。

**移动端交互**（H5 与小程序基本对齐）

| 操作 | 效果 |
| --- | --- |
| 按住屏幕 | 0.14 秒后手指处出现一圈进度环，转满一圈（共 0.5 秒）放飞 3 盏许愿灯 |
| 摇一摇手机 | 卷起一场雪暴（iOS 需先在设置里点一次「体感 → 开启」） |
| 快速甩动手指 | 树带着惯性转起来 |
| 单指拖动 | 绕树 360° 环视，抬头看月亮和极光 |
| 双击空白处 | 视角复位 |
| 点按 / 长按 / 挂装饰 | 轻微震动反馈。H5 依赖 `navigator.vibrate`，目前只有安卓 Chrome 支持，iOS Safari 不震；小程序用 `wx.vibrateShort` |
| 自己挂装饰 | 挑红球 / 金球 / 冰蓝球 / 星星 / 铃铛 / 糖杖 / 蝴蝶结 / 冰凌 / 雪花，点树枝挂上，点已挂的摘下，可撤销 / 清空；按圣诞树造型保存在本机，首页、舞台、AR 三处同步 |

**流畅度**

- 按设备分高 / 中 / 低三档画质（渲染分辨率、辉光、阴影、粒子数）；运行中帧率持续偏低会自动再降一档。
- 取景改为按树的轮廓实时计算，竖屏、横屏、小屏都不会切掉树顶或光环。
- 系统开了「减少动态效果」时默认不自动旋转，也不做自动环视。

**2026-12-25 增量：环视、更多素材、性能**

- **镜头放开**：单指拖动可以绕着树转一整圈（原来只能左右各 35°），抬头能看月亮和极光、低头能俯看光环；停手后的轻微摆动叠在当前朝向上，不再把镜头拉回正面。背景换成环形天幕（林线 / 星座 / 弯月铺满一圈），雾按镜头到树的距离走。
- **素材加量**：树上多了一排冰凌和蝴蝶结；新增 6 个代码绘制的小景（雪地灯默认开，路灯 / 木栅栏 / 雪橇 / 姜饼屋 / 企鹅一家在「更多」里选）；自己挂的装饰新增蝴蝶结 / 冰凌 / 雪花。
- **性能**：默认画面高画质 120 次绘制 / 16.1 万三角形（上一版 112 次 / 15.6 万），低画质 91 次 / 10 万；小景全开再多 14–25 次。小程序换成 360° 环视后每帧画布调用只多约 6%。

**2026-12-27 增量：小景自己摆 + AR 圣诞帽**

- **小景贴树摆、能拖动**：手机竖屏下好物默认贴着树干两侧摆（原来绕树一圈，树后的被挡、两侧的被裁，网页版还会把镜头拉远）；两端都支持按住好物拖动自己摆放，松手记住、重进还在，设置里「恢复默认」一键还原。
- **AR 圣诞帽（仅网页版）**：新页面 `hat.html`，相机实时戴帽 / 上传头像照片戴帽，帽子可拖动、双指缩放旋转、按钮微调、复位，成品存图；人脸检测用自带的 face-api.js（TinyFaceDetector + 68 点 tiny），模型共约 940 KB，全部本地运行。

## 互动玩法（裸眼 3D 与真实 AR 通用）

| 操作 | 效果 |
| --- | --- |
| 点圣诞树 | 树弹性摇晃 + 彩灯爆闪 + 星尘 |
| 点顶部星星 | 星芒大爆发 + 全树闪光 |
| 点礼物盒 / 场景好物 | 礼物弹跳 / 好物蹦一下 + 星尘 |
| 点光环内侧地面 | 火箭升空，在树顶炸彩色彩虹烟花 |
| 长按屏幕 0.5 秒 | 树顶升起 3 盏许愿灯（手指处有进度环） |
| 摇一摇手机 | 雪暴：雪量 / 雪速 / 雪花尺寸暴涨 + 极光增强 |
| 连点 5 次 | 灯光秀 3.2 秒（光环加速、彩灯跑马、四处烟花） |
| 快速甩动手指 | 树带着惯性转起来 |
| 双击空白 | 视角复位 |
| 自己挂装饰 | 点树枝挂上，点已挂的摘下 |

开铃声（♪）后所有互动带纯 Web Audio 合成的音效（Jingle Bells 八音盒 + 碰树、拆礼物、烟花哨音、许愿灯、雪橇铃）。

## 目录结构

```
.
├─ ar-xmas/                    H5 端（纯静态，无构建步骤，直接部署即可）
│  ├─ index.html               首页（实时 3D 主视觉）
│  ├─ naked3d.html             裸眼 3D 舞台
│  ├─ ar.html                  真实 AR
│  ├─ marker.html              Hiro 标记卡打印页
│  ├─ hat.html                 AR 圣诞帽（相机实时 / 上传照片）
│  ├─ css/app.css
│  ├─ js/  util.js · jingle.js · xmas-scene.js · home-app.js · naked-app.js · ar-app.js · hat-app.js
│  ├─ assets/
│  │  ├─ lib/                  three.js r128 · GLTFLoader · AR.js 3.4.5 · post/（后期辉光）· face/（face-api.js + 人脸模型）
│  │  ├─ models/               4 棵圣诞树 + 8 个场景好物 GLB（CC0 / MIT，见 CREDITS.md）
│  │  └─ data/                 camera_para.dat · Hiro 标记图 / 特征文件
│  ├─ preview/                 最新效果截图
│  └─ README.md                详细说明：玩法、结构、验证记录、素材许可
├─ ar-xmas-miniprogram/        原生微信小程序（无 npm 依赖，微信开发者工具导入即用）
│  ├─ pages/                   index（首页）· naked（裸眼 3D）· ar（真实 AR）
│  ├─ utils/                   stage.js（Canvas 2D 渲染器）· sparks.js · kit.js（偏好 / 震动 / 摇一摇）
│  └─ styles/icons.wxss        线条图标（由 tools/gen-icons.js 生成）
├─ tools/gen-icons.js          重新生成小程序图标样式
└─ .github/workflows/pages.yml GitHub Pages 自动部署（发布 ar-xmas/）
```

## 部署

- **GitHub Pages**：`.github/workflows/pages.yml` 会在 `main` 分支 `ar-xmas/` 有更新时，自动把 H5 的五个页面 + `css/ js/ assets/` 发布到 https://wf1woi.github.io/ar-xmas-tree/ （跳过 `preview/` 截图与文档；HTTPS 已强制，摄像头 / 陀螺仪可直接用）。也可以到 Actions 页手动 Run workflow。
- **WorkBuddy 托管**：在 WorkBuddy 里对 `ar-xmas/` 目录重新「发布」即可更新另一个线上链接。
- 改完代码 `git push` 后 GitHub Pages 约半分钟自动更新。

## 本地运行

```bash
cd ar-xmas
python -m http.server 8080
# 浏览器打开 http://localhost:8080
```

- 摄像头 / 陀螺仪需要安全上下文：`https://` 或 `localhost`。部署到任意 https 静态托管即可，无后端。
- 真实 AR 建议用系统浏览器（Chrome / Safari）；标记卡在 `marker.html` 打印（A4 纸上约 10–11cm 见方）。
- 微信小程序：微信开发者工具导入 `ar-xmas-miniprogram/`（`project.config.json` 里 appid 为 `touristappid`，可替换为自己的）。

更多细节见 [`ar-xmas/README.md`](ar-xmas/README.md)。

## 技术栈

- Three.js r128（UMD）+ GLTFLoader + r128 的后期处理（EffectComposer / UnrealBloomPass）；AR.js 3.4.5（标记追踪 + camera_para.dat）
- 原生 JS / CSS，无打包工具；纹理与特效均为程序化 Canvas 生成（极光为自定义 ShaderMaterial），环境反光用 PMREM 预过滤的环境贴图
- 画质分档 + 运行时帧率守护（`U.perf` / `U.fpsGuard`）；取景用轮廓探针迭代计算相机距离与偏移
- 端内合成：2D Canvas 把摄像头帧 + 透明 WebGL 画布按视口拼合 → 水印 → 分享 / 下载；录像用 MediaRecorder（低帧率自动切 WebM）
- 音效全部 Web Audio 实时合成，无音频文件
- 小程序：Canvas 2D 软件渲染 3D（`utils/stage.js`），静态背景层和可循环的树线图条用离屏 Canvas 缓存，卡顿时自动降画质

## 素材与许可

- 4 棵圣诞树与 8 个场景好物 GLB：mint.gg（CC0 1.0），已做贴图压缩与 uint16 索引优化；`christmas-tree.glb` 来自 [OrbitGW/Chirstmas-Tree](https://github.com/OrbitGW/Chirstmas-Tree)（MIT）。来源链接、许可见 [`ar-xmas/assets/models/CREDITS.md`](ar-xmas/assets/models/CREDITS.md)。
- AR.js / three.js（含后期处理文件）为 MIT 许可；Hiro 标记图来自 AR.js 仓库。
- 界面线条图标取自 [Lucide](https://lucide.dev)（ISC，其中一部分源自 Feather 的 MIT），许可证原文在 `ar-xmas/assets/lib/LICENSE-lucide.txt` 和 `ar-xmas-miniprogram/styles/LICENSE-lucide.txt`。
- 其余视觉与音频（彩球、彩灯、糖杖、铃铛、蝴蝶结、冰凌、雪花、礼物、光环舞台、雪地灯、路灯、木栅栏、雪橇、姜饼屋、企鹅、环形天幕、极光、流星、弯月、星座、六角雪花、星尘、烟花、许愿灯、水印、Jingle Bells 铃声与互动音效）均为本项目程序化生成。
