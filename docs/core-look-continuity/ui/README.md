# 最终生产版 UI 验证

本目录验证的是最终 Vite production build（`http://127.0.0.1:5192`），浏览器为 Chromium 156。没有 mock、注入页面状态或替代下载文件。

| 场景 | 实际 UI 检查 | 独立导出 |
| --- | --- | --- |
| 女版原视角婚纱 | native109 原头部；soft-bob＋joyful-v2 混搭；实际下载 PNG／工程；全新 browser context 导入后精确恢复选择和画布 | UI 下载 CharacterPack 全 96 帧 RGBA 与 compositor 一致，动画／锚点／gameplay 元数据一致，独立播放器加载 jump109 |
| 女版侧视日常 | native41 先选旧 V2，再点日常返回 V3；两版实际 PNG 各自与 compositor 精确一致且确实不同；保存重开后画布和 PNG 相同 | UI 下载 CharacterPack 全 102 帧 RGBA 与 compositor 一致，单次跳跃 gameplay 元数据一致，独立播放器加载 run41 |

两项均通过，没有页面或 HTTP 错误。`report.json` 和 `side-browser-check.json` 记录实际下载字节的 SHA；`capture-bindings.json` 绑定执行脚本、报告、截图和透明 PNG 的 SHA。

`native/` 保留四张未修改的真实 UI PNG 下载。工程／CharacterPack 下载在临时目录中完成验证，没有将 约 160MB 临时 ZIP 再复制进仓库。GIF 和独立的全流程验收见相邻 `acceptance/`、`side/` 与 `neckline/`。

`old-v2/` 额外保留旧 V2-only 工程的真实恢复证据：该项是在开发服务 5196 执行，应用源码 SHA 与本轮最终源码一致，不能把它描述为生产版测试。导入旧工程后「原人物 → 日常」仍使用 V2，不会请求或自动升级为 V3。

复跑生产验证（需先完成 production build 并启动 preview5192）：

```sh
PLAYWRIGHT_BROWSERS_PATH=/tmp/core-look-followup/pw-browsers CORE_UI_ORIGIN=http://127.0.0.1:5192 node docs/core-look-continuity/ui/check.mjs
PLAYWRIGHT_BROWSERS_PATH=/tmp/core-look-followup/pw-browsers CORE_UI_ORIGIN=http://127.0.0.1:5192 node docs/core-look-continuity/ui/side-check.mjs
```

范围限制：原视角只验证这一组发型／表情，侧视验证原头部；不代表所有混搭组合均完成美术验收。生产画布含背景、地面参考和缩放，因此对保存重开比较实际画布，对原始像素另用 PNG 和 CharacterPack 逐帧比较。技术一致性通过不等于没有任何美术瑕疵。
