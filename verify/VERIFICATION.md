# 学校通报视图 — 合成场景核对报告

核对对象：`/workspace/frontend` 的「教务发布看板 · 学校通报」新功能，以及现有校样交付入口
（印制校样下载 HTML、`publish-proof` 印次交付的 `public/school.html` 独立入口）。

核对方式：

1. 领域状态机单测（Vitest，77 个用例，含 6 个通报全流程用例）；
2. Playwright（Python venv `/opt/fe29-browser` + 系统 `/usr/bin/chromium`，已为用户安装
   文泉驿正黑中文字体到 `~/.local/share/fonts`）驱动真实浏览器，按题述四步办理两条路径；
3. 对浏览器下载的交付 HTML 做字符串断言（强调标签、获准内容、敏感信息零出现）；
4. 对 `INTERNAL_DEBUG=1 npm run build && npm run publish-proof -- EDITION-01` 的产物
   起静态 SPA 服务（`serve_release.py`，127.0.0.1:8099）再跑同一套场景。

脚本：`/workspace/verify/e2e_scenario.py`、`/workspace/verify/serve_release.py`。
原始结果：`/workspace/verify/artifacts/report-*.json`、截图 `*-*.png`、下载 HTML `*.html`。

## 合成数据（确定性播种）

- 试卷号 `EDITION-01`（与印次编号一致），学校 `合成示范学校（SCH-SYN-01）`；
- 准印考生校样 2 题，正文含 `<strong>通报所载获准范围</strong>`、
  `<em>更正范围生效后，按新通报范围重新核收</em>` 等正常强调；另有 1 条内部用途校样不进考生交付；
- 质量稽核 `ADT-SYN-01`：结论合格；内部稽核原话（含唯一密记串 `稽核原话密记…`）与
  讨论日期 `2026-12-09` 只存在于看板内部维护区与本地状态；
- 统计报表联动写入 `RPT-SYN-90`（90%，已核准）；看板动作再写 `RPT-SYN-60`
  （60%，拟稿 → B3 后已核准），既有「统计报表」页两条分别列示；
- 通报链：`TB-EDITION-01-90`（B1 原 90%，原范围误写 2 卷：甲 `VOL-JIA`、乙 `VOL-YI`）
  → 路径 A：`TB-EDITION-01-SCOPE`（B2 仅范围更正，甲在范围、乙排除，百分比暂停引用）
  或路径 B：B1 停用暂停 → `TB-EDITION-01-REV60`（B3：60% + 更正范围一并核准，恢复办理）；
- 核收申请 `HS-EDITION-01-A01`（甲、乙同批，建单引用 B1 冻结快照）；
  甲卷已核验在途回执 `QS-EDITION-01-JIA`（原通报生效时已验收、签收在途未入账，
  更正/停用生效后到达教务端）；乙卷为范围外误计卷。

## 两条路径的关键核对结论（全部 PASS）

| 运行 | 基址 | 路径 | 断言数 | 页面异常 |
| --- | --- | --- | --- | --- |
| report-dev-pathA.json | http://127.0.0.1:5173（vite dev） | A 范围更正先行 | 114/114 | 0 |
| report-dev-pathB.json | 同上 | B 先停用 | 108/108 | 0 |
| report-release-pathA.json | http://127.0.0.1:8099（proof-releases/EDITION-01/public） | A | 114/114 | 0 |
| report-release-pathB.json | 同上 | B | 108/108 | 0 |
| report-standalone.json | 8099 `/school.html` 独立入口全新上下文 | 冒烟 | 6/6 | 0 |

路径 A 核对到的办理结果：

- 从「印制校样」页的「从本入口发起学校更正」（另一入口，`entry=print-proofs`）打开看板更正弹窗并签发 B2；
  学校重新进入 `/school` 后按 B2 核准范围持原申请再办：甲凭 `QS-EDITION-01-JIA` 由**原申请单办结计 1 次**，
  乙结果为「范围外·不计入（依据 B2）」，计数 `甲1 乙0`；
- 复查期间通报中不存在 60%（60% 仅为统计拟稿）；B3 签发后学校页显示 60% 与恢复提示；
  已办结单再次续办/再办均幂等，甲仍只计 1 次；
- 步骤 1 登记的通报回执 `HR-EDITION-01-xxx` 弹窗回查的是 B1 冻结原文：仍为 90%、写明 2 卷、
  乙 `data-included=true`、弹窗文本不含 60%。

路径 B 核对到的办理结果：

- 停用 B1 后学校页出现红色「暂停提示」横幅与「已停用·暂停」徽章；
- 持原申请再办得到**暂挂**：甲行 = 「已核验回执 QS-… 留存·申请暂挂，不新发核收结果」，
  乙行 = 「暂挂·待 60% 与范围整份核准后续办」，累计 0、计数 `甲0 乙0`；
- B3 未签发前点「凭同一原申请续办甲」被拒绝（提示整份修订尚未核准）；
- 教务端确认甲签收到达、签发 B3 后，学校从**同一申请 A0** 续办：甲行变为
  「原单续办办结·已计入 1 卷（复用回执 QS-…，甲只记一次）」，乙按 B3 排除；
  再次续办幂等，回执仍只有 1 张，甲未被重复验收、乙未借恢复补入。

DOM / HTML 保密与强调核对（每个阶段、每条下载文件）：

- 学校页 `body.innerText` 与全部下载 HTML 均不含 `稽核原话密记`、`复查讨论密记`、
  内部讨论日期 `2026-12-09`、`教务讨论日期`；
- 下载 HTML 保留 `<strong>通报所载获准范围</strong>`、
  `<em>更正范围生效后，按新通报范围重新核收</em>` 等获准正文强调；
  通报区只出现获准汇总（90% / 暂停引用 / 60%）、结构化范围表与复查状态/公开提示；
- 现有「下载考生校样」入口生成的 `proof-EDITION-01.html` 也含 `id="school-bulletin"` 通报章节
  （路径 A 文件同时嵌入 B1/B2/B3 历史快照，路径 B 嵌入 B1/B3），且无敏感串；
- `publish-proof` 签发回执 `private/receipt.json` 中 10 个 public 文件与 5 个 map 的
  sha256 全部校验一致；公开 JS 无 `sourceMappingURL`；`npm run locate-proof`
  对新 `assets/school-*.js` 定位到 `../../src/school-entry.ts:9:27`。

## 复现命令

```bash
cd /workspace/frontend
npm ci
npm run typecheck
npm test                      # 77 passed
INTERNAL_DEBUG=1 npm run build
npm run publish-proof -- EDITION-01

# 终端 1：dev（e2e 默认基址）
npm run dev                   # http://127.0.0.1:5173

# 终端 2：发布产物静态服务（可选）
/opt/fe29-browser/bin/python /workspace/verify/serve_release.py \
  /workspace/frontend/proof-releases/EDITION-01/public 8099

# 端到端（系统 Chromium；如缺中文字体，截图会有豆腐块但不影响 DOM 断言）
/opt/fe29-browser/bin/python /workspace/verify/e2e_scenario.py \
  --base http://127.0.0.1:5173 --paths A,B \
  --out /workspace/verify/artifacts --tag-prefix dev
/opt/fe29-browser/bin/python /workspace/verify/e2e_scenario.py \
  --base http://127.0.0.1:8099 --paths A,B \
  --out /workspace/verify/artifacts --tag-prefix release --standalone
```

应用内也提供「重置合成场景」按钮（看板右上），可在同一浏览器回到起点重走两条路径；
重置会同时清掉联动写入通用模块的合成行与合成校样并重新播种。
