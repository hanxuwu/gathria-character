# 两套新领型的实际浏览器验证

使用生产构建、Chromium 156 和真实资源，通过工作台界面选择服装、发型、表情，下载实际文件，再在全新的浏览器上下文中重开。未拦截网络响应、注入测试素材或替代应用状态。

| 入口 | 实际服装 | 预览 |
| --- | --- | --- |
| 女版 · 珊瑚日常裙 | `core-coral-raised-collar-v1` | [原始头部](female-original-day-native90-original-head-canvas.png) · [Soft bob + Joyful](female-original-day-native90-mixed-canvas.png) · [全新上下文重开](female-original-day-fresh-reopen-canvas.png) · [独立播放器](female-original-day-independent-player-native90.png) |
| 女版 · 象牙婚礼裙 | `core-ivory-raised-collar-v1` | [原始头部](female-original-wedding-native90-original-head-canvas.png) · [Soft bob + Joyful](female-original-wedding-native90-mixed-canvas.png) · [全新上下文重开](female-original-wedding-fresh-reopen-canvas.png) · [独立播放器](female-original-wedding-independent-player-native90.png) |

实际检查结果见 [report.json](report.json)：

- 原始头部及 `soft-bob` / `joyful-v2` 混搭均检查原生跳跃第 90 帧。
- 实际 UI 下载的透明 PNG 与下载项目重建出的合成器像素逐一对应；画布另经过相同的浏览器预乘透明度路径核对，避免将浏览器的半透明舍入误认为资产改变。
- 新上下文重开实际 `.wardrobe.zip` 后，服装、发型、表情、动作和朝向均恢复，再定位同帧验证画布一致。
- 在重开的工作台实际导出 CharacterPack，解出全部 96 帧，逐帧核对合成器，保留动画、锚点和 gameplay 数据，再由独立播放器导入并显示第 90 帧。

下载的项目、原生 PNG 和 CharacterPack 保存在运行环境 `/tmp/core-look-followup/ui-downloads`；报告记录文件大小及 SHA-256。这些临时路径不是供用户下载的发布链接。此目录保留真实页面截图，独立播放器有自己的底色、缩放和参考线，不据此宣称其屏幕像素与工作台相同。

```sh
npm run build
# 另一个终端在 5192 提供 dist 的生产预览后运行：
PLAYWRIGHT_BROWSERS_PATH=/tmp/core-look-followup/pw-browsers \
CORE_UI_ORIGIN=http://127.0.0.1:5192 \
node docs/core-look-followup/ui/check.mjs
```

此验证仅涵盖两套新领型与这一组发型、表情的真实操作流程；连续动作及其他组合另见整体动作验收。肩带侧灰边、少数晚段领口细灰边仍属已知美术限制，技术检查通过不表示全身接缝全部完成。
