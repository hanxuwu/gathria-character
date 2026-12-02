# 核心造型继续修订

后续已继续修正跑跳袖型和婚纱肩带：[查看最新修订与 GIF](../core-look-continuity/README.md)。本页保留这一轮的素材与验收快照。

这一轮继续修正女版领口与侧视袖口，并完成第一步首次加载优化。仍然使用已认可的 Kling 源帧；脸型、身体比例、动作节奏和旧服装版本保留。

## 从哪里试穿

打开角色库 `index.html` 或工作台 `workbench.html`，展开 **按造型开始**：

- **女版 · 珊瑚日常裙**：新圆领版本 `day-raised-collar`。
- **女版 · 象牙婚礼裙**：新圆领版本 `wedding-raised-collar`。
- **女版 · 侧视日常**：`core-daily` 中的新泡泡袖 `core-side-female-sleeve-root-v2`；旧 `tailored` 搭配仍可独立选择、编辑和保存。

旧版裙装仍可在原工作台选择；普通工作台的默认人物与原始服装不变。这里的卡片选择明确的新版本，不会把旧工程自动升级为新衣服。

## 实际画面

以下前后对比来自生产合成器，左侧为旧衣服、右侧为修订版：

- [珊瑚裙完整跳跃](neckline/review/day-raw-jump-right.gif) · [向左](neckline/review/day-raw-jump-left.gif)
- [婚礼裙完整跳跃](neckline/review/wedding-raw-jump-right.gif) · [向左](neckline/review/wedding-raw-jump-left.gif)
- [珊瑚裙起跳邻帧原生尺寸](neckline/raised-collar/day-takeoff-native-neighbors.png)
- [婚礼裙落地邻帧原生尺寸](neckline/raised-collar/wedding-landing-native-neighbors.png)
- [侧视袖口：跑步 → 跳跃 → 恢复跑步](side/review/gameplay-run-jump-run-comparison-right.gif) · [向左](side/review/gameplay-run-jump-run-comparison-left.gif)
- [侧视袖口：完整原始跳跃段](side/review/raw-jump-before-after-right.gif)

[女版领型的素材、补绘方法与保护边界](neckline/README.md)。两套裙装各有96帧，只修改89–92、99–103；另外87帧保持。新领口是明确补绘的衣服，略微覆盖下颈部，不声称这些像素是准确提取的原始布料，也没有重画皮肤。

[侧视袖口的补绘与实际播放](side/README.md)使用前伸、抬起、放下三种姿势的衣物供体，修正50个原始跳跃姿势，其余52帧保持。抬臂时袖子跟随上臂，袖根单独贴合躯干；保留供体透明度，消除了此前错误的不透明黑边。前臂与远侧手臂仍使用原人物像素，不采纳生成供体的人体。源动作和既有 femaleV6 跑跳恢复路线不变。

## 首次加载

在同一台机器、关闭浏览器缓存的本地生产页面中，六套造型首次就绪耗时减少约 **21%–48%**。改动仅替换有界ZIP解压器；相同素材的首屏画布哈希、下载字节及worker任务数量均一致。仍执行完整导入检查，没有降低分辨率或跳过校验。

这是每套前后各一次的本机配对结果，不能作为所有设备或真实网络的速度承诺。完整方法、逐项数据及75个真实ZIP条目与独立解压器的字节核对见[加载报告](loading/README.md)。性能测量时使用的是上一版六套造型，与这一轮新衣服的美术比较分开记录。

## 验收范围

领型已通过实际合成、全帧保存重开、独立CharacterPack像素核对，以及源头部、手区和alpha检查。完整动作导出的逐帧、方向、单次跳跃与时序记录保存在[当前验收目录](acceptance/)。技术结果不能替代美术审阅。

新领型改善了困难姿势的宽灰边；原肩带灰边、109/111帧的细灰边和源视频姿势差异仍保留。侧视接回旧跑步素材时，袖型仍有宽度差异；53帧的旧腰臂补片也不在本轮修复范围。没有把这一轮写成所有衣服都已无穿帮。首次加载也还有进一步优化空间。

[上一轮六套核心造型与旧验收快照](../core-look-release/README.md) · [历史完整造型集合](../character-collection/README.md)

[技术与美术验收记录](verification.md)

[两套新领型的实际工作台与独立播放器截图](ui/original-browser-readme.md) · [新侧袖的实际工作台](ui/female-side-day-native60-workbench.png)
