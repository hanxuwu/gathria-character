# 女版新领型入口与缩略图

新增两个独立服装预设，保留既有服装、预设、默认选择和全部 52 张历史缩略图。

| 预设 | 实际选择的服装 | 原尺寸透明 PNG |
| --- | --- | --- |
| `day-raised-collar` · Coral raised neckline | `core-coral-raised-collar-v1` | [704 × 1056](native/female-day-raised-collar.png) |
| `wedding-raised-collar` · Ivory raised neckline | `core-ivory-raised-collar-v1` | [704 × 1056](native/female-wedding-raised-collar.png) |

这两张站姿图使用新 ZIP 调用生产 `createWardrobeCompositor.renderFrame` 重新生成，选择 idle 的第 0 帧、朝右、原始头部，经 `encodeSourceRgbaPng` 输出；随后由 Chromium 156 Canvas 等比缩小至 176 × 264，保留透明度。没有复制旧 PNG 来冒充新的服装来源，也不是实际 UI 点击下载。

新领型只修订九个跳跃姿势，因此站姿像素与各自旧版一致属于预期结果。领口改善应查看 [实际动作验证](../neckline/runtime-report.json) 和领口邻帧、GIF，不能用这两张站姿图代替动作验收。

[本次生成记录](capture-c62e6c833b21.json)包含实际新包、源人物、注册数据、合成代码、PNG 和缩略图的 SHA-256。[保留与绑定核对](final-bindings.json)检查旧 52 行及其图片未变、新选项与当前目录的 SHA 一致。

```sh
PLAYWRIGHT_BROWSERS_PATH=/tmp/core-look-followup/pw-browsers \
  node scripts/core-look-thumbnails.mjs \
  --evidence-dir docs/core-look-followup/thumbnails
npx vitest run src/wardrobe/outfit-previews.test.ts src/wardrobe/catalog-budget.test.ts
```

生成器仍默认写入原目录；本批通过新增 `--evidence-dir` 参数独立记录。只有目录中尚未生成的预设会被处理，无新增时不改写文件。
