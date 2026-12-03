# Studio32 同款侧视适配

这批将此前 **32 套风格系列**补齐侧视：男版 16 套、女版 16 套。它们与原视角是同款设计，使用各自原生尺寸、动作帧和定位的独立服装包。原来的 135 套图鉴没有被替换，也不表示历史所有服装都已拥有侧视。

## 从哪里打开

打开工作台 `workbench.html` → **侧视动作与换装** → 选择男版或女版 → **服装组**：

- **风格系列 · 日常旅行 · 8 套**：男女各 8 套。
- **风格系列 · 节庆礼服 · 8 套**：男女各 8 套。

每组有原片和 8 个搭配按钮。男版可独立换上装、两种裤装和鞋；女版使用连衣裙槽，换鞋不会清除裙子。现有侧视发型、染色、单次跳跃、移动预览、定位检查、保存和导出仍然可用。

男版落地补帧实验仍是独立素材组。这批服装绑定默认侧视原片，未扩展到实验新增的两张落地帧。

也可以在原视角换装工作台选中这批任意一套，点击 **查看这套的侧视搭配**；侧视有返回原视角同款的链接。链接选择同款服装，发型和临时混搭不会自动跨视角复制。

直接入口（在应用服务域名后使用）：

- 男版日常：`/workbench.html?character=male&mode=side-view&collection=studio-day`
- 男版礼服：`/workbench.html?character=male&mode=side-view&collection=studio-evening`
- 女版日常：`/workbench.html?character=female&mode=side-view&collection=studio-day`
- 女版礼服：`/workbench.html?character=female&mode=side-view&collection=studio-evening`

## 预览

| 分类     | 全套站姿                                          | 原视角 / 侧视                                          | 四动作向右                                                 | 四动作向左                                                | 跑 → 一次跳跃 → 跑                                         |
| -------- | ------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------- |
| 男版日常 | [总览](review/male-studio-day-overview.jpg)       | [同款对照](review/male-studio-day-two-views.jpg)       | [GIF](review/male-studio-day-four-actions-right.gif)       | [GIF](review/male-studio-day-four-actions-left.gif)       | [GIF](review/male-studio-day-run-jump-run-right.gif)       |
| 男版礼服 | [总览](review/male-studio-evening-overview.jpg)   | [同款对照](review/male-studio-evening-two-views.jpg)   | [GIF](review/male-studio-evening-four-actions-right.gif)   | [GIF](review/male-studio-evening-four-actions-left.gif)   | [GIF](review/male-studio-evening-run-jump-run-right.gif)   |
| 女版日常 | [总览](review/female-studio-day-overview.jpg)     | [同款对照](review/female-studio-day-two-views.jpg)     | [GIF](review/female-studio-day-four-actions-right.gif)     | [GIF](review/female-studio-day-four-actions-left.gif)     | [GIF](review/female-studio-day-run-jump-run-right.gif)     |
| 女版礼服 | [总览](review/female-studio-evening-overview.jpg) | [同款对照](review/female-studio-evening-two-views.jpg) | [GIF](review/female-studio-evening-four-actions-right.gif) | [GIF](review/female-studio-evening-four-actions-left.gif) | [GIF](review/female-studio-evening-run-jump-run-right.gif) |

GIF 使用实际生产合成器的输出、固定半尺寸展示和整组共用调色板。四动作 GIF 明确分段展示 **站立、走路、跑步、单次跳跃**，不把段落切换当成新的过渡效果；跑跳跑 GIF 使用现有控制器的真实顺序，整段可重播。向左是向右的镜像，不是新生成的相机视角。侧视原片没有庆祝动作，本轮不伪造这一动作。

## 美术与遮挡

- 沿用已认可的 Studio32 衣服图案和面料，针对侧视躯干、袖子和裙摆重新定位。没有重新生成人脸、四肢或动作；没有将原视角整张精灵图压扁。
- 男版沿用已修订的侧视衬衫轮廓，图案的正面位置和袖片方向分别适配。两种裤色、棕色鞋与原视角搭配对应。
- 女版沿用原生无袖上装和修订过的侧视裙摆，补齐抬臂时的腰部覆盖。补齐区域限于此前已认可的侧视上衣覆盖范围，不修改原片或共用定位。
- 女版领口原背心的一小部分被现行头部保护多边形误圈住。新增、绑定到该原片和定位的服装权限，只允许原背心已覆盖且位于旧头部保护之外的布料；旧服装不会自动启用这一权限。
- 手部遮挡沿用并协调现有审核过的多边形。棕鞋适配时还去掉了旧鞋遮罩与现行手部保护相交的像素，恢复这些原片像素。裤装的轮廓、透明度和遮罩不变；鞋的上述保护收窄是明确的例外。
- 看不到的布料属于设计补全，不声称是视频中的原始隐藏图层。

