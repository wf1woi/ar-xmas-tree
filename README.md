# AR 圣诞树 · 裸眼 3D + 真实 AR（H5 + 微信小程序）

一棵会发光的圣诞树，两种玩法：

- **裸眼 3D 舞台**（手机浏览器直接看）：深空星幕 + 极光 + 流星 + 弯月，**4 棵可选圣诞树**（写实冷杉 / 雪松银装 / 奶油雪松 / 原版低模）+ **8 个可选场景好物**（雪人、驯鹿、小矮人、胡桃夹子、礼物堆、花环、金铃铛、大彩球）+ 程序化彩球 / 双路彩灯 / 糖杖 / 星 / 雪 / 光环舞台；陀螺仪视差、手势环视缩放、4 套主题、清洁模式、带水印的拍照 / 录像。
- **真实 AR**（手机后置摄像头）：把树放到真实桌面，打印一张 Hiro 标记卡还能把树「种」在卡片上（AR.js 标记追踪）；没有卡片时自动切手动摆放。造型 / 好物 / 主题同样可换，补光、水印合成拍照 / 录像。

**在线体验：**

- GitHub Pages：https://wf1woi.github.io/ar-xmas-tree/
- WorkBuddy 托管：https://ar-xmas-tree.app.workbuddy.host/?sharecode=IAC7ZI2PJ7

## 互动玩法（裸眼 3D 与真实 AR 通用）

| 操作 | 效果 |
| --- | --- |
| 点圣诞树 | 树弹性摇晃 + 彩灯爆闪 + 星尘 |
| 点顶部星星 | 星芒大爆发 + 全树闪光 |
| 点礼物盒 / 场景好物 | 礼物弹跳 / 好物蹦一下 + 星尘 |
| 点光环内侧地面 | 火箭升空，在树顶炸彩色彩虹烟花 |
| 长按屏幕 0.5 秒 | 树顶升起 3 盏许愿灯 |
| 快速甩动屏幕 | 雪暴：雪量 / 雪速 / 雪花尺寸暴涨 + 极光增强 |
| 连点 5 次 | 极光灯光秀 3.2 秒（光环加速、彩灯跑马、四处烟花） |

开铃声（♪）后所有互动带纯 Web Audio 合成的音效（Jingle Bells 八音盒 + 碰树、拆礼物、烟花哨音、许愿灯、雪橇铃）。

## 目录结构

```
.
├─ ar-xmas/                    H5 端（纯静态，无构建步骤，直接部署即可）
│  ├─ index.html               首页
│  ├─ naked3d.html             裸眼 3D 舞台
│  ├─ ar.html                  真实 AR
│  ├─ marker.html              Hiro 标记卡打印页
│  ├─ css/app.css
│  ├─ js/  util.js · jingle.js · xmas-scene.js · naked-app.js · ar-app.js
│  ├─ assets/
│  │  ├─ lib/                  three.js r128 · GLTFLoader · AR.js 3.4.5
│  │  ├─ models/               4 棵圣诞树 + 8 个场景好物 GLB（CC0 / MIT，见 CREDITS.md）
│  │  └─ data/                 camera_para.dat · Hiro 标记图 / 特征文件
│  ├─ preview/                 最新效果截图
│  └─ README.md                详细说明：玩法、结构、验证记录、素材许可
├─ ar-xmas-miniprogram/        原生微信小程序（无 npm 依赖，微信开发者工具导入即用）
└─ .github/workflows/pages.yml GitHub Pages 自动部署（发布 ar-xmas/）
```

## 部署

- **GitHub Pages**：`.github/workflows/pages.yml` 会在 `main` 分支 `ar-xmas/` 有更新时，自动把 H5 的四个页面 + `css/ js/ assets/` 发布到 https://wf1woi.github.io/ar-xmas-tree/ （跳过 `preview/` 截图与文档；HTTPS 已强制，摄像头 / 陀螺仪可直接用）。也可以到 Actions 页手动 Run workflow。
- **WorkBuddy 托管**：在 WorkBuddy 里对 `ar-xmas/` 目录重新「发布」即可更新另一个线上链接（需在对话里确认）。
- 两个地址跑的是同一套静态文件，改完代码 `git push` 后 GitHub Pages 约半分钟自动更新。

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

- Three.js r128（UMD）+ GLTFLoader；AR.js 3.4.5（标记追踪 + camera_para.dat）
- 原生 JS / CSS，无打包工具；纹理与特效均为程序化 Canvas 生成（极光为自定义 ShaderMaterial）
- 端内合成：2D Canvas 把摄像头帧 + 透明 WebGL 画布按视口拼合 → 水印 → 分享 / 下载；录像用 MediaRecorder（低帧率自动切 WebM）
- 音效全部 Web Audio 实时合成，无音频文件

## 素材与许可

- 4 棵圣诞树与 8 个场景好物 GLB：mint.gg（CC0 1.0），已做贴图压缩与 uint16 索引优化；`christmas-tree.glb` 来自 [OrbitGW/Chirstmas-Tree](https://github.com/OrbitGW/Chirstmas-Tree)（MIT）。来源链接、许可见 [`ar-xmas/assets/models/CREDITS.md`](ar-xmas/assets/models/CREDITS.md)。
- AR.js / three.js 为 MIT 许可；Hiro 标记图来自 AR.js 仓库。
- 其余视觉与音频（彩球、彩灯、糖杖、铃铛、蝴蝶结、礼物、光环舞台、极光、流星、弯月、星座、六角雪花、星尘、烟花、许愿灯、水印、Jingle Bells 铃声与互动音效）均为本项目程序化生成。
