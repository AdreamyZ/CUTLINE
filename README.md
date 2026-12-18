# CUTLINE · 音乐分镜工作台

**先听音乐，排一版分镜，再让 AI 沿着你的构思继续创作。**

CUTLINE 是为 MV、MAD 和动画创作者设计的音乐分镜工作台。从选曲到第一版小样，你可以一边听歌，一边把脑海里的画面放在它该出现的位置。

一个 HTML 文件，下载后双击打开。无需安装、登录或上传素材。

[下载标准版](https://github.com/AdreamyZ/CUTLINE/releases/latest/download/CUTLINE.html)　·　[下载轻量版](https://github.com/AdreamyZ/CUTLINE/releases/latest/download/CUTLINE-Lite.html)　·　[看 15 秒小样](examples/coast.mp4)　·　[下载示例工程](examples/coast.cutline?raw=true)　·　[看分镜表](docs/images/board.jpg)

![时间轴下方是六个镜头，中央预览灯塔，左右分别编辑镜头说明和画面图层](docs/images/editor.png)

## 为什么做 CUTLINE

**AI已经强大到能够直出相当完善的视频工程了，在震惊瘫坐之余，我想把视频创作中最有趣的部分——创意构思，留给我自己。**

想服务于传统流程视频创作者：做 MV 和 MAD 剪辑时，我常常先听到一段音乐，想到几个画面。也许副歌的第一拍已经清楚到可以落在某一帧，中间怎么接却还没有答案。这时候常常就需要打一个编排稿小样，预演一遍是否是自己想要的效果。

想服务于AI完成绝大部分工作的视频创作者：在我想到某个题材后，把我的想法描述给AI去理解。此时得到的大多是反复修改与AI为什么不懂我想要的抱怨。与其漫无目的地与AI反复沟通，不如把自己的感觉先用小样视频预演一遍。之后导出为AI能轻松听懂的json文件而非封装视频。先明确自己的方向，再指挥AI进行具体创作。

这就是我在 CUTLINE 里尝试的DIR（设计意图表达）。我用音乐时间线说明自己在意的节奏，用参考图和文字传达想要的感觉，再告诉 AI 哪些地方可以自由发挥，哪些地方必须严格遵守。

[阅读设计说明 · DIR（Design Intent Representation，设计意图表达）](DESIGN.md)

## 下载与使用

在 [最新发行版](https://github.com/AdreamyZ/CUTLINE/releases/latest) 的 **Assets** 下任选一个 HTML 文件，下载后双击打开。推荐使用桌面版 Edge 或 Chrome。

| 版本 | 文件 | 适合谁 |
| --- | --- | --- |
| 标准版 | `CUTLINE.html` | 约 23.1 MB，内置鸿蒙常规体和粗体，适合协作时统一排版 |
| 轻量版 | `CUTLINE-Lite.html` | 约 771 KB，优先使用本机字体，适合快速下载 |

1. 下载一个 HTML，用浏览器打开。想先试试，按 `Ctrl + O` 打开 [潮汐来信](examples/coast.cutline?raw=true)。
2. 按空格播放。拖动第三镜和第四镜之间的分隔线，听听帆船早一点出现，节奏会有什么变化。
3. 用自己的音乐新建工程，边听边按 `C` 切镜。把图片拖到镜头上，或先写一句画面说明。
4. 按 `Ctrl + S` 保存独立的 `.cutline` 工程。想发给朋友看，选择「导出 → 编排稿视频」。

**换版本、移动 HTML 或清除浏览器数据前，请先保存工程。** 本机草稿与当前浏览器、文件位置有关。

## 从听歌到分镜

- **找切点**　看波形、听音乐。按 `R` 查看推荐位置，按 `M` 标记画面里的动作。
- **试画面**　放入参考图、文字或图形，给相邻镜头试一段转场。没想好配乐时，也能从静音工程开始。
- **调音乐**　拖动片段两侧裁切，拖上角圆点设置淡入淡出。按 `Shift + C` 单独切开音频。

### 边听边审稿

切到「脚本审阅」，左侧按顺序读稿，右侧看大画面。单击定位，双击修改。回到编辑时保留当前播放位置。

![脚本审阅模式中，左边是按时间排列的脚本，右边是大画面](docs/images/review.png)

### 把音乐、分镜和想法交给 AI

「AI 创作参考」会打包 JSON、图片分镜表和对应音乐，可选附带参考视频。你可以选自由发挥、遵循编排或严格还原。工作台只生成参考资料，由你决定把哪些内容交给哪个工具。

![AI 创作参考的三档设置及导出说明](docs/images/ai.png)

## 导出与兼容性

| 想做什么 | 选择什么 |
| --- | --- |
| 看整体节奏 | 编排稿视频，可选干净版或带镜号说明的审阅版 |
| 核对镜头 | JPG 分镜表和 CSV 镜头清单 |
| 按镜听音乐 | 分镜 WAV 和时间对照表 |
| 交给 AI 继续设计 | AI 创作参考包 |
| 到其他软件继续制作 | AE 用 JSX，Premiere Pro 和 DaVinci Resolve 用 XML，Blender 用 Python 脚本 |

视频编码取决于浏览器，优先 MP4，失败时尝试 WebM。跨软件交接仍在验证中。各软件需要导入或运行交接包中的文件，具体步骤见「导出后怎么用」。

## 给开发者

源码位于 `src/`，界面由 HTML、CSS 和 JavaScript 构成。普通用户直接下载发行版即可。

- 轻量版构建命令为 `node src/build.cjs --lite`。
- 标准版还需要未修改的 [HarmonyOS Sans SC 字体文件](https://github.com/openharmony/utils_system_resources/tree/4d96c1c7158103732b687e9ea47f4454f6df3ea4/fonts)。将环境变量 `CUTLINE_FONT_DIR` 指向同时包含常规体和粗体的目录，运行 `node src/build.cjs`。
- 构建脚本默认保留同名文件。再次构建时可将环境变量 `CUTLINE_OUTPUT` 指向一个新的输出文件。
- [反馈问题](https://github.com/AdreamyZ/CUTLINE/issues)时，请附上浏览器版本、操作步骤和预期结果。涉及未发布的作品时，建议先用示例工程复现。

## 许可

CUTLINE 自有代码采用 [MIT 许可证](LICENSE)。第三方组件和字体各自的许可声明保留在 `src/lib/` 以及工作台的「许可声明」中。
