/**
 * 学校通报领域模型：
 *  - 稽核合格后签发 90% 原通报（含当时写错的样本范围）
 *  - 主管登记「需复查，教务讨论」、统计员保存拟稿 60%（不签发）
 *  - 教务员从原通报发起更正：路径 A 先发样本范围更正（百分比暂停引用）；
 *    路径 B 先停用原通报（学校见暂停提示、原申请暂挂）
 *  - 60% 与更正范围一并核准后签发整份修订通报，学校凭同一原申请续办
 *  - 甲卷（更正范围内、签收在途）只核收一次；乙卷（范围外误计）始终不计入
 *
 * 本文件是纯状态机，不依赖 DOM / localStorage，便于 vitest 与脚本核对。
 * 稽核原话、讨论日期等内部字段只保存在 PublishState 的内部记录里，
 * 公开投影 toPublicSnapshot / publicText 一律不输出这些字段。
 */

export const SCENARIO_PAPER = 'EDITION-01'
export const SCENARIO_PAPER_TITLE = '合成样本校样卷（EDITION-01 印次）'
export const SCHOOL_CODE = 'SCH-SYN-01'
export const SCHOOL_NAME = '合成示范学校'

export const JIA_VOLUME = { code: 'VOL-JIA', label: '甲卷' } as const
export const YI_VOLUME = { code: 'VOL-YI', label: '乙卷' } as const

/** 仅维护端可见的稽核原话（合成），任何学校页面 / 公开 HTML 都不得出现。 */
export const INTERNAL_AUDIT_WORDS =
  '稽核原话密记：原通报把本次样本卷数写错，误将范围外的乙卷计入本次样本；甲卷属于更正范围。此为稽核员单独确认记录，不对外发布。'
/** 仅维护端可见的复查讨论日期（合成），不得进入学校页面 / HTML。 */
export const INTERNAL_DISCUSSION_DATE = '2026-12-09'
export const INTERNAL_DISCUSSION_NOTE =
  '复查讨论密记：主管登记「需复查，教务讨论」，讨论日期 2026-12-09；汇总百分比未定，统计员另存 60% 拟稿。'

export const BULLETIN_B1_ID = 'B1'
export const BULLETIN_B2_ID = 'B2'
export const BULLETIN_B3_ID = 'B3'
export const B1_CODE = 'TB-EDITION-01-90'
export const B2_CODE = 'TB-EDITION-01-SCOPE'
export const B3_CODE = 'TB-EDITION-01-REV60'
export const APPLICATION_A0_ID = 'HS-EDITION-01-A01'
export const JIA_RECEIPT_ID = 'QS-EDITION-01-JIA'

export type BulletinType = 'original' | 'scope-correction' | 'full-revision'
export type BulletinStatus = '现行' | '已停用' | '历史'
export type SummaryState = 'approved' | 'suspended'
export type ApplicationStatus = '待办理' | '已办结' | '暂挂'

export interface ScopeVolume {
  code: string
  label: string
  included: boolean
  reason: string
}

export interface ScopeSnapshot {
  revision: number
  title: string
  declaredCount: number
  volumes: ScopeVolume[]
  approvedBy: string
  scopeText: string
}

export interface BulletinSummary {
  label: string
  value: string | null
  state: SummaryState
  note: string
}

export interface PublicNotice {
  tone: 'info' | 'pause' | 'resume'
  title: string
  body: string
}

/** 通报签发当时冻结的公开内容：历史回执永远引用这一份原文。 */
export interface PublicBulletinSnapshot {
  bulletinId: string
  code: string
  paper: string
  paperTitle: string
  type: BulletinType
  typeLabel: string
  title: string
  issuedAt: string
  issuedBy: string
  summary: BulletinSummary
  scope: ScopeSnapshot
  reviewStatus: string
  notice: PublicNotice | null
}

export interface Bulletin extends PublicBulletinSnapshot {
  status: BulletinStatus
  entrySource: 'board' | 'print-proofs'
  supersededBy?: string
  lifecycle: { at: string; kind: 'issued' | 'deactivated' | 'superseded' | 'noted'; text: string }[]
}

export interface AuditCase {
  id: string
  paper: string
  conclusion: string
  auditedAt: string
  auditor: string
  /** 内部字段：稽核原话，禁止公开。 */
  rawWords: string
  volumeErrorConfirmed: boolean
  correctionDetail: string
}

export interface ReviewRegistration {
  registeredBy: string
  registeredAt: string
  topic: string
  /** 内部字段：讨论日期，禁止公开。 */
  discussionDate: string
  /** 内部字段：讨论记录，禁止公开。 */
  discussionNote: string
}

export interface StatRecord {
  id: string
  paper: string
  rate: string
  status: '已核准' | '拟稿'
  kind: 'approved-original' | 'draft-recheck'
  savedBy: string
  savedAt: string
  note: string
}

export type LineResult =
  | { state: '待核收' }
  | { state: '范围外·不计入'; reason: string; bulletinCode: string }
  | { state: '已核验回执留存·申请暂挂'; receiptId: string }
  | { state: '暂挂·待修订范围' }
  | { state: '原单办结·已计入'; receiptId: string; counted: number }
  | { state: '原单续办办结·已计入'; receiptId: string; counted: number }

export interface ApplicationLine {
  volumeCode: string
  label: string
  result: LineResult
}

export interface ApplicationHistoryItem {
  at: string
  action: string
  detail: string
}

export interface ReceiptApplication {
  id: string
  schoolCode: string
  schoolName: string
  createdAt: string
  citedBulletinId: string
  citedBulletinCode: string
  /** 建单时引用的通报原文快照，永不随通报后续状态变化。 */
  citedSnapshot: PublicBulletinSnapshot
  status: ApplicationStatus
  lines: ApplicationLine[]
  totalCounted: number
  history: ApplicationHistoryItem[]
}

