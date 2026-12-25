# Atelier24 · 女版晚宴六套

本组制作了六款新裙装：翡翠丝绒、象牙花礼、宝蓝几何、梅紫兰语、黑金华章、芭蕾柔粉。新画稿提供叶饰、宝石扣、大花蕾丝、装饰几何、兰花、卷草和交叉缎带等细节，沿用已审核的无袖 A 字裙轮廓。

[衣物供体与溯源](../../../artwork/kling-atelier-24/female-evening/README.md)保存两张真实生成原稿、原提示词、参考图及 trace SHA。[布料裁切总览](../../../artwork/kling-atelier-24/female-evening/cloth-trace-overview.png)展示实际使用的衣布。本轮直接生成衣物，不生成或替换人物头、脸、手脚。

## 构建与审阅

从仓库根目录运行原型构建：

```sh
python -B scripts/atelier24-female-evening-build.py --prototype
```

默认原型输出至 `/tmp/atelier24-female-evening/prototype`；可加 `--item atelier24-emerald-velvet-v1` 只检查一款。原型包含 16 个原生困难姿势及 contact 图板。原型美术审阅通过后，完整构建入口为：

```sh
python -B scripts/atelier24-female-evening-release.py
```

该入口以两个隔离 worker 构建六款，每款保留 96 帧审计、7 张原生 PNG（0、55、58、86、90、102、109）及一张 16 姿势 contact。已有 ZIP 时拒绝覆盖。批准原型只保留 6 份审计 JSON 在 `approved/`，临时重复 PNG 留在 `/tmp`。完整构建必须与已批准 16 帧的逐帧记录和对应预览字节一致。

旧 `scripts/capsule24-female-common.py` 只读导入，固定 SHA 为 `64a7386291f93b2a35851b19a72700b15c6ac5022afa17725b298020b1becb95`；没有修改旧代码或资产。新 wrapper 在取样前检查裙片起点位于侵蚀后的真实布料内部，并将完整腰饰保留于上身画稿，避免腰带残片或平色补齐行形成亮线。

## 素材范围与限制

六款覆盖 Kling 女版原视角的 96 个既有帧，沿用 `core-ivory-finished-collar-v2` 的 alpha、ownership、atlas、源素材、锚点与领口权限。动作节奏、人物脸型和身体比例不变。侧视服装及新的裙形、袖长不在本组范围内。

实际预览保留原源帧 90、102 等处的运动模糊、既有 alpha 阶梯边、腰侧局部平直角及下蹲时裙侧的二维折线。新纹样与腰饰随既有二维映射压缩，深度下蹲时腰饰下缘会被既有腰线遮挡；这不等于真实布料垂坠。隐藏衣布来自相邻画稿补齐，不能声称准确提取自视频。

技术检查与美术审阅分别报告。原型已检查六款的全部 16 个困难姿势；实际工作台、保存重开、左右 GIF 和独立 CharacterPack 的运行时验证由统一交付报告记录。

## 款式与包

| 款式 | 原生服装包 | 新设计细节 |
| --- | --- | --- |
| 翡翠丝绒 | [ZIP](../assets/female-evening/atelier24-emerald-velvet-v1.zip) | 叶饰胸片、椭圆宝石、金扣与叶枝裙纹 |
| 象牙花礼 | [ZIP](../assets/female-evening/atelier24-ivory-lace-v1.zip) | 大花蕾丝胸片、珠扣、完整花形腰饰及不透明花边 |
| 宝蓝几何 | [ZIP](../assets/female-evening/atelier24-sapphire-art-deco-v1.zip) | 扇形几何、菱形宝石扣及双金边 |
| 梅紫兰语 | [ZIP](../assets/female-evening/atelier24-plum-orchid-v1.zip) | 不对称兰花、紫色接缝、椭圆饰扣 |
| 黑金华章 | [ZIP](../assets/female-evening/atelier24-black-gold-baroque-v1.zip) | 大幅卷草、红宝石与金花腰扣 |
| 芭蕾柔粉 | [ZIP](../assets/female-evening/atelier24-blush-ballet-v1.zip) | 交叉缎带、平贴腰结、宽褶与大花瓣贴饰 |

这些是衣物包，完整人物仍来自原 Kling CharacterPack；现有发型、面部与鞋子组合由工作台统一处理。


## 冻结结果

六款共 576 帧已完成。每帧 alpha、ownership、遮罩外源像素变化均为 0；完整归档重新打开验证源绑定、atlas、遮挡顺序与领口权限不变。批准的 16 帧逐项记录与完整构建一致，每款 7 张原生 PNG 和 1 张 contact 也与批准原型逐字节一致，共 42 张原生 PNG 加 6 张图板。

[六款站姿总览](final-all-six-000.png) 与 [六款下蹲总览](final-all-six-109.png) 来自最终冻结的离线原生输出。技术依据为 [完整验证记录](full-native-verification.json) 与 [最终资产清单](release.json)。人物原貌和动作源保持不变；工作台实际播放、保存重开及独立包验收由统一验收流程另行记录。
