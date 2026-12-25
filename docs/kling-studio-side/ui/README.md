# 实际工作台检查

这里的截图来自生产构建的 `workbench.html`，使用真实素材与真实下载按钮。

- [男版日常页面](male-studio-day-desktop.png) · [控制区](male-studio-day-controls.png)
- [男版礼服页面](male-studio-evening-desktop.png) · [控制区](male-studio-evening-controls.png)
- [女版日常页面](female-studio-day-desktop.png) · [控制区](female-studio-day-controls.png)
- [女版礼服页面](female-studio-evening-desktop.png) · [控制区](female-studio-evening-controls.png)
- [男版发型与裤装混搭，保存重开后](male-mixed-reopened-stage.png)
- [女版发型与裙装混搭，保存重开后](female-mixed-reopened-stage.png)
- [逐项报告](report.json)

报告检查四组 32 套的真实选择与原生 PNG 下载；男女各一个混搭项目通过保存按钮导出，在全新浏览器上下文中重新导入，再通过按钮导出 CharacterPack。独立读取导出图集后检查全部原生帧、锚点和动作元数据，包含默认单次跳跃。

同款跳转保留入口款式，在异步素材加载之前捕获链接参数；工具切换后仍使用各自保留的草稿。对照链接不会复制发型或未保存的临时搭配。390 px 截图用于检查页面没有横向溢出，不代表所有设备都已测试。

重现：先 `npm run build` 并在另一个终端运行 `npm run preview -- --host 127.0.0.1 --port 5291 --strictPort`，再运行：

```bash
CHROMIUM_PATH=/usr/bin/chromium node --expose-gc scripts/capture-studio32-side-ui.mjs
```
