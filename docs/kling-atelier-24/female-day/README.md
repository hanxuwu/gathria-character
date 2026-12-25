# Atelier 24 · 女版日常六套

六款新增衣布设计使用新的生成画稿，适配到已审核的 Kling 女版无袖 A 字裙版型。运行中的脸、身体、手脚、96 个源姿势、动作节奏和锚点继续来自项目现有角色。新搭配名称以「新衣橱 · 」开头；本组覆盖原三分之四视角。

| 款式 | 新设计细节 | 服装包 | 16 姿势（0.5×） |
| --- | --- | --- | --- |
| 牛仔雏菊 | 牛仔背带裙视觉、黄铜扣、围兜口袋、雏菊刺绣双袋 | [ZIP](../assets/female-day/atelier24-denim-daisy-v1.zip) | [图板](atelier24-denim-daisy-v1-contact.png) |
| 可可书店 | 可可背心叠穿视觉、奶油领片、小书本绣标、大格纹裙摆 | [ZIP](../assets/female-day/atelier24-cocoa-bookshop-v1.zip) | [图板](atelier24-cocoa-bookshop-v1-contact.png) |
| 蜜桃花语 | 暖白衣身、杏色大纽扣、桃色北欧花叶、陶土腰边 | [ZIP](../assets/female-day/atelier24-peach-scandi-v1.zip) | [图板](atelier24-peach-scandi-v1-contact.png) |
| 鼠尾草工装 | 四只立体口袋、角质纽扣、黄铜扣腰带、奶油明线 | [ZIP](../assets/female-day/atelier24-sage-utility-v1.zip) | [图板](atelier24-sage-utility-v1-contact.png) |
| 海蓝假日 | 蓝白衣领贴片、贝壳扣、宽竖向拼片与红色贝壳绣纹 | [ZIP](../assets/female-day/atelier24-azure-seaside-v1.zip) | [图板](atelier24-azure-seaside-v1-contact.png) |
| 草莓牛奶 | 粉色圆领贴片与平贴腰结、奶油裙身、草莓刺绣与裙边 | [ZIP](../assets/female-day/atelier24-strawberry-milk-v1.zip) | [图板](atelier24-strawberry-milk-v1-contact.png) |

这些款式具有不同的服装构造细节与图案，采用同一已审核的实际外轮廓。背带、背心、衣领和口袋都是已有衣布内的新绘画细节，没有新增袖长、高领遮挡、衣物外轮廓或布料物理。

## 原始美术与布料边界

- [供体板 A](../../../artwork/kling-atelier-24/female-day/source/designs-a.png)、[原提示词](../../../artwork/kling-atelier-24/female-day/source/prompt-a.txt)、[取样边界](../../../artwork/kling-atelier-24/female-day/source/designs-a-cloth-traces.png)。
- [供体板 B](../../../artwork/kling-atelier-24/female-day/source/designs-b.png)、[原提示词](../../../artwork/kling-atelier-24/female-day/source/prompt-b.txt)、[取样边界](../../../artwork/kling-atelier-24/female-day/source/designs-b-cloth-traces.png)。
- [来源及 SHA](../../../artwork/kling-atelier-24/female-day/source/provenance.json)、[全部衣布多边形和采样参数](../../../artwork/kling-atelier-24/female-day/source/donors.json)。青线界定上身衣布，粉线界定裙布，黄色小块是可补齐的真实衣布区域。

供体中的生成头部、身体、手臂、腿、鞋子及背景不进入角色资产。多边形只界定真实画稿里的布料，并不绘制简化的替代人物。缺失或被遮住的布料通过邻近安全衣布补齐；超宽区域使用同一布料行的反射延续，避免重复单个边缘像素形成横条。这是有明确来源的补齐，不是从原视频准确提取的隐藏图层。

## 困难姿势审查

每款先检查 16 个姿势：0、35、51、55、58、63、78、86、89、90、95、99、102、104、109、112，再生成全部 96 帧。第一稿海蓝款远侧衣身取样边界越过了供体手臂，导致 102 帧出现橙色细条；裙边也有局部取样过低的风险。第二稿把六款近／远臂边界与裙边收回真实衣布内部，消除了这些供体误采样，并保留了图案、纽扣和口袋。

[海蓝同帧原人物／冻结母版／被拒绝初稿／修正稿](review/azure-source-baseline-rejected-final-native.png) 与 [逐帧边界修复检查](review/azure-trace-repair-checks.json) 分别展示美术效果和技术范围：变化全部位于原有服装所有权区域，alpha 与遮罩外源像素没有改变。没有通过扩大人物遮挡区域掩盖问题。

继承的侧腰平直上凸、深蹲时二维衣布压缩、局部镜像花纹，以及 89／90／102 帧的源视频模糊仍会保留。腰侧白色竖向拼片属于海蓝裙的实际衣布图案；技术检查不能证明所有姿势都具有真实三维布料垂坠。

## 构建与保护

基底为 `docs/core-look-continuity/neckline/assets/core-ivory-finished-collar-v2.zip`，SHA-256 `8ee989dc3289733593756e141f080d50a608936873962ac6cdba29d95c7dc3b0`。本组只读复用已冻结的 `scripts/capsule24-female-common.py`，SHA-256 `64a7386291f93b2a35851b19a72700b15c6ac5022afa17725b298020b1becb95`；未修改上一批代码和任何旧资产。

[release.json](release.json) 记录六套名称、搭配、ZIP、供体、实际基底与所有构建哈希。[原生验证汇总](native-verification.json) 记录 576 帧、96 个批准姿势与 48 张 PNG／图板的精确比较。每套 `asset-…-audit.json` 记录 96 个姿势的 RGB、alpha、ownership 与合成结果。`approved/` 保留已批准第二稿的 16 帧审计，全量构建逐记录比较：批准姿势完全一致；mask PNG 字节、alpha、atlas rect/offset、source/registration 绑定和 `female-core-collar-occlusion-v1` 权限保持精确。

先在临时目录审查原型：

```sh
python scripts/atelier24-female-day-build.py --prototype \
  --output /tmp/atelier24-female-day/review
```

正式构建要求 `--approved` 指向已经批准、且输入及脚本哈希相符的原型审计目录：

```sh
python scripts/atelier24-female-day-build.py \
  --approved docs/kling-atelier-24/female-day/approved \
  --output /tmp/atelier24-female-day/reproduced \
  --assets /tmp/atelier24-female-day/reproduced-assets
```

`--item atelier24-azure-seaside-v1` 可以限定单套。已有 ZIP 不允许覆盖，过程渲染保留在 `/tmp/atelier24-female-day/`；正式目录只保留必要的关键原生 PNG、图板、批准审计和修复证据。

这里的离线图板不冒充实际工作台截图。工作台换装、保存重开、独立 CharacterPack 与真实 GIF 的结果由 Atelier 24 集合验收分别报告。