export interface SignReceipt {
  id: string
  applicationId: string
  volumeCode: string
  volumeLabel: string
  signedAt: string
  /** 学校已实际核验的签收凭证。 */
  verified: boolean
  /** 是否已入学校账（在途时为 false）。 */
  posted: boolean
  inTransit: boolean
  arrivedAt: string | null
  note: string
}

export interface BulletinReceipt {
  id: string
  code: string
  bulletinId: string
  bulletinCode: string
  recordedAt: string
  schoolName: string
  channel: string
  /** 学校记下回执时引用的通报原文快照。 */
  citedSnapshot: PublicBulletinSnapshot
}

export interface FlowEvent {
  id: number
  at: string
  role: string
  text: string
  kind: 'audit' | 'stat' | 'review' | 'bulletin' | 'school' | 'system'
}

export interface PublishState {
  paper: string
  paperTitle: string
  school: { code: string; name: string }
  auditCase: AuditCase
  review: ReviewRegistration | null
  statistics: StatRecord[]
  correctedScope: ScopeSnapshot | null
  bulletins: Bulletin[]
  applications: ReceiptApplication[]
  signReceipts: SignReceipt[]
  bulletinReceipts: BulletinReceipt[]
  events: FlowEvent[]
  seq: number
}

export interface ActionOutcome {
  ok: boolean
  message: string
  state: PublishState
  suspended?: boolean
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function formatDateTime(iso: string): string {
  return iso ? iso.slice(0, 16).replace('T', ' ') : '—'
}

export function formatDate(iso: string): string {
  return iso ? iso.slice(0, 10) : '—'
}

function cloneState(state: PublishState): PublishState {
  return JSON.parse(JSON.stringify(state)) as PublishState
}

function pushEvent(next: PublishState, role: string, text: string, kind: FlowEvent['kind'], at = nowIso()): void {
  next.seq += 1
  next.events.push({ id: next.seq, at, role, text, kind })
}

function fail(state: PublishState, message: string): ActionOutcome {
  return { ok: false, message, state }
}

function succeed(next: PublishState, message: string, extra?: { suspended?: boolean }): ActionOutcome {
  return { ok: true, message, state: next, suspended: extra?.suspended }
}

/** 原 90% 通报写错的样本范围：把范围外的乙卷误计在内（2 卷）。 */
export function originalScopeV1(): ScopeSnapshot {
  return {
    revision: 1,
    title: '原通报样本范围（含已核实的卷数误写）',
    declaredCount: 2,
    volumes: [
      { code: JIA_VOLUME.code, label: JIA_VOLUME.label, included: true, reason: '原样本清单列示' },
      { code: YI_VOLUME.code, label: YI_VOLUME.label, included: true, reason: '原通报误计：实为更正范围外卷' },
    ],
    approvedBy: '教务发布（依据稽核合格快照）',
    scopeText: '本次样本核收范围共 2 卷：甲卷、乙卷（按原通报所载卷数）。',
  }
}

/** 经稽核员单独核实后的更正范围：仅甲卷，乙卷排除。 */
export function correctedScopeV2(): ScopeSnapshot {
  return {
    revision: 2,
    title: '已核实卷数更正后的样本范围',
    declaredCount: 1,
    volumes: [
      { code: JIA_VOLUME.code, label: JIA_VOLUME.label, included: true, reason: '属于本次更正范围，签收可接原单' },
      { code: YI_VOLUME.code, label: YI_VOLUME.label, included: false, reason: '原通报把样本卷数写错，乙卷为范围外误计卷，更正后排除' },
    ],
    approvedBy: '教务发布（依据稽核员已单独确认的卷数更正）',
    scopeText: '更正后样本核收范围共 1 卷：甲卷；乙卷为范围外卷，不计入本次核收。',
  }
}

export const DEACTIVATION_NOTICE: PublicNotice = {
  tone: 'pause',
  title: '暂停提示：原 90% 通报已停用',
  body:
    '原 90% 通报自停用起暂停作为核收依据：请勿再按原通报卷数核收，已收到的核验回执予以留存、原申请暂挂。' +
    '待汇总 60% 与更正样本范围一并核准后，将签发整份修订通报，学校凭同一原申请续办。',
}

export function createSeedState(at = '2026-12-10T09:00:00+08:00'): PublishState {
  const state: PublishState = {
    paper: SCENARIO_PAPER,
    paperTitle: SCENARIO_PAPER_TITLE,
    school: { code: SCHOOL_CODE, name: SCHOOL_NAME },
    auditCase: {
      id: 'ADT-SYN-01',
      paper: SCENARIO_PAPER,
      conclusion: '合格',
      auditedAt: '2026-12-10',
      auditor: '稽核员（合成）',
      rawWords: INTERNAL_AUDIT_WORDS,
      volumeErrorConfirmed: true,
      correctionDetail:
        '稽核员单独确认：原通报本次样本卷数写错，乙卷（VOL-YI）属范围外误计；甲卷（VOL-JIA）在更正范围内。汇总 90% 本身经稽核合格。',
    },
    review: null,
    statistics: [
      {
        id: 'RPT-SYN-90',
        paper: SCENARIO_PAPER,
        rate: '90%',
        status: '已核准',
        kind: 'approved-original',
        savedBy: '林统计（统计员）',
        savedAt: at,
        note: '合格稽核后由统计员保存的已核准汇总，随原 90% 通报发布。',
      },
    ],
    correctedScope: null,
    bulletins: [],
    applications: [],
    signReceipts: [],
    bulletinReceipts: [],
    events: [],
    seq: 0,
  }
  pushEvent(state, '质量稽核', '质量稽核结论：合格；稽核记录与卷数更正核实材料归档（内部）。', 'audit', at)
  pushEvent(state, '统计员', '统计员保存已核准汇总 90%，仍列在统计报表。', 'stat', at)
  return state
}

function toSnapshot(b: Bulletin): PublicBulletinSnapshot {
  return {
    bulletinId: b.bulletinId,
    code: b.code,
    paper: b.paper,
    paperTitle: b.paperTitle,
    type: b.type,
    typeLabel: b.typeLabel,
    title: b.title,
    issuedAt: b.issuedAt,
    issuedBy: b.issuedBy,
    summary: { ...b.summary },
    scope: { ...b.scope, volumes: b.scope.volumes.map((v) => ({ ...v })) },
    reviewStatus: b.reviewStatus,
    notice: b.notice ? { ...b.notice } : null,
  }
}

/** 公开纯文本投影：只含获准汇总、范围、复查状态与公开提示。供泄漏核对。 */
export function publicTextOf(snap: PublicBulletinSnapshot): string {
  const summary =
    snap.summary.state === 'suspended' || snap.summary.value === null
      ? `${snap.summary.label}：暂停引用（复查中，待定）`
      : `${snap.summary.label}：${snap.summary.value}`
  const scopeLines = snap.scope.volumes
    .map((v) => `${v.label}（${v.code}）：${v.included ? '在获准范围内' : '范围外，排除'}`)
    .join('；')
  const notice = snap.notice ? `\n${snap.notice.title}\n${snap.notice.body}` : ''
  return [
    `${snap.typeLabel} ${snap.code}`,
    snap.title,
    `试卷：${snap.paper} ${snap.paperTitle}`,
    `发布日期：${formatDate(snap.issuedAt)}`,
    `发布方：${snap.issuedBy}`,
    summary,
    `${snap.scope.title}：写明样本卷数 ${snap.scope.declaredCount} 卷；${snap.scope.scopeText}`,
    scopeLines,
    `复查状态：${snap.reviewStatus}`,
    notice,
  ].join('\n')
}

export function findBulletin(state: PublishState, id: string): Bulletin | undefined {
  return state.bulletins.find((b) => b.bulletinId === id)
}

/** 学校当前应据以办理的通报阶段。 */
export type SchoolStage = 'empty' | 'initial' | 'scope' | 'paused' | 'revised'

export interface SchoolView {
  stage: SchoolStage
  current: Bulletin | null
  active: Bulletin | null
  pausedOriginal: Bulletin | null
  pauseNotice: PublicNotice | null
  history: Bulletin[]
}

export function deriveSchoolView(state: PublishState): SchoolView {
  const b1 = findBulletin(state, BULLETIN_B1_ID) ?? null
  const b2 = findBulletin(state, BULLETIN_B2_ID) ?? null
  const b3 = findBulletin(state, BULLETIN_B3_ID) ?? null
  const history = [...state.bulletins].sort((a, b) => a.issuedAt.localeCompare(b.issuedAt))
  if (b3) {
    return { stage: 'revised', current: b3, active: b3, pausedOriginal: null, pauseNotice: null, history }
  }
  if (b2 && b2.status === '现行') {
    return { stage: 'scope', current: b2, active: b2, pausedOriginal: null, pauseNotice: null, history }
  }
  if (b1 && b1.status === '已停用') {
    return { stage: 'paused', current: b1, active: null, pausedOriginal: b1, pauseNotice: DEACTIVATION_NOTICE, history }
  }
  if (b1) {
    return { stage: 'initial', current: b1, active: b1, pausedOriginal: null, pauseNotice: null, history }
  }
  return { stage: 'empty', current: null, active: null, pausedOriginal: null, pauseNotice: null, history }
}

function requireReviewAndScope(next: PublishState): string | null {
  if (!next.review) return '主管尚未登记「需复查，教务讨论」，不能提交学校更正'
  if (!next.correctedScope) return '尚未登记经核实的样本卷数更正，不能发起更正/停用'
  const hasDraft60 = next.statistics.some((s) => s.rate === '60%' && s.status === '拟稿')
  if (!hasDraft60) return '统计员尚未保存拟稿 60%，复查链条不完整'
  return null
}

// ------------------------------------------------------------
// 教务员 / 主管 / 统计员动作
// ------------------------------------------------------------

/** 步骤 1：稽核合格且 90% 已核准后，从发布看板签发原 90% 通报。 */
export function issueOriginal90(state: PublishState, at = nowIso()): ActionOutcome {
  if (findBulletin(state, BULLETIN_B1_ID)) return fail(state, '原 90% 通报已签发；复查期间不得重复签发 90%')
  if (!state.auditCase.conclusion.includes('合格')) return fail(state, '质量稽核尚未合格，不能签发通报')
  if (!state.statistics.some((s) => s.rate === '90%' && s.status === '已核准')) {
    return fail(state, '统计报表中没有已核准的 90% 汇总，不能签发')
  }
  const next = cloneState(state)
  const scope = originalScopeV1()
  const bulletin: Bulletin = {
    bulletinId: BULLETIN_B1_ID,
    code: B1_CODE,
    paper: next.paper,
    paperTitle: next.paperTitle,
    type: 'original',
    typeLabel: '90% 汇总通报（原通报）',
    title: `${next.paper} 试卷学校通报：获准汇总 90% 与样本范围`,
    issuedAt: at,
    issuedBy: '教务发布看板（教务员）',
    summary: {
      label: '审校汇总通过率',
      value: '90%',
      state: 'approved',
      note: '质量稽核合格后，统计员已保存并核准的汇总。',
    },
    scope,
    reviewStatus: '稽核合格·发布快照',
    notice: {
      tone: 'info',
      title: '凭本通报办理样本核收',
      body: '本通报为稽核合格后的发布快照，学校可沿校样交付入口打开试卷所附通报，按所载获准汇总与样本范围核收，并留存通报回执。',
    },
    status: '现行',
    entrySource: 'board',
    lifecycle: [{ at, kind: 'issued', text: '签发原 90% 通报（含当时样本范围）' }],
  }
  next.bulletins.push(bulletin)
  pushEvent(next, '教务员', `从稽核合格发布快照签发原 90% 通报 ${B1_CODE}，学校可从校样交付入口打开。`, 'bulletin', at)
  return succeed(next, `已签发原 90% 通报 ${B1_CODE}，可从试卷交付入口打开并登记回执`)
}

/** 步骤 2a：主管登记复查。 */
export function registerReview(
  state: PublishState,
  input: { discussionDate: string; note?: string },
  at = nowIso(),
): ActionOutcome {
  if (!findBulletin(state, BULLETIN_B1_ID)) return fail(state, '请先签发原 90% 通报，再登记复查')
  if (state.review) return fail(state, '复查已登记，不能重复登记')
  const discussionDate = input.discussionDate.trim() || INTERNAL_DISCUSSION_DATE
  const next = cloneState(state)
  next.review = {
    registeredBy: '高主管（质量主管）',
    registeredAt: at,
    topic: '需复查，教务讨论',
    discussionDate,
    discussionNote: input.note?.trim() || INTERNAL_DISCUSSION_NOTE,
  }
  pushEvent(next, '主管', `登记复查结论「需复查，教务讨论」；讨论日期 ${discussionDate}（内部，不进入学校页面）。`, 'review', at)
  return succeed(next, '已登记「需复查，教务讨论」；讨论日期与原话仅留维护端')
}

/** 步骤 2b：统计员保存拟稿 60%（仍是拟稿，不签发通报）。 */
export function saveDraftSixty(state: PublishState, at = nowIso()): ActionOutcome {
  if (!state.review) return fail(state, '主管登记复查后，统计员才能保存复查拟稿')
  if (state.statistics.some((s) => s.rate === '60%')) return fail(state, '拟稿 60% 已保存，仍列在统计报表（拟稿）')
  const next = cloneState(state)
  next.statistics.push({
    id: 'RPT-SYN-60',
    paper: next.paper,
    rate: '60%',
    status: '拟稿',
    kind: 'draft-recheck',
    savedBy: '林统计（统计员）',
    savedAt: at,
    note: '复查中汇总百分比未定期间保存的拟稿；未经核准，不签发、不供学校引用。',
  })
  pushEvent(next, '统计员', '保存拟稿 60%（状态：拟稿）；与已核准 90% 一并列在统计报表，复查期间不新签发百分比。', 'stat', at)
  return succeed(next, '统计员已保存拟稿 60%；统计报表中 90%（已核准）与 60%（拟稿）分别列示')
}

/** 步骤 2c：登记稽核员已单独确认的卷数更正（形成待发布的更正范围）。 */
export function confirmCorrectedScope(state: PublishState, at = nowIso()): ActionOutcome {
  if (!state.review) return fail(state, '请先登记复查')
  if (!state.auditCase.volumeErrorConfirmed) return fail(state, '稽核员尚未确认卷数更正')
  if (state.correctedScope) return fail(state, '卷数更正已登记')
  const next = cloneState(state)
  next.correctedScope = correctedScopeV2()
  pushEvent(next, '稽核员/教务员', '登记已核实的样本卷数更正：更正范围仅甲卷，乙卷为范围外误计卷（依据稽核员单独确认）。', 'audit', at)
  return succeed(next, '已登记已核实卷数更正：核准范围为甲卷 1 卷，乙卷排除')
}

/** 路径 A：从原通报发起学校更正——先发样本范围更正，百分比暂停引用。 */
export function issueScopeCorrection(
  state: PublishState,
  entry: 'board' | 'print-proofs' = 'board',
  at = nowIso(),
): ActionOutcome {
  const b1 = findBulletin(state, BULLETIN_B1_ID)
  if (!b1) return fail(state, '原 90% 通报不存在，无法从原通报发起更正')
  if (b1.status !== '现行') return fail(state, '原通报已停用或已被替代；范围更正请随整份修订办理')
  const precondition = requireReviewAndScope(state)
  if (precondition) return fail(state, precondition)
  if (findBulletin(state, BULLETIN_B2_ID)) return fail(state, '样本范围更正通报已签发')
  const next = cloneState(state)
  const scope = next.correctedScope!
  const includedLabels = scope.volumes.filter((v) => v.included).map((v) => v.label).join('、')
  const b2: Bulletin = {
    bulletinId: BULLETIN_B2_ID,
    code: B2_CODE,
    paper: next.paper,
    paperTitle: next.paperTitle,
    type: 'scope-correction',
    typeLabel: '学校更正通报（样本范围更正）',
    title: `${next.paper} 试卷学校更正：样本范围更正（汇总百分比暂停引用）`,
    issuedAt: at,
    issuedBy: '教务发布看板（教务员）',
    summary: {
      label: '审校汇总通过率',
      value: null,
      state: 'suspended',
      note: '复查中汇总百分比未定；60% 尚待与范围一并核准，本通报不引用任何百分比。',
    },
    scope,
    reviewStatus: '复查中·样本范围已更正·百分比暂停引用',
    notice: {
      tone: 'info',
      title: '样本范围更正已生效，请按新范围重新核收',
      body:
        `学校自本通报发布起按已批准的更正范围核收：样本 ${scope.declaredCount} 卷（${includedLabels}）。` +
        '原 90% 百分比暂停引用；乙卷（VOL-YI）属范围外卷，不得计入稽核。' +
        '待 60% 与范围一并核准后，再签发整份修订通报。',
    },
    status: '现行',
    entrySource: entry,
    lifecycle: [{ at, kind: 'issued', text: `从原通报 ${B1_CODE} 发起样本范围更正（入口：${entry === 'print-proofs' ? '校样交付入口' : '发布看板'}）` }],
  }
  next.bulletins.push(b2)
  const original = next.bulletins.find((b) => b.bulletinId === BULLETIN_B1_ID)!
  original.status = '历史'
  original.supersededBy = BULLETIN_B2_ID
  original.lifecycle.push({
    at,
    kind: 'superseded',
    text: `样本范围更正 ${B2_CODE} 发布：原通报转为历史留存，当时原文与回执引用不变；90% 百分比暂停引用。`,
  })
  pushEvent(
    next,
    '教务员',
    `从原 90% 通报发起学校更正（路径 A：先发样本范围更正，入口=${entry}）；B2 生效，百分比暂停引用，B1 留作历史。`,
    'bulletin',
    at,
  )
  return succeed(next, '已签发样本范围更正通报：学校按核准新范围核收，90% 百分比暂停引用；原通报留作历史')
}

/** 路径 B：先停用原 90% 通报，学校看到暂停提示，等待 60%+范围整份修订。 */
export function deactivateOriginal(state: PublishState, at = nowIso()): ActionOutcome {
  const b1 = findBulletin(state, BULLETIN_B1_ID)
  if (!b1) return fail(state, '原 90% 通报不存在，无法停用')
  if (b1.status === '已停用') return fail(state, '原通报已是停用状态')
  if (b1.status === '历史') return fail(state, '原通报已被范围更正替代，无需再停用')
  const precondition = requireReviewAndScope(state)
  if (precondition) return fail(state, precondition)
  const next = cloneState(state)
  const original = next.bulletins.find((b) => b.bulletinId === BULLETIN_B1_ID)!
  original.status = '已停用'
  original.lifecycle.push({
    at,
    kind: 'deactivated',
    text: `教务员从原通报 ${B1_CODE} 发起停用：${DEACTIVATION_NOTICE.title}；学校端展示暂停提示。`,
  })
  pushEvent(next, '教务员', `从原 90% 通报发起停用（路径 B）：${B1_CODE} 已停用，学校见暂停提示；待 60% 与范围一并核准后整份修订。`, 'bulletin', at)
  return succeed(next, '原 90% 通报已停用：学校将看到暂停提示，新办暂停，已有申请按暂挂规则接续')
}

/** 教务端收到甲卷在途签收回执（发生在更正/停用生效之后）。 */
export function markJiaReceiptArrived(state: PublishState, at = nowIso()): ActionOutcome {
  const receipt = state.signReceipts.find((r) => r.id === JIA_RECEIPT_ID)
  if (!receipt) return fail(state, '学校尚未登记甲卷的已核验签收回执')
  if (receipt.arrivedAt) return succeed(state, '甲卷签收已到达教务端，无需重复登记')
  const next = cloneState(state)
  const r = next.signReceipts.find((x) => x.id === JIA_RECEIPT_ID)!
  r.arrivedAt = at
  r.inTransit = false
  const app = next.applications.find((a) => a.id === APPLICATION_A0_ID)
  app?.history.push({ at, action: '签收到达', detail: `教务端收到甲卷已核验回执 ${JIA_RECEIPT_ID}（原通报生效时已实际验收，此前在途未入账）。` })
  pushEvent(next, '教务员', `收到甲卷在途签收回执 ${JIA_RECEIPT_ID}：回执已核验，继续挂接原核收申请 ${APPLICATION_A0_ID}。`, 'school', at)
  return succeed(next, '已确认收到甲卷签收回执，回执与原核收申请保持挂接')
}

/** 最终：60% 与更正范围一并核准，签发整份修订通报（恢复办理）。 */
export function issueFullRevision(state: PublishState, at = nowIso()): ActionOutcome {
  if (findBulletin(state, BULLETIN_B3_ID)) return fail(state, '整份修订通报已签发')
  if (!state.review) return fail(state, '复查尚未登记')
  const sixty = state.statistics.find((s) => s.rate === '60%')
  if (!sixty) return fail(state, '缺少 60% 汇总记录')
  if (!state.correctedScope) return fail(state, '缺少已核准的更正样本范围')
  const b2 = findBulletin(state, BULLETIN_B2_ID)
  const b1 = findBulletin(state, BULLETIN_B1_ID)
  const pathA = Boolean(b2 && b2.status === '现行')
  const pathB = Boolean(b1 && b1.status === '已停用')
  if (!pathA && !pathB) {
    return fail(state, '请先发布样本范围更正（路径 A）或先停用原通报（路径 B），再核准整份修订')
  }
  const next = cloneState(state)
  const scope: ScopeSnapshot = {
    ...next.correctedScope!,
    revision: 3,
    title: '整份修订获准范围（60% 与样本范围一并核准）',
  }
  const b3: Bulletin = {
    bulletinId: BULLETIN_B3_ID,
    code: B3_CODE,
    paper: next.paper,
    paperTitle: next.paperTitle,
    type: 'full-revision',
    typeLabel: '学校修订通报（60% 汇总 + 样本范围）',
    title: `${next.paper} 试卷学校修订通报：获准汇总 60% 与更正样本范围`,
    issuedAt: at,
    issuedBy: '教务发布看板（教务员）',
    summary: {
      label: '审校汇总通过率',
      value: '60%',
      state: 'approved',
      note: '复查讨论后，60% 汇总与更正样本范围一并核准。',
    },
    scope,
    reviewStatus: '复查完成·60%与范围已核准·恢复办理',
    notice: {
      tone: 'resume',
      title: '整份修订已核准，学校恢复办理',
      body:
        '自本通报发布起，按获准汇总 60% 与更正样本范围（甲卷 1 卷，乙卷范围外排除）办理。' +
        '原暂挂申请须凭同一原申请单实际续办；甲卷已核验签收只计一次，不得重新验收，也不得借恢复把乙卷补入。',
    },
    status: '现行',
    entrySource: 'board',
    lifecycle: [{ at, kind: 'issued', text: `60% 与范围一并核准，签发整份修订 ${B3_CODE}，学校恢复办理（前序路径：${pathA ? '范围更正先行' : '停用先行'}）` }],
  }
  next.bulletins.push(b3)
  if (pathA) {
    const b2Next = next.bulletins.find((b) => b.bulletinId === BULLETIN_B2_ID)!
    b2Next.status = '历史'
    b2Next.supersededBy = BULLETIN_B3_ID
    b2Next.lifecycle.push({ at, kind: 'superseded', text: `整份修订 ${B3_CODE} 发布，范围更正转为历史；其范围条款由 B3 承接。` })
  } else if (b1) {
    const b1Next = next.bulletins.find((b) => b.bulletinId === BULLETIN_B1_ID)!
    b1Next.lifecycle.push({ at, kind: 'noted', text: `整份修订 ${B3_CODE} 已发布并恢复办理；本停用原通报继续留作历史，原文不变。` })
  }
  const sixtyNext = next.statistics.find((s) => s.id === 'RPT-SYN-60')
  if (sixtyNext) {
    sixtyNext.status = '已核准'
    sixtyNext.note = '复查完成，60% 与更正范围一并核准，随整份修订通报发布。'
  }
  pushEvent(next, '教务员/主管', `核准 60% 及范围并签发整份修订通报 ${B3_CODE}；学校按新通报恢复办理，历史通报全部留存。`, 'bulletin', at)
  return succeed(next, '已签发整份修订通报（60% + 更正范围），学校可按新通报恢复办理')
}

// ------------------------------------------------------------
// 学校侧动作（校样交付入口）
// ------------------------------------------------------------

/** 学校打开通报并登记通报回执，回执锁定当时通报原文快照。 */
export function recordBulletinReceipt(
  state: PublishState,
  bulletinId: string,
  channel = '试卷校样交付入口',
  at = nowIso(),
): ActionOutcome & { receipt?: BulletinReceipt } {
  const bulletin = findBulletin(state, bulletinId)
  if (!bulletin) return fail(state, '找不到该通报，无法登记回执') as ActionOutcome & { receipt?: BulletinReceipt }
  const next = cloneState(state)
  next.seq += 1
  const receipt: BulletinReceipt = {
    id: `HR-${next.paper}-${String(next.seq).padStart(3, '0')}`,
    code: `HR-${next.paper}-${String(next.seq).padStart(3, '0')}`,
    bulletinId: bulletin.bulletinId,
    bulletinCode: bulletin.code,
    recordedAt: at,
    schoolName: next.school.name,
    channel,
    citedSnapshot: toSnapshot(bulletin),
  }
  next.bulletinReceipts.push(receipt)
  pushEvent(next, '学校', `学校经${channel}打开 ${bulletin.code} 并登记回执 ${receipt.code}；回执指向当时通报原文。`, 'school', at)
  return { ok: true, message: `已登记通报回执 ${receipt.code}，可凭回执回查当时通报原文`, state: next, receipt }
}

/** 学校按当前通报创建原核收申请，批次为甲、乙两卷，引用建单时的通报快照。 */
export function createApplication(state: PublishState, at = nowIso()): ActionOutcome {
  const existing = state.applications.find((a) => a.id === APPLICATION_A0_ID)
  if (existing) return succeed(state, `原核收申请 ${APPLICATION_A0_ID} 已存在，继续持原单办理`)
  const view = deriveSchoolView(state)
  if (!view.active) {
    if (view.stage === 'paused') {
      return fail(state, '原通报已停用并暂停核收，不能新建申请；请使用既有原申请办理暂挂/续办')
    }
    return fail(state, '当前没有现行通报，不能创建核收申请')
  }
  const active = view.active
  const next = cloneState(state)
  const app: ReceiptApplication = {
    id: APPLICATION_A0_ID,
    schoolCode: next.school.code,
    schoolName: next.school.name,
    createdAt: at,
    citedBulletinId: active.bulletinId,
    citedBulletinCode: active.code,
    citedSnapshot: toSnapshot(active),
    status: '待办理',
    lines: [
      { volumeCode: JIA_VOLUME.code, label: JIA_VOLUME.label, result: { state: '待核收' } },
      { volumeCode: YI_VOLUME.code, label: YI_VOLUME.label, result: { state: '待核收' } },
    ],
    totalCounted: 0,
    history: [
      {
        at,
        action: '创建原核收申请',
        detail: `学校按通报 ${active.code}（${active.typeLabel}）创建申请，同批办理甲卷、乙卷；引用当时通报原文。`,
      },
    ],
  }
  next.applications.push(app)
  pushEvent(next, '学校', `创建原核收申请 ${APPLICATION_A0_ID}，批次甲卷、乙卷，引用 ${active.code}。`, 'school', at)
  return succeed(next, `已创建原核收申请 ${APPLICATION_A0_ID}（甲卷、乙卷），引用通报 ${active.code}`)
}

/** 学校登记甲卷「已实际验收、回执已核验但签收在途未入账」的凭证。 */
export function registerJiaSignReceipt(state: PublishState, at = nowIso()): ActionOutcome {
  const app = state.applications.find((a) => a.id === APPLICATION_A0_ID)
  if (!app) return fail(state, '请先创建原核收申请')
  if (state.signReceipts.some((r) => r.id === JIA_RECEIPT_ID)) {
    return succeed(state, `甲卷已核验回执 ${JIA_RECEIPT_ID} 已登记（在途）`)
  }
  const next = cloneState(state)
  const receipt: SignReceipt = {
    id: JIA_RECEIPT_ID,
    applicationId: APPLICATION_A0_ID,
    volumeCode: JIA_VOLUME.code,
    volumeLabel: JIA_VOLUME.label,
    signedAt: app.createdAt,
    verified: true,
    posted: false,
    inTransit: true,
    arrivedAt: null,
    note: '原通报生效时学校已实际验收甲卷；签收回执在途，学校账里尚未入账。',
  }
  next.signReceipts.push(receipt)
  const appNext = next.applications.find((a) => a.id === APPLICATION_A0_ID)!
  appNext.history.push({
    at,
    action: '登记甲卷签收',
    detail: `甲卷在原通报生效时已实际验收，已核验回执 ${JIA_RECEIPT_ID} 留存；签收在途、暂未入账。`,
  })
  pushEvent(next, '学校', `登记甲卷已核验在途回执 ${JIA_RECEIPT_ID}（原通报生效时已验收，账未入）。`, 'school', at)
  return succeed(next, `已留存甲卷已核验回执 ${JIA_RECEIPT_ID}（签收在途）`)
}

function countedOnce(app: ReceiptApplication): number {
  return app.lines.filter((l) => l.result.state === '原单办结·已计入' || l.result.state === '原单续办办结·已计入').length
}

/**
 * 学校持原申请再次办理甲、乙（核心分支）：
 *  - 路径 A（B2 范围更正现行）：按核准范围给甲的原申请办结，乙不计入；
 *  - 路径 B（B1 已停用、无修订）：留住甲的已核验回执，原申请暂挂，
 *    不给甲新发核收结果，乙也不计数。
 */
export function reprocessOriginalApplication(state: PublishState, at = nowIso()): ActionOutcome {
  const app = state.applications.find((a) => a.id === APPLICATION_A0_ID)
  if (!app) return fail(state, '找不到原核收申请，请先创建')
  if (app.status === '已办结') {
    return succeed(state, `原申请 ${APPLICATION_A0_ID} 已办结，甲卷只记一次，无需重复办理`)
  }
  const view = deriveSchoolView(state)
  const next = cloneState(state)
  const appNext = next.applications.find((a) => a.id === APPLICATION_A0_ID)!
  const jiaReceipt = next.signReceipts.find((r) => r.id === JIA_RECEIPT_ID)

  if (view.stage === 'scope' && view.current) {
    const scope = view.current.scope
    const jiaInScope = scope.volumes.find((v) => v.code === JIA_VOLUME.code)?.included === true
    const yiInScope = scope.volumes.find((v) => v.code === YI_VOLUME.code)?.included === true
    const jiaLine = appNext.lines.find((l) => l.volumeCode === JIA_VOLUME.code)!
    const yiLine = appNext.lines.find((l) => l.volumeCode === YI_VOLUME.code)!
    if (jiaInScope && jiaReceipt?.verified) {
      jiaLine.result = { state: '原单办结·已计入', receiptId: jiaReceipt.id, counted: 1 }
    } else if (jiaInScope) {
      jiaLine.result = { state: '原单办结·已计入', receiptId: `无回执-按原单`, counted: 1 }
    } else {
      jiaLine.result = { state: '范围外·不计入', reason: '按最新核准范围甲卷不在范围内', bulletinCode: view.current.code }
    }
    yiLine.result = yiInScope
      ? { state: '待核收' }
      : {
          state: '范围外·不计入',
          reason: '乙卷是原通报误计的范围外卷，样本范围更正后排除',
          bulletinCode: view.current.code,
        }
    appNext.status = '已办结'
    appNext.totalCounted = countedOnce(appNext)
    appNext.history.push({
      at,
      action: '持原申请按范围更正再办甲乙',
      detail: `按 ${view.current.code} 核准范围办理：甲卷凭已核验回执 ${JIA_RECEIPT_ID} 由原申请办结（计 1 卷，不重复验收）；乙卷范围外不计入。`,
    })
    pushEvent(next, '学校', `持原申请 ${APPLICATION_A0_ID} 按范围更正 ${view.current.code} 再办：甲原单办结计 1 次，乙不计入。`, 'school', at)
    return succeed(
      next,
      `已按范围更正 ${view.current.code} 办结原申请：甲卷原单办结（计 1 卷），乙卷范围外未计入`,
    )
  }

  if (view.stage === 'paused') {
    const jiaLine = appNext.lines.find((l) => l.volumeCode === JIA_VOLUME.code)!
    const yiLine = appNext.lines.find((l) => l.volumeCode === YI_VOLUME.code)!
    if (jiaReceipt?.verified) {
      jiaLine.result = { state: '已核验回执留存·申请暂挂', receiptId: jiaReceipt.id }
    } else {
      jiaLine.result = { state: '暂挂·待修订范围' }
    }
    yiLine.result = { state: '暂挂·待修订范围' }
    appNext.status = '暂挂'
    appNext.totalCounted = 0
    appNext.history.push({
      at,
      action: '原通报停用后持原申请再办',
      detail: `原通报 ${B1_CODE} 已停用：留住甲卷已核验回执 ${JIA_RECEIPT_ID}，原申请暂挂，不给甲新发核收结果；乙卷暂不核入。待 60% 与范围整份核准后从同一申请续办。`,
    })
    pushEvent(next, '学校', `原通报停用，原申请 ${APPLICATION_A0_ID} 暂挂：甲回执留存不新发结果，乙阻塞未计。`, 'school', at)
    return {
      ok: true,
      suspended: true,
      state: next,
      message: '原申请已暂挂：甲卷已核验回执留存但不新发核收结果，乙卷未计入；待整份修订核准后凭同一申请续办',
    }
  }

  if (view.stage === 'revised') {
    // 已到修订阶段却仍点“再次办理”：直接走续办逻辑，保证同一申请只计一次。
    return resumeSuspendedApplication(state, at)
  }

  // initial（B1 仍现行，尚未更正/停用）：按原范围正常核收甲乙。
  const jiaLine = appNext.lines.find((l) => l.volumeCode === JIA_VOLUME.code)!
  const yiLine = appNext.lines.find((l) => l.volumeCode === YI_VOLUME.code)!
  jiaLine.result = { state: '原单办结·已计入', receiptId: jiaReceipt?.id ?? '无回执-按原单', counted: 1 }
  yiLine.result = { state: '原单办结·已计入', receiptId: '原批次', counted: 1 }
  appNext.status = '已办结'
  appNext.totalCounted = countedOnce(appNext)
  appNext.history.push({ at, action: '按原 90% 通报核收', detail: '按原通报范围办理甲乙两卷（更正前基线）。' })
  pushEvent(next, '学校', `按原通报 ${view.current?.code ?? B1_CODE} 核收甲乙（更正前基线）。`, 'school', at)
  return succeed(next, '已按现行通报办理原申请（更正前基线）')
}

/** 路径 B 收尾：B3 核准后，学校凭暂挂的同一原申请实际续办甲，甲只记一次。 */
export function resumeSuspendedApplication(state: PublishState, at = nowIso()): ActionOutcome {
  const app = state.applications.find((a) => a.id === APPLICATION_A0_ID)
  if (!app) return fail(state, '找不到原核收申请')
  const b3 = findBulletin(state, BULLETIN_B3_ID)
  if (!b3 || b3.status !== '现行') return fail(state, '整份修订通报尚未核准，不能恢复续办')
  if (app.status === '已办结') {
    return succeed(state, `原申请 ${APPLICATION_A0_ID} 已办结，甲卷仅计一次，不重复验收`)
  }
  if (app.status !== '暂挂') return fail(state, '原申请不是暂挂状态，无需续办；请使用“持原申请再次办理”')
  const next = cloneState(state)
  const appNext = next.applications.find((a) => a.id === APPLICATION_A0_ID)!
  const jiaReceipt = next.signReceipts.find((r) => r.id === JIA_RECEIPT_ID)
  const jiaInScope = b3.scope.volumes.find((v) => v.code === JIA_VOLUME.code)?.included === true
  const yiInScope = b3.scope.volumes.find((v) => v.code === YI_VOLUME.code)?.included === true
  const jiaLine = appNext.lines.find((l) => l.volumeCode === JIA_VOLUME.code)!
  const yiLine = appNext.lines.find((l) => l.volumeCode === YI_VOLUME.code)!
  if (!jiaInScope) return fail(state, '修订范围不含甲卷，不能续办甲')
  // 复用此前留存的同一已核验回执；不重新验收、不新建回执。
  jiaLine.result = { state: '原单续办办结·已计入', receiptId: jiaReceipt?.id ?? JIA_RECEIPT_ID, counted: 1 }
  yiLine.result = yiInScope
    ? { state: '待核收' }
    : { state: '范围外·不计入', reason: '整份修订范围仅甲卷；乙卷为范围外误计卷', bulletinCode: B3_CODE }
  appNext.status = '已办结'
  appNext.totalCounted = countedOnce(appNext)
  appNext.history.push({
    at,
    action: '凭原申请续办（恢复）',
    detail: `按整份修订 ${B3_CODE} 从同一申请 ${APPLICATION_A0_ID} 实际续办甲：复用已核验回执 ${JIA_RECEIPT_ID}，甲只记一次；乙按新范围排除，未借恢复补入。`,
  })
  pushEvent(next, '学校', `凭暂挂原申请 ${APPLICATION_A0_ID} 按修订 ${B3_CODE} 续办甲：同一回执、甲计一次；乙排除。`, 'school', at)
  return succeed(
    next,
    `已凭同一原申请续办：甲卷办结且只计 1 次（复用回执 ${JIA_RECEIPT_ID}），乙卷按修订范围排除`,
  )
}

/** 汇总核对：全流程中甲卷计入次数与乙卷计入次数（供看板/脚本核对）。 */
export function countVolumes(state: PublishState): { jiaCounted: number; yiCounted: number; total: number } {
  const app = state.applications.find((a) => a.id === APPLICATION_A0_ID)
  if (!app) return { jiaCounted: 0, yiCounted: 0, total: 0 }
  const isCounted = (code: string) => {
    const line = app.lines.find((l) => l.volumeCode === code)
    return line && (line.result.state === '原单办结·已计入' || line.result.state === '原单续办办结·已计入') ? 1 : 0
  }
  const jiaCounted = isCounted(JIA_VOLUME.code)
  const yiCounted = isCounted(YI_VOLUME.code)
  return { jiaCounted, yiCounted, total: jiaCounted + yiCounted }
}
