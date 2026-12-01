# 核心造型首次加载：有界 ZIP 解压

本次保留原素材、完整导入与全帧检查，只替换 ZIP DEFLATE 条目的解压实现。六套核心造型在同一台机器的生产构建冷启动对比中均更快，首个就绪画布和下载的素材文件保持一致。

## 实际页面测量

基线为 `3db7a2d1d31e0e26e3630e42948f2fd5096de0c0`，修改后只加入本次 ZIP 解压代码。使用 Playwright 配套 Chromium `156.0.8078.4`、1280×900 视口、独立浏览器 context、关闭浏览器缓存的本地生产服务；每个造型前后各测一次。

| 核心造型     |   修改前 |   修改后 | 本次减少 |
| ------------ | -------: | -------: | -------: |
| 男原视角日常 | 18.22 秒 | 10.34 秒 |    43.3% |
| 男原视角婚礼 | 19.95 秒 | 11.10 秒 |    44.4% |
| 女原视角日常 | 20.10 秒 | 10.52 秒 |    47.7% |
| 女原视角婚礼 | 19.07 秒 | 10.84 秒 |    43.2% |
| 男侧视日常   |  8.39 秒 |  6.61 秒 |    21.3% |
| 女侧视日常   | 12.62 秒 |  8.10 秒 |    35.8% |

计时终点是编辑器 `aria-busy=false` 且画布已挂载，原有全帧预检已执行。六个首屏画布 PNG 的 SHA-256 前后相同，ZIP 请求资源名与字节数相同，没有页面异常。worker任务数量也相同。

这是本地单轮配对样本，能够说明该机器上的改善，不能当作真实网络或所有设备的速度承诺。首屏画布比较不代替完整动画的美术验收。原始数据：[前](before.json) · [后](after.json) · [汇总与代码指纹](comparison.json)。

## 原因与改动

原视角 source ZIP 的 PNG 条目使用 DEFLATE，原实现每次输入1 KiB至 `fflate.Inflate`。原页测量中，source archive worker约占6.9–8.2秒；侧视 source ZIP 使用stored条目，同一步约0.4–0.8秒。大部分首屏时间花在本机验证与解压，已有工具懒加载和缓存并没有消除冷启动成本。

新增 `src/core/bounded-inflate.ts` 复用项目已有的 `pako/browser` raw inflater，为 `pack.ts` 与 `bounded-archive.ts` 共用。仍以1 KiB输入块读取，每块输出最多32 KiB，写入前检查声明上界，并检查完整流结束、未消费尾随数据及精确输出尺寸。外层ZIP目录、允许路径、格式容量、CRC和PNG检查全部保留；worker取消和传输失败处理沿用原流程。

现有PNG解码、source/garment/appearance缓存、选择与撤销、旧项目格式、动作时序及素材文件没有修改。未增加依赖。待机时未选择的侧视发型库重复解压，以及服装PNG严格路径的重复解压，是后续可独立评估的优化点，本轮未实施。

单独的codec微基准采用真实男版源包的两个PNG条目：fflate为2.54–2.71秒，候选raw inflater为0.45–0.53秒，两者输出SHA相同。它是Node中的条目解压比较，不是整页速度；完整页面改善以表格为准。[独立微基准记录](codec-microbenchmark.json)

## 完整性与验证

- 六套核心造型依赖的17个实际ZIP、75个条目，与独立 `node:zlib.inflateRawSync` 逐字节比对全部一致，输入ZIP哈希不变。[逐包与逐条目记录](archive-parity.json)
- 新增23项测试：stored/fixed/dynamic DEFLATE、多块输入、真实PNG条目、输入不变、同块/跨块尾随数据、连接流、截断、非法块、声明尺寸和膨胀越界。
- 118项既有相关测试通过：CharacterPack V2/V3/V4、source preparation、wardrobe project、appearance bank。加上新增测试共141项。
- 类型检查、最终生产构建通过，六套核心入口实际完成加载。

```sh
npm test -- src/core/bounded-inflate.test.ts src/core/pack-v2.test.ts src/core/pack-v3.test.ts src/core/pack-v4.test.ts src/core/source-preparation.test.ts src/wardrobe/project.test.ts src/appearance/bank.test.ts --maxWorkers=2
npm run build
npm run preview -- --host 127.0.0.1 --port 5192 --strictPort
```

在另一个终端运行以下命令。它使用配置好的Playwright Chromium，只打开headless测试页面，输出新的本机测量JSON；原有历史数据不会被覆盖。

```sh
PROFILE_BASE_URL=http://127.0.0.1:5192 PROFILE_OUTPUT=/tmp/core-look-loading.json node docs/core-look-followup/loading/profile.mjs
```

测量脚本记录worker任务、状态阶段、网络字节和long tasks，本身会有少量固定的测量开销；前后使用相同探针。
