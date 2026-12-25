# Capsule 24 — 女版日常 6 套

六套新设计使用两张新生成的服装供体图，只取明确圈定的衣布。脸、皮肤、身体比例、原始动作和已审阅服装遮挡权仍来自项目现有的 Kling 女版。衣橱搭配名统一为「新套装 · …」。本组是原三分之四视角的服装资产，不包含侧视版新画稿。

| 服装 | 设计 | 资产 | 动作图板（0.5×） |
| --- | --- | --- | --- |
| 海军水手裙 | 海军蓝、水手领视觉领片、红结、双珍珠扣、双线裙边 | [ZIP](../assets/female-day/capsule24-navy-sailor-v1.zip) | [16 姿势](capsule24-navy-sailor-v1-contact.png) |
| 黑白粗花呢裙 | 宽颗粒织纹、奶油领片、珍珠扣、双口袋 | [ZIP](../assets/female-day/capsule24-charcoal-tweed-v1.zip) | [16 姿势](capsule24-charcoal-tweed-v1-contact.png) |
| 蓝瓷花园裙 | 米白底蓝色大花叶、蓝色蝴蝶腰结 | [ZIP](../assets/female-day/capsule24-porcelain-garden-v1.zip) | [16 姿势](capsule24-porcelain-garden-v1-contact.png) |
| 珊瑚网球裙 | 珊瑚运动分片、奶油侧片、门襟扣、对比腰带 | [ZIP](../assets/female-day/capsule24-coral-tennis-v1.zip) | [16 姿势](capsule24-coral-tennis-v1-contact.png) |
| 薰衣草花园裙 | 大朵浅紫花、浅绿叶片与腰结、奶油裙边 | [ZIP](../assets/female-day/capsule24-lavender-meadow-v1.zip) | [16 姿势](capsule24-lavender-meadow-v1-contact.png) |
| 青玉盘扣裙 | 深青玉缎面、金色盘扣、竹叶与细金边 | [ZIP](../assets/female-day/capsule24-tea-jade-v1.zip) | [16 姿势](capsule24-tea-jade-v1-contact.png) |

[六套站立总览](review/six-looks-stand.png) · [跑步姿势](review/six-looks-run.png) · [落地姿势](review/six-looks-landing.png) · [困难姿势衣布原生 1×](review/approved-native-cloth-1x.png)

这些细节是同一已审阅无袖 A 字裙剪裁上的新布料设计。水手领、粗花呢领片与盘扣是衣布内的绘画细节，未增加新袖子、真实高立领或脖子遮挡，也不提供新的布料物理模拟。

## 美术来源与边界

- [供体图 A](../../../artwork/kling-capsule-24/female-day/source/designs-a.png)、[提示词 A](../../../artwork/kling-capsule-24/female-day/source/prompt-a.txt)、[衣布描边 A](../../../artwork/kling-capsule-24/female-day/source/designs-a-cloth-traces.png)。
- [供体图 B](../../../artwork/kling-capsule-24/female-day/source/designs-b.png)、[提示词 B](../../../artwork/kling-capsule-24/female-day/source/prompt-b.txt)、[衣布描边 B](../../../artwork/kling-capsule-24/female-day/source/designs-b-cloth-traces.png)。
- [全部衣布多边形、腰线、裙边与取样参数](../../../artwork/kling-capsule-24/female-day/source/donors.json)。青线是上身衣布，粉线是裙布，黄线是可用于补齐的纯布料小片。多边形只界定生成图的真实布料，不绘制替代人物。

供体人物的头、四肢、鞋子、背景与身体比例全部舍弃。遮挡处的衣布用相邻已画衣布完成；超过安全供体宽度时使用行内反射补齐，避免边缘单列花纹被拉成长横条。这是补绘式布料延续，并非声称视频提供了真实隐藏图层。

## 已修问题与实际限制

初版蓝瓷与薰衣草的远侧衣布圈定误含供体手臂/拳头，已收紧；站姿及跑跳姿势中的橙棕条不再作为衣布采样。腰头固定同一行的旧映射曾拉长花叶；现在用连续布料坐标。每款 `skirtTopInset` 跳过供体腰带弧底，避免下蹲时出现第二条腰带。上身和裙身超宽区域不再重复单个边缘像素列。

[同帧原人物／冻结母版／早期稿／本次结果](review/porcelain-garden-source-base-draft-final-1x.png) 可直接看到蓝瓷误取肤色与腰头条纹的修复。另有 [水手](review/navy-sailor-source-base-draft-final-1x.png)、[粗花呢](review/charcoal-tweed-source-base-draft-final-1x.png)、[网球](review/coral-tennis-source-base-draft-final-1x.png)、[薰衣草](review/lavender-meadow-source-base-draft-final-1x.png)、[青玉](review/tea-jade-source-base-draft-final-1x.png) 的原生 1× 比较。横列分别为原始角色、Core Ivory V2、早期稿与最终稿，纵列是帧 0、55、90、109。

本次不改冻结轮廓。部分姿势的侧腰平直上凸、既有腋下边界及 89/90/102 帧的源视频模糊仍保留，不能把它们说成已经消除。花纹在补齐区可能反射重复，仍需结合连续播放按最终视觉效果判断。

## 技术约束与复现

拟合基底为 `docs/core-look-continuity/neckline/assets/core-ivory-finished-collar-v2.zip`，SHA-256 `8ee989dc3289733593756e141f080d50a608936873962ac6cdba29d95c7dc3b0`。不覆盖原衣服，不改变既有默认人物、源帧、锚点、时序、atlas rect/offset 或 `female-core-collar-occlusion-v1` 权限。

[release.json](release.json) 列出全部 ZIP、供体哈希、搭配 ID、基底、原生帧数与检查。每套旁边的 `asset-…-audit.json` 保存逐帧哈希与检查：96 原生帧，alpha 完全相等，ownership PNG 原始字节完全相等，非授权区域与源人物逐像素相等，16 个已审阅原型姿势与全量输出完全相等。

```sh
python scripts/capsule24-female-common.py \
  --definitions artwork/kling-capsule-24/female-day/source/donors.json \
  --output docs/kling-capsule-24/female-day \
  --assets docs/kling-capsule-24/assets/female-day
```

可用 `--item` 限定一套，`--prototype` 先生成 16 个困难姿势；正式构建拒绝覆盖已有 ZIP，应使用新的输出位置复现。`scripts/capsule24-female-day-build.py` 用两个独立任务构建本组，并把每个原型帧与全量审计逐项比较。

独立复验见 [批准原型与正式输出匹配报告](../audit/female-day-approved-production-match.json)：6×16 帧审计、36 张原生 PNG、6 张图板均完全匹配。批准原型审计保留在 `prototype-v6/`；过时渲染归档到 `/tmp/capsule24-archive/female-day`，未发布到目录。

这里的 PNG/contact 是原生离线合成审阅证据，不冒充编辑器截图或独立导出测试。应用接入、真实播放器 GIF、保存重开与独立包导出以 Capsule 24 的总验收报告为准。
