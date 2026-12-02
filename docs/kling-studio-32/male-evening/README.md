# 风格系列：男版晚装 8 套

这组是原三分之四视角的 8 款新上衣，使用现有 Kling 男版脸型、身体、短袖轮廓和动作。每款有独立生成的衣领、门襟、图案或装饰，并非把同一张衣服改色。搭配已存在的藏蓝长裤和鞋子；没有新增人体、长袖、西装外轮廓或侧视版。

| 造型 | 新衣布设计 | 预设 |
| --- | --- | --- |
| 黑白剧场菱格 | 黑白菱格马甲图案、象牙袖、酒红领结、金属扣 | `studio32-harlequin-theatre` |
| 紫金莨苕礼服 | 紫色衣布、金色莨苕刺绣、深色领面 | `studio32-royal-acanthus` |
| 雾蓝银叶礼服 | 雾蓝衣布、银白翻领、斜向门襟、银叶 | `studio32-powder-silver` |
| 赤铜佩斯利盛装 | 铜色衣布、奶油偏襟、佩斯利花纹 | `studio32-copper-paisley` |
| 枣红复古双排扣 | 枣红缎面、双排黄铜扣、斜袋线 | `studio32-maroon-vintage` |
| 象牙银杏婚礼装 | 象牙衣布、金色银杏刺绣、珍珠扣 | `studio32-ivory-ginkgo` |
| 孔雀青羽盛装 | 深青衣布、孔雀胸饰、单侧羽毛图案 | `studio32-teal-peacock` |
| 午夜星图礼服 | 午夜蓝衣布、月牙、星图连线、浅色滚边 | `studio32-celestial-chart` |

## 图源与处理

两张实际生成的高清衣服设计板及准确提示词位于 [source](../../../artwork/kling-studio-32/male-evening/source/)。每张 1774 × 887，包含 4 件独立衣服。设计板本身没有头部、身体、手脚或人体模特。`donors-a.json`、`donors-b.json` 保存手工圈定的衣身、近袖、远袖、轴线和安全衣布补全区；补全部分是作者处理，不能视为从 Kling 视频准确提取的隐藏原图层。

新衣布 RGB 映射到冻结的 `teal-camp-shirt-v5.zip`。短袖所有权、透明度、图集裁切、姿势绑定、锚点、手部保护和源动作均沿用基线。独立的远袖供体不复制胸前孔雀或月牙装饰。

原型审阅发现两个问题后做了局部修正：菱格领结被旧领口采样位置遮住，因而调整该款供体轴线；较小反射衣布块产生密集菱纹，因而仅放大隐藏布料的采样尺度，保留实际圈定的原画 RGB。这些修改没有扩大遮罩或改变人体。

## 审阅范围

每款原型涵盖源帧 `0 / 51 / 55 / 59 / 60 / 78 / 79 / 86 / 95 / 96 / 104 / 105 / 109 / 110`。其中站立、举臂和深蹲的局部衣布分别见 [A 组](board-a-cloth-review.png) 与 [B 组](board-b-cloth-review.png)。完整联系图和每款 native 0、86 保留在 `review/`；透明图以源原生分辨率保存。

这些资产原型叠加新上衣和现有藏蓝裤子，保留源白鞋，方便单独看衣布。最终预设中 6 款选用现有棕鞋，雾蓝与午夜星图保留白鞋；完整发型、鞋子与导出播放由整组生产审阅另行验证，不能把这里的静态检查当作最终 GIF 验收。

## 限制

全部造型仍采用既有 V5 短袖轮廓。大幅抬臂时肩袖边界、深蹲腰口和源素材的运动模糊仍受该轮廓与源帧限制；没有宣称重建西装翻领或长袖立体版型。这里的新设计是衣布图案、领面、门襟和装饰，原画衣服的长身外形不会直接替代已经认可的人体轮廓。原视角全帧通过后也不等于已经提供同款侧视服装。

## 本组交付结果

8 个服装 ZIP 均已完成 88 帧，共 704 帧。[发布清单](release.json) 保存预设选择、源模板、归档和供体 SHA；[独立核验](prototype-to-full-proof.json) 重新解码全部归档，确认图集透明度、所有权遮罩、非服装像素和除身份/来源说明外的清单字段均与旧模板一致。原型与全量的 112 对原生 PNG 逐字节相同。

[原型证据](approved-prototypes.json) 与 [输入冻结记录](authoring-freeze.json) 绑定已批准的二轮版本。保留 16 张 native 0/86、8 张 14 姿势联系图、两张衣区细节图及真实供体设计板；完整临时原型没有全部复制进仓库。这些技术检查已通过。视觉审阅确认领结遗漏与密集反射纹理得到改善，同时保留上文 V5 袖根轮廓的限制；整组生产 GIF 和实际播放器验收使用集合的统一证据流程。

## 复现与核验

`scripts/studio32-male-evening-build.py` 只在本组新目录输出，旧生成器以只读方式复用。原型和全量必须使用不同的 `--run`；已有运行目录和 ZIP 不会被覆盖。全量必须显式传入已审阅的 `--approved-run`，并要求供体、定义、生成器及依赖 SHA 一致，14 个原型帧与全量同帧字节一致。

```sh
python scripts/studio32-male-evening-build.py --board a --run prototype-a-v2 --prototype
python scripts/studio32-male-evening-build.py --board b --run prototype-b-v2 --prototype
python scripts/studio32-male-evening-build.py --board a --run full-a-final --approved-run prototype-a-v2
python scripts/studio32-male-evening-build.py --board b --run full-b-final --approved-run prototype-b-v2
python scripts/studio32-male-evening-verify.py --approved-a prototype-a-v2 --approved-b prototype-b-v2 --full-a full-a-final --full-b full-b-final
```

完整运行目录位于 `/tmp/studio32-male-evening/prepared/`。最终 `release.json` 与 `prototype-to-full-proof.json` 记录各归档和同帧证据；这些技术断言用于保护原人物与资产绑定，美术是否自然仍以实际图像与播放审阅为准。
