# 男版：学院与礼装六套

这六款使用本轮新生成、手工圈定布料区域的图像作为衣料供体，整理到已审阅的 Kling 男版短袖裁片上。它们增加衣领、褶襟、针织图案、装饰线和叠穿细节；不是六种简单换色，也不是六套新人体或新轮廓。

| 搭配 | 新绘衣服特征 | 搭配已有部件 |
| --- | --- | --- |
| 海军蓝酒红橄榄球衫 | 宽横条块、奶油色 polo 领、袖口罗纹 | 海军蓝长裤、原白鞋 |
| 石墨金线装饰背心 | 石墨 V 型背心、Art Deco 金线、米白短袖内衬 | 海军蓝长裤、棕鞋 |
| 象牙白领结褶襟衬衫 | 黑领结、前胸竖褶、黑色袖边 | 海军蓝长裤、棕鞋 |
| 薄荷菱格针织衫 | 大菱格针织、薄荷罗纹袖、奶油色领 | 赭色长裤、棕鞋 |
| 砖红牛仔叠穿 | 贴袋、明线、金属色扣、条纹内搭 | 海军蓝长裤、原白鞋 |
| 米白织纹边衬衫 | 宽几何编织前襟、袖边和下摆饰带 | 赭色长裤、棕鞋 |

## 素材与适配边界

两张新供体图及来源记录位于 `artwork/kling-capsule-24/male-evening/source/`。生成器输出的头部、脸、人体、裤子、鞋子与背景全部不进入运行时。仅手工圈定的衣物 RGB 经过既有姿势坐标配准；缺失的衣料边缘由供体中的明确布料区域补齐。

`teal-camp-shirt-v5.zip` 提供固定的 88 个姿势、裁片范围、ownership、alpha、关节注册和既有手部遮挡审阅。脚本不会扩大旧衣服边界、修改源视频帧、改动人物比例或调整动作时序。领结通过衣物 UV 调整放在现有领口下面；薄荷侧边补齐使用明确的菱格布料纹理块。

首版领结款与织纹款的供体右边界过宽，误包含生成手臂或背景，已收紧；薄荷款的深色侧条来自把布料边线扩展成大块，已改为同纹理补齐。原型中的这些版本没有发布。[原人物、旧裁片、被拒绝初稿与最终领结版本的同帧对比](review/ivory-source-baseline-rejected-final-native.png)保留了修正证据。

旧 V5 在 106–110 帧已经有五项手部保护审阅。新的作者检查使用与运行时 `reviewedRegions` 相同的既有多边形，完整保留这些记录；没有为了检查通过而删除手部保护或改动共享注册。

## 产物与验收

最终六个独立服装 ZIP 和搭配清单位于相邻 `assets/male-evening/` 与本目录 `release.json`。每项记录真实素材、供体、圈定区域和注册的 SHA，完整 88 帧的作者检查以及建议的已有发型／表情。普通衣服预设只更换服装，保留当前头发和表情；建议造型不是新增发型资产。

6 × 88 = 528 次原生帧作者检查已通过。发布检查另外核对了每张 ownership PNG 的原始字节、每页 alpha、所有源帧与注册字段、五项既有手部保护审阅；全部与 V5 基底精确一致。两个完整作者审计保留在 `artwork/kling-capsule-24/male-evening/prepared/full-{a,b}-final-v1/audit.json`。这些是技术检查，实际运行时导出、保存重开及动态画面验收由集合级报告单独记录。

已审阅的八个困难姿势图：

- [橄榄球衫](review/approved/capsule24-navy-crimson-rugby-v1-contact.jpg)
- [装饰背心](review/approved/capsule24-graphite-deco-vest-v1-contact.jpg)
- [领结褶襟衬衫](review/approved/capsule24-ivory-bow-bib-v1-contact.jpg)
- [菱格针织衫](review/approved/capsule24-mint-argyle-v1-contact.jpg)
- [牛仔叠穿](review/approved/capsule24-brick-denim-layer-v1-contact.jpg)
- [织纹边衬衫](review/approved/capsule24-ecru-woven-border-v1-contact.jpg)

原型图先用相同的海军蓝裤子检查衣服；最终集合会按表格搭配已有长裤和鞋子，再通过实际合成器及 GIF 验收。技术上保持像素、遮挡和保存格式，并不等于所有褶皱在每个动作中都完全自然。宽条纹与编织图案可能在肩部的两个取样区域间有轻微纹理方向差异；这是固定裁片上的图像配准，不是布料物理模拟。

本批仅适用于原视角男版。侧视人物使用不同源帧和注册，不能直接套用这些 ZIP。

## 复现

```sh
python scripts/capsule24-male-evening-build.py --board a --run full-a-final-v1
python scripts/capsule24-male-evening-build.py --board b --run full-b-final-v1
python scripts/capsule24-male-evening-release.py
```

构建命令拒绝覆盖已存在的运行目录。复核时应选择新的运行名称，并向发布脚本传入 `--run-a <新 A 目录名> --run-b <新 B 目录名>`；发布脚本同样拒绝用不同内容覆盖正式 ZIP。准备过程的重复 ZIP 和整套临时 PNG 已移出仓库，只保留正式资产、原图、最终配置、必要审计与批准预览。直接再次运行发布脚本会使用正式 ZIP 复核保留的审计，不依赖临时副本。运行时导出及浏览器验收由集合级证据脚本记录，不能把供体设计图当成工作台截图。
