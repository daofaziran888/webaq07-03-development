<template>
  <section class="page publish-board" data-testid="publish-board" :data-paper="state.paper">
    <header class="page-head">
      <div>
        <h2>教务发布看板 · 学校通报</h2>
        <p class="page-desc">
          稽核合格后签发 90% 发布快照；复查登记、60% 拟稿与卷数更正在此办理；
          可从原通报发起样本范围更正或停用，并在 60% 与范围一并核准后签发修订、恢复学校办理。
        </p>
      </div>
      <div class="page-actions">
        <a class="btn" :href="`/print-proofs`">前往印制校样入口</a>
        <a class="btn primary" :href="`/school?paper=${state.paper}`" target="_blank" rel="noreferrer" data-testid="open-school-page">
          打开学校交付页
        </a>
        <button type="button" class="btn ghost" data-testid="reset-scenario" @click="resetScenario">重置合成场景</button>
      </div>
    </header>

    <p v-if="message" class="board-message" role="status" data-testid="pb-message">{{ message }}</p>

    <div class="stat-row">
      <article class="stat-card"><span class="stat-label">原通报 90%（已核准）</span><strong class="stat-value">{{ hasApproved90 ? '90%' : '—' }}</strong></article>
      <article class="stat-card"><span class="stat-label">复查汇总 60%</span><strong class="stat-value" :class="{ draft: sixtyStat?.status === '拟稿' }">{{ sixtyStat ? '60%' : '未保存' }}</strong><span class="stat-sub">{{ sixtyStat ? sixtyStat.status : '待统计员保存拟稿' }}</span></article>
      <article class="stat-card"><span class="stat-label">已签发通报</span><strong class="stat-value">{{ state.bulletins.length }}</strong></article>
      <article class="stat-card"><span class="stat-label">核收申请</span><strong class="stat-value">{{ state.applications.length }}</strong></article>
    </div>

    <ol class="procedure" data-testid="procedure">
      <li v-for="step in steps" :key="step.key" :class="{ done: step.done }" :data-testid="`step-${step.key}`">
        <span class="step-mark">{{ step.done ? '✓' : step.no }}</span>
        <span>{{ step.label }}</span>
      </li>
    </ol>

    <!-- 内部稽核 / 复查 / 统计维护区：含稽核原话与讨论日期，绝不渲染到学校页面 -->
    <section class="internal-panel" data-testid="internal-panel">
      <header class="internal-head">
        <h3>内部维护区（稽核原话 / 讨论日期仅此处可见，不进入学校页面与 HTML）</h3>
      </header>
      <div class="internal-grid">
        <div class="internal-col" data-testid="audit-case">
          <h4>质量稽核记录（合成）</h4>
          <table class="kv-table">
            <tbody>
              <tr><th>稽核标识</th><td>{{ state.auditCase.id }}</td></tr>
              <tr><th>试卷号</th><td>{{ state.auditCase.paper }}</td></tr>
              <tr><th>稽核结论</th><td><strong>{{ state.auditCase.conclusion }}</strong>（{{ state.auditCase.auditedAt }}，{{ state.auditCase.auditor }}）</td></tr>
              <tr><th>卷数更正核实</th><td>{{ state.auditCase.volumeErrorConfirmed ? '稽核员已单独确认' : '未确认' }}</td></tr>
              <tr><th>核实说明</th><td>{{ state.auditCase.correctionDetail }}</td></tr>
              <tr><th>稽核原话</th><td><blockquote class="secret-quote" data-testid="internal-audit-words">{{ state.auditCase.rawWords }}</blockquote></td></tr>
            </tbody>
          </table>
        </div>

        <div class="internal-col" data-testid="review-panel">
          <h4>复查登记与统计保存</h4>
          <div v-if="!state.review" class="inline-form">
            <label class="filter-item">
              <span>教务讨论日期（内部）</span>
              <input v-model="discussionDate" data-testid="discussion-date-input" type="date" />
            </label>
            <button type="button" class="btn primary" data-testid="register-review" @click="onRegisterReview">
              主管登记「需复查，教务讨论」
            </button>
          </div>
          <div v-else class="review-record" data-testid="review-record">
            <p><strong>{{ state.review.topic }}</strong></p>
            <p>登记人：{{ state.review.registeredBy }} ｜ 登记时间：{{ formatDateTime(state.review.registeredAt) }}</p>
            <p>讨论日期（内部）：<code data-testid="internal-discussion-date">{{ state.review.discussionDate }}</code></p>
            <p class="secret-note" data-testid="internal-discussion-note">{{ state.review.discussionNote }}</p>
          </div>

          <div class="stat-rows" data-testid="statistics-rows">
            <div v-for="stat in state.statistics" :key="stat.id" class="stat-row-item" :data-testid="`stat-${stat.id}`">
              <span class="stat-rate">{{ stat.rate }}</span>
              <span class="stat-status" :class="stat.status === '已核准' ? 'ok' : 'draft'">{{ stat.status }}</span>
              <span class="stat-meta">{{ stat.savedBy }} · {{ formatDate(stat.savedAt) }} · {{ stat.note }}</span>
            </div>
          </div>
          <button
            v-if="state.review && !hasDraft60"
            type="button"
            class="btn"
            data-testid="save-draft-60"
            @click="onSaveDraft60"
          >
            统计员保存拟稿 60%（仍列统计报表，不签发）
          </button>
          <p class="link-row">统计报表中已核准 90% 与拟稿 60% 分别列示：<RouterLink to="/report">打开统计报表</RouterLink></p>

          <div class="scope-confirm" data-testid="scope-confirm">
            <h4>已核实的卷数更正</h4>
            <p v-if="state.correctedScope" data-testid="corrected-scope-text">
              {{ state.correctedScope.scopeText }}
            </p>
            <template v-else>
              <p class="muted">稽核员已单独确认原通报样本卷数写错：甲卷属更正范围，乙卷是范围外误计卷。</p>
              <button type="button" class="btn" data-testid="confirm-scope" :disabled="!state.review" @click="commit(confirmCorrectedScope(state))">
                登记并确认更正范围（甲在范围内，乙排除）
              </button>
            </template>
          </div>
        </div>
      </div>
    </section>

    <!-- 通报时间线与办理动作 -->
    <section class="board-section" data-testid="bulletin-timeline">
      <header class="section-head"><h3>学校通报时间线（签发 / 更正 / 停用 / 恢复）</h3></header>

      <div v-if="!state.bulletins.length" class="empty-hint" data-testid="no-bulletin-yet">
        <p>稽核合格且 90% 已核准后，签发第一份学校通报（稽核后的发布快照）。</p>
        <button type="button" class="btn primary" data-testid="issue-original-90" @click="commit(issueOriginal90(state))">
          签发 90% 通报（从稽核合格发布快照）
        </button>
      </div>

      <div v-for="bulletin in state.bulletins" :key="bulletin.bulletinId" class="timeline-card" :data-testid="`timeline-${bulletin.bulletinId}`">
        <BulletinView
          :b="bulletin"
          :testid="`board-bulletin-${bulletin.bulletinId}`"
          :badge="`${bulletin.status}${bulletin.supersededBy ? ' → ' + bulletin.supersededBy : ''}`"
          :badge-class="bulletin.status === '现行' ? 'badge-current' : bulletin.status === '已停用' ? 'badge-paused' : 'badge-history'"
        />
        <div class="timeline-actions">
          <button type="button" class="btn" :data-testid="`view-original-${bulletin.bulletinId}`" @click="openSnapshot(bulletin)">回查通报原文</button>

          <template v-if="bulletin.bulletinId === 'B1' && bulletin.status === '现行'">
            <button
              type="button"
              class="btn primary"
              data-testid="open-correction"
              :disabled="!canStartCorrection"
              :title="canStartCorrection ? '从原通报发起学校更正' : '需先完成复查登记、60% 拟稿与卷数更正确认'"
              @click="openCorrection"
            >
              从原通报发起学校更正
            </button>
            <span v-if="!canStartCorrection" class="muted hint-inline">需先完成：复查登记 → 保存 60% 拟稿 → 确认卷数更正</span>
          </template>

          <template v-if="bulletin.bulletinId === 'B1' && bulletin.status === '已停用'">
            <span class="state-note paused" data-testid="b1-deactivated-note">原通报已停用：学校端展示暂停提示，原申请暂挂等待整份修订。</span>
          </template>

          <template v-if="bulletin.bulletinId === 'B2' && bulletin.status === '历史'">
            <span class="state-note">范围更正已被 B3 整份修订承接，仍留作历史。</span>
          </template>

          <template v-if="bulletin.bulletinId === 'B3'">
            <span class="state-note ok" data-testid="b3-issued-note">修订通报现行：60% 与范围一并生效，学校已可凭原申请恢复续办。</span>
          </template>
        </div>
      </div>

      <div v-if="canIssueFullRevision" class="revision-bar" data-testid="revision-bar">
        <p>复查材料齐备（60% 拟稿 + 更正范围 + 前序更正/停用已生效），可核准并签发整份修订通报。</p>
        <button type="button" class="btn primary" data-testid="issue-full-revision" @click="onIssueFullRevision">
          核准 60% 及范围，签发修订通报（恢复办理）
        </button>
      </div>
    </section>

    <!-- 学校核收台账 -->
    <section class="board-section" data-testid="school-ledger">
      <header class="section-head"><h3>学校核收与回执台账（合成学校记录）</h3></header>
      <div class="table-scroll">
        <table class="data-table" data-testid="applications-table">
          <thead><tr><th>核收申请</th><th>学校</th><th>引用通报</th><th>状态</th><th>甲卷</th><th>乙卷</th><th>计入</th></tr></thead>
          <tbody>
            <tr v-for="app in state.applications" :key="app.id" :data-testid="`ledger-app-${app.id}`">
              <td><code>{{ app.id }}</code><br /><span class="muted">{{ formatDateTime(app.createdAt) }}</span></td>
              <td>{{ app.schoolName }}</td>
              <td><code>{{ app.citedBulletinCode }}</code></td>
              <td>{{ app.status }}</td>
              <td>{{ lineText(app, 'VOL-JIA') }}</td>
              <td>{{ lineText(app, 'VOL-YI') }}</td>
              <td data-testid="ledger-counts">{{ countVolumes(state).jiaCounted }} 甲 / {{ countVolumes(state).yiCounted }} 乙</td>
            </tr>
            <tr v-if="!state.applications.length"><td colspan="7" class="empty-state">学校尚未创建核收申请（可在学校交付页办理）</td></tr>
          </tbody>
        </table>
      </div>

      <div class="sign-receipts" data-testid="sign-receipts">
        <h4>签收回执（甲卷在途）</h4>
        <table class="data-table">
          <thead><tr><th>回执号</th><th>卷</th><th>已核验</th><th>入学校账</th><th>在途</th><th>到达教务端</th><th>办理</th></tr></thead>
          <tbody>
            <tr v-for="r in state.signReceipts" :key="r.id" :data-testid="`sign-${r.id}`">
              <td><code>{{ r.id }}</code></td>
              <td>{{ r.volumeLabel }}</td>
              <td>{{ r.verified ? '是' : '否' }}</td>
              <td>{{ r.posted ? '已入账' : '未入账' }}</td>
              <td>{{ r.inTransit ? '在途' : '已到达' }}</td>
              <td>{{ r.arrivedAt ? formatDateTime(r.arrivedAt) : '未到达' }}</td>
              <td>
                <button
                  v-if="!r.arrivedAt"
                  type="button"
                  class="link"
                  data-testid="mark-jia-arrived"
                  @click="commit(markJiaReceiptArrived(state))"
                >
                  确认收到甲卷签收
                </button>
                <span v-else class="muted">已收到并挂接原申请</span>
              </td>
            </tr>
            <tr v-if="!state.signReceipts.length"><td colspan="7" class="empty-state">尚无签收回执（学校在交付页登记甲卷在途签收）</td></tr>
          </tbody>
        </table>
      </div>

      <div class="event-log-panel" data-testid="event-log">
        <h4>全流程事件留痕（维护端，含内部信息）</h4>
        <ul>
          <li v-for="event in [...state.events].reverse()" :key="event.id" :data-testid="`event-${event.id}`">
            <span class="event-time">{{ formatDateTime(event.at) }}</span>
            <span class="event-role">[{{ event.role }}]</span>
            <span>{{ event.text }}</span>
          </li>
        </ul>
      </div>
    </section>

    <!-- 更正路径选择弹窗 -->
    <div v-if="correctionOpen" class="modal-backdrop" data-testid="correction-modal" @click.self="correctionOpen = false">
      <div class="modal" role="dialog" aria-modal="true">
        <h3>从原 90% 通报（{{ B1_CODE }}）发起学校更正</h3>
        <p class="modal-desc">两条办理路径都会保留原通报历史与旧回执原文；请按本次核对路径选择。</p>
        <div class="path-option" data-testid="path-a">
          <h4>路径 A：先发样本范围更正</h4>
          <p>签发 B2 范围更正通报：学校按已批准的新范围（仅甲卷）核收，<strong>暂停引用 90% 百分比</strong>；随后持原申请再办甲乙，甲原单办结、乙不计入。</p>
          <button type="button" class="btn primary" data-testid="choose-scope-correction" @click="onChooseScopeCorrection">
            先发样本范围更正（入口：{{ entrySource === 'print-proofs' ? '校样交付入口' : '发布看板' }}）
          </button>
        </div>
        <div class="path-option" data-testid="path-b">
          <h4>路径 B：先停用原通报</h4>
          <p>停用 B1：学校看到<strong>暂停提示</strong>，留住甲的已核验回执、原申请暂挂，不给甲新发结果、乙被挡住；待 60% 与范围一起核准后，按 B3 整份修订从同一申请续办甲。</p>
          <button type="button" class="btn" data-testid="choose-deactivate" @click="onChooseDeactivate">
            先停用原通报（学校见暂停提示）
          </button>
        </div>
        <div class="page-actions">
          <button type="button" class="btn" data-testid="cancel-correction" @click="correctionOpen = false">取消</button>
        </div>
      </div>
    </div>

    <!-- 通报原文回查弹窗 -->
    <div v-if="snapshot" class="modal-backdrop" data-testid="board-snapshot-modal" @click.self="snapshot = null">
      <div class="modal" role="dialog" aria-modal="true">
        <h3>通报原文回查</h3>
        <BulletinView :b="snapshot" testid="board-modal-bulletin" badge="冻结原文" badge-class="badge-history" />
        <div class="page-actions">
          <button type="button" class="btn primary" data-testid="close-board-snapshot" @click="snapshot = null">关闭</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import BulletinView from '@/publish/BulletinView.vue'
