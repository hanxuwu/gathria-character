# 风格系列：32 套 Kling 搭配

后续已将这 32 套独立适配到侧视，保留本页原视角资产与验收结果。[查看侧视版本、两种视角对照及 GIF](../kling-studio-side/README.md)。

在 Capsule24 和 Atelier24 之外继续扩充男女各16套原视角搭配，完整搭配图鉴累计135套。男版新增16款短袖上衣，搭配已有裤鞋；女版新增16款裙装。新画衣领、门襟、口袋、刺绣、提花和印花，沿用两个人物的原比例与动作，以及已经审定的衣物轮廓。

## 如何试穿

打开 `workbench.html?character=male&mode=wardrobe`，女版把 `male` 改为 `female`。在 **Your outfit** 下点击 **风格系列 · 16 套**，或搜索中文款名。上一批的 **新衣橱 · 12 套** 和 **新套装 · 12 套** 仍可使用。

衣物预设保留当前发型、发色和表情。**Save current PNG** 下载当前透明图；**Save wardrobe** 保存可编辑工程，**Reopen wardrobe** 重开；**Export CharacterPack** 导出完整角色供独立播放器使用。

## 图鉴与动画

[男版16套高清总览](review/male-16-looks.png) · [女版16套高清总览](review/female-16-looks.png)

| 系列          | 向右动画                                           | 向左动画                                          |
| ------------- | -------------------------------------------------- | ------------------------------------------------- |
| 男版·运动旅行 | [GIF](review/male-day-all-actions-right.gif)       | [GIF](review/male-day-all-actions-left.gif)       |
| 男版·节庆礼服 | [GIF](review/male-evening-all-actions-right.gif)   | [GIF](review/male-evening-all-actions-left.gif)   |
| 女版·旅行日常 | [GIF](review/female-day-all-actions-right.gif)     | [GIF](review/female-day-all-actions-left.gif)     |
| 女版·童话礼服 | [GIF](review/female-evening-all-actions-right.gif) | [GIF](review/female-evening-all-actions-left.gif) |

每张GIF展示八套真实合成角色，依次播放待机、走路、跑步、单次跳跃和庆祝。循环动作展示两轮，跳跃一次；片段之间直接切换，保留源动作的帧序和节奏。这些图鉴不是新的跨动作过渡实现。

## 资产与兼容范围

本批绑定男版88帧、女版96帧的原视角素材，共2,944个服装与源姿势组合。只使用新生成设计板中的衣布；隐藏衣布属于补绘和邻近布料延展，不声称从视频提取了原始隐藏图层。原始设计板、提示词、取样区域和哈希保存在 `artwork/kling-studio-32/`。

男装保留既有短袖轮廓，女装保留既有无袖A字裙轮廓。马甲、围裙等属于原轮廓内的叠穿设计；本批没有新增长袖、大衣外轮廓或裙摆物理，也没有登记为侧视服装。旧版型的袖根硬折、深蹲图案压缩、裙腰侧边台阶，以及源视频模糊和已有发型边缘限制，仍应以实际图片和动作检查。

本轮修正了男装侧布重复纹理、被领口遮住的领结，以及千鸟格裙在下蹲时出现的第二段分离带尾。[千鸟格同帧前后对比](female-day/city-v2/before-after-native-details.png)记录实际修订；其余七款女日常衣物保持原文件内容。薄荷男装的侧布明暗仍较平，[原型审阅](audit/prototype-visual-review.json)和[实际GIF抽查](audit/production-visual-review.json)分别记录改进与限制。

可选目录上限扩至每人物128件，依旧按需加载衣物。单个可编辑工程仍最多嵌入16件衣物，既有文件大小、像素和导出预算不变。此前169件资产、103张搭配缩略图和两批生成工具保留。

最终原视角目录包含142件衣物；跨原视角与侧视的登记资产共201件。这两个数字是衣物包数量，与135套完整搭配的口径不同。旧千鸟格候选仅留作补绘对照，已从网页构建排除，未增加可选套装。

## 验收记录

技术检查与美术审阅分别记录；每份报告仅在实际完成相应检查后标为通过。

本轮32套、2,944个服装与源姿势组合通过全帧合成、保存重开和独立导出检查。生产页面实际点击32套并下载PNG；男女各一套完成真实按钮保存、全新会话重开、CharacterPack导出和独立播放器导入，覆盖184帧。1,032个单元测试、72个Python测试、12项素材检查及生产构建通过，页面没有捕获到运行或HTTP错误。困难姿势的视觉限制仍按上文单独记录。

- [素材发布与旧资产保护](publication.json)
- [全帧合成、保存重开和独立导出](acceptance/collection-summary.json)
- [实际工作台操作与下载](ui/README.md)
- [缩略图与原生图绑定](thumbnails/report.json)
- [最终验收汇总](verification.json)

系列来源、困难姿势和具体限制：[男日常](male-day/README.md)、[男礼服](male-evening/README.md)、[女日常](female-day/README.md)、[女礼服](female-evening/README.md)。
