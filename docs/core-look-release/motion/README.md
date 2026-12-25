# 核心造型发布：原人物动作验收

本轮沿用已接受的原人物与动作时序，没有修改控制器、源帧、动作配置或默认选择。当前男侧视仍为 V7，女侧视仍为 V6；男侧视补绘落地 V4 保持独立候选。

这份报告先锁定六套核心服装共用的动作基线。下面的 GIF 使用原人物、未选择服装；服装覆盖、混搭、保存重开及工作台实测需结合本轮服装报告验收，不能由本报告代替。

## 实际导出

直接调用项目生产用的 `createWardrobeCompositor`、`buildWardrobeRunJumpSequence` 和 `exportWardrobeRunJumpGif`，每份包含一次跑步 → 一次跳跃 → 恢复跑步。GIF 为单次播放，重新打开即可重播；不是循环跳跃演示，也不是浏览器录屏。

| 来源 | 当前动作版本 | 朝右 | 朝左 | 落地连续原生帧 |
| --- | --- | --- | --- | --- |
| 原视角男版 | original V2 | [GIF](review/original-male-run-jump-run-right.gif) | [GIF](review/original-male-run-jump-run-left.gif) | [逐帧板](review/original-male-landing-board.png) |
| 原视角女版 | original V2 | [GIF](review/original-female-run-jump-run-right.gif) | [GIF](review/original-female-run-jump-run-left.gif) | [逐帧板](review/original-female-landing-board.png) |
| 侧视男版默认 | side V7 | [GIF](review/side-male-run-jump-run-right.gif) | [GIF](review/side-male-run-jump-run-left.gif) | [逐帧板](review/side-male-landing-board.png) |
| 侧视女版默认 | side V6 | [GIF](review/side-female-run-jump-run-right.gif) | [GIF](review/side-female-run-jump-run-left.gif) | [逐帧板](review/side-female-landing-board.png) |
| 侧视男版补绘候选 | landing candidate V4 | [GIF](review/side-landing-candidate-male-run-jump-run-right.gif) | [GIF](review/side-landing-candidate-male-run-jump-run-left.gif) | [逐帧板](review/side-landing-candidate-male-landing-board.png) |

男版默认 / 候选同一时间轴并排：[朝右](review/male-default-vs-candidate-right.gif)、[朝左](review/male-default-vs-candidate-left.gif)。二者同为 77 ticks，使用相同 GIF 延时，没有插帧、变速或按姿势重新居中。并排图仅增加文字和共用展示调色板；上表保留未经二次排版的生产导出。

逐帧板保留完整源画布并统一显示缩放，标签是时间 tick、source frame ID 和控制器动作名。原尺寸透明 PNG 及其哈希均列在 [acceptance.json](acceptance.json)；回到 `run` 标签后仍可能先显示该路线的落地恢复帧，并非标签错配。

## 技术结论

[输入与时序报告](acceptance.json) 的 **774 个场景全部通过**：每个来源的全部 run 帧相位，在 0、1/4、3/4 tick 请求跳跃，分别要求落地后待机、走路、跑步。验证包括：

- 跳跃排队、起跳和落地恢复期间重复请求，不产生第二次跳跃；落地意图被保留。
- 正常返回后再前进两个跑步周期，不出现残留 jump 请求。
- 一次前进 4321.987ms 与不规则浏览器帧间隔分段前进，最终动作、帧、动作时钟及积分时间相同，误差小于 0.000001ms。
- 一次跑跳跑导出按原 run 相位结束，未插入重复首帧充数。

[GIF 独立解码检查](gif-integrity.json) 核对了 10 份原始 GIF 的全部帧、左右方向、单次播放标记和实际编码延时。每帧左右完全镜像，GIF 总时长与原时间轴相差不超过 3.34ms，来源于 GIF 的 10ms 时间精度。

