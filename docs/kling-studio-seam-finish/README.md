# Studio 侧视男装 V5：右侧袖口修订与领口复核

本轮修正 16 件男装在 **65–90 帧**的画面右侧袖口：释放误盖前臂的旧衣片，让袖口沿上臂倾斜；清掉 81、84 帧前臂附近残留的小布片，并接续 73 帧的袖口白边。使用原有服装图里的袖片和原片皮肤，人物脸型、身体、头发、关节、动作顺序和速度不变。每件其余 81 帧保持 V4 原始 RGBA 与覆盖掩码。

逐帧复核发现，直接启用完整修订会让 65 帧白边突然出现，90→91 也有新的袖长回跳。因此最终版在 65–67、88–90 收敛袖口位置和纹理强度，逐步接近边界外的原覆盖。覆盖轮廓没有交叉淡化，64/91 始终不改；这一处理减轻新增跳变，不声称消除了原片与旧衣片的全部连续性问题。定位与端点参数见[局部控制记录](../../artwork/kling-studio-seam-finish/sleeve-controls.json)。

## 逐帧对照

对照左列是 V4、右列是 V5。两版均由当前生产合成器重新读取各自独立素材包生成，使用相同原片、定位、裤鞋和原始发型。没有依赖上次会话遗失的临时导出，也没有将作者工具中的预览冒充产品导出。

- `acceptance/<look>/report.json`：每款全部 107 帧的前后像素哈希、保存重开、内嵌素材和独立 CharacterPack 解码核对。
- `release/<garment>/audit.json`：每帧修改范围、释放覆盖、保护区域与原始素材绑定。
- `review/`：实际生产帧生成的接缝特写、边界帧和同时间轴跑跳对比。
- `ui/`：构建后的工作台截图、按钮下载及 V1–V4 兼容检查。

直接查看：[水手装关键帧](review/studio32-chalk-sailor-native-keyframes.png)、[全部 16 款第 81 帧](review/all-sixteen-native-81.png)、[单次跳跃特写](review/seams-jump-before-after-right.gif)、[跑步→跳跃→跑步向右](review/outfits-run-jump-run-before-after-right.gif)／[向左](review/outfits-run-jump-run-before-after-left.gif)。

另有 [64→65 原片边界](review/source-boundary-64-to-65-before-after-right.gif)及 [90→91 原片边界](review/source-boundary-90-to-91-before-after-right.gif)，保留原帧序、24 FPS、单次播放。这两段是连续原片检查，后者包含未修订的第二次跳跃，不能与产品单次跳跃流程混为一谈。

## 领口检查结论与剩余问题

67 帧颈下的部分缺口是原人物真实皮肤，不是破洞；不能把它涂成衣料。72–90 帧部分领口仍有旧纹理拉伸或折角。尝试延伸躯干 UV、限制到原面料轮廓、只延伸横向映射后，水手领、金边和拼色领出现了新接缝，因此这些候选均未进入 V5。领口像素及覆盖保持原样，不能把本轮称为领口问题已解决。详见[领口审计记录](collar-review/README.md)。

本轮只修画面右侧袖口，保留已认可的衣服款式和左侧 V4 袖片。81/84 帧下巴附近的旧上沿突出、袖根旧折痕、原视频运动模糊及 91–106 帧第二次原始连跳中的旧衣形仍需后续逐姿势精修。技术检查通过不代表每帧造型都已完美。

## 保存、旧版和导出

V5 使用新 ID 与新 ZIP。已有 284 个素材档案及源图、动作配置和 V1–V4 目录由固定哈希保留；新建男装使用 V5，打开旧存档继续使用内嵌版本。混合嵌入新旧版本时，仍尊重已保存的明确选择，不静默升级旧作品。

工作台路径：`workbench.html?character=male&mode=side-view&collection=studio-day&look=studio32-chalk-sailor`。

## 最终验证结果

[验证汇总](verification.json)绑定最终素材、生产报告、页面验收和[有限范围的目视复核](review/visual-review.json)。首尾帧收敛后重新执行了以下检查：

| 检查 | 结果 |
| --- | --- |
| 局部像素与历史保留 | 16 件 × 107 帧通过；416 个局部修订组合，1,296 个完全未改组合；旧 284 个素材档案、源图、定位与动作数据保持一致 |
| 生产合成、保存重开、独立 CharacterPack 解码 | 全部 1,712 帧通过；内嵌衣物字节、确定性重存、锚点和动作元数据一致 |
| 实际页面下载 | 全部 16 套；192 张修订关键帧 PNG + 16 张待机 PNG 与生产证据一致 |
| 混搭与旧版 | 发型／裤子混搭在新会话恢复左向暂停跳跃；107 帧独立导出一致；V1–V4 各 107 帧重存与导出一致，替换衣物下载为 0 |
| 构建与回归 | TypeScript 和生产构建通过；85 个文件、1,065 项单测通过；5 项 Studio／保存恢复浏览器回归通过；27 项保留规则夹具通过；目录及格式检查通过 |
| 展示证据 | 5 张原生帧对照板、6 段 GIF；动作顺序和帧率元数据保持原样，目视结论不等于所有混搭均无穿帮 |

真实页面验收见 [UI 报告](ui/report.json)及[混搭重开画面](ui/male-mixed-reopened-stage.png)。本轮未重跑完整浏览器套件。两次早期验收脚本中止及其修正原因在汇总中单独说明；最终通过数只统计完整重跑结果。

16 件最终 ZIP 共 37,395,334 字节，V4 对应包共 37,674,914 字节。目录保持 142 件原始逻辑服装，包含历史修订的素材档案增至 300 件。

```sh
python scripts/studio_seam_release.py --pixels
python scripts/inventory-wardrobe-coverage.py --check
python scripts/verify-wardrobe-finish-preservation.py
node --expose-gc scripts/verify-studio-side-seams.mjs --collection studio-day
node --expose-gc scripts/verify-studio-side-seams.mjs --collection studio-evening
python scripts/present-studio-side-seams.py
CHROMIUM_PATH=/usr/bin/chromium node --expose-gc scripts/capture-studio-side-seams-ui.mjs
```

UI 检查需要先构建并在本机 5291 端口运行预览服务。完整原生帧、项目和 CharacterPack 位于 `.review-tmp/kling-studio-seam-finish/`；仓库只提交核对报告、关键帧与审阅对照。V1–V4 回归存档由固定历史素材新构造并明确标注，不声称是用户曾保存的文件。