import {
  B1_CODE,
  confirmCorrectedScope,
  countVolumes,
  deactivateOriginal,
  issueFullRevision,
  issueOriginal90,
  issueScopeCorrection,
  markJiaReceiptArrived,
  registerReview,
  saveDraftSixty,
  type ActionOutcome,
  type LineResult,
  type PublicBulletinSnapshot,
  type PublishState,
  type ReceiptApplication,
} from '@/publish/model'
import {
  approveDraftSixtyReport,
  loadPublishState,
  resetPublishState,
  savePublishState,
  syncDraftSixtyReport,
} from '@/publish/store'
import { INTERNAL_DISCUSSION_DATE } from '@/publish/model'
import { formatDate, formatDateTime } from '@/publish/model'

const route = useRoute()
const state = ref<PublishState>(loadPublishState())
const message = ref('')
const discussionDate = ref(INTERNAL_DISCUSSION_DATE)
const correctionOpen = ref(false)
const snapshot = ref<PublicBulletinSnapshot | null>(null)
const entrySource = ref<'board' | 'print-proofs'>(
  route.query.entry === 'print-proofs' || route.query.start === 'correction' ? 'print-proofs' : 'board',
)

const hasApproved90 = computed(() => state.value.statistics.some((s) => s.rate === '90%' && s.status === '已核准'))
const sixtyStat = computed(() => state.value.statistics.find((s) => s.rate === '60%') ?? null)
const hasDraft60 = computed(() => sixtyStat.value?.status === '拟稿')
const b1 = computed(() => state.value.bulletins.find((b) => b.bulletinId === 'B1'))
const b2 = computed(() => state.value.bulletins.find((b) => b.bulletinId === 'B2'))
const b3 = computed(() => state.value.bulletins.find((b) => b.bulletinId === 'B3'))
const canStartCorrection = computed(
  () => Boolean(b1.value && b1.value.status === '现行' && state.value.review && hasDraft60.value && state.value.correctedScope),
)
const canIssueFullRevision = computed(
  () =>
    Boolean(
      !b3.value &&
        state.value.review &&
        state.value.statistics.some((s) => s.rate === '60%') &&
        state.value.correctedScope &&
        ((b2.value && b2.value.status === '现行') || (b1.value && b1.value.status === '已停用')),
    ),
)

