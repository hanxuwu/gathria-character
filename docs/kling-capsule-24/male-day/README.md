# 男版都市与度假六款

这组新增六件基于新生成服装供体的上衣，与现有长裤、鞋子组成完整搭配。人物仍来自原视角 Kling 男版的 88 个源姿势；没有采用生成图中的新人物，也没有改变头脸、身体、锚点或动作节奏。

| 新搭配 | 新衣服的主要区别 | 下装与鞋 |
| --- | --- | --- |
| 植叶度假 | 象牙底大叶印花、鼠尾草领片、深色纽扣 | 赭色长裤、原白鞋 |
| 靛蓝刺子 | 靛蓝双胸袋、奶油粗刺子缝线、木色纽扣 | 海军蓝西裤、旧棕鞋 |
| 砂岩织纹 | 陶土菱形织边、砂色衬布、单胸袋 | 赭色长裤、原白鞋 |
| 蓝绿竞速 | 宽奶油拼片、橙色细条、蓝绿主体 | 海军蓝西裤、原白鞋 |
| 橄榄原野 | 双盖胸袋、肩部深色拼片、金属色纽扣 | 赭色长裤、旧棕鞋 |
| 陶土古巴褶 | 奶油竖褶、双下摆口袋、陶土主体 | 海军蓝西裤、原白鞋 |

## 美术来源与适配

两张新图通过可用的 OpenAI image generation 制作。原始 PNG 和原样 prompt 保留在 `artwork/kling-capsule-24/male-day/source/board-{a,b}.*`。生成工具保留原件 `/workspace/generated_images/`，仓库收录副本。参考图是已有的 `artwork/kling-appearance/source/male-reference.png`。

这些图只是**服装布料供体**，不是运行中的新人物。生成的头、脸、颈部、手臂、手、裤子、鞋子和背景全部排除。供体只贡献手工确认衣布区域的 RGB；轮廓、所有 alpha、ownership PNG、atlas 裁切/位置及原始帧绑定全部继承经过修订的 `teal-camp-shirt-v5.zip`。遮挡处缺少的供体布料由邻近衣布完成，不能声称是视频精确提取的隐藏图层。

衣领、口袋、叶片、几何纹样、分片和褶纹来自新绘制的图像，不是原衬衫的单纯换色。最终版型仍是已验证的短袖衬衫，不宣称获得新增长袖、大衣轮廓或布料物理。

[第一组供体衣布范围](board-a-donor-review.png) · [第二组供体衣布范围](board-b-donor-review.png)。这里的多边形用于限制供体采样范围，不绘制人物轮廓。曾在远侧衣边发现少量生成手臂被错误包含；使用放大坐标网格人工收回边界后才认可 prototype，没有用肤色分类把暖色衣服当成皮肤删去。

[六款站姿](six-standing-prototype.png) · [六款困难姿势](six-difficult-prototype.png)是离线原生素材适配检查。原生分辨率为 704×1056，展示缩放只服务审阅。prototype 只组合新上衣和指定下装，因此其鞋子仍是源白鞋；最终 `release.json` 中靛蓝刺子、橄榄原野会在运行时选择既有棕鞋。真正保存、导出和动画审阅由本批次的生产合成器/页面证据单独报告。

## 复现

```sh
python scripts/capsule24-male-day-build.py --board a --donor-review
python scripts/capsule24-male-day-build.py --board b --donor-review
python scripts/capsule24-male-day-build.py --board a --prototype
python scripts/capsule24-male-day-build.py --board b --prototype
python scripts/capsule24-male-day-build.py --board a
python scripts/capsule24-male-day-build.py --board b
python scripts/capsule24-male-day-verify.py
```

完整生成拒绝覆盖已存在的新 ZIP。重新制作应使用新的版本身份并保留已发布资产；不要为了复现而覆盖历史文件。依赖为既有 Pillow、NumPy、SciPy 和项目作者工具，不引入运行时依赖。

## 验收边界

`release.json` 包含六套预设、供体和资产 SHA、每个源姿势的 RGBA/ownership 哈希。作者流程逐姿势断言原头部/手区、源 alpha、服装之外的身体像素和 ownership 不变。`archive-checks.json` 再独立解码最终 ZIP，检查全部 528 个衣物姿势与作者像素一致、ownership PNG 字节相同及其他 manifest 字段不变。运行时的保存重开与导出另行核对，不能把离线 contact sheet 当作已通过的页面截图。

当前 V5 基底已经包含原生 106–110 的 `handProtectionReviews`，用于此前审查过的拳头边旧灰衣像素。第一次全量检查发现旧 warm-date 工具只检查原始多边形，连当前基底本身也会被判重叠。因此本批次的检查按生产运行时规则读取基底原有的逐帧手部边界，所有记录、保护范围与 ownership 原样继承，没有新增加或扩大许可。[基底只读诊断](baseline-hand-review-diagnostic.json)记录原始多边形、原有 review，以及原始多边形内已有的 38/55/35/106/71 个衣物像素和按既有有效边界检查的零重叠结果。[106/110 原人物与六款实包复核](existing-hand-review-106-110.png)展示拳头边界，没有新增手部重绘。

衣服仍继承 V5 袖根和既有裤腰形状。很小的缝线、细褶和口袋会随源姿势压缩或 GIF 量化软化，尤其交叉臂、深蹲与起落阶段；本轮没有为了消除这些源适配边界而改画人体。原视角衣服不能自动当成侧视服装使用。
