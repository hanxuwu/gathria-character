# 24 套新搭配：实际渲染图鉴

这里的角色来自项目实际的服装与外观合成器，使用对应 `release.json` 中的衣物组合，以及已有发型、发色与表情。它们不是设计供体图，也没有重新生成角色。

[图鉴文件清单与哈希](collection-presentation.json) 关联最终的 24 套／2,208 源姿势技术验收，以及八张 GIF 和两张原生总览。

## 可放大的完整人物

- [男版 12 套，原生 1× PNG](male-twelve-looks.png)
- [女版 12 套，原生 1× PNG](female-twelve-looks.png)

每张图用四列三行排版，按导出的共同人物锚点放置，保持同一原生尺度。中文款名在人物之外。像素只做背景合成与整数平移，不按各姿势的包围盒缩放。对应 `male-overview.json`、`female-overview.json` 记录输入图哈希、源锚点、放置位置和外观选择。

## 五动作 GIF

| 系列 | 向右 | 向左 | 静态站姿 |
| --- | --- | --- | --- |
| 男版·都市度假 | [GIF](male-day-all-actions-right.gif) | [GIF](male-day-all-actions-left.gif) | [PNG](male-day-standing.png) |
| 男版·学院礼服 | [GIF](male-evening-all-actions-right.gif) | [GIF](male-evening-all-actions-left.gif) | [PNG](male-evening-standing.png) |
| 女版·城市花园 | [GIF](female-day-all-actions-right.gif) | [GIF](female-day-all-actions-left.gif) | [PNG](female-day-standing.png) |
| 女版·度假晚宴 | [GIF](female-evening-all-actions-right.gif) | [GIF](female-evening-all-actions-left.gif) | [PNG](female-evening-standing.png) |

每组六格固定位置，依次展示待机、走路、跑步、跳跃、庆祝。保留源绑定的动作帧序与帧率：循环动作播放两整轮，跳跃只播放一次；整张 GIF 不设置无限重复。看完后可重新打开播放。动作之间是明确切换的图鉴展示，不代表新增了走跑跳衔接算法。

GIF 使用固定四分之一显示比例和全片共享调色板，便于一次查看六套；原生 PNG、可编辑工程和 CharacterPack 不使用这个显示缩放。细织纹在 GIF 中会柔化，检查衣领、接缝和纹理请同时放大原生 PNG。左向来自同一角色像素的镜像，不是另一份重新绘制的服装。

每个 `*-presentation.json` 记录实际动作序列、每帧时长、镜像校验、素材哈希与验收报告哈希；生成前也重新核对当前 release、输入素材和验收代码，避免旧验收报告配上新图。

## 展示搭配与验收边界

男版每组六款循环搭配：`side-part / espresso / gentle-v2`、`soft-curls / chestnut / gentle-v2`、`airy-tousle / chestnut / joyful-v2`。女版循环搭配：`soft-bob / chestnut / gentle-v2`、`ribbon-pony / copper / joyful-v2`、`romantic-waves / espresso / gentle-v2`。这些只是图鉴配方；工作台中的新服装按钮保留用户当前的发型与表情。

[生产验收说明](../acceptance/README.md) 与每套原生 PNG、逐帧检查报告位于 `../acceptance/<group>/<item-id>/`。服装单独合成时检查未获衣物覆盖许可的源像素；带发型和表情的完整搭配则检查保存重开和独立导出的全部原生帧精确一致。这两种检查分开进行，不把主动更换发型误报为源人物被修改。

本批使用原视角的男版 88 姿势、女版 96 姿势。没有把新服装登记为侧视可用，也没有重新生成源人物动作。实际导出检查与美术目视复核分别报告，技术通过不能证明所有接缝或任意混搭都完美。

男版独立目视复核使用实际 GIF 解码出的连续跑步帧及走、跳、庆祝的左右关键帧，并检查每款原生 `0/56/59/86/102/104` 帧。未见供体肤色条、非遮挡导致的领结裁掉或新增穿手、穿腿。既有 V5 袖根硬折、深蹲腰部压缩、源帧 102 模糊仍可见；这项离线复核不冒充浏览器实时播放检查。

[女版独立视觉报告](independent-female-visual-review.json) 检查了 12 套实际独立包的原生 `0/55/58/90/102/109` 共 72 帧，以及四张最终 GIF 的左右关键姿势、向右完整跑步片段 `51–66`、连续跳跃片段 `89–104` 和额外起落、庆祝姿势。检查范围内未发现新的阻断问题。酒红裙在腰侧的细亮线确属本批取样问题，已修正取样起点并在最终原生包及两方向 GIF 中复核，没有把它归咎于旧素材。

女版仍保留源跳跃 `90/102` 的运动模糊与轻微边缘杂色，以及现有无袖 A 字裙的腋下／腰侧轮廓、弯曲时裙摆截平或倾斜和印花压缩。这些限制与全 96 帧技术检查分别报告，不把有限姿势的目视复核表述为每帧都人工完美验收。
