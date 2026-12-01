# 验证记录

## 最终素材与实际输出

- 六套最终选择见 `acceptance-plan.json`，逐包 SHA-256 与实际包一致。
- [完整验收](acceptance/summary.json)：577 原生帧、68 GIF、六套工程保存重开及独立 CharacterPack 全帧一致。保留 source / registration 字节、锚点和动作配置。
- [真实浏览器导出](acceptance/browser/report.json)：男日常实际下载工程、重新导入、下载角色包、关闭工作台后在独立播放器显示同一帧；88 原生帧和 gameplay metadata 验证通过。
- [生产构建页面](ui/browser-check.json)：最终六个精确入口全部通过，无资源404或页面异常，390px手机布局无横向溢出。使用静态生产构建，避免将开发热更新结果当作发布页面。
- [动作验证](motion/acceptance.json)：774 个输入相位、落地意图、时间分段场景通过。男侧视 V7、女侧视 V6 保持默认，男补绘 V4 仍是独立候选。

这些记录证明当前输出可复现、兼容与完整。衣服是否自然另见各美术 README，不由技术测试代替。

## 代码与资产

`npm run build` 完成类型检查与最终生产构建。增加回归检查覆盖精确造型入口、取消加载、未保存编辑保留、女版拒绝未采用侧视候选、男侧视独立项目，以及真实UI下载包的跑跳恢复配置。独立审阅发现的女服装ID碰撞问题已加男来源身份检查和回归用例。

单元测试全套运行 831 项，其中 829 项通过、两个主题包解析检查在并发重任务期间超时。停止其他重任务后，连同新增碰撞回归一起隔离重跑相关两个文件，25 项全部通过；最终覆盖的单元用例共 832 项。没有增加测试超时或关闭断言。

仓库 CI 工作流中的美术守卫均已执行。初次环境缺少 OpenCV 的三个头发检查，在独立临时环境安装仓库固定版本后全部通过；其余检查通过。它们包含衣服、头发耳缘、配方、覆盖与时序、旧素材保留、侧视/落地候选和配对服装的已有守卫。

旧素材保留检查现另附固定哈希的新增登记，只放行本轮3个独立修订包，保留历史113项的原始基线。15项负向及正向回归验证旧项删除、漏登记、包体篡改或错误来源仍会失败；真实全仓守卫通过。

最终目录刷新及检查通过：116 个当前可选服装文件、22 个来源/视角分组、5 个源包、10 份注册数据，绑定/帧问题为0。116是包含修订和配色的文件数，不能当作116种独立设计。女侧视新袖子只计为非内建研究素材。

## 复现

```sh
npm ci
npm run build
npm test
CHROMIUM_PATH=/usr/bin/chromium CHROMIUM_ARGS_JSON='["--no-sandbox"]' npm run test:e2e
python scripts/refresh-wardrobe-coverage-catalogs.py --check
python scripts/inventory-wardrobe-coverage.py --check
node --expose-gc scripts/core-look-acceptance.mjs --reuse-valid
```

美术检查的完整命令见 `.github/workflows/verify.yml`。首次准备 Python 环境时使用 `scripts/requirements-kling-wardrobe.txt`。
