# 六套核心造型：实际导出验收

最终六套已完成 **577 个原生帧、68 个左右方向 GIF** 的技术检查，详见 [完整汇总](summary.json)。包含 30 张选定关键帧的原生透明 PNG，以及 5 张实际浏览器截图。

本目录的 GIF 由项目生产导出器直接生成。角色源帧、动作顺序、FPS、锚点和跑跳恢复路线来自对应源文件绑定的 gameplay profile。未添加插帧、改变姿势、重新裁剪人物或平移重心。

技术验收与美术验收分别记录。`report.json` 的像素一致性通过，表示保存和导出忠实保留当前合成结果，不表示所有衣服接缝已经达到美术验收标准。浏览器实际操作和界面截图另行提供，本脚本不将程序 API 调用描述为界面操作。

## 查看动画

每套目录包含：

- `idle-{right,left}.gif`：待机循环。
- `walk-{right,left}.gif`：走路循环。
- `run-{right,left}.gif`：跑步循环。
- `jump-{right,left}.gif`：完整单次跳跃，不强制首尾循环。
- `celebrate-{right,left}.gif`：庆祝，仅原视角拥有此动作。
- `run-jump-run-{right,left}.gif`：生产控制器驱动的一次跑步→跳跃→恢复跑步；完整路线只播放一次。
- `frame-*-native.png`：选定关键帧的原生尺寸透明 PNG，方便放大检查接缝。
- `report.json`：输入和输出 SHA-256、所有源帧哈希、导出动作帧序列与解码后每帧延时。

| 造型 | 向右跑跳跑 | 向左跑跳跑 | 验收记录 |
| --- | --- | --- | --- |
| 原视角男生日常 | [GIF](male-original-daily/run-jump-run-right.gif) | [GIF](male-original-daily/run-jump-run-left.gif) | [JSON](male-original-daily/report.json) |
| 原视角男生婚礼 | [GIF](male-original-wedding/run-jump-run-right.gif) | [GIF](male-original-wedding/run-jump-run-left.gif) | [JSON](male-original-wedding/report.json) |
| 原视角女生日常 | [GIF](female-original-daily/run-jump-run-right.gif) | [GIF](female-original-daily/run-jump-run-left.gif) | [JSON](female-original-daily/report.json) |
| 原视角女生婚礼 | [GIF](female-original-wedding/run-jump-run-right.gif) | [GIF](female-original-wedding/run-jump-run-left.gif) | [JSON](female-original-wedding/report.json) |
| 侧视男生日常 | [GIF](male-side-daily/run-jump-run-right.gif) | [GIF](male-side-daily/run-jump-run-left.gif) | [JSON](male-side-daily/report.json) |
| 侧视女生日常 | [GIF](female-side-daily/run-jump-run-right.gif) | [GIF](female-side-daily/run-jump-run-left.gif) | [JSON](female-side-daily/report.json) |

GIF 采用导出器现有的半原生尺寸和统一调色板；`frame-*-native.png` 与独立 CharacterPack 保留原生 RGBA。GIF 的厘秒延时使用累计误差分配，因此 24 FPS 在 GIF 中表现为 40/50 毫秒交替，整个片段时长保持最接近源时钟的可表示值。

## 检查范围

1. 每个源包内**全部原生帧**经过真实换装合成器，记录 RGBA SHA-256。
2. 实际导出可编辑工程、重新导入、再次渲染全部原生帧，要求逐像素一致，源包与定位配置字节不变。
3. 实际导出独立 CharacterPack，使用 pack reader 读取，再从独立 PNG 图集中按 manifest 坐标提取每帧，要求与合成器结果逐像素一致；检查 gameplay metadata 与锚点完全一致。
4. 生产 GIF 导出后独立解码：检查帧位置数、源时钟累计延时、跳跃与跑跳跑无循环扩展，以及每一个左右帧互为精确镜像。
5. 在验收前后检查素材与相关源代码 SHA-256，防止运行期间更换文件后沿用旧报告。

控制器任意跑步相位触发跳跃、落地恢复等更广泛的输入时序检查见 [动作验收](../motion/README.md)。

## 重新生成

```sh
node --expose-gc scripts/core-look-acceptance.mjs \
  --plan docs/core-look-release/acceptance-plan.json \
  --reuse-valid
```

只重跑指定造型：

```sh
node --expose-gc scripts/core-look-acceptance.mjs \
  --cases male-original-daily,female-side-daily \
  --reuse-valid
```

`--reuse-valid` 仅在该造型计划、素材、生产代码及全部已有输出哈希均一致时复用结果。完整执行生成 `summary.json`；指定子集会生成独立 `summary-*.json`，不会冒充六套完整验收。

可编辑工程与独立角色包默认写入 `.review-tmp/core-look-release/<case>/`，避免将重复的大文件塞入审阅目录。每套报告记录准确的本地路径、字节数和 SHA-256；只有实际发布后才应提供外部下载链接。

## 实际浏览器流程

[浏览器验收记录](browser/report.json)使用全新 Chromium 上下文与真实素材，没有拦截或替换网络数据。本轮实际操作男版原视角日常造型：

1. 从核心造型入口打开精确服装组合，选择跑步、向左、第 5 个动作位置（原生帧 55）。
2. 点击保存工程并下载，切回 Original，再将刚下载的文件重开；同帧预览画布与保存前完全一致。
3. 点击下载透明 PNG 与独立 CharacterPack；实际下载 PNG 与原生帧 55 精确镜像一致，实际包的全部 88 帧、动作路线与锚点通过独立解析核对。
4. 关闭换装工作台，在独立播放器导入刚下载的角色包，显示跑步向左的原生帧 55。

[重开后的工作台画面](browser/05-reopened-native-frame-display.png) · [独立播放器画面](browser/04-independent-player-frame.png) · [播放器完整界面](browser/03-independent-player-imported.png)

这一轮还修复了浏览器导出时漏传 gameplay profile 的问题：UI 下载的包现在保留同一套跑步→跳跃→恢复路线。修复前的动作图片与单次跳跃标志没有丢失，缺失的是 reviewed transition metadata。此浏览器流程覆盖一套男生日常造型；六套的完整原生帧、可编辑保存与独立导出均由前述验收脚本检查。

复现浏览器流程（先启动相应开发/预览服务器）：

```sh
CORE_REVIEW_ORIGIN=http://127.0.0.1:5180 \
  node --expose-gc scripts/core-look-browser-review.mjs
```

运行期间保持页面源代码稳定，或使用已构建的静态预览，避免开发服务器热更新重载已消费入口参数的页面。五张截图均来自实际浏览器；没有将脚本合成图当成 UI 截图。
