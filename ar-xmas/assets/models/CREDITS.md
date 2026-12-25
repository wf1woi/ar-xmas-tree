# 3D 素材来源与许可（assets/models/）

## 圣诞树造型（4 款，可切换）

| 文件 | 页面名字 | 来源 | 许可 | 处理 |
| --- | --- | --- | --- | --- |
| `fir-real.glb` | 写实冷杉 | https://mint.gg/free-3d-models/undecorated-christmas-tree | CC0 1.0 | 贴图缩到 512px 重新压 JPEG，索引改 uint16（3.2MB → 1.0MB） |
| `fir-frosted.glb` | 雪松银装 | https://mint.gg/free-3d-models/flocked-christmas-tree | CC0 1.0 | 同上（3.7MB → 0.86MB） |
| `tree-candy.glb` | 奶油雪松 | https://mint.gg/free-3d-models/snowy-decorated-christmas-tree | CC0 1.0 | 未改动（原生 61KB，低模带星与彩带） |
| `christmas-tree.glb` | 原版低模 | https://github.com/OrbitGW/Chirstmas-Tree（MIT，见 `LICENSE.txt`） | MIT | 未改动；H5 运行时把纯色贴图重绘为深松绿 / 暖金 / 暖褐 |

## 场景好物（8 个，可多选）

| 文件 | 页面名字 | 来源 | 许可 | 处理 |
| --- | --- | --- | --- | --- |
| `prop-snowman.glb` | 雪人 | https://mint.gg/free-3d-models/snowman | CC0 1.0 | 贴图缩到 448px 重压 JPEG + uint16 索引（1.7MB → 0.64MB） |
| `prop-reindeer.glb` | 驯鹿 | https://mint.gg/free-3d-models/christmas-reindeer | CC0 1.0 | 同上（1.9MB → 0.71MB） |
| `prop-gnome.glb` | 小矮人 | https://mint.gg/free-3d-models/christmas-gnome | CC0 1.0 | 同上（3.1MB → 0.69MB） |
| `prop-nutcracker.glb` | 胡桃夹子 | https://mint.gg/free-3d-models/nutcracker | CC0 1.0 | 同上（1.8MB → 0.71MB） |
| `prop-presents.glb` | 礼物堆 | https://mint.gg/free-3d-models/low-poly-christmas-presents | CC0 1.0 | 同上（1.5MB → 0.74MB） |
| `prop-wreath.glb` | 花环 | https://mint.gg/free-3d-models/christmas-wreath | CC0 1.0 | 同上（2.1MB → 0.64MB） |
| `prop-bells.glb` | 金铃铛 | https://mint.gg/free-3d-models/christmas-bell-pair | CC0 1.0 | 同上（1.9MB → 0.71MB） |
| `prop-ball.glb` | 大彩球 | https://mint.gg/free-3d-models/christmas-ornament-ball | CC0 1.0 | 同上（1.5MB → 0.59MB） |

CC0 1.0 Universal：可免费用于个人与商业项目、可修改与再分发、无需署名（mint.gg 页面标注所有模型均为 CC0 1.0）。
以上模型只做了体积优化（缩小贴图分辨率、重新压缩 JPEG、索引缓冲 uint32 → uint16），几何形状与贴图内容未改动。
场景里的位置、缩放、朝向、彩球 / 灯串 / 星星 / 极光 / 烟花 / 许愿灯等均由本项目代码在运行时叠加与生成。

## 其他

- `tex-tree.png`：原版树的贴图（随 MIT 仓库提供）。
- 三维引擎：three.js r128（MIT，`assets/lib/three.min.js`、`GLTFLoader.js`）。
- 后期辉光：three.js r128 的 `examples/js/postprocessing` 与 `examples/js/shaders`（MIT），放在 `assets/lib/post/`：EffectComposer、RenderPass、UnrealBloomPass、ShaderPass、CopyShader、LuminosityHighPassShader。three.js 的许可证全文见 `assets/lib/LICENSE-three.txt`。
- 界面线条图标：[Lucide](https://lucide.dev)（ISC License；其中一部分图标源自 Feather，MIT）。许可证全文见 `assets/lib/LICENSE-lucide.txt`。H5 的图标内联在 `js/util.js`；小程序的在 `ar-xmas-miniprogram/styles/icons.wxss`，由仓库根目录的 `tools/gen-icons.js` 生成。
- 标记追踪：AR.js 3.4.5（MIT，`assets/lib/ar-threex.js`）、Hiro 标记图与 `camera_para.dat`（AR.js 仓库）。
- 其余视觉与音频（彩球、双路彩灯、枝头挂饰、糖杖、金铃铛、蝴蝶结、礼物盒、光环舞台、雪地与树影、远景林线、极光幕、流星、弯月、星幕、星尘、地面烟花、许愿灯、水印、Jingle Bells 铃声与互动音效）全部为本项目程序化生成，无额外第三方素材与版权音频。
