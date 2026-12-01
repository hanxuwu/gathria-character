# 女版核心日常与婚礼装：前臂修订与婚礼落地裙腰

本轮将当前已存在的 `coral-daydress-v9` / `ivory-wedding-dress-v9` 纳入核心搭配。它们此前只出现在单件衣物选项中，推荐预设仍使用 V8。没有新增裙装设计或重新生成角色。

随后继续完成了独立的婚礼 V10：[落地裙腰修订与左右GIF](waist-v10/README.md)。102悬空的裙腰已收回躯干，补上连续外缘和细描边；修订覆盖99–107九个邻帧，其他87帧及源人物可见像素保持一致。V10保留V9的前臂修订。旧V9仍保留，下面V8/V9对照作为原前臂修订的独立证据。

## 实际改善

当前生产合成器对两套服装分别渲染 V8/V9 的全部96个原生帧。每套仅在原生55、63两帧有差异，分别451、320像素，去掉交叉前臂下方不自然的矩形深色衣料条。其余94帧、全帧alpha和ownership完全一致，头部与双手受保护像素完全一致。

- [原生前臂连接对照](arm-join-native-before-after.png)
- [跑步：V8 / V9，向右](female-core-run-v8-v9-right.gif) · [向左](female-core-run-v8-v9-left.gif)
- [单次跳跃：V8 / V9，向右](female-core-jump-v8-v9-right.gif) · [向左](female-core-jump-v8-v9-left.gif)
- [实际合成核对](runtime-review.json) · [独立像素与保护检查](integrity.json) · [GIF和原生裁切](presentation.json)

GIF使用同一原生24FPS、固定显示尺寸和每段统一调色板。跑步16帧/670ms；跳跃39帧/1630ms，跳跃不循环。这里的V9只改善跑步55/63，不把未变化的跳跃包装成新增修复。

## 尚未解决：模糊领口

90/102仍有旧灰背心与皮肤混合的领口边。新增的[两像素局部提案](neckline-proposal/review.png)只稍微软化最外侧阶梯，仍不能消除暖灰残边，而且不能证明这些混色像素完全属于衣料。根代理已目视复核，**本提案未采用，不接入运行时权限或核心服装**。

提案的确切像素、来源和审阅限制见 [neckline-proposal.json](../../../artwork/core-look-release/female/neckline-proposal.json)。旧V1/V2权限、人物源图、共享定位和原服装文件都保持不变。

进一步尝试了真实图像生成的领口局部补绘：[原生4倍裁切对比](neckline-paint/neckline-current-imagegen-native-4x.png)、[原尺寸全身回贴示意](neckline-paint/neckline-full-frame90-before-after-1x.png)、[88–92相邻帧审阅GIF](neckline-paint/rejected-f90-neighbor-jump-study.gif)。生成的细滚边比灰色残边自然，但整个裁切被重绘：回贴后改变29,810像素，其中7,800像素在头/手保护范围，alpha也不一致。**这个图像生成候选同样未采用**。相邻帧GIF只有90被回贴，专门暴露单帧补绘的连续性风险，不是修复完成后的跳跃导出。

[原始生成图、完整prompt和拒绝记录](../../../artwork/core-look-release/female/neckline-paint/)保留供后续美术参考；没有扩大运行时权限来放行重绘。未来需要逐姿势注册到原生坐标、只覆盖确定衣料区域的领口补绘，并完整检查邻帧。

原V9婚礼装102的远侧悬翼与近侧尖尾已在V10做局部修订。腰带内部平直色块、其他姿势的既有裙摆问题和原片模糊仍需后续美术处理。本轮推荐表示有实际改进且技术可用，不等于所有动作完全无穿帮。
