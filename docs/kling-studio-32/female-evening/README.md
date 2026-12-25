# Studio32 · 女版晚宴八套

本组增加银月星河、绯红玫瑰、珍珠金百合、紫晶蝶翼、孔雀翎羽、香槟流光、黑珍珠几何、玫瑰金山茶八款新衣物。每款具有独立胸片、腰饰和裙纹，沿用已批准的无袖 A 字裙轮廓。[衣物原稿及精确提示词](../../../artwork/kling-studio-32/female-evening/README.md)与[手工裁切图](../../../artwork/kling-studio-32/female-evening/cloth-trace-overview.png)可追溯实际来源。

## 构建与审阅

```sh
python -B scripts/studio32-female-evening-build.py --prototype
```

原型输出在 `/tmp/studio32-female-evening/prototype`。每款检查 16 个既有原生姿势：0、35、51、55、58、63、78、86、89、90、95、99、102、104、109、112；其中包括站立、迈步、腾空、深蹲、举臂与原视频模糊帧。原型经逐格及原生尺寸审阅通过后，使用以下完整构建入口：

```sh
python -B scripts/studio32-female-evening-release.py
python -B scripts/studio32-female-evening-finalize.py > docs/kling-studio-32/female-evening/frozen-input-verification.json
```

完整构建每款 96 帧、共 768 帧，以两个隔离 worker 运行；已有 ZIP 时拒绝覆盖。完整构建须与批准的 16 帧逐项审计一致，7 张原生预览和一张 contact 须与批准原型逐字节一致。临时重复 PNG 留在 `/tmp`，永久仅保留每款 0/109 两张原生 PNG、16 姿势 contact、审计与最终 ZIP。

仅只读导入既有 `scripts/capsule24-female-common.py`，固定 SHA 为 `64a7386291f93b2a35851b19a72700b15c6ac5022afa17725b298020b1becb95`。没有修改旧 fitter、旧衣物库、人物源、注册点、角色身体或导出协议。

## 范围与已知限制

本组仅覆盖 Kling 女版原视角，使用 `core-ivory-finished-collar-v2` 的 alpha、ownership、atlas、源绑定、遮挡顺序和领口权限。只替换已拥有衣布像素的 RGB；脸型、身体比例、皮肤、白鞋、动作节奏和其他源像素不变。不新增侧视款式、袖子、裙形或布料物理。

裙摆仍沿用既有二维形变。深蹲时腰饰会压缩，89 等帧的胸片及腰扣会明显压缩、拉扯，下缘会变窄，102/112 等帧的既有腰线会遮住部分腰饰；裙侧的局部直边、下蹲折角与原视频运动模糊保持现状。本轮检查是否新增断层/灰背景/人体供体，不能把这些既有限制描述成真实布料垂坠。女版既有 waves 发型在部分姿势的肩颈空隙也是原有发型问题，本组无权改写头颈或发型像素。

技术验证与美术验收分别记录。最终运行时实际播放、左右 GIF、发型混搭、保存重开、独立 CharacterPack 与 PNG 对比由统一交付报告负责。

## 衣物包

| 款式 | 原生衣物包 |
| --- | --- |
| 银月星河 | [ZIP](../assets/female-evening/studio32-moonlit-silver-v1.zip) |
| 绯红玫瑰 | [ZIP](../assets/female-evening/studio32-ruby-rose-satin-v1.zip) |
| 珍珠金百合 | [ZIP](../assets/female-evening/studio32-ivory-pearl-vow-v1.zip) |
| 紫晶蝶翼 | [ZIP](../assets/female-evening/studio32-amethyst-butterfly-v1.zip) |
| 孔雀翎羽 | [ZIP](../assets/female-evening/studio32-peacock-fanfare-v1.zip) |
| 香槟流光 | [ZIP](../assets/female-evening/studio32-champagne-scallop-v1.zip) |
| 黑珍珠几何 | [ZIP](../assets/female-evening/studio32-noir-pearl-deco-v1.zip) |
| 玫瑰金山茶 | [ZIP](../assets/female-evening/studio32-rose-camellia-v1.zip) |

## 最终冻结结果

八款共 768 个原生帧已完成，每帧 alpha、ownership 和遮罩外源像素变化均为 0。每款 16 个批准姿势的逐项审计与完整构建一致；56 张原生预览加 8 张 contact 逐字节匹配批准原型。仓库仅保存其中的 16 张 0/109 原生预览和 8 张 contact，其余重复预览留在临时目录。

[八款站姿](final-all-eight-000.png)与[八款下蹲](final-all-eight-109.png)由最终完整构建输出组合，与批准原型的总览也逐字节一致。[完整构建证明](full-native-verification.json)、[冻结输入复核](frozen-input-verification.json)、[美术检查记录](prototype-visual-review.json)及[衣物包清单](release.json)区分技术验证、视觉观察和既有限制。

最终 release SHA256：`b02e74d8e32696ecd03867ec213f841f064d9fb6f54304139d1d19d0fc20946b`。本记录确认作者离线全帧构建；浏览器播放、左右 GIF、独立导出和保存重开的生产验收由统一交付报告另外记录。
