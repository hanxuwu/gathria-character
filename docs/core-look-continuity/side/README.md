# 女版侧视：跑步与跳跃使用同款短泡泡袖

这一轮把上一版跳跃时已采用的短圆泡泡袖延续到完整 **18 帧跑步循环（34–51）**，减少落地84→跑步41时从圆袖突然变成横向宽袖翼的差异。源人物、姿势、头身比例、注册和 femaleV6 动作路线没有修改。旧V2衣服保留；新包独立命名为 `core-side-female-continuous-sleeve-v3`。

## 实际对比

左边是上一版V2，右边是新V3。比较图来自实际生产合成器；没有混帧、形变人物或更改源动作节奏。

- [完整跑步循环，向右](review/run-before-after-right.gif) · [向左](review/run-before-after-left.gif)
- [跑步→单次跳跃→恢复跑步，向右](review/gameplay-run-jump-run-comparison-right.gif) · [向左](review/gameplay-run-jump-run-comparison-left.gif)
- [另外一个起跳相位：40→54](review/phase-6-comparison-right.gif)
- [第三个起跳相位：46→57](review/phase-12-comparison-right.gif)
- [落地84→跑步41，原生尺寸邻帧](review/boundary-gameplay-landing-native.png)
- [跑步循环末尾51→34](review/boundary-loop-native.png)
- [34–42全部原生跑步姿势](review/run-34-42-native.png) · [43–51](review/run-43-51-native.png)
- [41全身原生1×](review/full-41-native.png) · [51全身原生1×](review/full-51-native.png)

比较GIF采用固定0.75显示比例、每段统一调色板及生产导出器相同的累计厘秒取整。跑步GIF循环；跑跳跑与两个附加相位只播放一次，重新打开可重看。独立生产导出器直接输出的单列GIF也保留在本目录，文件名为 `run-{before,after}-{right,left}.gif`、`gameplay-run-jump-run-{before,after}-{right,left}.gif`、`phase-{6,12}-{before,after}-right.gif`。

## 三条真实起跳路线

常用跑跳跑预览只覆盖一条入口；本轮额外用实际 `requestGameplayAction` / `advanceGameplayMotion` 控制器检查另外两条路线，仍交给生产GIF编码器输出。

| 请求时机 | 实际入口 | 整段采样帧数 | 时钟 |
| --- | --- | ---: | --- |
| 一圈跑步后 | 34→55 | 76 | 原生24fps |
| 一圈后再跑6帧 | 40→54 | 83 | 原生24fps |
| 一圈后再跑12帧 | 46→57 | 86 | 原生24fps |

帧数差异来自既有控制器的入口与收尾，不是新增补间。原生帧顺序、跳跃次数、落地lead-in、恢复跑步位置均保留。两个附加相位是诊断预览，不是新的游戏动画格式。[实际控制器轨迹与导出记录](runtime-report.json) · [展示帧序、时长和哈希](presentation.json)

## 衣物资产与制作方法

[新服装包](assets/female-continuous-sleeve.garment.zip) SHA-256：

`b9ea8b9729a6e9266558ef516b068566b69b8bc836cc646dfba1abdbe20ea0d4`

基线为上一轮 `core-side-female-sleeve-root-v2`（`bbd3f4ef…`）。只替换18帧跑步近侧袖子的局部衣物；另外 **84帧逐像素保持**，包括全部50帧原始跳跃、16帧待机、18帧走路。原下装、鞋子与原表情继续使用原资产。

复用上一轮已经生成并认可的前伸、落臂衣物供体，补齐完整循环的袖帽方向、袖口及腋下。只采样描出的衣料区域与原供体透明度，未采纳生成图的人体或脸部。前景手臂及旧袖翼错误遮挡的远侧上臂使用**原source像素恢复**。这属于服装轮廓修订，不是重新生成动画人体。

[完整姿势控制点、供体SHA和每帧改动证据](../../../artwork/core-look-continuity/side/fit-controls.json)。本轮没有新增头部/手部权限、没有修改共享注册，也没有改写旧V2。

## 为什么近远臂需要单独审阅

原有nearest-anchor分段只是粗提示，部分近肩、抗锯齿轮廓甚至U领内的脖子被标成far arm。因此没有把这些标签当作准确人体分层，也没有删除它们来伪造“零变化”。

九个前伸姿势保留独立审阅的近臂原生轮廓与局部远臂恢复范围。34/51旧横袖留下的奶白月牙被恢复成原片橙色后臂；38/50旧悬空边被清理。其余衣料覆盖的粗far标签区域本来就被旧袖覆盖，不能把“修改旧衣料”误报为“重新画了远臂”。报告分别列出原source恢复、旧衣料变化和新增遮挡；此前可见、alpha至少128的far提示像素没有新增遮挡。

- [34：原图／旧版／新版／恢复范围](review/far-proof-native-34.png)
- [38](review/far-proof-native-38.png) · [51](review/far-proof-native-51.png)
- [原生轮廓与遮罩](../../../artwork/core-look-continuity/side/proof/) · [source保护报告](source-integrity.json)

粉线是审阅近臂轮廓，青色是局部远臂source核对区域，绿色标出旧布料移除后恢复source的像素。这些是补绘取证，不是替换运行时骨骼或放宽导入权限。

## 技术验收与美术边界

实际生产路径通过102帧合成，恰好18帧修改、84帧保持；保存重开和独立CharacterPack全部原生像素一致，femaleV6元数据与锚点保留。所有18帧拟合预览也与实际合成器RGBA一致。[原生预览核对](native-runtime-match.json)。[独立容器解码](export-container-check.json)另行检查实际导出包的锚点/帧ID，以及12个生产GIF和6个对比GIF的全部帧数、单次/循环标记与累计厘秒时长。

完整头手保护区、下装和鞋子没有新改动；原本不透明的source人体区域没有产生新透明洞。原source、注册、旧衣物与已发布权限均保留。技术检查验证保存和播放忠实性，并不等同于每个接缝都已完美。

独立解码审阅认为：84→41袖型差异有明确改善，18帧循环及51→34没有新增袖翼或尖刺；34→55、40→54、46→57更接近同一款衣服。**源头部角度、躯干倾斜和手臂姿势切换仍可见**，本轮没有重画人体去隐藏这些问题。48→49的衣料折痕方向变化仍能分辨；旧walk27/32仍是更宽的袖型，未在本轮自动扩大重绘。其他旧领口、衣摆、腰臂补片也未宣称修复。

## 复现

```sh
python scripts/core-continuity-side-fit.py --package
python scripts/core-continuity-side-integrity.py
node --expose-gc scripts/core-continuity-side-runtime.mjs
python scripts/core-continuity-side-present.py
python scripts/core-continuity-side-export-check.py
```

实际项目和CharacterPack验证文件写入 `/tmp/core-continuity-side/`，避免在仓库重复嵌入原source。可复用的新独立服装ZIP、必要原生图、报告和GIF保存在本目录；未发布中间试稿为内建资产。
