# Studio 侧视男装：肩袖材质修订

修复的是上一轮 16 件男版 Studio 侧视上衣的肩袖贴图。抬臂时，旧版把衣领附近的一行纹理拉成肩上的竖条；可见皮肤分区又被当成完整袖片边界，形成突兀的色块。现在袖片使用连续的布料坐标，覆盖已有的肩部衣服像素，并在衣服一侧连接袖根。

沿用现有已绘制服装面料，没有重新生成人物。脸、手、原片、四肢比例、所有透明像素、衣服覆盖范围、动作顺序和速度均保持不变。旧版资产没有覆盖，16 件上衣各新增一个 `-v2` 版本；原视角、女装、裤子和鞋子保持上一版。

## 看实际效果

每组左边是 V1，右边是 V2，使用相同原片帧和动作时钟：

- [跑步肩部放大 GIF](review/shoulders-run-before-after-right.gif)：水手衫、星图上衣、黑白拼色上衣。
- [单次跳跃肩部放大 GIF](review/shoulders-jump-before-after-right.gif)。
- [跑步→跳跃→跑步，全身朝右](review/outfits-run-jump-run-before-after-right.gif)。
- [同样流程朝左](review/outfits-run-jump-run-before-after-left.gif)。
- [抬臂同帧对比](review/raised-shoulders-before-after.png)。
- 16 套实际输出的困难姿势：[第 1 组](review/all-shirts-difficult-poses-1.jpg)、[第 2 组](review/all-shirts-difficult-poses-2.jpg)、[第 3 组](review/all-shirts-difficult-poses-3.jpg)、[第 4 组](review/all-shirts-difficult-poses-4.jpg)。
- [工作台实际显示：混搭头发与裤子、重开后的左向跑步](ui/male-mixed-reopened-stage.png)。

GIF 来自实际生产渲染器导出的 PNG，并与逐帧验收记录核对哈希。肩部特写跟随原有脖子位置裁切，以整数 2 倍放大；全身版本使用固定画布和固定 0.5 倍尺寸。全身 GIF 重复播放整段测试流程；基础跳跃仍是一次性动作，放大跳跃 GIF 也只播放一次。GIF 的 40/50ms 帧时长近似原有 24fps，未插帧或改变节奏。

## 工作台

打开 `workbench.html?character=male&mode=side-view&collection=studio-day&look=studio32-chalk-sailor`。

选择 **侧视 · 横版动作 → 风格系列 · 日常旅行 / 节庆礼服**。新载入的这两组使用肩袖修订版，仍是每组 8 套。若页面早已打开，刷新后重新选择服装组。

已有 V1 项目会继续使用其内嵌素材，不会因导入而自动换成 V2；旧套装按钮和原视角跳转仍可使用。检查新版时请新开工作台，不要重新导入旧项目当作新版。

## 美术结论与边界

已逐款检查 16 件上衣的站立、走路、跑步、下蹲、腾空和抬臂关键姿势。肩部竖条拉伸和大块材质切换得到改善，浅色、深色、拼色款均有前后证据。连续播放另外检查实际导出 GIF。

这次是肩袖材质修订，原有衣服轮廓和遮挡范围没有改变。因此极端下蹲时的压缩、部分腋下小缺口、旧领口的几何折角，以及原视频的模糊边缘仍可能看到；不能把技术检查通过解释为全部服装已经没有穿帮。

## 技术证据

- [发布清单](release.json)：16 个新的 V2 文件及各自 V1 基线、SHA256 和逐帧审计。
- [当前运行目录](catalog.json)：保留全部 32 套逻辑造型，仅替换新建项目中的男装上衣版本。
- `authoring/*/audit.json`：16 × 107 = 1,712 帧的局部变化记录、透明度、保护区和输入哈希。
- `acceptance/*/report.json`：实际合成、保存重开、独立 CharacterPack 图集解码、锚点和单次跳跃时钟。
- `ui/report.json`：实际构建页面的选择、下载、混搭、保存重开和旧 V1 项目检查。
- `review/presentation.json`：GIF 的来源、帧数、时长和文件哈希。

技术结果和视觉边界分别记录在 [verification.json](verification.json)。

复现和检查：

```sh
# 已发布文件禁止覆盖；前两步用于尚未生成 V2 的干净工作区。
python scripts/finish-studio-side-shoulders.py
python scripts/package-studio-side-shoulders.py --group day
python scripts/package-studio-side-shoulders.py --group evening
python scripts/publish-studio-side-shoulders.py

# 已发布版本的只读检查。
python scripts/studio_shoulder_release.py --pixels
python scripts/inventory-wardrobe-coverage.py --check
python scripts/verify-wardrobe-finish-preservation.py
node --expose-gc scripts/verify-studio-side-shoulders.mjs --collection studio-day
node --expose-gc scripts/verify-studio-side-shoulders.mjs --collection studio-evening
python scripts/present-studio-side-shoulders.py
```
