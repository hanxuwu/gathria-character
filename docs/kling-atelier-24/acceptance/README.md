# Atelier 24 生产验收

本批使用 `946272fb` 已有的原视角人物源、运行时、外观库和服装版型。每组的六套设计经原生困难姿势目视确认、完整素材生成并冻结 `release.json` 后才开始验收。男版每套 88 个源姿势，女版每套 96 个；四组完成时是 24 套、2,208 个独立源姿势。结果以最终生成的报告为准，不预先标记通过。

最终 [collection-summary.json](collection-summary.json) 已记录全 24 套／2,208 源姿势通过，并重新核对四组 release、37 项实际代码／依赖指纹、输入素材、原生 PNG、临时帧、工程与独立导出 ZIP。恰好 24 张衣物单独原生 0 帧由缩略图与 UI 复核共用，没有重复保存。

```sh
node --expose-gc scripts/verify-kling-atelier-24.mjs --group male-day
node --expose-gc scripts/present-kling-atelier-24.mjs --group male-day
python scripts/present-kling-atelier-24-overviews.py --character both
```

其余组名为 `male-evening`、`female-day`、`female-evening`。`--items <id>,<id>` 可以验证已冻结组内的部分设计，产生明确的部分汇总；`--reuse-valid` 只复用当前代码、完整输入签名和实际产物哈希均一致的已通过结果。六格 GIF 必须等待完整六套汇总，十二套原生总览必须等待对应男女两组完成。

## 冻结与可复用工具

本批入口是三个短脚本，实际逻辑位于 `scripts/lib/kling-collection-verify.mjs`、`kling-collection-present.mjs`、`kling_collection_overviews.py`。旧 capsule 脚本及产物保持原样。

验收指纹包括入口和 shared verifier、包清单，以及生产合成／工程导入导出／PNG／CharacterPack／外观／动作模块实际依赖图中的本地文件。每套完整记录源、registration、供体、真实旧版型、所选衣物和外观库哈希。代码与输入在运行结束时再次核对，组 release 也必须保持原字节。目录可追加新衣物记录；旧源绑定、裤鞋和外观库不能在验收中改变。

展示工具与原生验收指纹分开，避免修改图鉴文字就使整套原生证据失效；它们各自记录入口与 shared engine 哈希，并在展示前重新核对当前 release、summary、report、输入文件和运行时代码。原生验收启动后不要格式化或修改其入口与 shared verifier。

## 每套检查

1. 对照实际声明的旧版型，检查 atlas 布局、每个 alpha、ownership PNG 字节和头手／领口权限。相同冻结旧版型的已解码 alpha 可在组内缓存，当前新衣物仍逐像素检查；每套输入哈希仍单独复核。
2. 使用真实生产合成器遍历全部 88／96 个源姿势。衣物单独合成时，所选 ownership 之外的源 RGBA 必须完全不变，生产头手保护检查必须通过。
3. 配上明确记录的已有发型、发色和表情，遍历全部原生姿势并记录 RGBA 哈希。保存可编辑工程、重新导入，再逐帧检查；独立 CharacterPack 必须按实际 atlas 矩形读回所有帧并逐像素一致。源绑定动作、帧序、帧率、单次跳跃、profile 和平移后的锚点也要一致。
4. 记录原生站姿与必要困难帧，另生成固定四分之一显示尺度的临时帧，供实际动作图鉴使用。报告记录运行时长，技术通过与美术目视复核分开报告。

男版展示循环使用 `side-part / espresso / gentle-v2`、`soft-curls / chestnut / gentle-v2`、`airy-tousle / chestnut / joyful-v2`；女版使用 `soft-bob / chestnut / gentle-v2`、`ribbon-pony / copper / joyful-v2`、`romantic-waves / espresso / gentle-v2`。这些是图鉴配方，衣物预设不会强制替换用户的发型或表情。

## 原生缩略图与临时产物

衣物单独合成的 `renderFrame(0)` 只保留一份，用默认 `encodeSourceRgbaPng` 写到：

`docs/kling-atelier-24/thumbnails/native/{gender}-{presetId}.png`

每套 `report.nativeThumbnail` 记录 `file`、`sha256`、`width`、`height`、`frameId: 0`、字节数；`nativePreviews` 中的 `clothes-only` 项指向同一文件。工作台缩略图从它派生，浏览器下载与它做字节对照，不再次重复存放衣物单独站姿。

完整可编辑工程、独立 CharacterPack 和全部四分之一显示帧只保存在 `.review-tmp/kling-atelier-24/`，不把几十份大 ZIP 复制到 Git。报告保留文件 SHA 和字节数；清理临时目录后不能继续复用缺失的证明文件，需要重跑。

图鉴每组六套固定锚点排版，生成左右两张 GIF；男女各有一张十二套原生 1× 总览。待机、走路、跑步、跳跃、庆祝保持真实源帧序与节奏，动作之间明确切换。循环片段播放两整轮，跳跃只播放一次；这不是新的跨动作平滑衔接实现。GIF 使用共享调色板和显示缩放，原生 PNG 与独立导出保持完整透明主体与原生像素。
