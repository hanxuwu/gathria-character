# 核心造型增量缩略图

为新增原视角 preset 增量补齐真实站姿预览，原有 47 行索引、缩略图、原生 PNG 及其来源记录保持不变。当前共 52 套。

| 角色 / preset | 真实选中服装 | 原尺寸透明 PNG |
| --- | --- | --- |
| 男版 `day-joined-sleeve` | `teal-camp-shirt-v5` + `ochre-chinos-v1` | [704 × 1056](native/male-day-joined-sleeve.png) |
| 女版 `day-reviewed-arm` | `coral-daydress-v9` | [704 × 1056](native/female-day-reviewed-arm.png) |
| 女版 `wedding-reviewed-arm` | `ivory-wedding-dress-v9` | [704 × 1056](native/female-wedding-reviewed-arm.png) |
| 男版 `wedding-core-cuff` | `navy-core-cuff-v1` + `navy-suit-trousers-v1` + `brown-shoes` | [704 × 1056](native/male-wedding-core-cuff.png) |
| 女版 `wedding-core-waist` | `ivory-wedding-dress-v10` | [704 × 1056](native/female-wedding-core-waist.png) |

[本批来源与输出哈希](capture-ba4942c252c7.json)记录实际读取的源人物、注册数据、每个所选服装包，以及合成代码、原生 PNG 和缩略图的 SHA-256。没有通过复制旧缩略图补齐新 ID。

第二批只增加男版婚礼袖口修订：[来源与输出哈希](capture-4acbd15d92ba.json)。此前 50 行保持不变，女版仍绑定 V9。

第三批独立增加女版婚礼 V10：[来源与输出哈希](capture-a0ad7b6de052.json)，保留 V9 行。V10 本次站姿与 V9 输出像素一致，仍通过真实 V10 包重新合成并记录其独立 bank SHA；没有复用 V9 身份。

[最终绑定核对](final-bindings.json)逐一校验五个新增 preset 与当前 catalog 的 source、registration 和每个所选服装包一致，同时核对原有 47 行、历史元数据及所有原生 / 缩略图片哈希未变。

生成过程调用生产 `createWardrobeCompositor.renderFrame`，选择 idle 的第 0 帧、朝右、原始头部，使用与工作台“Save current PNG”相同的 PNG 编码路径。此批通过脚本调用合成器，**不是 UI 点击下载**。随后由浏览器 Canvas 在完整画布上等比缩小至 176 × 264，保留透明度；没有裁切、补绘或改变人物重心。新增行各自记录 `captureMethod`，历史索引原有 UI 捕获说明保持不变。

```sh
CHROMIUM_PATH=/usr/bin/chromium node scripts/core-look-thumbnails.mjs
npx vitest run src/wardrobe/outfit-previews.test.ts
```

脚本只处理 catalog 中尚未出现在索引的非空服装 preset，重跑且无新增时不写文件。新增候选需使用新的 preset ID；本脚本不会替换已有行来掩盖旧来源变化。若生成期间 catalog 或索引被另一操作修改，会停止并要求以最新状态重跑。

检查：每批完成后两项既有预览测试通过；47 行历史记录与两类图片哈希均保持一致；重跑无变更；人工查看五张新增缩略图均为对应服装；`git diff --check` 通过。站姿预览不代替连续动作和衣服接缝验收。
