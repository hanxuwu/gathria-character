# Studio 侧视男装：袖口与腋下 V3

在上一版肩部布纹修复的基础上，继续修正 16 件侧视男装的局部衣服轮廓。本次重点是抬臂时露出原始皮肤的小孔、袖口的小尖角和台阶状边缘。

修边只限上臂附近。修短衣服时恢复原片中的皮肤；补缝时使用同一件上衣附近已有的布料，属于补齐衣服，不是从视频中准确提取了隐藏图层。补缝同时处理原缺口周围的暗边。原有灰色背心覆盖受到额外保护，避免把原衣服重新露出来。

脸、手、身体姿势、原片、关节定位和动作时钟不变。这一版会局部改变衣服的覆盖范围和抗锯齿透明边缘，不能沿用 V2「全部 alpha 和覆盖范围不变」的描述。V1/V2 文件均保留，新项目使用 V3，旧项目继续使用其内嵌版本。

## 实际输出对比

左侧 V2，右侧 V3，均由实际生产渲染器导出的 PNG 制作：

- [跑步袖口特写](review/cuffs-run-before-after-right.gif)
- [单次跳跃袖口与腋下特写](review/cuffs-jump-before-after-right.gif)
- [抬臂腋下同帧对比](review/axilla-before-after.png)
- [完整跑步→跳跃→跑步，朝右](review/outfits-run-jump-run-before-after-right.gif)
- [相同流程朝左](review/outfits-run-jump-run-before-after-left.gif)
- [实际工作台中的发型与裤子混搭](ui/male-mixed-reopened-stage.png)

基础跳跃仍只跳一次。全身审阅 GIF 重复播放整段流程；肩袖特写跟随原片脖子位置裁切，全身预览保持固定缩放。没有插帧、变速或调整落地衔接来掩饰衣服问题。

## 如何查看

在最新构建中打开：

`workbench.html?character=male&mode=side-view&collection=studio-day&look=studio32-chalk-sailor`

选择 **侧视 · 横版动作 → 风格系列 · 日常旅行 / 节庆礼服**。新载入的男版上衣显示「袖口修订」。旧页面请刷新；重新导入 V1/V2 存档仍会保留原样，避免自动改变已有作品。

## 验证与边界

- `scope.json` 记录 107 个原生姿势允许修正的局部区域和封闭孔洞。
- `release/*/audit.json` 记录每件衣服每帧的补缝像素、覆盖增减、输入哈希和输出哈希。
- `scripts/studio_cuff_release.py --pixels` 独立解码 V2/V3：核对原片、保护区、修正范围、未修改区域和灰色背心覆盖。
- `acceptance/*/report.json` 核对全部 1,712 个造型帧的实际合成、保存重开、独立 CharacterPack 解码、锚点和动作元数据。
- `ui/report.json` 核对实际工作台的选择、混搭、下载、重开，以及 V1/V2 存档无需换素材仍可使用。
- [汇总](verification.json) 分开记录技术验证和视觉评估。

本轮的封闭腋下漏孔与局部袖口边缘有改善。大幅下蹲时的整体衣服压缩、原领口折角、原片运动模糊仍有局限；没有完成布料物理模拟，也不保证所有手工混搭和所有放大倍率都无瑕疵。部分较大的袖形需要单独补绘，不能靠继续扩大平滑范围解决。

只读检查：

```sh
python scripts/studio_cuff_release.py --pixels
python scripts/inventory-wardrobe-coverage.py --check
python scripts/verify-wardrobe-finish-preservation.py
node --expose-gc scripts/verify-studio-side-cuffs.mjs --collection studio-day
node --expose-gc scripts/verify-studio-side-cuffs.mjs --collection studio-evening
python scripts/present-studio-side-cuffs.py
```
