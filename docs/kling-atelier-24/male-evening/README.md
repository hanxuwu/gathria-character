# Atelier 男版礼装：六款新衣料设计

这批使用两张重新生成的服装供体图，制作六款具有不同领面、门襟与图案的短袖上衣。每款都沿用已审定的男版 `teal-camp-shirt-v5` 裁片；新图只提供衣物 RGB，生成图中的脸、身体、肤色、裤子、鞋和背景不进入实际角色。

| 新款 | 衣物上的新设计 | 搭配已有部件 |
| --- | --- | --- |
| 祖母绿织纹礼服 | 宽叶片织纹、深绿领面、金色门襟扣 | 海军蓝长裤、棕鞋 |
| 象牙玫瑰胸花礼服 | 折叠翻领、胸前单朵玫瑰与鼠尾草绿叶、金扣 | 海军蓝长裤、棕鞋 |
| 酒红金叶锦缎 | 黑色翻领与袖边、疏排金叶锦纹、酒红门襟 | 海军蓝长裤、棕鞋 |
| 午夜青玉盘扣衫 | 青玉盘扣、斜襟、低调的大朵云纹 | 海军蓝长裤、棕鞋 |
| 香槟双排扣礼服 | 奶油色领面、两列铜色扣、斜口袋装饰 | 海军蓝长裤、棕鞋 |
| 银灰几何舞台衫 | 不对称黑领、几何银灰拼片、偏心扣襟 | 海军蓝长裤、原白鞋 |

## 来源与适配

原始供体、精确生成提示词、参考人物 SHA、实际圈定多边形、UV 与补齐区域都保存在 `artwork/kling-atelier-24/male-evening/source/`。两张原始生成图不覆盖、不重绘；`donors-a.json`、`donors-b.json` 是本批实际采用的最终衣料配置。轮廓图只帮助审阅手工圈定范围。

源人物的 88 个姿势、原生尺寸、锚点、注册、裁片 ownership、alpha 和已有手部审阅继承 V5。图案的缺失区域由已圈定的相邻真实衣料补齐；这属于补绘适配，不是从原视频提取了新的衣服、背面或独立身体层。低立领、翻领与胸花只能显示在既有裁片允许的区域，本批没有增加衣物外轮廓。

## 已审阅原型及修正

每款检查站立、跑步交叉手臂、庆祝举臂、跳跃与下蹲等八个原生姿势：

- [祖母绿织纹](review/emerald-jacquard-approved-contact.jpg)
- [象牙玫瑰胸花](review/ivory-rose-boutonniere-approved-contact.jpg)
- [酒红金叶锦缎](review/burgundy-brocade-approved-contact.jpg)
- [午夜青玉盘扣](review/midnight-mandarin-approved-contact.jpg)
- [香槟双排扣](review/champagne-double-breast-approved-contact.jpg)
- [银灰几何](review/silver-stage-approved-contact.jpg)

首轮祖母绿款的补齐区域形成了大片平绿；最终改用衣料内部的宽叶纹补齐，并收紧近袖取样范围。胸花款的远侧袖子曾误采到胸花边缘，形成第二朵小红花；最终将胸花与叶片明确排除在袖子供体之外。也收紧了供体躯干侧边与袖口，排除生成手臂的肤色。[同帧修前后对比](review/cloth-fit-before-after.png)保持原生 1×，裁剪范围与原 PNG SHA 记录在相邻 JSON 中。

这些修正处理的是衣料取样。V5 已有的袖根硬折、部分平面侧片与折臂时的材质方向差异仍然存在；不应理解为本轮已经改善布料物理或重新制作了动作。技术一致性不等于每一处接缝都自然。

原型联系图仅用于比较上衣，统一使用海军蓝裤子和源人物白鞋。实际衣橱预设按上表选择旧鞋；正式合成器及 GIF 验收在集合级 acceptance/review 中另行记录。

## 产物与检查

正式服装位于 `docs/kling-atelier-24/assets/male-evening/`，本目录 `release.json` 提供六款文件 SHA、供体与 trace SHA、旧裤鞋预设及逐帧作者检查。`board-a-audit.json` 和 `board-b-audit.json` 留存完整作者记录；`verification.json` 单独比较固定基底的 metadata、ownership PNG 原字节及 alpha，并核对批准原型与完整构建的 48 张 PNG。

生产渲染、保存重开、独立 CharacterPack 和 GIF 需要使用集合级验收脚本，作者预览不能替代工作台实际结果。本批仅适配原视角男版；不宣称可直接套用另一套侧视源帧。

## 复现

```sh
python scripts/atelier24-male-evening-build.py --board a --run candidate-a --prototype
python scripts/atelier24-male-evening-build.py --board b --run candidate-b --prototype
python scripts/atelier24-male-evening-build.py --board a --run full-a-final
python scripts/atelier24-male-evening-build.py --board b --run full-b-final
python scripts/atelier24-male-evening-verify.py
```

中间 PNG、过程日志与重复候选在 `/tmp/atelier24-male-evening/`，仓库仅保留来源、实际配置、必要审计和已批准预览。构建拒绝覆盖已有 run 或正式 ZIP；需要复核或修改时，应使用新候选名称，不覆盖冻结资产。
