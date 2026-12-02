# Studio32 · 女版日常八套

当前复核状态：千鸟格裙的旧候选在帧 109 出现镜像取样造成的第二段黑色带尾。旧 SHA `0374d060…8d7a22` 的发布准入已撤回，仅保留作修订前证据。其他七款冻结不变。独立 [city-v2 修订](city-v2/README.md) 已通过新的原型审阅与完整 96 帧验证；当前清单只选择修订后的千鸟格包。

新增八款日常连衣裙，保留已认可的 Kling 女版原视角和 Core Ivory V2 无袖 A 字裙轮廓。新画稿提供水手领、樱桃与牛仔口袋、林绿格纹、向日葵、云朵波边、秋叶拼布、草地刺绣与千鸟格等独立设计。

[原始衣物画稿与提示词](../../../artwork/kling-studio-32/female-day/README.md)保存两张实际生成的衣物原稿；[裁切总览](../../../artwork/kling-studio-32/female-day/cloth-trace-overview.png)显示实际使用的布料区域。供体只有衣物，角色脸、头、手臂、腿和鞋未重画。

## 构建和复核

```sh
python -B scripts/studio32-female-day-build.py --prototype --item studio32-coral-sailor-v1
python -B scripts/studio32-female-day-build.py --item studio32-coral-sailor-v1
python -B scripts/studio32-female-day-city-v2-build.py --prototype --output /tmp/studio32-female-day/city-v2b-prototype
python -B scripts/studio32-female-day-city-v2-build.py
```

前七款由原始构建器逐项指定 `--item`（示例为水手裙），千鸟格必须使用独立 city-v2 构建器，不能用原始旧候选覆盖。原型默认写到 `/tmp/studio32-female-day/prototype`，每款包含 16 个原生困难姿势。全量构建必须读取 `approved/` 的原型审计，核对源文件、模板、注册、定义、构建器和冻结取样器的 SHA，然后逐帧比较完整结果与原型记录。输入变化或已有目标 ZIP 都会阻止构建。

固定取样器 `scripts/capsule24-female-common.py` 只读导入，SHA 为 `64a7386291f93b2a35851b19a72700b15c6ac5022afa17725b298020b1becb95`。新 wrapper 只改衣物 ownership 内 RGB；alpha、遮罩、源绑定、atlas、锚点、遮挡顺序和领口权限完全继承基线。最终每款保留站姿 0、下蹲 109、16 姿势 contact 和 96 帧审计。其他原型图片留在临时目录。

## 八款设计

| 款式 | 新设计细节 | 原生衣物包 |
| --- | --- | --- |
| 珊瑚港湾水手裙 | 象牙水手领、藏青蝴蝶结、金扣、船锚和双条纹裙边 | [ZIP](../assets/female-day/studio32-coral-sailor-v1.zip) |
| 樱桃果园背带裙 | 米白胸片、牛仔背带、樱桃刺绣、对比明线和双口袋 | [ZIP](../assets/female-day/studio32-cherry-denim-v1.zip) |
| 森林书房格纹裙 | 米白圆领、森林绿胸片、棕色腰带和宽幅格纹 | [ZIP](../assets/female-day/studio32-forest-tartan-v1.zip) |
| 向日葵野餐裙 | 方圆领金边、向日葵胸饰、腰结、花朵裙边 | [ZIP](../assets/female-day/studio32-sunflower-picnic-v1.zip) |
| 晴空云朵波边裙 | 浅蓝圆领、珠扣、云朵贴饰、象牙腰带和云朵花边 | [ZIP](../assets/female-day/studio32-cloud-scallop-v1.zip) |
| 秋叶拼布散步裙 | 米白领、锈红赭黄梅紫拼片、木扣、枫叶和明线 | [ZIP](../assets/female-day/studio32-autumn-patchwork-v1.zip) |
| 苔绿花园围裙裙 | 米白花卉胸片、苔绿布面、金扣和缝合式围裙纹样 | [ZIP](../assets/female-day/studio32-moss-meadow-apron-v1.zip) |
| 都会千鸟格连衣裙 | 黑色圆领、千鸟格胸片、珠扣、侧腰结和黑色裙边 | [ZIP](../assets/female-day/city-v2/studio32-city-houndstooth-v1.zip) |

## 范围和已知限制

每款支持原视角已有的 96 帧，侧视衣物不在这一组范围内。花边、格纹与围裙图样随现有二维映射压缩，不构成新的裙摆形状或布料模拟。原生帧 89 深蹲时，领口和胸片图案会明显压缩、倾斜；原生帧 109 仍有裙腰侧平台和腰饰局部压缩。这些继承现有二维映射与剪裁，不能表述为完美无瑕疵；原帧 89、90、102 的运动模糊仍在，不以重绘人体来掩盖。已有发型的领侧空隙也没有在衣物资产中修改。

技术核验与美术审阅分开记录。美术需要观察实际 GIF 和困难姿势；技术检查只证明源人物、动作和衣物权限未改变。保存重开、左右动作、混搭及独立 CharacterPack 的统一验证由本批发布流程提供。

## 冻结交付结果

八套共 768 个原生衣物帧已完成并独立重新打开 ZIP 验证。归档中的每帧 RGBA、ownership 和组合人物哈希与生成审计一致；alpha、ownership 和遮罩外原人物像素改动均为 0。128 个批准原型姿势的逐帧记录与全量完全一致，最终 16 张站姿／下蹲 PNG 和 8 张 contact 与批准原型逐字节相同。

证据：[完整原生帧验证](full-native-verification.json)、[原型美术审阅及限制](prototype-visual-review.json)、[八款冻结清单](release.json)。当前最终 release SHA-256 为 `e4e1cdc7a8f54aa1834f331554594a8220403ce2fe34f8304c70e94d6449737b`。七款旧记录和 45 个冻结文件全部逐字节保留；只有千鸟格使用新的独立输入与衣物包。

独立复核命令：`python -B scripts/studio32-female-day-verify.py`。它读取最终 ZIP，核对实际 atlas 像素、遮罩、源绑定及批准的原型输出，而不只依赖生成时的通过状态。工作台的实际 GIF、保存重开和完整人物包导出由统一运行时验收补充；本组离线技术结果不替代动态美术审阅。

最终清单仅对千鸟格的 `donor.file` 做了一次[规范路径登记](city-v2/release-donor-path-normalization.json)：去掉 `city-v2/../`，实际源 PNG 与其 SHA 完全相同，所有衣物包、定义、生成器、逐帧审计和像素不变。旧 `9ede8379…892eb` 记录的是同一批资产，当前清单 SHA 已重新绑定；这不增加服装或重绘素材。
