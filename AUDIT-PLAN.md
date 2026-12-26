# 上线门禁审计 · Implementation Plan（2026-12-26）

对象：PayRoute Checker（hot.yqspay.com/payroute/）。模式：只审计不改业务代码，等 huanxi 确认再动手术。

## Step 1 基准（实测）
- Git：工作区干净，已切分支 audit/pre-release
- index.html 81,226 B（gzip 21,720 B）；CSS 约 27 KB、JS+内嵌数据约 25 KB；零外部依赖
- 本地服务首字节约 6 ms；线上 hot 全量下载约 1.97 s（81 KB 未压缩传输，nginx 未开 gzip 是主因）
- 测试 9/9 通过；内存：纯静态页无常驻进程，浏览器侧无框架运行时
- 浏览器截图与 Console/Network 检查进行中

## Step 2 减法清单（最致命优先）
1. **传输浪费**：81 KB HTML 未 gzip（压缩后 21.7 KB），线上慢 4 倍。nginx 开 gzip/brotli 或预压缩，零代码风险，收益最大。
2. **数据三份副本**：providers.json + index 内嵌 DATA + SEO 页手写表格，改一家费率要改三处，已实际发生漂移风险。应单一数据源生成。
3. **CSS 膨胀**：27 KB 样式、23 处渐变，深蓝渐变+光晕+玻璃拟态叠满，一眼 AI 味。砍一半装饰层，留排版与留白。
4. **动效冗余**：routeReveal 多档 delay + hover lift，低端机掉帧且无信息价值。只留结果出现一处过渡。
5. **文案废话**：Hero 副标题与信任条重复「中立/开源/核查日期」三遍。砍到一处。
6. **对比表信息密度低**：14 行只显费率/MoR/license，大陆资格这个核心结论不在表里。加资格列、删装饰列。
7. **无统计无错误监控**：上线后不知道检测完成数与 JS 报错，门禁缺观测。接 GoatCounter 或自托管计数。
8. **assets 配图进仓库**：460 KB PNG 与站点无关，拖慢 clone；移出或 LFS。

## Step 3 拟执行（确认后）
- nginx gzip + 缓存头（不动热榜其他 location）
- 数据单源：构建脚本由 providers.json 生成内嵌 DATA 与对比表
- CSS/动效/文案减法，移动端错位复查
- 统计接入（需 huanxi 注册站点码）
验收：包体、首屏耗时、Console/Network 全绿，核心流程浏览器点通。

## 浏览器审计补充（2026-12-26 桌面实测）
- 核心流程通：默认条件出 12 排名+2 排除+迁移清单；无破图报错症状；Console/Network 与移动端工具受限未验证，门禁判未验证需补测
- P1：评分超 100 无量表说明、并列 Top pick 无 tiebreak 说明；"Answer six questions" 实际 9 项；结果卡暴露 "(null)" 开发黑话；WorldFirst 费率口径首屏 ≤0.7% 与表内 0.7% 不一致；"World First" 品牌条换行错位
- 排名语义：payout 与 checkout 混排、国内路线 Global 下垫底不排除、TenPay 未核实仍高排名，警告与排名矛盾
