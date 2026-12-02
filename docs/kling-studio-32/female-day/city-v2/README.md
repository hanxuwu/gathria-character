# 千鸟格裙 · 独立衣布取样修订

旧候选在下蹲和偏侧姿势会出现第二段不相连的黑色带尾。根审在放大帧 109 时发现这一问题，因此撤回了旧清单 `0374d060a96b769218f791b12a07bb70f5bcc8bc17b55e5819c6f512cc8d7a22` 的发布准入；技术 alpha / ownership 检查通过不能替代美术审阅。

[同帧前后对比](before-after-native-details.png)包含 0、89、102、109 的原生 1× 衣物区。左图是撤回候选，右图是重新批准的 city-v2 原型。

原画有两条黑色带尾；在现有二维映射中，右侧带尾有一部分落在裙片补齐区，被横向镜像取样后产生副本，另一部分虽在真实画稿内，却在姿势压缩后成为不相连的片段。修正分两步，均适用于所有帧：

1. 在独立的供体坐标定义中选中会被切散的第二条右带尾，用同一原画的相邻千鸟格衣布补齐，保留连接腰结的主尾和腰结。
2. 裙侧超出供体范围的样本若镜像命中带尾，用同类无带尾衣布完成延展，避免重新生成副本。

该修正只改变已有衣布内 RGB，保持源人物、alpha、ownership、动作、锚点与 atlas 几何不变。它没有为帧 89 或 109 单独加遮盖，避免按帧打补丁产生跳变。站姿 0 改动 139 个衣布像素，主腰结保留；89、102、109 分别改动 4663、2281、3269 个衣布像素。旧裙形的深蹲压缩、领口倾斜、腰侧平台与源运动模糊仍在，并未声称新增布料物理或达到无瑕疵。

独立输入为 `scripts/studio32-female-day-city-v2-build.py` 与 `artwork/kling-studio-32/female-day/city-v2/donors.json`。原始八款定义、共享生成器和冻结取样器均不修改。[前七款冻结记录](prior-seven-freeze.json)绑定其他七款 ZIP、逐帧审计、批准原型和 PNG / contact，共 45 个文件。

```sh
python -B scripts/studio32-female-day-city-v2-build.py --prototype --output /tmp/studio32-female-day/city-v2b-prototype
python -B scripts/studio32-female-day-city-v2-build.py
```

根审实际查看了四个同帧前后对比和 16 姿势 contact，批准修订原型后再运行完整 96 帧。已撤回的旧衣物 ZIP 仍是 `docs/kling-studio-32/assets/female-day/studio32-city-houndstooth-v1.zip`，只作为修订前证据和重建差异约束输入；新衣物包在 `assets/female-day/city-v2/`，发布清单只选择新包。

旧根路径 ZIP 是**未发布的作者参考候选**，供 `beforeAsset` 精确对照，不是可选服装，也不计为第 33 款。最终 catalog 仅登记 `docs/kling-studio-32/assets/female-day/city-v2/studio32-city-houndstooth-v1.zip`，沿用同一个服装 ID 和预设。修订前的站姿、下蹲及 contact 存于 [before/](before/)，保留旧审阅哈希的可验证历史；它们同样不进入 catalog。
