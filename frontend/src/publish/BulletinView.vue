<template>
  <article class="bulletin-card" :class="{ current: highlight, paused }" :data-testid="testid">
    <header class="bulletin-head">
      <div>
        <h3 :data-testid="`${testid}-title`">{{ b.title }}</h3>
        <p class="bulletin-meta">
          <code :data-testid="`${testid}-code`">{{ b.code }}</code>
          · {{ b.typeLabel }} · 发布日期 {{ formatDate(b.issuedAt) }} · {{ b.issuedBy }}
        </p>
      </div>
      <span v-if="badge" class="badge" :class="badgeClass" :data-testid="`${testid}-badge`">{{ badge }}</span>
    </header>

    <p class="review-status" :data-testid="`${testid}-review-status`">
      复查状态：<strong>{{ b.reviewStatus }}</strong>
    </p>

    <div
      class="bulletin-summary"
      :class="b.summary.state === 'suspended' ? 'suspended' : 'approved'"
      :data-testid="`${testid}-summary`"
    >
      <span class="k">{{ b.summary.label }}</span>
      <strong v-if="b.summary.state === 'approved' && b.summary.value">{{ b.summary.value }}</strong>
      <strong v-else class="suspended-value">暂停引用</strong>
      <span class="hint">{{ b.summary.note }}</span>
    </div>

    <div class="bulletin-scope" :data-testid="`${testid}-scope`">
      <h4>{{ b.scope.title }}</h4>
      <p class="scope-text">
        写明样本卷数 <strong data-testid="scope-declared-count">{{ b.scope.declaredCount }}</strong> 卷；{{ b.scope.scopeText }}
      </p>
      <table class="scope-table">
        <thead>
          <tr><th>卷</th><th>卷号</th><th>范围归属</th><th>说明</th></tr>
        </thead>
        <tbody>
          <tr
            v-for="volume in b.scope.volumes"
            :key="volume.code"
            :class="volume.included ? 'in-scope' : 'out-scope'"
            :data-testid="`scope-volume-${volume.code}`"
            :data-included="volume.included"
          >
            <td data-testid="scope-volume-label">{{ volume.label }}</td>
            <td><code>{{ volume.code }}</code></td>
            <td>{{ volume.included ? '在获准范围内' : '范围外·排除' }}</td>
            <td>{{ volume.reason }}</td>
          </tr>
        </tbody>
      </table>
      <p class="scope-by">获准依据：{{ b.scope.approvedBy }}</p>
    </div>

    <div
      v-if="b.notice"
      class="notice"
      :class="`notice-${b.notice.tone}`"
      role="status"
      :data-testid="`${testid}-notice`"
    >
      <h4>{{ b.notice.title }}</h4>
      <p style="white-space: pre-line">{{ b.notice.body }}</p>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { formatDate, type PublicBulletinSnapshot } from './model'

const props = withDefaults(
  defineProps<{
    b: PublicBulletinSnapshot
    testid?: string
    badge?: string
    badgeClass?: string
    highlight?: boolean
    paused?: boolean
  }>(),
  { testid: 'bulletin-card', badge: '', badgeClass: 'badge-current', highlight: false, paused: false },
)

const testid = computed(() => props.testid)
</script>

<style scoped>
.bulletin-card { border: 1px solid var(--border, #cfdbd5); border-radius: 10px; padding: 14px 16px; margin: 12px 0; background: #fbfdfb; }
.bulletin-card.current { border-color: #175849; box-shadow: 0 0 0 1px #175849 inset; }
.bulletin-card.paused { border-color: #b42318; background: #fff7f6; }
.bulletin-head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
.bulletin-head h3 { font-size: 17px; margin: 0 0 6px; color: #192e27; }
.bulletin-meta { font-size: 12px; color: #50665e; margin: 0; }
.bulletin-meta code { background: #e6ede7; padding: 1px 6px; border-radius: 4px; }
.badge { font-size: 12px; border-radius: 999px; padding: 2px 10px; white-space: nowrap; }
.badge-current { background: #dce9cc; color: #163e32; font-weight: 700; }
.badge-paused { background: #fde2e0; color: #b42318; font-weight: 700; }
.badge-history { background: #e6ede7; color: #344e40; }
.review-status { font-size: 14px; margin: 10px 0; }
.bulletin-summary { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; background: #eef5ef; border-radius: 8px; padding: 10px 12px; font-size: 14px; }
.bulletin-summary .k { color: #50665e; }
.bulletin-summary strong { font-size: 20px; color: #175849; }
.bulletin-summary.suspended { background: #fdf3f2; }
.bulletin-summary.suspended .suspended-value { color: #b42318; font-size: 16px; }
.bulletin-summary .hint { width: 100%; font-size: 12px; color: #50665e; margin: 0; }
.bulletin-scope h4 { font-size: 14px; margin: 14px 0 6px; color: #344e40; }
.scope-text { font-size: 13px; margin: 4px 0; }
.scope-table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 13px; }
.scope-table th, .scope-table td { border: 1px solid #cfdbd5; padding: 6px 8px; text-align: left; }
.scope-table th { background: #e6ede7; }
.scope-table tr.out-scope td { color: #8a2b22; background: #fdf3f2; }
.scope-by { font-size: 12px; color: #50665e; }
.notice { border-radius: 8px; padding: 12px 14px; margin: 12px 0; font-size: 14px; border: 1px solid; }
.notice h4 { margin: 0 0 6px; font-size: 14px; }
.notice-info { background: #eef5ef; border-color: #9fc3b3; }
.notice-pause { background: #fde2e0; border-color: #e0a09a; color: #7a1d14; }
.notice-resume { background: #e7f4ec; border-color: #7fc49a; color: #14532d; }
</style>