关键姿势的手工检查覆盖 32 套的站立、跑步、下蹲与抬臂/腾空。仍存在原视频的运动模糊、部分旧袖口的硬边，以及深蹲时图案压缩；本轮没有重画基础侧视身体或新增裙摆物理。技术通过与美术验收分开，最终以 GIF 和实际页面效果为准。

[连续姿势样本与具体美术限制](review/visual-review.md)。并排对照按各自完整画幅展示，原片留白不同，因此两个人物的显示高度不同；原生导出没有缩放身体。

## 资产与验证

[本轮最终验证汇总](verification.json)：1,042 项单元测试、10 项浏览器回归和 12 项既有资产检查通过；全帧与真实页面检查分别记录。

- [目录](catalog.json)：4 组各 8 套；35 个新服装包，包括 16 件男上装、16 件女连衣裙、2 条男裤及 1 双男鞋。每个包绑定原片与定位的 SHA-256。
- 男版 107 个原生帧、女版 102 个；32 套共 **3,344 个服装/姿势组合**。运行与 CharacterPack 原生尺寸为 **512 × 768**，没有调整原身体、锚点或动作时钟。
- [全帧技术验收](acceptance/)：严格导入、每个原生帧的像素哈希、保存重开后逐帧一致、独立解码 CharacterPack 的全部图集后逐帧一致、锚点与动作元数据一致。
- [实际页面检查](ui/)：四组 32 套的真实选择与 PNG 下载；男女各一个发型/服装混搭的保存、全新上下文重新打开和 CharacterPack 下载。
- [新增资产登记](../../artwork/kling-studio-side/accepted-additions.json) 与 [此前 201 个资产快照](../../artwork/kling-studio-side/preserved-baseline.json)：新包是追加，原图、旧服装、旧权限与原视角目录保持原样。

这批各组按需加载 8/11 个服装包，不是一次加载全部 32 套；每个项目的既有资产数量、解压和内存限制保持不变。侧视工作台可保留已访问的独立草稿，切换组别会保留各自选择。

## 重现

先安装项目已有 Python 美术依赖与 `npm ci`。仅当重新制作服装权限时额外需要 `shapely==2.1.2`；读取、运行和 CI 验证不需要 Shapely。

```bash
# 只在新的作者工作区生成；生产脚本拒绝覆盖已发布的衣服包。
python scripts/build-studio32-side-coordinates.py
python scripts/build-studio32-side.py --character male --prototype
python scripts/build-studio32-side.py --character female --prototype
# 审阅 prototypes/ 后，生成全部原生帧。
python scripts/build-studio32-side.py --character male
python scripts/build-studio32-side.py --character female
python scripts/publish-studio32-side.py --publish
python scripts/inventory-wardrobe-coverage.py
python scripts/verify-wardrobe-finish-preservation.py

node --expose-gc scripts/verify-studio32-side.mjs --character male
node --expose-gc scripts/verify-studio32-side.mjs --character female
python scripts/present-studio32-side.py --group male-studio-day
python scripts/present-studio32-side.py --group male-studio-evening
python scripts/present-studio32-side.py --group female-studio-day
python scripts/present-studio32-side.py --group female-studio-evening

npm run build
# 另开终端：npm run preview -- --host 127.0.0.1 --port 5291 --strictPort
CHROMIUM_PATH=/usr/bin/chromium node --expose-gc scripts/capture-studio32-side-ui.mjs
```

完整原生检查帧、可编辑保存和临时导出在 `.review-tmp/kling-studio-side/`；这里提交原生关键帧、审阅 GIF 和验证报告。验收脚本按源素材、资产和实际模块依赖哈希确认结果，不能用旧报告代表新美术。