const steps = computed(() => [
  { key: '1-issue90', no: '1', label: '稽核合格，统计员保存 90%，签发原通报', done: Boolean(b1.value) },
  { key: '2-review', no: '2', label: '主管登记「需复查，教务讨论」', done: Boolean(state.value.review) },
  { key: '3-draft60', no: '3', label: '统计员保存拟稿 60%（列统计报表，不签发）', done: hasDraft60.value || Boolean(b3.value) },
  { key: '4-scope', no: '4', label: '登记稽核已核实的样本卷数更正', done: Boolean(state.value.correctedScope) },
  {
    key: '5-correct',
    no: '5',
    label: '从原通报更正：先发范围更正 或 先停用',
    done: Boolean(b2.value) || b1.value?.status === '已停用',
  },
  { key: '6-revise60', no: '6', label: '60% 与范围一并核准，签发修订并恢复', done: Boolean(b3.value) },
])

let messageTimer: ReturnType<typeof setTimeout> | undefined
function showMessage(text: string): void {
  message.value = text
  if (messageTimer) clearTimeout(messageTimer)
  messageTimer = setTimeout(() => {
    message.value = ''
  }, 10000)
}

function commit(outcome: ActionOutcome): void {
  if (!outcome.ok) {
    showMessage(outcome.message)
    return
  }
  state.value = outcome.state
  savePublishState(outcome.state)
  showMessage(outcome.message)
}

