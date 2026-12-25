# 新衣橱：24 套 Kling 搭配

在上一批 Capsule24 之外继续增加男女各12套搭配，沿用两个人物的原视角动作。男版新增12款上衣，搭配已有裤鞋；女版新增12款裙装。新绘制布料的领口、门襟、口袋、刺绣、印花与织纹，贴合已有审定版型，不重新生成角色身体或动作。

完整搭配图鉴现有103套（男版48套、女版55套，不含恢复原装选项），服装资产总数169件。本批增加24张真实缩略图，保留之前79张缩略图和145件服装资产。

## 工作台入口

打开 `workbench.html?character=male&mode=wardrobe`（女版将 `male` 改成 `female`），在 **Your outfit** 下点击 **新衣橱 · 12 套**。上一批仍在 **新套装 · 12 套**，也可以按中文款名搜索。

服装选择保留当前发型、发色和表情。**Save wardrobe** 保存可编辑工程，**Reopen wardrobe** 重开；**Export CharacterPack** 导出完整角色供独立播放器使用。筛选只展示缩略图，衣物包在选中时加载。

## 图鉴

[男版12套高清总览](review/male-twelve-looks.png) · [女版12套高清总览](review/female-twelve-looks.png)

| 系列          | 向右动画                                           | 向左动画                                          |
| ------------- | -------------------------------------------------- | ------------------------------------------------- |
| 男版·都市日常 | [GIF](review/male-day-all-actions-right.gif)       | [GIF](review/male-day-all-actions-left.gif)       |
| 男版·宴会礼服 | [GIF](review/male-evening-all-actions-right.gif)   | [GIF](review/male-evening-all-actions-left.gif)   |
| 女版·休闲花园 | [GIF](review/female-day-all-actions-right.gif)     | [GIF](review/female-day-all-actions-left.gif)     |
| 女版·约会婚礼 | [GIF](review/female-evening-all-actions-right.gif) | [GIF](review/female-evening-all-actions-left.gif) |

每张GIF展示六套真实合成角色，依次播放待机、走路、跑步、单次跳跃和庆祝。动作之间直接切换，各动作保留现有帧序和节奏。总览使用原生尺寸，便于放大检查领口和图案。

## 美术与兼容范围

八张新生成设计板、原提示词、衣布取样配置和来源哈希保留在 `artwork/kling-atelier-24/`。只使用新绘制衣布；供体里出现的人脸、手臂、裤鞋及背景不进入角色素材。被遮挡的衣布用邻近布料补齐，不声称从原视频准确提取了隐藏图层。

本批男装沿用审定短袖版型，女装沿用审定无袖A字裙版型。围裙、背带、马甲等属于版型内的叠穿设计；没有新增长袖、大衣外轮廓、裙摆物理或新的骨骼动作。原视频的模糊帧和既有版型的困难折线仍须以实际GIF检查。

实际审阅仍可见抬臂袖根硬折、深蹲图案压缩和裙腰侧边台阶。已有波浪发型的耳颈浅色空隙与上一批实际导出逐像素一致，本轮没有修改发型。具体查看范围与限制见 [男日常独立复核](audit/male-day-independent-visual-review.json)、[男礼服作者自查](audit/male-evening-production-visual-review.json) 和 [女版生产审阅](audit/female-production-visual-review.json)。

本批绑定男版88帧、女版96帧的原视角素材；**没有登记为侧视可用**。上一批服装、旧保存工程、默认人物、源帧、锚点和原有导出格式保留。

## 验收记录

技术检查和美术审阅分别记录，最终效果以真实合成图和GIF为准。

24套共2,208个原生服装姿势通过合成、保护区、保存重开和独立导出检查。实际浏览器逐套选中24款并下载PNG，男女各一套混搭完成全新会话重开、全部184帧导出读回与独立播放器导入；页面与网络错误均为0。995项单元测试、67项Python测试、12项资产检查及生产构建通过，旧145件服装资产保持原字节。

- [发布与旧资产保护](publication.json)
- [生产合成、保存和独立导出](acceptance/collection-summary.json)
- [实际工作台试穿与保存重开](ui/report.json)
- [缩略图与源图绑定](thumbnails/report.json)
- [最终检查汇总](verification.json)

各系列的供体说明、困难姿势和限制另见：[男日常](male-day/README.md)、[男礼服](male-evening/README.md)、[女日常](female-day/README.md)、[女礼服](female-evening/README.md)。
