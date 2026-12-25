# 婚礼装 V10：落地时裙腰悬翼与尖尾修订

V9 的原生102帧中，裙片上沿在远侧伸出躯干，形成悬空的直线；近侧也留有尖尾。V10 仅收回这些位于原人物透明区域中的多余裙片，让腰部沿连续曲线向下展开。新外缘与原裙边切线衔接，并从原有裙腰描边取色，补约一个原生像素的柔和细边。

- [原生102全身前后对比](wedding-102-native-before-after.png) · [原生2倍腰部细节](wedding-102-waist-native-2x.png)
- [99–104邻帧，上V9／下V10](wedding-99-104-before-after.png) · [103–108实际合成，上V9／下V10](wedding-103-108-production-before-after.png)
- [实际导出跳跃，向右](wedding-jump-v9-v10-right.gif) · [向左](wedding-jump-v9-v10-left.gif)
- [运行时原生102透明图](wedding-v10-frame102-runtime.png) · [实际合成验证](runtime-review.json) · [GIF时钟与哈希](presentation.json)
- [独立V10服装ZIP](../assets/ivory-wedding-dress-v10.zip) · [修改范围与保护证据](../../../../artwork/core-look-release/female/waist-v10/review.json) · [封包校验](../../../../artwork/core-look-release/female/waist-v10/pack.json)

## 技术结果

新资产 ID 为 `ivory-wedding-dress-v10`。SHA256：`5d3dfa50ed06a0d007ee6da77a434fded20a3b07da76963d3c2467fae2b5eb3b`。

96帧封包解码与生产合成器检查通过，仅99–107九帧变化，其余87帧逐像素一致。使用平滑权重进入和退出局部修订，动作首尾、其他动作、源动作清单和24FPS时钟完全保留。GIF为39帧、1630ms、单次播放；向左仅镜像。

所有变化位于旧服装ownership内、原人物alpha为0的上裙区域；没有新增ownership或颈部权限。原人物所有可见源像素、皮肤、头手保护区域都保持原合成结果。裙片自身的外轮廓和alpha有意改变，只有新描边附近的少量衣料RGB变化。原 V9 ZIP、源人物、registration及 `female-neckline-cloth-v2` 均保持不变。

## 美术结论与边界

102的悬翼明显缩短，远侧裙腰接入躯干，近侧尖尾收回，相邻落地帧保持同一裙片与褶皱。此修订没有重新生成整个人物或整条裙子。

仍保留的限制：90/102的旧灰领口混色、腰带内部的平直色块、原视频中的动作模糊和其他姿势的既有裙摆问题。这是经过实际视觉审阅的局部改善，不能宣称整个婚礼装所有动作已无穿帮。领口图像生成试绘没有加入此资产。

## 复现

先运行 `node scripts/core-look-female-review.mjs` 取得原 V9 的实际合成参考，然后依次运行：

```sh
python scripts/core-look-female-waist-candidate.py
python scripts/core-look-female-waist-pack.py
node scripts/core-look-female-waist-runtime.mjs
python scripts/core-look-female-waist-present.py
```

工作用PNG/NPZ只写入 `/tmp/core-look-release/female/`；项目仅保留一个V10 ZIP及审阅证据。
