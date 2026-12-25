# Studio32 生产验收

本批有四组，每组八套：`male-day`、`male-evening`、`female-day`、`female-evening`。男版每套检查88个原生源姿势，女版96个，全部完成时为32套、2,944个独立服装姿势；衣物单独合成和发型／表情混搭是两个检查阶段，不重复计入姿势总数。最终是否通过，以实际生成报告为准。

本次[最终技术汇总](collection-summary.json)已完成32套、2,944个姿势的检查，并重新绑定当前发布目录、实际保存工程与独立包。最大独立包为66,903,576字节，保持原64MiB上限。city供体路径规范化之后还做了[完整生产重验及前后字节对照](../validation/city-path-production-parity.json)，输出画面和两个导出ZIP完全相同。工作台交互、美术审阅分别由集合主报告记录。

```sh
node --expose-gc scripts/verify-kling-studio-32.mjs --group male-day
node --expose-gc scripts/present-kling-studio-32.mjs --group male-day
python scripts/present-kling-studio-32-overviews.py --character both
python scripts/summarize-kling-studio-32.py --stage all
```

## 冻结与并行

先由美术作者固定生成图、衣布取样定义和生成器，经原生困难姿势审阅，再生成与批准原型一致的全部88／96姿势。只有收到明确的最终 `release.json` freeze，才开始该组生产验收。目录容量适配也须先冻结；源PNG、合成器、工程格式和动作不因此修改。

本批使用独立v2工具：`scripts/lib/kling-collection-verify-v2.mjs`、`kling-collection-present-v2.mjs`、`kling_collection_overviews_v2.py`，旧Capsule／Atelier脚本与证据保持原字节。三个新入口固定本批每组8套、GIF四列两行、总览四列四行；工具核心按配置计算数量和布局。

不同组可并行。若拆分同组，须在启动时用 `--items id1,id2` 指定互不重叠的衣物；单套报告和临时目录不允许同时写入。部分汇总使用排序ID集合的短哈希文件名，避免长ID列表超过文件系统限制。全部分片成功后，运行完整组的 `--reuse-valid` 进行统一汇总。只有签名、当前源／衣物／外观／依赖代码以及所有实际产物哈希完全相同，才复用已通过报告。

每次组运行先将该汇总标为未完成；验证失败不能留下当前组的旧成功标记。实际开始重算一套时，其报告也先置为 `passed: false`。最终报告只在所有该阶段检查通过后写入。SSR工具同时禁用HMR与WebSocket服务，避免并行工具占用24678端口。

## 全帧技术检查

1. 对照声明的旧版型，检查所有atlas布局、RGBA alpha、ownership PNG字节、头手保护与领口权限。新衣物每套都实际解码；缓存仅复用不可变旧版型的alpha与遮挡数据。
2. 使用真实生产合成器遍历全部源姿势；衣物单独合成时，所选ownership之外的源RGBA必须完全不变。保存每帧RGBA哈希与检查的源像素数。
3. 配上明确记录的既有发型、发色、表情，再遍历每一原生姿势。保存可编辑工程、重新导入并逐帧比较；独立CharacterPack按实际atlas矩形逐帧读回，必须与合成器RGBA一致。源绑定动作、帧序、帧率、单次跳跃、profile和外观画布平移后的锚点也必须一致。64MiB角色包上限与原工程的嵌入限制不变。
4. 验收指纹来自实际生产模块的依赖图，包括合成、工程读写、PNG、CharacterPack、外观与动作。所有源／取样图／服装／外观输入及代码在运行结束时重新核对；组release也必须保持原字节。新目录条目可以追加，旧源和实际选中裤鞋、外观库不能在验收途中改变。

男版展示配方轮流使用 `side-part / espresso / gentle-v2`、`soft-curls / chestnut / gentle-v2`、`airy-tousle / chestnut / joyful-v2`；女版轮流使用 `soft-bob / chestnut / gentle-v2`、`ribbon-pony / copper / joyful-v2`、`romantic-waves / espresso / gentle-v2`。它们只用于图鉴展示，服装预设不会强制改变用户当前发型或表情，也不代表所有可能外观组合都经过人工审阅。

## 预览与临时产物

衣物单独的原生0帧用默认 `encodeSourceRgbaPng` 编码，仅保存一份到：

`docs/kling-studio-32/thumbnails/native/{gender}-{presetId}.png`

报告的 `nativeThumbnail` 保持 `stage: clothes-only`、`frameId: 0`、`presetId`、尺寸、字节数、SHA。工作台缩略图由这份真实生产PNG派生，实际浏览器下载另作字节比较；不保存重复的衣物单独0帧。每套还保留混搭站姿、跑步和三个跳跃困难姿势的少量原生PNG，便于人工看清接缝。

完整工程、独立角色包和全部四分之一显示帧保存在忽略目录 `.review-tmp/kling-studio-32/`，不复制几十份大ZIP到Git。报告记录文件哈希和字节数；临时产物缺失时不能复用旧验证成功，需要重新生成。

每组八套在固定网格中呈现左右两张GIF，使用同一调色板、固定四分之一显示比例和源锚点；数字与名称不随人物镜像。工具读回每一编码GIF帧检查时长和每个角色面板的左右反射。待机、走路、跑步、跳跃、庆祝使用实际源动作，循环片段播放两整轮，跳跃仅一次，GIF容器不无限循环。动作之间明确切换，不声称新增跨动作插帧或平滑过渡。

男女原生1×总览各有16套，文件为 `review/male-16-looks.png`、`review/female-16-looks.png`。人物图不缩放、不裁头，仅做固定整数锚点排版与图外标题。

最后的集合汇总须在32套生产报告齐全、目录正式发布后运行。汇总工具重新读取全部输入／依赖代码／服装／实际工程与独立包的SHA，解码保留的原生PNG核对RGBA，并确认每套恰好保留五张混搭预览。它还逐项核对当前发布目录的预设、所选服装URL与SHA确实对应通过的产物，最后绑定八张GIF和两张原生总览。失败时总表先标为未通过，不能把旧集合成功状态视为本轮结果。

技术通过与美术效果分开报告。GIF与原生图仍需实际审阅袖根、腰线、裙摆及发型边缘；保留旧版型压缩、源模糊等限制，不以像素一致代替“所有褶皱自然”的结论。
