# 男版核心造型审阅

本轮日常造型复用已存在的 `teal-camp-shirt-v5`，替代推荐入口之前的 v4；没有重新生成日常衣服。实际生产 compositor 对比确认只改变跑步原生帧 59 的 671 个 RGB 像素，接上前臂下方被斜切开的袖子，其余 87 帧和全部 alpha 不变。

婚礼造型保留已发布 v6，同时提供独立的第 89 帧局部袖口候选 `navy-core-cuff-v1`。生成图只提供布料，源头、身体比例、拳头、注册及时间线保持源数据。修复范围不是整套西装：仅 89 帧的两袖局部，16,262 个 RGB 像素发生变化，2,960 个像素新归衣服所有。原 nearHand / farHand 保护区中含前臂的部分经过显式局部复核，详见 recipe，未全局放松保护。

## 看实际效果

| 造型 | 跑步 | 单次跳跃 |
|---|---|---|
| 日常 v4 → v5 | [朝右](day-run-before-after-right.gif) · [朝左](day-run-before-after-left.gif) | [朝右](day-jump-before-after-right.gif) · [朝左](day-jump-before-after-left.gif) |
| 婚礼 v6 → 袖口候选 | [朝右](wedding-study-run-before-after-right.gif) · [朝左](wedding-study-run-before-after-left.gif) | [朝右](wedding-study-jump-before-after-right.gif) · [朝左](wedding-study-jump-before-after-left.gif) |

婚礼跑步未修改；两列应完全一致。GIF 使用同一幅布料 asset 的实际生产 compositor 输出，固定 0.5 倍显示、统一调色板、原 24 FPS 的累计厘秒取整，没有帧插值或逐帧对齐。跳跃 GIF 为单次播放。GIF 展示量化后的预览，不代替原生 RGBA/独立 CharacterPack 验收。

- [日常 59 袖口，原生 3 倍](day-59-crop-340-native-3x.png)
- [婚礼 89 近侧袖口，原生 3 倍](wedding-study-89-crop-175-native-3x.png)
- [婚礼 89 远侧袖口，原生 3 倍](wedding-study-89-crop-490-native-3x.png)
- [婚礼相邻 87–91 帧](wedding-study-neighbor-poses.png)
- [真实 compositor 与保存重开报告](runtime-review.json)
- [生成布料来源与局部保护复核](../../../artwork/core-look-release/male/README.md)

## 验证与限制

每个造型 before / after 均运行当前生产导入和渲染器，覆盖 88 个原生姿势；保存、重开后全部帧 RGBA 哈希一致，源素材和注册字节不变。独立导出及页面验收见上一级核心造型验收报告。

日常 59 的袖子缺口确有改善。婚礼 89 的斜切皮肤三角被曲面袖管覆盖，白衬衫边已收窄以接近相邻 87/88/90 的白边尺度。该修复没有覆盖 106/108 的直切袖口、62/63 的前臂接缝、全部腰部褶皱或所有源视频模糊帧；不能据此宣称整套西装没有穿帮。

日常 102 耳下到肩膀之间的透明凹口也存在于原视频 source：原生区域 `[150,470,330,550]` 的 alpha 与合成图逐像素完全相同。衣领沿凹口形成的横向线条仍偏硬。填平这个外轮廓需要单独做服装轮廓美术设计，不能当作随手修复“源人物破洞”。
