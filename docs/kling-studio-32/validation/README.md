# Studio32 集成与容量检查

本轮新增 32 套原视角搭配：男、女各 16 套，分为四个每组 8 套的发布单元。完整素材覆盖男版 88 帧、女版 96 帧，共 2,944 个服装与源姿势组合。素材发布和实际视觉验收分别记录，以下基础检查不代表新衣服已通过美术验收。

[最终集成报告](integration-summary.json)确认登记资产由 169 增至 201，原视角男版可选衣物 69 件、女版 73 件，目录对应 135 套非裸装预设。此前 169 件资产及其完整清单记录、103 张既有缩略图、1,164 个前两批素材与工具文件保持一致；源素材、关节注册、合成器、PNG 编解码和导出实现没有修改。

[发布后 CI 素材检查](ci-asset-checks.json)记录全部 12 条素材检查及 31 个保护测试复验通过，输入文件在运行期间保持不变。每个命令都有独立日志和哈希。实际浏览器、32 套全帧合成和独立包验收由对应专项报告记录。

## 可选目录与可编辑工程分开限制

目录仅保存按需加载的衣物 URL 和预设。原来的每人物 64 件目录上限无法容纳本轮新增内容，因此将原有校验提取到 `src/wardrobe/catalog.ts`，将该项上限提高至 128。其余校验、同源 URL 处理和按需加载流程保留。

- 单个工程最多嵌入 16 件衣物，工程预算仍为 128 MiB。
- 单件衣物和导出的 CharacterPack 仍遵守原有 64 MiB 预算。
- 目录请求仍受 256 KiB 预算约束。
- 素材解码、身体源、遮挡权限、合成器和动作节奏没有修改。

[容量报告](catalog-capacity.json)记录实际测试结果和文件哈希。边界测试覆盖 65/128 件的最后一个可选项、129 件拒绝、超出旧 64 件边界后仍拒绝坏条目，以及实际工程和 ZIP 导入继续拒绝第 17 件衣物。

[Python 单元测试](python-unit-tests.json)记录实际运行的全部 11 个 CI 测试文件，共 72 个不同测试通过。该次运行使用发布前的空 Studio 注册表；最终注册表写入后，再次执行的 31 个保护测试仅作复验，不重复计入 72 个不同测试。

## 保留此前资产

`artwork/kling-studio-32/preserved-baseline.json` 固定在提交 `1fd9f74b1bbe29bcd347ca9fb08a484b213714ec`，记录此前完整目录和 169 件衣物的哈希。Studio32 使用独立的 `accepted-additions.json` 和保护脚本中的独立 SHA 固定值。旧 Capsule24、Atelier24 注册表与发布、验收、展示工具保持原文件内容。

[发布前全量保护检查](preservation-before-publication.json)实际检查了此前 169 件资产、5 个源包、10 个关节注册文件和固定的权限文件。发布后的素材检查另行记录，避免把发布前的通过结果误当作新素材验收。

新发布器 `scripts/wardrobe_collection_publisher_v2.py` 可配置每组数量和有界的目录容量；Studio32 包装脚本使用每组 8 件、目录上限 128。旧默认配置仍为每组 6 件、目录上限 64。[发布器移植回归](publisher-port-regression.json)记录实际执行旧、新两个引擎对全部 24 套 Atelier 衣物的检查：2,208 帧对应的完整发布计划严格相等，输入文件没有被修改。

最终发布只在四组作者冻结 release、原型得到视觉批准、批准原型与完整产物对应一致后执行。发布器会检查旧目录前缀、源绑定、帧序、遮挡 PNG、透明度、模板几何、设计板和新衣布的唯一性。全帧保存重开、独立导出和实际工作台操作由独立验收记录覆盖。

千鸟格裙曾因下蹲时出现第二段不相连的带尾撤回候选，最终清单只指向 `assets/female-day/city-v2/` 的修订包。旧包继续作为修订前证据和重建输入保留，独立列为不可选历史资产，不计入 201 件登记资产，也不与新包同时进入目录。运行时精确排除旧包的打包 glob，避免这份对照 ZIP 进入生产 `dist`。[修订审阅](../female-day/city-v2/README.md)与最终构建的 `bundling.json` 分别记录视觉修订和实际文件排除结果。

## 运行命令

```sh
npx vitest run src/wardrobe/catalog.test.ts --maxWorkers=1
python scripts/test_wardrobe_collection_publisher_v2.py
python scripts/test_wardrobe_finish_preservation.py
python scripts/test_wardrobe_collection_baseline.py
python scripts/publish-kling-studio-32.py --check
python scripts/verify-wardrobe-finish-preservation.py
node scripts/verify-kling-studio32-bundling.mjs --dist --output docs/kling-studio-32/validation/bundling.json
```

`--check` 不发布素材。只有最后四组冻结版本通过后才使用 `--publish`，随后刷新总目录清单并重新执行 CI 中的素材检查。不会把生成中的候选 ZIP 自动加入可选目录。