function onRegisterReview(): void {
  commit(registerReview(state.value, { discussionDate: discussionDate.value }))
}

function onSaveDraft60(): void {
  const outcome = saveDraftSixty(state.value)
  if (outcome.ok) syncDraftSixtyReport()
  commit(outcome)
}

function openCorrection(): void {
  if (!canStartCorrection.value) {
    showMessage('请先完成复查登记、60% 拟稿保存与卷数更正确认')
    return
  }
  correctionOpen.value = true
}

function onChooseScopeCorrection(): void {
  const outcome = issueScopeCorrection(state.value, entrySource.value)
  if (outcome.ok) correctionOpen.value = false
  commit(outcome)
}

function onChooseDeactivate(): void {
  const outcome = deactivateOriginal(state.value)
  if (outcome.ok) correctionOpen.value = false
  commit(outcome)
}

function onIssueFullRevision(): void {
  const outcome = issueFullRevision(state.value)
  if (outcome.ok) approveDraftSixtyReport()
  commit(outcome)
}

function openSnapshot(b: PublicBulletinSnapshot): void {
  snapshot.value = b
}

function resetScenario(): void {
  state.value = resetPublishState()
  discussionDate.value = INTERNAL_DISCUSSION_DATE
  correctionOpen.value = false
  snapshot.value = null
  showMessage('合成场景已重置为稽核合格、90% 已核准的起点（可重新走两条路径）')
}

