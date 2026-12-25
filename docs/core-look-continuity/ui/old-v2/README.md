# 旧 V2 工程恢复验证

这里归档了真实旧版 `.wardrobe.zip` 的浏览器验证，原报告、执行脚本和截图原样保留。

- 测试服务器是 Vite **开发服务 5196**，不是最终 production build。
- 测试时的 `catalog.ts` 和 `SideViewPlayground.tsx` 与最终源码 SHA 一致；见 `archival.json`。
- 导入上轮实际 UI 保存的仅含 V2 上衣＋旧裙的工程，切换「原人物 → 日常」后仍选择 V2，不请求或自动升级到 V3。
- native60 画布和 PNG 完全一致，重新保存后原片、registration、两个服装 bank 和 appearance 的内嵌字节一致。
- 26MB 临时工程与缓存未收录。原执行脚本保留捕获时路径，复跑需要同一份旧 UI 下载（原报告列明 SHA），不能用新工程代替。

本轮最终生产版另由父目录的 `side-check.mjs` 验证新工程内 V2、V3 的实际 native41 渲染，以及保存重开和独立导出；两种验证范围不同。
