# 男版 Atelier 日常六套

新增六件真实生成并适配的新上衣，搭配现有长裤与原白鞋。角色使用原视角 Kling 男版的 88 个源姿势，生成图只贡献经过手工检查的衣布 RGB，脸、身体、锚点和动作时间均沿用原资产。

| 搭配 | 本次新绘内容 | 现有下装 |
| --- | --- | --- |
| 浓醇咖啡围裙 | 奶油衬衫、浓棕胸前围裙、黄铜扣、焦糖双格口袋与袋内餐巾 | 海军蓝西裤 |
| 奶油旅行多袋 | 奶油旅行衬衫、双盖胸袋、驼色包边与大纽扣 | 赭色长裤 |
| 钴蓝学院拼片 | 钴蓝主体、弧形奶油拼片、银色短拉链与蓝白领边 | 海军蓝西裤 |
| 鼠尾草绞花针织 | 鼠尾草立体绞花、宽奶油横条、短扣门襟与罗纹领 | 赭色长裤 |
| 落日手作拼布 | 陶土、杏黄与粉珊瑚拼布、可辨缝线与单胸袋 | 海军蓝西裤 |
| 黑银极简都市 | 炭灰明暗分片、细银拉链、灰色胸袋与袖边 | 海军蓝西裤 |

围裙限定在上衣已有范围内，没有悬垂到裤子上的新下摆。六件均使用已审定 V5 短袖轮廓，不宣称新增长袖、大衣、骨骼或布料物理。裤鞋为既有资产，没有将生成图中的裤子或鞋子偷偷替换进源人物。

## 来源与衣布范围

原始供体、原样 prompt、cloth-only trace 和生成来源记录在 `artwork/kling-atelier-24/male-day/source/`。两张新图使用 `image_gen.imagegen` 制作；原生成文件保留在 `/workspace/generated_images/`，仓库副本逐字节一致。参考图为已有的 `artwork/kling-appearance/source/male-reference.png`。

[第一板衣布范围](board-a-donor-review.png) · [第二板衣布范围](board-b-donor-review.png)

三个采样域分别为躯干、近袖与远袖。供体头部、领口皮肤、手臂、手、裤鞋和背景均不参与最终绘制。隐藏布面由人工指定的安全衣布延续；这些区域是适配补全，不是准确提取的视频隐藏图层。

原 `teal-camp-shirt-v5.zip` 提供所有 ownership、alpha、atlas 裁切与源帧绑定。旧 V5 已批准的 `handProtectionReviews` 原样继承，检查遵循当前合成器的有效保护边界，没有扩大任何保护例外。上一轮 Capsule 的脚本和资产未改动。

## 本轮困难姿势修订

- 手工收回旅行衬衫、黑银款的远侧躯干边界，排除供体手臂；收回针织、黑银领口内缘，排除生成皮肤。
- 针织深蹲时的两侧平色块改用同源绞花布面的安全反射填充，保持横条的原始纵向注册；拼布与黑银也使用无人物、无主口袋的安全衣布块，避免缺失区域变成大块纯色。
- 旧短袖 UV 在肩部夹到同一行，会把针织肩顶拉成长条。本组新作者脚本对针织启用衣布 UV 平面延续，只改变 RGB；原袖口 mask、身体和所有 alpha 保持不变。
- 旅行衬衫抬臂时曾把胸袋外缘误采到远袖。该问题属于本批供体 trace，不归因于源视频。最终 trace 仅取真正远袖衣布，辅以安全袖布填充和仅远侧的 UV 延续。
- 独立二审继续发现学院衬衫、咖啡围裙的深蹲侧片仍是大块恒色补全，边界生硬。这也是本批适配问题，不能把它称为原设计的有意拼片。两款在发布前单独修订：学院蓝布使用安全的原画明暗纹理；围裙仅延续下方棕布，保留上胸奶油域、扣带和口袋。其他四件的 ZIP 与原定义保持不变。

这些修订不修改旧共享 fitter；配置与新代码只属于本组六件衣服。[旅行远袖修订前后](safari-far-sleeve-before-after.png)保留同帧审阅证据。

[学院蓝布前后](cobalt-varsity-padding-before-after.png) · [咖啡围裙前后](espresso-apron-padding-before-after.png)均为 51/79/86/104 的原生衣物区域对比。第二次独立审阅及根代理复核通过后，才对这两款重跑 88 帧。其单独定义在 `artwork/kling-atelier-24/male-day/refinement/`，作者包装器为 `scripts/atelier24-male-day-refine.py`；调用时记录实际 driver SHA。其他四件没有冒称由新包装器生成。

## 检查与复现

先审阅每款 14 个困难姿势，再制作全部 88 个源姿势。工作用完整 PNG、旧候选与中间产物放在 `/tmp/atelier24-male-day/`，避免把重复全量图片加入仓库。最终文档保留必要原生帧和两张汇总图。

[六款站姿](six-standing-full.png) · [六款困难姿势](six-difficult-full.png) · [最终资产与预设](release.json) · [独立 ZIP 检查](archive-checks.json)

```sh
python scripts/atelier24-male-day-build.py --board a --donor-review
python scripts/atelier24-male-day-build.py --board b --donor-review
python scripts/atelier24-male-day-build.py --board a --prototype
python scripts/atelier24-male-day-build.py --board b --prototype
python scripts/atelier24-male-day-review.py --stage prototype
python scripts/atelier24-male-day-build.py --board a
python scripts/atelier24-male-day-build.py --board b
python scripts/atelier24-male-day-verify.py
python scripts/atelier24-male-day-review.py --stage full
```

学院、围裙的最终版本另外使用 `atelier24-male-day-refine.py --board a --prototype` 与 `--board a`。原未发布候选 ZIP、原审计和预览保存在 `/tmp/atelier24-male-day-prepublication-before-padding-refine/`；最终交付不覆盖任何旧已发布资产。复现修订应使用新的输出版本，不能直接覆盖当前最终 ZIP。

作者流程逐帧断言只改变既有 ownership 内的衣布 RGB，保持源 alpha、头手保护及其余身体像素。独立 ZIP 检查再次解码 atlas，对照全部 528 个衣物姿势的 RGBA/ownership 哈希，并确认 ownership PNG 字节和其他 manifest 字段不变。`release.json` 固定新衣物、供体、定义 SHA、搭配与每帧检查记录。

生成器拒绝覆盖已存在的最终 ZIP。重新制作应建立新版本并保留历史文件。依赖仅为项目现有 Pillow、NumPy、SciPy 和作者工具。

这里的 contact sheet 是离线作者审阅，不等同于页面、保存重开或最终 GIF 验收；生产合成器与导出检查由本批次 acceptance/review 另行记录。V5 袖根、裤腰和源运动模糊仍有已有局限；细缝线、褶纹在深蹲或 GIF 缩放时仍会压缩。原视角服装不能直接视为已完成侧视适配。
