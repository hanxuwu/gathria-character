# 风格系列：男版日常八套

本组增加八件独立设计的短袖上衣，搭配已有长裤与源人物白鞋。仅适配原视角 Kling 男版的 88 个姿势。新服装不改变源人物脸型、身体比例、锚点、动作时间或现有轮廓。

| 搭配 | 新增衣布设计 | 现有下装 |
| --- | --- | --- |
| 珊瑚复古保龄 | 珊瑚红与海军蓝纵向拼片、奶油领和包边、保龄图案 | 海军蓝西裤 |
| 粉蓝海风水手 | 粉蓝主体、海军领白条、立体领结 | 海军蓝西裤 |
| 蜂蜜复古棒球 | 奶油主体、蜂蜜金袖、棕色滚边、菱形徽章 | 赭色长裤 |
| 橄榄指南针游侠 | 卡其双盖胸袋、橄榄领袖、指南针袖章 | 海军蓝西裤 |
| 岩蓝机修工坊 | 岩蓝拼片、红拉链、工具笔胸袋 | 海军蓝西裤 |
| 靛蓝西部牛仔 | 深浅牛仔肩片、双尖盖口袋、赭色缝线与银扣 | 赭色长裤 |
| 可可皮革绅士 | 奶油衬衫与可可皮革马甲、铜扣、细袋口 | 海军蓝西裤 |
| 薄荷网球俱乐部 | 奶油薄荷拼色、森林绿领袖、网球拍徽章 | 赭色长裤 |

这些是新的图案、材质、领口和口袋设计，沿用已审定的短袖裁片。皮革马甲只在既有上衣范围内绘制；没有增加真正分离的外套层或下垂衣摆。裤子和鞋子是既有资产。

## 原画与适配

两张原画通过本轮实际 `image_gen.imagegen` 调用生成，均为四件服装单品，没有人物、人体、模特或皮肤。原样提示词、原图与手工衣布边界保存在 `artwork/kling-studio-32/male-day/source/`。领袖内部的暗色是供体画出的衣料阴影。

[第一板衣布范围](board-a-donor-review.png) · [第二板衣布范围](board-b-donor-review.png)

躯干、近袖、远袖分别描出取样域；补全只取手工指定的安全布面，不复制背景、徽章或主口袋。被遮挡布面属于适配补绘，不是从视频中准确提取的隐藏图层。小布块直接镜像曾在水手款、棒球款侧腰产生规则菱形重复，最终扩大为宽幅布面明暗延续，保留原画真实取样域与所有透明度不变。[深蹲侧腰修订前后](padding-before-after.png)保留同帧原生衣区对比。

原 `teal-camp-shirt-v5.zip` 提供 88 帧的 ownership、alpha、atlas 裁切、锚点与源帧绑定。作者包装器仅读取现有 fit 工具，对本组新衣服延续袖子 UV 的 RGB，避免旧肩部 UV 钳位把同一行布面拉成长条。旧共享工具、旧服装与运行时未修改。有效手部保护边界继承原 V5 的 `handProtectionReviews`，没有扩大保护例外。

## 检查与复现

每件先检查 0/51/55/59/60/78/79/86/95/96/104/105/107/110 共 14 个困难姿势；作者逐张审阅八套 contact，根代理独立复核八套 0/51/79/86 原生衣区并批准全量，记录在 [原型批准快照](prototype-approval.json)。调用时捕获生成器、共享 helper、供体与定义的真实 SHA。正式生成前逐项检查输入未变；正式生成后要求所有已审姿势记录一致。

工作原生 PNG 与中间候选放在 `/tmp/studio32-male-day/`，永久文件只保留必要原生站姿/深蹲、汇总和审计，避免重复存储全量预览。

[八套站姿](eight-standing-full.jpg) · [困难姿势](eight-difficult-full.jpg) · [最终资产](release.json) · [独立 ZIP 检查](archive-checks.json) · [原型到全量匹配](prototype-full-match.json)

```sh
python scripts/studio32-male-day-build.py --board a --donor-review
python scripts/studio32-male-day-build.py --board b --donor-review
python scripts/studio32-male-day-build.py --board a --prototype --run v2
python scripts/studio32-male-day-build.py --board b --prototype --run v2
python scripts/studio32-male-day-review.py --stage prototype --run v2
# 审阅通过后才生成正式文件：
python scripts/studio32-male-day-build.py --board a --run v2
python scripts/studio32-male-day-build.py --board b --run v2
python scripts/studio32-male-day-verify.py
python scripts/studio32-male-day-review.py --stage full --run v2
python scripts/studio32-male-day-freeze.py --run v2 --approval-reference '实际审阅记录'
```

独立检查重新打开每个 ZIP 并解码 atlas，对照 704 个实际衣物姿势的 RGBA/ownership 哈希；确认 ownership PNG 字节、alpha 以及除 id/name/provenance 之外的 manifest 字段与基线一致。原型对照还检查 112 张已审 PNG 与全量输出逐字节相同。生成器拒绝覆盖正式 ZIP；再次制作应建立新版本。

本组 704 帧独立 ZIP 检查与 112 张原型 PNG 对照已通过。独立交叉审阅实际查看八款原生 0/86、八张 14 姿势 contact 和两张供体，没有发现新增露肤、重复胸袋或徽章等阻断项。薄荷款远侧绿色补全的明暗仍偏平，前侧接缝可辨；这是本轮二维材质适配的局限，根代理放大复核后作为非阻断项保留，不宣称它是已完全解决的自然布料形变。

技术断言与美术验收分别记录。旧 V5 抬臂袖根、腋下折线、深蹲腰部压缩和原视频运动模糊仍有局限；本轮没有重画身体或声称解决这些既有问题。细徽章与缝线在缩小 GIF 中可能变得不明显。原视角完成不代表已有侧视适配；网页合成、保存重开与实际导出由整批 acceptance 另行验收。
