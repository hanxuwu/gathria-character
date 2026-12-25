# Studio 侧视男装：连续姿势中的袖形与衣摆 V4

本轮修正 16 件侧视男装在下蹲、起跳和落地时的明显袖形问题。V3 已经处理局部漏孔，但一些袖口仍被截成直角；原先衣摆 UV 停在腰线，把同一行布料继续向下拉长。

新版本针对 **58–90 这 33 个连续原生姿势**重新定位画面左侧可见袖片，用原有服装图上的袖口、折痕和面料覆盖真实上臂轮廓。下摆纹理以衣服实际下缘为终点。每件服装其余 74 帧逐像素保留 V3，包括现有站立、走路和常规跑步循环；没有改变人物、共用关节、动画节奏或跳跃次数。

## 实际导出对比

左边为 V3，右边为 V4：

- [单次跳跃肩袖特写 GIF](review/sleeves-jump-before-after-right.gif)
- [起跳同帧对比](review/takeoff-before-after.png)
- [完整跑步 → 跳跃 → 跑步，向右](review/outfits-run-jump-run-before-after-right.gif)
- [相同流程向左](review/outfits-run-jump-run-before-after-left.gif)
- [工作台里的发型、裤子混搭](ui/male-mixed-reopened-stage.png)

预览来自生产合成器的实际原生 PNG，并与独立 CharacterPack 解码结果核对。特写跟随原有脖子位置裁切、整数 2 倍放大；全身使用固定半尺寸。基本跳跃只播放一次，整段流程 GIF 可循环审阅；向左是镜像，不是新相机素材。

## 如何打开

最新工作台：

`workbench.html?character=male&mode=side-view&collection=studio-day&look=studio32-chalk-sailor`

选择「侧视」→「风格系列 · 日常旅行 / 节庆礼服」，新加载的男装显示「姿势修订」。刷新旧页面后新建或载入对应组。V1、V2、V3 已保存项目继续使用各自内嵌的版本，不会自动改变旧作品。

## 具体方法和边界

- [服装局部定位](../../artwork/kling-studio-pose-fit/controls.json) 记录原片、共用定位哈希、手工检查的袖顶与两个袖口端点，以及各件服装的真实袖口顶点。中间帧在相对脖子的坐标中做 PCHIP 插值。这些是服装拟合点，不是新的身体关节。
- 下蹲时共用定位的 near/far 标签并不总对应画面左侧那条手臂，因此不会直接把标签当成准确的袖片方向。
- 新袖口遵循原片可见手臂轮廓，布料最多外扩两个原生像素。缩短旧袖片时恢复的是原视频皮肤，没有补画人体。袖根继续连接既有躯干布料；遮挡处属于布料补齐，不声称恢复了原视频隐藏图层。
- 下摆修正只在原背心覆盖的躯干布料内，明确排除袖片和恢复出来的手臂，防止衣摆花纹画到皮肤上。头、手保护和原背心覆盖保持完整。
- `scope.json`、`release/*/audit.json` 记录每帧范围、增减覆盖、像素哈希及所有作者输入。V1/V2/V3 资产与目录都保留；V4 使用独立文件和 ID。

**改善与剩余问题分开判断：**直角袖片、过大的横向袖片和腰线下的重复纹理有改善。画面右侧袖片、领口旧折角以及原视频运动模糊仍有局限；第二次原始连跳的 91–106 帧保留旧版，并不宣称这一段也已修好。部分袖根仍能看出绘制折痕的拼接，后续可逐姿势精修；本轮不是布料物理模拟，也没有以变速或插帧掩饰衣服问题。

## 验证

[汇总](verification.json) 分别记录技术检查和视觉检查。实际生产合成、保存重开、独立图集解码检查覆盖 16 件 × 107 帧；其中 528 个服装/姿势组合发生局部修改，另外 1,184 个保持原版精确像素。工作台检查包含 16 套选择、发型与裤子混搭、真实按钮下载、全新上下文重开，以及三代旧存档。

```sh
python scripts/studio_pose_release.py --pixels
python scripts/inventory-wardrobe-coverage.py --check
python scripts/verify-wardrobe-finish-preservation.py
node --expose-gc scripts/verify-studio-side-poses.mjs --collection studio-day
node --expose-gc scripts/verify-studio-side-poses.mjs --collection studio-evening
python scripts/present-studio-side-poses.py
```

完整原生帧、项目存档与 CharacterPack 临时输出保存在 `.review-tmp/kling-studio-pose-fit/`。这里提交关键原生 PNG、逐帧核对记录、GIF 和实际页面截图。技术通过不等于所有姿势的美术都已完美。
