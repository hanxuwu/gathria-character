# 新衣橱：24 套实际人物图鉴

所有人物均由项目生产合成器渲染，服装选择取自最终 `release.json`，发型与表情使用已有外观库。这里展示的是实际可保存、重开和独立导出的组合，不是生成供体图。

[完整图鉴清单与哈希](collection-presentation.json) 绑定最终 24 套技术证明、八张 GIF、两张原生总览和三份最终视觉报告。

## 高清总览

- [男版 12 套原生 1× PNG](male-twelve-looks.png)
- [女版 12 套原生 1× PNG](female-twelve-looks.png)

两张图均为 3186 × 4006，按共同人物锚点排四列三行，保留原生尺度。中文款名放在人物像素之外；没有根据每套衣服的包围盒缩放人物。对应 `*-overview.json` 记录每张输入原生 PNG、位置、配方和哈希。

## 五动作 GIF

| 系列 | 向右 | 向左 | 站姿 |
| --- | --- | --- | --- |
| 男版日常 | [GIF](male-day-all-actions-right.gif) | [GIF](male-day-all-actions-left.gif) | [PNG](male-day-standing.png) |
| 男版礼服 | [GIF](male-evening-all-actions-right.gif) | [GIF](male-evening-all-actions-left.gif) | [PNG](male-evening-standing.png) |
| 女版日常 | [GIF](female-day-all-actions-right.gif) | [GIF](female-day-all-actions-left.gif) | [PNG](female-day-standing.png) |
| 女版礼服 | [GIF](female-evening-all-actions-right.gif) | [GIF](female-evening-all-actions-left.gif) | [PNG](female-evening-standing.png) |

每张 GIF 有六套完整人物，共 205 帧、592 × 664，依次展示待机、走路、跑步、单次跳跃、庆祝。沿用源动作的 24 fps 帧序，GIF 时长按其百分之一秒精度累计取整；循环片段播放两整轮，跳跃只播放一次。整张 GIF 不设无限重复，看完可重新打开。

动作之间是明确切换的图鉴展示，不是新实现的走跑跳平滑衔接。左右方向使用相同像素和调色板，在各固定人物格内镜像；文字保持正向。每个 `*-presentation.json` 的 `sequence` 同时记录 GIF 位置、原始 `frameId` 和时长，不应把 GIF 索引误当源帧号。

GIF 为固定四分之一显示尺度，使用全片共享调色板，因此细织纹会比原生图柔化。放大查看领片、边线和织纹时，请同时看原生 PNG。每套的透明原生困难帧和完整生产证明位于 [acceptance](../acceptance/README.md)，独立导出保留原生 RGBA 与锚点。

## 配方与验收范围

男版每组六套循环采用 `side-part / espresso / gentle-v2`、`soft-curls / chestnut / gentle-v2`、`airy-tousle / chestnut / joyful-v2`。女版采用 `soft-bob / chestnut / gentle-v2`、`ribbon-pony / copper / joyful-v2`、`romantic-waves / espresso / gentle-v2`。这是图鉴搭配；工作台衣物按钮不会强制改变用户当前发型和表情。

[完整技术汇总](../acceptance/collection-summary.json) 对 24 套、2,208 个独立源姿势分别检查衣物单独合成与带外观的完整人物、保存重开和独立 CharacterPack。该计数不把两个渲染阶段重复算成更多源姿势。衣物单独阶段要求 ownership 之外的源 RGBA 完全不变；完整搭配阶段的已有发型和表情是明确选择的变化，两类检查分开进行。

本批只绑定原视角的男版 88／女版 96 姿势，没有将这些新衣物登记为侧视可用。技术通过也不代表所有姿势或任意混搭已经人工完美验收。

[女版生产视觉复核](../audit/female-production-visual-review.json) 查看了 12 套各五个原生姿势，共 60 张图；四张实际 GIF 全部 820 帧经过解码时长检查，并逐序查看了各 GIF 一整轮跑步和一次完整跳跃的 220 帧图板。没有发现本批新衣物的阻断问题。报告明确保留现有裙装腰侧台阶、深蹲时衣领和胸饰压缩、部分源帧模糊／边缘杂色，以及已有 `romantic-waves` 发型的耳颈后浅隙；后者有旧／新实际导出相同的单独证明。

男版复核与发布前修订记录见 [日常系列](../audit/male-day-independent-visual-review.json) 和 [礼服系列](../audit/male-evening-production-visual-review.json)。具体人工检查范围以各报告为准；静态姿势、解码连续图板与浏览器实时交互分别记录，不互相冒充。

男版日常系列的最终第二版报告已经加入两张实际 GIF：410 帧完整解码与时长检查，以及两方向各一整轮跑步 `51–66`、一次完整跳跃 `83–121` 的 110 帧顺序目视。发布前 espresso／cobalt 侧边填色修订已纳入实际最终素材；复核未发现新增阻断，保留报告中注明的旧版型和源动作限制。
