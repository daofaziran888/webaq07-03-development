<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h2>印制校样</h2>
        <p class="page-desc">登记校样、核对印制范围并签发考生版；下载的交付 HTML 保留获准正文与强调，并附试卷所附可公开学校通报。</p>
      </div>
    </header>
    <form class="filter-bar" @submit.prevent="register">
      <label class="filter-item">试卷号<input v-model.trim="draft.paper" required></label>
      <label class="filter-item">题号<input v-model.trim="draft.number" required></label>
      <label class="filter-item">用途
        <select v-model="draft.audience"><option>考生</option><option>内部</option></select>
      </label>
      <label class="filter-item">校样正文<textarea v-model="draft.body" required /></label>
      <label class="filter-item">内部备注<input v-model="draft.note"></label>
      <button class="btn primary" type="submit">登记校样</button>
    </form>
    <p v-if="message" role="status">{{ message }}</p>
    <div class="table-scroll"><table class="data-table">
      <thead><tr><th>试卷号</th><th>题号</th><th>用途</th><th>校样预览</th><th>内部备注</th><th>状态</th><th>办理</th></tr></thead>
      <tbody>
        <tr v-for="proof in proofs" :key="proof.id">
          <td>{{ proof.paper }}</td><td>{{ proof.number }}</td><td>{{ proof.audience }}</td>
          <td><div aria-label="校样预览" v-html="proofHTML(proof.body)" /></td>
          <td>{{ proof.note }}</td><td>{{ proof.status }}</td>
          <td><button type="button" class="btn" @click="decide(proof.id, '准印')">准印</button>
            <button type="button" class="btn" @click="decide(proof.id, '退回')">退回</button></td>
        </tr>
        <tr v-if="!proofs.length"><td colspan="7">暂无校样</td></tr>
      </tbody>
    </table></div>
    <form class="filter-bar delivery-bar" @submit.prevent="issue">
      <label class="filter-item">签发试卷号
        <select v-model="issuePaper" required><option disabled value="">选择试卷</option><option v-for="paper in papers" :key="paper">{{ paper }}</option></select>
      </label>
      <button class="btn primary" type="submit" :disabled="!available.length">下载考生校样（附学校通报）</button>
      <button class="btn" type="button" data-testid="open-school-entry" @click="openSchoolEntry">打开学校交付入口</button>
      <button class="btn" type="button" data-testid="start-correction-from-proof-entry" @click="startCorrectionFromEntry">从本入口发起学校更正</button>
      <p aria-live="polite">{{ available.length }} 题可签发；通报取教务发布看板当前公开版本</p>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { proofHTML } from '@/proof/content'
import { ensureSeedProofs, listProofs, markProof, registerProof } from '@/proof/records'
import type { ProofInput, ProofStatus } from '@/proof/records'
import { downloadPrintDocument, printableProofs } from '@/proof/printing'
import { buildBulletinSectionHTML } from '@/publish/delivery-html'
import { deriveSchoolView } from '@/publish/model'
import { loadPublishState } from '@/publish/store'

const router = useRouter()
ensureSeedProofs(false)
const draft = reactive<ProofInput>({ paper: '', number: '', body: '', audience: '考生', note: '' })
const proofs = ref(listProofs())
const message = ref('')
const issuePaper = ref('EDITION-01')
const papers = computed(() => Array.from(new Set(proofs.value.map(proof => proof.paper))))
const available = computed(() => printableProofs(proofs.value, issuePaper.value))

function register(): void {
  try {
    const proof = registerProof(draft)
    proofs.value = listProofs()
    issuePaper.value = proof.paper
    draft.number = ''
    draft.body = ''
    draft.note = ''
    message.value = '校样已登记'
  } catch (error) {
    message.value = error instanceof Error ? error.message : String(error)
  }
}

function decide(id: string, status: Exclude<ProofStatus, '待校'>): void {
  markProof(id, status)
  proofs.value = listProofs()
  message.value = `校样已${status}`
}

function issue(): void {
  const latest = listProofs()
  if (!printableProofs(latest, issuePaper.value).length) {
    proofs.value = latest
    message.value = '当前试卷没有可签发考生校样'
    return
  }
  // 附带当前公开通报片段（严格投影，不含稽核原话与讨论日期）。
  const publishState = loadPublishState()
  const bulletinSection = buildBulletinSectionHTML(publishState, deriveSchoolView(publishState))
  downloadPrintDocument(latest, issuePaper.value, bulletinSection)
  message.value = '已下载考生校样：保留获准正文与强调，并附当次公开学校通报'
}

function openSchoolEntry(): void {
  const paper = issuePaper.value || 'EDITION-01'
  void router.push({ path: '/school', query: { paper } })
}

function startCorrectionFromEntry(): void {
  const paper = issuePaper.value || 'EDITION-01'
  void router.push({ path: '/publish-board', query: { paper, start: 'correction', entry: 'print-proofs' } })
}
</script>

<style scoped>
.delivery-bar { align-items: flex-end; }
.delivery-bar p { flex-basis: 100%; margin: 0; font-size: 12px; color: var(--muted, #50665e); }
</style>