function lineText(app: ReceiptApplication, code: string): string {
  const line = app.lines.find((l) => l.volumeCode === code)
  return line ? lineResultText(line.result) : '—'
}

function lineResultText(result: LineResult): string {
  switch (result.state) {
    case '待核收':
      return '待核收'
    case '范围外·不计入':
      return '范围外·不计入'
    case '已核验回执留存·申请暂挂':
      return '回执留存·暂挂'
    case '暂挂·待修订范围':
      return '暂挂'
    case '原单办结·已计入':
      return '原单办结·计 1'
    case '原单续办办结·已计入':
      return '续办办结·计 1'
    default:
      return String((result as { state: string }).state)
  }
}

onMounted(() => {
  if (route.query.start === 'correction' && b1.value?.status === '现行' && canStartCorrection.value) {
    correctionOpen.value = true
  }
})
</script>

<style scoped>
.publish-board .board-message { background: #e7f4ec; border: 1px solid #7fc49a; color: #14532d; border-radius: 8px; padding: 10px 14px; font-size: 13px; }
.stat-value.draft { font-size: 22px; color: #8a4b12; }
.stat-sub { display: block; font-size: 12px; color: var(--muted, #50665e); margin-top: 2px; }
.procedure { list-style: none; margin: 14px 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.procedure li { display: flex; align-items: center; gap: 8px; background: #fff; border: 1px solid var(--border, #cfdbd5); border-radius: 999px; padding: 6px 14px 6px 6px; font-size: 12px; color: #50665e; }
.procedure li.done { background: #dce9cc; border-color: #708c70; color: #163e32; font-weight: 600; }
.step-mark { width: 22px; height: 22px; border-radius: 50%; background: #e6ede7; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; color: #344e40; }
.procedure li.done .step-mark { background: #175849; color: #fff; }
.internal-panel { border: 2px solid #8a4b12; border-radius: 12px; background: #fffaf2; padding: 16px 18px; margin: 18px 0; }
.internal-head h3 { margin: 0 0 12px; font-size: 15px; color: #7a4410; }
.internal-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
.internal-col { min-width: 0; }
.internal-col h4 { font-size: 13px; color: #7a4410; margin: 0 0 8px; }
.kv-table { width: 100%; border-collapse: collapse; font-size: 12.5px; background: #fff; }
.kv-table th, .kv-table td { border: 1px solid #e7d9c4; padding: 7px 9px; text-align: left; vertical-align: top; }
.kv-table th { background: #f6ecdd; width: 96px; color: #6b3d0e; white-space: nowrap; }
.secret-quote { margin: 0; padding: 8px 10px; background: #fde2e0; border-left: 4px solid #b42318; border-radius: 6px; color: #7a1d14; font-size: 12px; line-height: 1.7; }
.secret-note { font-size: 12px; color: #7a4410; background: #f6ecdd; border-radius: 6px; padding: 8px 10px; }
.inline-form { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; }
.review-record { background: #fff; border: 1px solid #e7d9c4; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
.review-record p { margin: 4px 0; }
.stat-rows { display: flex; flex-direction: column; gap: 6px; margin: 10px 0; }
.stat-row-item { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; background: #fff; border: 1px solid #e7d9c4; border-radius: 8px; padding: 8px 10px; font-size: 12.5px; }
.stat-rate { font-size: 18px; font-weight: 700; color: #175849; font-family: monospace; min-width: 52px; }
.stat-status { border-radius: 999px; padding: 1px 10px; font-size: 12px; font-weight: 700; }
.stat-status.ok { background: #dce9cc; color: #163e32; }
.stat-status.draft { background: #fff1d6; color: #8a4b12; }
.stat-meta { color: #50665e; flex: 1; min-width: 200px; }
.link-row { font-size: 12px; color: #50665e; margin: 8px 0; }
.scope-confirm { margin-top: 12px; border-top: 1px dashed #e7d9c4; padding-top: 10px; }
.scope-confirm p { font-size: 13px; }
.muted { color: var(--muted, #50665e); font-size: 12px; }
.hint-inline { margin-left: 8px; }
.board-section { background: #fff; border: 1px solid var(--border, #cfdbd5); border-radius: 12px; padding: 16px 18px; margin: 18px 0; }
.section-head h3 { margin: 0 0 12px; font-size: 16px; color: #344e40; }
.empty-hint { border: 1px dashed #9eafa4; border-radius: 10px; padding: 18px; text-align: center; background: #f8faf9; }
.empty-hint p { margin: 0 0 12px; font-size: 13px; color: #50665e; }
.timeline-card { border-top: 1px solid #e6ede7; padding-top: 8px; }
.timeline-actions { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin: 6px 0 16px; }
.state-note { font-size: 12.5px; color: #50665e; }
.state-note.paused { color: #b42318; font-weight: 600; }
.state-note.ok { color: #175849; font-weight: 600; }
.revision-bar { margin-top: 14px; border: 1px solid #7fc49a; background: #e7f4ec; border-radius: 10px; padding: 14px 16px; display: flex; justify-content: space-between; gap: 14px; align-items: center; flex-wrap: wrap; }
.revision-bar p { margin: 0; font-size: 13px; color: #14532d; }
.sign-receipts { margin-top: 16px; }
.sign-receipts h4, .event-log-panel h4 { font-size: 14px; color: #344e40; margin: 0 0 8px; }
.event-log-panel { margin-top: 16px; }
.event-log-panel ul { list-style: none; margin: 0; padding: 0; max-height: 260px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
.event-log-panel li { font-size: 12px; background: #1e293b; color: #dbe7e1; border-radius: 6px; padding: 6px 10px; line-height: 1.6; }
.event-time { color: #8fb3a3; font-family: monospace; margin-right: 8px; }
.event-role { color: #dce9cc; font-weight: 700; margin-right: 6px; }
.modal-desc { font-size: 13px; color: #50665e; }
.path-option { border: 1px solid var(--border, #cfdbd5); border-radius: 10px; padding: 12px 14px; margin: 10px 0; background: #f8faf9; }
.path-option h4 { margin: 0 0 6px; font-size: 14px; color: #173c32; }
.path-option p { font-size: 12.5px; line-height: 1.7; color: #33473e; margin: 0 0 10px; }
@media (max-width: 900px) { .internal-grid { grid-template-columns: 1fr; } }
</style>
