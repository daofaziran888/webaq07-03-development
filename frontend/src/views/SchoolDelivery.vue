<template>
  <div class="school-page" data-testid="school-page">
    <header class="sd-topbar">
      <div>
        <h1>学校校样交付入口</h1>
        <p class="sd-sub">沿校样交付入口打开试卷所附通报：查看获准校样正文与公开通报，登记回执并办理样本范围核收。</p>
      </div>
      <nav class="sd-links">
        <a class="btn" href="/">返回工作台</a>
        <a class="btn primary" href="/publish-board">教务发布看板</a>
      </nav>
    </header>

    <p v-if="message" class="sd-message" role="status" data-testid="sd-message">{{ message }}</p>

    <section class="sd-block" data-testid="proof-section">
      <header class="sd-block-head">
        <h2>一、获准校样正文（考生版 · 已准印）</h2>
        <span class="sd-paper">试卷号：{{ paper }}</span>
      </header>
      <div v-if="sections.length" class="proof-list">
        <article v-for="proof in sections" :key="proof.id" class="proof-card">
          <h3>第 {{ proof.number }} 题</h3>
          <div class="proof-body" aria-label="获准校样正文" data-testid="proof-body" v-html="proofHTML(proof.body)" />
        </article>
      </div>
      <p v-else class="sd-empty">当前试卷没有可交付的已准印考生校样。</p>
    </section>

    <section class="sd-block" id="bulletin-entry" data-testid="bulletin-section">
      <header class="sd-block-head">
        <h2>二、试卷所附学校通报（可公开）</h2>
        <span class="sd-stage" :data-stage="view.stage" data-testid="stage-label">{{ stageLabel }}</span>
      </header>

      <div v-if="view.stage === 'paused' && view.pauseNotice" class="notice notice-pause sd-alert" role="alert" data-testid="pause-banner">
        <h3>{{ view.pauseNotice.title }}</h3>
        <p>{{ view.pauseNotice.body }}</p>
      </div>

      <BulletinView
        v-if="view.current"
        :b="view.current"
        testid="current-bulletin"
        :badge="currentBadge"
        :badge-class="currentBadgeClass"
        :highlight="view.stage !== 'paused'"
        :paused="view.stage === 'paused'"
      />
      <p v-else class="sd-empty" data-testid="no-bulletin">
        通报尚未签发。教务员在教务发布看板完成稽核合格签发后，本页将展示当次获准汇总、范围与复查状态。
      </p>

      <div class="sd-actions">
        <button
          v-if="view.current"
          type="button"
          class="btn primary"
          data-testid="record-current-receipt"
          @click="recordReceiptForCurrent"
        >
          打开并登记本通报回执
        </button>
        <button type="button" class="btn" data-testid="download-delivery" @click="downloadHTML">
          下载交付 HTML（校样正文 + 所附通报）
        </button>
      </div>

      <div class="sd-two-col">
        <div class="sd-subpanel" data-testid="history-panel">
          <h3>既有通报回查（历史原文留存）</h3>
          <ul class="history-list" data-testid="history-list">
            <li v-for="b in view.history" :key="b.bulletinId" :data-testid="`history-item-${b.bulletinId}`">
              <div class="history-main">
                <code>{{ b.code }}</code>
                <span>{{ b.typeLabel }} · {{ b.status }} · {{ formatDate(b.issuedAt) }}</span>
              </div>
              <button type="button" class="link" :data-testid="`history-view-${b.bulletinId}`" @click="openSnapshot(b)">
                回查当时原文
              </button>
            </li>
            <li v-if="!view.history.length" class="sd-empty">暂无历史通报</li>
          </ul>
        </div>

        <div class="sd-subpanel" data-testid="receipt-panel">
          <h3>学校通报回执（指向当时通报原文）</h3>
          <ul class="receipt-list" data-testid="bulletin-receipt-list">
            <li v-for="r in state.bulletinReceipts" :key="r.id" :data-testid="`receipt-item-${r.code}`">
              <div class="history-main">
                <code>{{ r.code }}</code>
                <span>引用 {{ r.bulletinCode }} · {{ formatDateTime(r.recordedAt) }} · {{ r.channel }}</span>
              </div>
              <button type="button" class="link" :data-testid="`receipt-view-${r.code}`" @click="openSnapshot(r.citedSnapshot)">
                凭回执回查原文
              </button>
            </li>
            <li v-if="!state.bulletinReceipts.length" class="sd-empty">
              尚未登记通报回执；打开通报后点击「打开并登记本通报回执」。
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="sd-block" data-testid="receiving-section">
      <header class="sd-block-head">
        <h2>三、样本范围核收（学校办理）</h2>
        <span class="sd-paper">原申请单：{{ application ? application.id : '未创建' }}</span>
      </header>

      <div v-if="application" class="sd-subpanel" data-testid="application-panel">
        <div class="app-meta">
          <p>
            申请状态：<strong :data-status="application.status" data-testid="application-status">{{ application.status }}</strong>
            ｜建单引用通报：<code data-testid="application-cited">{{ application.citedBulletinCode }}</code>
            ｜累计计入：<strong data-testid="application-total">{{ application.totalCounted }}</strong> 卷
          </p>
        </div>
        <div class="table-scroll">
          <table class="data-table" data-testid="application-lines">
            <thead><tr><th>卷</th><th>卷号</th><th>核收结果</th></tr></thead>
            <tbody>
              <tr v-for="line in application.lines" :key="line.volumeCode" :data-testid="`line-${line.volumeCode}`">
                <td>{{ line.label }}</td>
                <td><code>{{ line.volumeCode }}</code></td>
                <td :data-testid="`line-result-${line.volumeCode}`">{{ lineResultText(line.result) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="counts" data-testid="counts">
          甲卷计入 {{ counts.jiaCounted }} 次；乙卷计入 {{ counts.yiCounted }} 次；合计 {{ counts.total }} 卷
        </p>

        <h4>原申请办理记录</h4>
        <ul class="app-history" data-testid="application-history">
          <li v-for="(item, idx) in application.history" :key="idx">
            <span class="app-h-time">{{ formatDateTime(item.at) }}</span>
            <strong>{{ item.action }}</strong>：{{ item.detail }}
          </li>
        </ul>
      </div>
      <p v-else class="sd-empty" data-testid="no-application">
        还没有核收申请。在原 90% 通报现行时，可创建覆盖甲卷、乙卷的原核收申请。
      </p>

      <div class="sd-actions">
        <button
          v-if="!application"
          type="button"
          class="btn primary"
          data-testid="create-application"
          :disabled="view.stage === 'paused' || view.stage === 'empty'"
          @click="commit(createApplication(state))"
        >
          新建原核收申请（甲卷、乙卷批次，引用当前通报）
        </button>
        <button
          v-if="application && !jiaReceipt"
          type="button"
          class="btn"
          data-testid="register-jia"
          @click="commit(registerJiaSignReceipt(state))"
        >
          登记甲卷已核验签收（签收在途、账未入）
        </button>
        <button
          v-if="application && application.status !== '已办结'"
          type="button"
          class="btn primary"
          data-testid="reprocess"
          @click="commit(reprocessOriginalApplication(state))"
        >
          持原申请再次办理甲、乙（按所见通报）
        </button>
        <button
          v-if="application && application.status === '暂挂'"
          type="button"
          class="btn primary"
          data-testid="resume"
          @click="commit(resumeSuspendedApplication(state))"
        >
          60% 与范围核准后：凭同一原申请续办甲
        </button>
      </div>
      <p v-if="view.stage === 'paused'" class="sd-hint" data-testid="paused-hint">
        停用期间不能新建申请、也不会给甲新发核收结果；甲的已核验回执会留存并挂在原申请上，待整份修订后从同一申请续办。
      </p>
    </section>

    <footer class="sd-foot">
      <p>本页面与下载的 HTML 只展示获准汇总、样本范围和复查状态；内部稽核记录与复查讨论材料仅在教务发布看板维护区留存。</p>
    </footer>

    <div v-if="snapshot" class="modal-backdrop" data-testid="snapshot-modal" @click.self="closeSnapshot">
      <div class="modal sd-modal" role="dialog" aria-modal="true" aria-label="通报原文回查">
        <h3>通报原文回查（冻结快照）</h3>
        <BulletinView :b="snapshot" testid="modal-bulletin" badge="当时原文" badge-class="badge-history" />
        <div class="page-actions">
          <button type="button" class="btn primary" data-testid="close-snapshot" @click="closeSnapshot">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { proofHTML } from '@/proof/content'
import { listProofs, type Proof } from '@/proof/records'
import BulletinView from '@/publish/BulletinView.vue'
import { downloadSchoolDeliveryHTML } from '@/publish/delivery-html'
import {
  APPLICATION_A0_ID,
  countVolumes,
  createApplication,
  deriveSchoolView,
  formatDate,
  formatDateTime,
  recordBulletinReceipt,
  registerJiaSignReceipt,
  reprocessOriginalApplication,
  resumeSuspendedApplication,
  type ActionOutcome,
  type LineResult,
  type PublicBulletinSnapshot,
  type PublishState,
} from '@/publish/model'
import { loadPublishState, savePublishState } from '@/publish/store'

const queryPaper = new URLSearchParams(window.location.search).get('paper')
const paper = queryPaper || 'EDITION-01'

const state = ref<PublishState>(loadPublishState())
const proofs = ref<Proof[]>(listProofs())
const message = ref('')
const snapshot = ref<PublicBulletinSnapshot | null>(null)

const view = computed(() => deriveSchoolView(state.value))
const application = computed(() => state.value.applications.find((a) => a.id === APPLICATION_A0_ID) ?? null)
const jiaReceipt = computed(() => state.value.signReceipts.find((r) => r.id === 'QS-EDITION-01-JIA') ?? null)
const counts = computed(() => countVolumes(state.value))
const sections = computed(() =>
  proofs.value.filter((proof) => proof.paper === paper && proof.audience === '考生' && proof.status === '准印'),
)

const stageLabel = computed(() => {
  switch (view.value.stage) {
    case 'initial':
      return '原 90% 通报现行'
    case 'scope':
      return '范围更正生效 · 百分比暂停引用'
    case 'paused':
      return '原通报已停用 · 暂停核收'
    case 'revised':
      return '整份修订已核准 · 恢复办理'
    default:
      return '暂无通报'
  }
})

const currentBadge = computed(() => {
  if (view.value.stage === 'paused') return '已停用·暂停'
  if (view.value.stage === 'revised') return '现行修订通报'
  if (view.value.stage === 'scope') return '现行范围更正'
  return '现行通报'
})
const currentBadgeClass = computed(() => (view.value.stage === 'paused' ? 'badge-paused' : 'badge-current'))

let messageTimer: ReturnType<typeof setTimeout> | undefined
function showMessage(text: string): void {
  message.value = text
  if (messageTimer) clearTimeout(messageTimer)
  messageTimer = setTimeout(() => {
    message.value = ''
  }, 8000)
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

function recordReceiptForCurrent(): void {
  if (!view.value.current) return
  const outcome = recordBulletinReceipt(state.value, view.value.current.bulletinId, '学校校样交付入口')
  commit(outcome)
}

function downloadHTML(): void {
  const currentView = deriveSchoolView(state.value)
  downloadSchoolDeliveryHTML({
    paper,
    paperTitle: state.value.paperTitle,
    proofSections: sections.value.map((proof) => ({ number: proof.number, safeHtml: proofHTML(proof.body) })),
    state: state.value,
    view: currentView,
  })
  showMessage('已下载交付 HTML：含获准校样正文、正常强调与当次公开通报')
}

function openSnapshot(b: PublicBulletinSnapshot): void {
  snapshot.value = b
}
function closeSnapshot(): void {
  snapshot.value = null
}

function lineResultText(result: LineResult): string {
  switch (result.state) {
    case '待核收':
      return '待核收'
    case '范围外·不计入':
      return `范围外·不计入（${result.reason}；依据 ${result.bulletinCode}）`
    case '已核验回执留存·申请暂挂':
      return `甲卷已核验回执 ${result.receiptId} 留存，原申请暂挂，不新发核收结果`
    case '暂挂·待修订范围':
      return '暂挂·待 60% 与范围整份核准后续办'
    case '原单办结·已计入':
      return `原申请单办结·已计入 1 卷（凭回执 ${result.receiptId}，不重复验收）`
    case '原单续办办结·已计入':
      return `凭同一原申请续办办结·已计入 1 卷（复用回执 ${result.receiptId}，甲只记一次）`
    default:
      return String((result as { state: string }).state)
  }
}
</script>

<style scoped>
.school-page { max-width: 1080px; margin: 0 auto; padding: 24px clamp(14px, 3vw, 40px) 60px; }
.sd-topbar { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; border-bottom: 2px solid #175849; padding-bottom: 14px; }
.sd-topbar h1 { font-size: clamp(24px, 3.5vw, 34px); margin: 0 0 6px; color: #173c32; }
.sd-sub { color: #50665e; font-size: 13px; margin: 0; max-width: 720px; line-height: 1.7; }
.sd-links { display: flex; gap: 10px; flex-wrap: wrap; }
.sd-links .btn { text-decoration: none; display: inline-flex; align-items: center; }
.sd-message { background: #e7f4ec; border: 1px solid #7fc49a; color: #14532d; border-radius: 8px; padding: 10px 14px; font-size: 13px; margin: 14px 0; }
.sd-block { background: transparent; margin-top: 26px; }
.sd-block-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
.sd-block-head h2 { font-size: 21px; margin: 0; color: #173c32; }
.sd-paper { font-size: 13px; color: #50665e; }
.sd-stage { font-size: 12px; border-radius: 999px; padding: 3px 12px; background: #e6ede7; color: #344e40; font-weight: 700; }
.sd-stage[data-stage='scope'] { background: #fff1d6; color: #8a4b12; }
.sd-stage[data-stage='paused'] { background: #fde2e0; color: #b42318; }
.sd-stage[data-stage='revised'] { background: #dce9cc; color: #163e32; }
.proof-list { display: flex; flex-direction: column; gap: 12px; }
.proof-card, .sd-subpanel { background: #fff; border: 1px solid #cfdbd5; border-radius: 10px; padding: 16px 18px; }
.proof-card h3 { margin: 0 0 8px; color: #175849; font-size: 16px; }
.proof-body p { margin: 8px 0; }
.proof-body strong { color: #0f3d2e; }
.proof-body em { color: #8a4b12; }
.proof-body ul, .proof-body ol { margin: 8px 0; padding-left: 22px; }
.sd-empty { color: #50665e; font-size: 13px; background: #fff; border: 1px dashed #9eafa4; border-radius: 10px; padding: 16px; }
.sd-alert { margin: 0 0 12px; }
.sd-actions { display: flex; gap: 10px; flex-wrap: wrap; margin: 14px 0; }
.sd-two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.sd-subpanel h3 { font-size: 15px; margin: 0 0 10px; color: #344e40; }
.history-list, .receipt-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.history-list li, .receipt-list li { display: flex; justify-content: space-between; gap: 10px; align-items: center; flex-wrap: wrap; border: 1px solid #e6ede7; background: #f8faf9; border-radius: 8px; padding: 8px 10px; }
.history-list .link, .receipt-list .link { white-space: nowrap; }
.history-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.history-main code { font-size: 12px; color: #175849; }
.history-main span { font-size: 12px; color: #50665e; }
.app-meta p { font-size: 13px; margin: 0 0 10px; }
.app-meta [data-status='暂挂'] { color: #8a4b12; }
.app-meta [data-status='已办结'] { color: #175849; }
.counts { font-size: 13px; font-weight: 700; color: #173c32; margin: 10px 0; }
.app-history { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.app-history li { font-size: 12px; color: #33473e; background: #f8faf9; border-left: 3px solid #708c70; border-radius: 6px; padding: 8px 10px; line-height: 1.6; }
.app-h-time { color: #50665e; margin-right: 8px; font-family: monospace; }
.sd-hint { font-size: 12px; color: #8a4b12; background: #fff1d6; border-radius: 8px; padding: 10px 12px; }
.sd-foot { margin-top: 28px; border-top: 1px solid #cfdbd5; padding-top: 14px; color: #50665e; font-size: 12px; }
.sd-modal { width: min(760px, 100%); }
.notice { border-radius: 8px; padding: 12px 14px; font-size: 14px; border: 1px solid; }
.notice-pause { background: #fde2e0; border-color: #e0a09a; color: #7a1d14; }
.notice-pause h3 { margin: 0 0 6px; font-size: 15px; }
@media (max-width: 860px) { .sd-two-col { grid-template-columns: 1fr; } }
</style>
