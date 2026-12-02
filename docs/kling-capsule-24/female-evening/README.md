# 女版 · 晚宴与度假六套

本组包含星月夜宴、酒红缎带、柠檬海岸、玫瑰野餐、黑白摩登、冰蓝花礼六款新衣物画稿。它们沿用已审核的无袖 A 字裙轮廓，通过刺绣、腰结、植物印花、方格口袋、对比拼片及珠饰花纹区别，不是同一件裙子的六个换色。

[原始供体与手工布料边界](../../../artwork/kling-capsule-24/female-evening/README.md)保留两张生成原图、完整提示词、供体 SHA 与采样坐标。生成图中的头部、四肢、鞋子和背景不进入运行资产；最终人物使用原 Kling 视频像素。

基底为独立的 `core-ivory-finished-collar-v2`。新裙装仅替换已有布料的 RGB，保留原生 96 帧的 alpha、ownership、atlas 坐标、source/registration 绑定、领口权限和动作节奏。腰饰与裙摆取自新绘制服装，遮挡区域用邻近布料完成；这不是从视频准确提取出的隐藏图层。

## 复现

```sh
python scripts/capsule24-female-evening-build.py
```

上面的包装脚本没有命令行参数，只用于目标资产尚不存在时的完整构建；已有 ZIP 时会直接拒绝覆盖。它对酒红款使用 `wine-bow-refinement.json`，其余五款使用原 `donors.json`，共享拟合器不变。

增量原型审阅直接调用共享脚本，从仓库根目录执行以下命令；`--prototype` 属于该共享脚本：

```sh
python scripts/capsule24-female-common.py \
  --definitions artwork/kling-capsule-24/female-evening/wine-bow-refinement.json \
  --output docs/kling-capsule-24/female-evening/local-review/wine-prototype \
  --assets docs/kling-capsule-24/female-evening/local-review/assets \
  --item capsule24-wine-bow-v1 \
  --prototype
```

该命令写入独立审阅目录，先检查 16 个困难姿势。删除最后的 `--prototype` 参数可在同一独立目录构建酒红款全部 96 帧；再次完整构建前须选择没有既有 ZIP 的新 `--assets` 目录。其余五款使用 `donors.json` 并明确指定各自 `--item`。原型画面不等同于实际工作台的验收截图。最终 `release.json` 记录每件归档文件、SHA 和可直接选择的搭配；`asset-*-audit.json` 记录逐帧保留检查。

本组覆盖原视角。纹样随原有服装锚点拟合，不是物理布料模拟，也不是侧视资产。已有裙摆轮廓和源视频姿势/模糊仍保留；原基底腰侧的局部平直轮廓不因为新增款式而被悄悄扩大或削减。

## 原型检查与修正

六款都检查了 16 个困难姿势，覆盖站立、迈步、跑步、跳跃、落地和抬臂。最终构建的 [六款站姿](final-all-six-000.png) 与 [六款落地下蹲](final-all-six-109.png) 是离线布料拟合预览；运行时审阅另由实际工作台导出提供。

此轮修正了四类贴图问题：星月裙右腰越出供体布料边界时误用平色补片，现限制为该行真实布料取样；柠檬裙腰下重复单行绿叶产生长条，现使用连续的短距离邻近布料取样；五款弯曲腰带由完整上身布料采样，裙片从腰带底部以下开始，避免重复腰带残片；腋下和裙边超过供体宽度时，用同一安全布料行的连续反射补齐，避免单列取样被拉成横条。左腰局部上凸平角属于继承的服装遮挡轮廓，保留了原 ownership 与 alpha；没有扩大裙装遮罩掩盖它。腰结、衣领与珍珠来自新画稿，不改变原人物脸型、体型或动作帧序。

原供体的宽大裙摆纹样会随既有二维锚点压缩，尤其下蹲姿势；这不是三维布料垂坠。由源视频继承的运动模糊、既有 alpha 阶梯边和裙侧二维形变折线仍保留。技术检查通过不能代替逐帧和连续播放的美术判断。

[腰部同帧修正对比](diagnostics/waist-before-after.png) 与 [腋下、裙边同帧修正对比](diagnostics/edge-sampling-before-after.png) 保留了问题与改进证据。完整运行时 GIF、搭配及导出验收见 [24 套统一交付](../README.md)。

## 款式与资产

| 款式 | 原生服装包 | 设计特征 |
| --- | --- | --- |
| 星月夜宴 | [ZIP](../assets/female-evening/capsule24-celestial-midnight-v1.zip) | 深蓝缎面、大幅星月刺绣、金色腰带与裙边 |
| 酒红缎带 | [ZIP](../assets/female-evening/capsule24-wine-bow-v1.zip) | 酒红缎面、公主线、平贴腰结 |
| 柠檬海岸 | [ZIP](../assets/female-evening/capsule24-lemon-riviera-v1.zip) | 奶油底柠檬叶印花、贴袋与金边 |
| 玫瑰野餐 | [ZIP](../assets/female-evening/capsule24-rose-gingham-v1.zip) | 粉白大方格、圆领贴片、纽扣与弧形口袋 |
| 黑白摩登 | [ZIP](../assets/female-evening/capsule24-mod-monochrome-v1.zip) | 弧形黑白拼片、大纽扣与宽腰带 |
| 冰蓝花礼 | [ZIP](../assets/female-evening/capsule24-ice-pearl-v1.zip) | 冰蓝花纹刺绣、珠饰与银色腰带 |

这些是服装包；人物原始脸部、皮肤、体型与动作来自原有 Kling CharacterPack。换上现有发型、鞋子等附件由工作台统一处理。

## 冻结结果

六款均完成全部 96 个原生帧。构建时逐帧验证 alpha、ownership 与遮罩外源像素没有变化，并重新读取 ZIP 验证源绑定、atlas 配置及领口权限与基底一致。批准的 16 个困难姿势与完整构建的对应逐帧记录一致；五款各 6 张原生预览，加上酒红修订款 7 张（额外包含第 58 帧），共 37 张原生 PNG；另有每款 1 张、共 6 张包含全部 16 姿势的 contact PNG。这 43 张图与各自批准原型逐字节一致。详见 [完整验证记录](full-native-verification.json) 与 [最终资产清单](release.json)。

衣物 RGB 由已冻结的共享拟合器 `64a7386291f93b2a35851b19a72700b15c6ac5022afa17725b298020b1becb95` 生成。原型经过作者与独立审阅者逐款检查；当前工作台、保存重开、左右 GIF 和 CharacterPack 的实际验收由统一交付报告分别记录，不用离线检查代替。

## 酒红款预发布修订

最终生产审阅发现酒红款在 58、102、109 等帧腰带下方有约 1–3 像素的细亮线。它来自新增贴图取样，不属于旧人物轮廓：供体 y=404 位于侵蚀后的布料边界之外，使用了略亮的补齐色。只对本批尚未发布的酒红款，把裙片起点移至实际布料内部的 y=406，并保留完整腰结。独立审阅确认 [58、102、109 同帧对比](wine-refinement-prototype/wine-waist-native-before-after.png) 中亮线已消失，腰结、褶皱与人物轮廓保持稳定。

酒红款使用独立的修订定义，原 `donors.json`、其余五套服装包、共享拟合器及所有 alpha/ownership/source 绑定保持不变。酒红最终批准原型位于 `wine-refinement-prototype`；其余五款仍使用 `prototype-v6`。修订在提交前完成，并未改写既有发布资产。
