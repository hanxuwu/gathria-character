# 核心造型：跑跳袖型与婚纱肩带

这一轮集中改善女版侧视跑步袖口，以及原视角婚纱肩带的灰色阴影。沿用已认可的 Kling 人物和动作，不改变脸型、头身比例、动作帧顺序或播放节奏。两项修订分别作为独立服装版本加入；日常珊瑚裙保留上一版。

## 从哪里查看

在角色库或工作台展开 **按造型开始**：

- **女版 · 侧视日常**：进入 `core-daily`，默认选择 `core-side-female-continuous-sleeve-v3`。上衣列表仍可选择上一版 V2。
- **女版 · 象牙婚礼裙**：使用 `wedding-finished-collar`。上一个圆领版本与其他旧服装仍在原衣橱中。

没有新增页面入口。旧工程保留内嵌的衣服；仅含 V2 的旧侧视工程切回原版再点击日常搭配时，仍使用自己的 V2，不下载或替换成 V3。

## 看实际变化

下列对比左边为上一版，右边为本轮修订，使用真实合成器输出：

- [侧视跑步循环](side/review/run-before-after-right.gif) · [向左](side/review/run-before-after-left.gif)
- [跑步 → 单次跳跃 → 恢复跑步](side/review/gameplay-run-jump-run-comparison-right.gif) · [向左](side/review/gameplay-run-jump-run-comparison-left.gif)
- [另一跑步相位起跳](side/review/phase-6-comparison-right.gif) · [第三种起跳相位](side/review/phase-12-comparison-right.gif)
- [婚纱完整原始跳跃段](neckline/review/wedding-raw-jump-right.gif) · [向左](neckline/review/wedding-raw-jump-left.gif)
- [婚纱起跳邻帧](neckline/review/wedding-takeoff-neighbors-right.gif) · [落地邻帧](neckline/review/wedding-landing-neighbors-right.gif)

侧视修订覆盖全部 18 个原始跑步姿势，统一为更贴合上臂的短泡泡袖。移除了旧袖片误盖住远侧手臂的残留，露出的手臂恢复为源人物像素。原跳跃、站立和走路的另外 84 帧保持不变；没有重画人体或调整骨骼来适配衣服。详见[侧视美术与保护报告](side/README.md)。

婚纱在 96 个姿势中使用同一套局部肩带颜色处理，保留描线、自然阴影和衣物纹理。只处理已经归属衣物的像素，不扩大衣服覆盖范围，也不修改旧保护规则。它是一项克制的布料颜色修正，不是重新生成整个人物。详见[领口报告](neckline/README.md)。

## 验收与边界

[技术验收记录](verification.md)分别记录保存重开、独立 CharacterPack、真实工作台与左右 GIF 检查。[独立美术复核](audit/README.md)记录实际导出帧中的改善和仍有的问题。技术检查通过不等于所有接缝都已完美。

[实际生产工作台与播放器验证](ui/README.md)包含新婚纱的发型／表情混搭、侧视 V2/V3 切换、真实下载的透明 PNG，以及保存重开和独立导出结果。

本轮最明显的改善是侧视落地帧 84 接回跑步帧 41 时的袖型一致性。跑步 48→49 的褶皱方向切换仍可见；原视频头部角度、躯干倾斜变化也保留。旧走路中的宽袖片和原始姿势 53 的腰臂补片不在这次修改范围。婚纱下颌旁的深色肩带阴影仍保留，没有为了变白而擦掉描线或人体边缘。

[上一轮的圆领、跳跃袖口与首次加载优化](../core-look-followup/README.md) · [六套核心入口](../core-look-release/README.md) · [历史完整造型集合](../character-collection/README.md)