| 来源 | 原始 / GIF 时长 | 单次基础 jump | 测得最大起跳路线等待 |
| --- | --- | --- | --- |
| 原视角男女 | 3291.67 / 3290ms | 39 帧，24fps，不循环 | 322.92ms |
| 侧视男版默认与候选 | 3208.33 / 3210ms | 28 帧，24fps，不循环 | 239.58ms |
| 侧视女版默认 | 3166.67 / 3170ms | 28 帧，24fps，不循环 | 239.58ms |

“等待”是本次采样相位到进入起跳路线的时间，不是所有连续输入相位的数学上限，也不是双脚离地的响应时间；侧视路线还包含原有蓄力准备帧。当前仍采取在合适跑步相位切换的策略。本轮没有为了缩短数字而删掉准备姿势。

## 美术结论与候选取舍

技术检查通过，但不能据此宣布动作或所有服装已经无穿帮。对五份落地逐帧板逐张查看后，当前保留的问题是：

- **原视角男女**：`112 → 55` 从落地半睁眼、双脚支撑变成睁眼跑姿，接下来的 `55 → 57` 身体抬升、摆臂和单腿抬起仍比较明显。已有源帧中的手臂 / 鞋子软边也保留着。这里没有多播一次跳跃或软件重复停帧的证据；差异主要在源姿势与画面本身。
- **侧视男版 V7**：`85 → 88 → 89 → 48` 保留从下蹲抬起身体再进入抬腿跑步的过程，头部朝向和身体支撑方式仍会变化。恢复动作可复现、没有新增停顿，但不能把这些姿势视为物理锁脚。
- **侧视女版 V6**：`80 → 83 → 84 → 41` 同样有抬头、直起身及双脚支撑转单脚的变化；`84 → 41` 的髋部与手臂切换依然可辨。本轮保持已接受素材，不用缩放头部或拉伸腿部掩盖它。
- **男版候选 V4**：把 V7 的恢复 `88、89` 替换为补绘 `107、108`，髋部更低、承重腿更弯，形成另一种进入跑步的姿势。它没有消除源端点 `85` 和 `48` 的头部 / 身体变化，且补绘腰髋与原人物之间仍有造型差别。这是明确的美术取舍，不能由时序测试自动选优。

因此，本轮**不自动提升男版候选为默认**。候选继续独立供同帧、同速审阅；现有默认 V7 / V6 不变。后续若要进一步改善落地支撑和造型连续性，需要专门的美术修订及服装随帧适配，单纯再改控制器等待时间不足以解决。

此处人工视觉检查依据连续原生帧板；完整动态效果可由上方真实导出 GIF 审阅。本报告不把静态逐帧审阅冒充完整主观流畅度验收。

## 复现和复用

```sh
node scripts/core-look-motion-review.mjs
python scripts/core-look-motion-present.py
```

可将已经完成、与对应来源绑定的服装组合交给同一生产导出路径：

```sh
node scripts/core-look-motion-review.mjs --cases /tmp/core-look-cases.json --out docs/core-look-release/outfit-motion
```

`cases` 是数组，每项包含以下字段。URL 为仓库内相对路径，服装 ID 必须与包内 ID 一致；可选的 source / registration SHA 会被严格校验。当前这个脚本覆盖衣服选择，不覆盖头发和面部选择。

```json
[
  {
    "id": "male-daily-side",
    "sourceUrl": "path/to/source.zip",
    "registrationUrl": "path/to/registration.json",
    "sourceSha256": "optional expected SHA-256",
    "registrationSha256": "optional expected SHA-256",
    "garments": ["path/to/top.zip", "path/to/bottom.zip"],
    "selection": {"top": "top-id", "bottom": "bottom-id"}
  }
]
```

`--qa-only` 仅生成时序报告，不导出图片，请使用独立 `--out` 避免覆盖已有完整证据。展示脚本目前排版上述五个默认来源；自定义衣服组合可直接使用生成的原始 GIF / PNG。

源资产、注册数据及生产代码哈希记录在报告中。基线源码为 `e01fada2568bfb42808d6c90d9d89ce2451237a4`；总集合并提交没有改变本报告涉及的运行时。没有新增或修改源人物美术。
