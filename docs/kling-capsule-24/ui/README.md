# 实际工作台试穿与导出

本轮使用生产构建和真实素材，通过 Chromium 156 点击工作台按钮验证；不是离线模拟按钮。详细记录见[report.json](report.json)，复现脚本为 `scripts/capture-kling-capsule24-ui.mjs`。

| 检查 | 实际结果 |
| --- | --- |
| 新套装筛选 | 男、女各12套；每套缩略图加载、选中及衣物槽位正确 |
| 页面预览和PNG下载 | 24套逐一比对生产合成像素；下载PNG与批准的原尺寸缩略图源字节一致 |
| 按需加载 | 初次进入及点击筛选时，新衣物ZIP请求均为0；试穿时才加载所选素材 |
| 发型、表情与换衣 | 男侧分/espresso/gentle-v2、女马尾/copper/joyful-v2；切换套装后选择保持 |
| 保存与重开 | 两个工程在全新浏览器会话导入，预览像素和再次下载的PNG完全一致 |
| 实际按钮导出 | 男88帧、女96帧，共184帧；下载CharacterPack解包后逐帧RGBA、锚点和动作配置精确 |
| 无损压缩路径 | 女粗花呢实测出现优化提示并成功下载66,364,783字节的完整包，保持64 MiB上限 |
| 独立播放器 | 两个实际下载包均在新会话导入，站姿显示成功 |
| 页面及HTTP错误 | 0 |

## 页面截图

| 角色 | 新套装入口 | 完整列表 | 保存重开后 | 独立播放器 |
| --- | --- | --- | --- | --- |
| 男 | [入口](male-new-outfits.png) | [12套缩略图](male-new-outfits-gallery.png) | [实际人物](male-fresh-reopen.png) | [播放器](male-independent-player.png) |
| 女 | [入口](female-new-outfits.png) | [12套缩略图](female-new-outfits-gallery.png) | [实际人物](female-fresh-reopen.png) | [播放器](female-independent-player.png) |

工作台路径为 `workbench.html?character=male&mode=wardrobe` 或 `character=female`。在 **Your outfit** 中点击 **新套装 · 12 套**，也可以搜索具体款名。筛选列表预览保留源人物的原头部；图鉴中搭配的发型和表情需要独立选择。

完整24套、2208个换装帧组合的保存重开与独立导出验证另见[生产合成器验收汇总](../acceptance/collection-summary.json)。本页的真实按钮导出覆盖上述男女两个工程，不把它扩大表述为所有24套都在浏览器里做了完整导出。大工程和完整包留在 `.review-tmp/kling-capsule-24-ui`，仓库记录哈希及必要画面，不重复提交大ZIP。
