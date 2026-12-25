# 风格系列：实际工作台检查

启动项目后打开 `workbench.html?character=male&mode=wardrobe`，女版将 `male` 改为 `female`。在 **Your outfit** 下点 **风格系列 · 16 套**，选择新款缩略图；前两批仍可通过 **新衣橱 · 12 套** 和 **新套装 · 12 套** 查看。

选择衣物后可以继续修改发型、发色和表情。**Save current PNG** 下载当前原生透明帧；**Save wardrobe** 保存可编辑工程，**Reopen wardrobe** 恢复；**Export CharacterPack** 将完整人物导出到独立播放器。

## 实际画面

|                | 男版                                                                    | 女版                                                                        |
| -------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 新款列表       | [桌面](male-new-outfits.png) / [完整图鉴](male-new-outfits-gallery.png) | [桌面](female-new-outfits.png) / [完整图鉴](female-new-outfits-gallery.png) |
| 当前角色       | [预览](male-selected-preview.png)                                       | [预览](female-selected-preview.png)                                         |
| 手机宽度入口   | [390px](male-mobile-collections.png)                                    | [390px](female-mobile-collections.png)                                      |
| 混搭后重新打开 | [实际画面](male-fresh-reopen.png) / [透明原图](male-mixed-native0.png)  | [实际画面](female-fresh-reopen.png) / [透明原图](female-mixed-native0.png)  |
| 独立播放器     | [实际导入](male-independent-player.png)                                 | [实际导入](female-independent-player.png)                                   |

## 验证范围

[report.json](report.json) 是运行 `scripts/capture-kling-studio32-ui.mjs` 的实际结果，只有全部检查完成才写入 `passed: true`。脚本使用生产构建页面，点击32个真实预设，对照每套已验收的原生站姿检查画布和下载PNG。它还检查筛选不会预加载所有新衣物包、不会改变当前人物，旧系列入口仍然可用，390px视口没有横向溢出。

男女各选一套与已有头发、发色和表情组合，通过真实按钮保存工程，在全新浏览器会话中重开，再导出完整CharacterPack。导出包中的全部88/96帧与生产合成器逐像素比较，同时检查动作配置和锚点；独立播放器另做实际加载检查。其余每套的完整原生帧、保存与导出检查见 [生产验收](../acceptance/README.md)。

技术像素一致不等于所有困难姿势的服装褶皱都自然。实际美术效果请同时查看 [四组左右GIF（共8张）和两张原生总览](../README.md)。

复现：先完成本批素材发布、生产验收和缩略图生成，再执行 `npm run build`，以 `npm run preview -- --port 5290 --strictPort` 启动页面，然后运行：

```sh
node --expose-gc scripts/capture-kling-studio32-ui.mjs
```

可用 `STUDIO_UI_ORIGIN` 指定其他本地预览地址。浏览器下载的完整工程与角色包保存在忽略目录 `.review-tmp/kling-studio-32-ui/`，报告保留工程与角色包SHA，以及角色包字节数；本目录只提交截图和必要的透明原图。
