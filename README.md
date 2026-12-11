# 试卷审校编辑台

编辑试卷题目，标注审校意见与修改痕迹，保存后可按版本对比审校过程。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 题目编辑 | `question` | 题目编辑 | 题目标题、题目正文、试卷编号 |
| 选项编排 | `option` | 选项编排 | 题目编号、选项编号、选项内容 |
| 答案设置 | `answer` | 答案设置 | 题目编号、正确答案、评分规则 |
| 审校意见 | `correction` | 审校意见 | 题目编号、意见类型、意见内容 |
| 知识点标注 | `knowledge` | 知识点标注 | 题目编号、知识点名称、认知层次 |
| 难度等级 | `difficulty` | 难度等级 | 题目编号、预估难度、区分度指标 |
| 试卷组合 | `paper` | 试卷组合 | 试卷编号、组卷方案、总分值 |
| 修改痕迹 | `trace` | 修改痕迹 | 题目编号、修改前文本、修改后文本 |
| 题目来源 | `origin` | 题目来源 | 题目编号、来源年份、原始出处 |
| 复核记录 | `review` | 复核记录 | 题目编号、复核结论、复核日期 |
| 题型分类 | `type` | 题型分类 | 分类名称、答题方式、计分规则 |
| 版面排布 | `layout` | 版面排布 | 试卷编号、题目顺序、页面对应 |
| 密封信息 | `seal` | 密封信息 | 试卷编号、密级标签、启用时间 |
| 印制登记 | `print` | 印制登记 | 试卷编号、印刷数量、领用单位 |
| 回收记录 | `recall` | 回收记录 | 试卷编号、回收数量、销毁日期 |
| 审校交接 | `handover` | 审校交接 | 试卷编号、交出审校员、接手审校员 |
| 统计报表 | `report` | 统计报表 | 试卷编号、审校通过率、平均难度 |
| 质量稽核 | `audit` | 质量稽核 | 试卷编号、稽核结论、稽核日期 |

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `exam-proof-desk:entries` 这一项，或调用 `resetModule(模块)`。

## 印制校样与构建交付

在「印制校样」登记试卷号、题号、正文和用途。校样预览保留段落、强调和列表，按题准印或退回。选择签发试卷后，下载的考生校样只包含该卷用途为考生且已准印的题目，内部备注保留在本地工作台。

维护人员在 `frontend` 目录执行 `INTERNAL_DEBUG=1 npm run build`，然后执行 `npm run publish-proof -- EDITION-01` 生成一次印次交付。部署只使用 `proof-releases/EDITION-01/public`。同一印次的 `private` 保存构建调试资料和签发回执，应留在维护端。已签发印次目录不会被同名指令覆盖。维护人员可以执行 `npm run locate-proof -- proof-releases/EDITION-01 assets/<脚本名>.js <行号> <列号>`，按签发回执核对脚本和调试资料并定位源码。

## 教务发布看板与学校通报

侧边栏「教务发布看板」（路由 `/publish-board`，`frontend/src/views/PublishBoard.vue`）新增学校通报视图；「学校交付页」（路由 `/school`，`frontend/src/views/SchoolDelivery.vue`，另有独立多页入口 `frontend/school.html`，构建为 `public/school.html`）是学校沿现有校样交付入口使用的公开页面。印制校样页的「打开学校交付入口」「从本入口发起学校更正」与看板共用同一数据层；下载的考生校样 HTML 也会附加当前公开通报章节。

合成场景以试卷号 `EDITION-01` 播种（首次打开写入通报数据键 `exam-proof-desk:publish-bulletin-v1`，并联动播种合成校样、统计报表 `RPT-SYN-90`/`RPT-SYN-60`、质量稽核与复核记录）：

1. 稽核合格且 90% 已核准后，教务员在看板签发原 90% 通报 `TB-EDITION-01-90`（原范围误写为甲卷、乙卷 2 卷）；学校从校样交付入口打开，登记指向该版原文的通报回执，创建覆盖甲、乙的原核收申请 `HS-EDITION-01-A01`，并登记甲卷已核验但在途的签收 `QS-EDITION-01-JIA`。
2. 主管登记「需复查，教务讨论」（讨论日期等内部信息只在看板维护区），统计员保存拟稿 60%（仍列统计报表、不签发），稽核员已单独确认卷数更正（仅甲卷在范围，乙卷排除）。
3. 从原通报发起更正有两条路径：
   - 路径 A「先发样本范围更正」：签发 `TB-EDITION-01-SCOPE`，学校按新范围核收、90% 百分比暂停引用；持原申请再办时甲凭原回执由原单办结计一次，乙不计入。
   - 路径 B「先停用原通报」：B1 置为已停用，学校看到暂停提示；持原申请再办时留住甲的已核验回执、原申请暂挂且不新发甲结果，乙被挡住；60% 与范围一并核准后签发 `TB-EDITION-01-REV60`，学校凭同一暂挂申请续办甲，甲只记一次，乙按新范围排除。
4. 历史通报与历史回执永久保留并可回查冻结原文；复查期间不新签发 90% 或 60%。

公开投影只含获准汇总、样本范围与复查状态（`frontend/src/publish/model.ts` 的快照与纯文本投影、`frontend/src/publish/delivery-html.ts`），稽核原话与讨论日期等内部字段不进入学校页面 DOM 或下载 HTML；校样正文仍经 `frontend/src/proof/content.ts` 的标签白名单消毒并保留 `P/BR/EM/STRONG/OL/UL/LI` 强调。看板右上「重置合成场景」可回到起点重走。

状态机单测见 `frontend/src/publish/__tests__/bulletin-flow.test.ts`（`npm test`，全量 77 个用例）；两条路径的 Playwright 端到端核对脚本、报告、截图与下载 HTML 在 `/workspace/verify/`（`e2e_scenario.py`、`serve_release.py`、`VERIFICATION.md`）。
