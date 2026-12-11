/**
 * 学校通报本地持久化与合成场景播种。
 * 数据键独立于通用工作台 `exam-proof-desk:entries` 与校样 `exam-proof-desk:print-proof-v1`，
 * 但首次进入时会把合成校样、90% 已核准报表、60% 拟稿联动写入既有数据层，
 * 让「统计报表」「印制校样」等既有入口也能看到同一份合成记录。
 */
import { listRows, saveRows } from '@/data/local-store'
import { ensureSeedProofs } from '@/proof/records'
import {
  createSeedState,
  SCENARIO_PAPER,
  type PublishState,
} from './model'

export const PUBLISH_STORAGE_KEY = 'exam-proof-desk:publish-bulletin-v1'

const SCENARIO_MARKERS: Record<string, string> = {
  report: '报表标识',
  audit: '稽核标识',
  review: '复核标识',
}
const SCENARIO_IDS = new Set(['RPT-SYN-90', 'RPT-SYN-60', 'ADT-SYN-01', 'REV-SYN-01'])

export function loadPublishState(): PublishState {
  if (typeof localStorage === 'undefined') return createSeedState()
  const raw = window.localStorage.getItem(PUBLISH_STORAGE_KEY)
  if (!raw) {
    const seed = createSeedState()
    savePublishState(seed)
    bootstrapRelatedData()
    return seed
  }
  try {
    const parsed = JSON.parse(raw) as PublishState
    if (!parsed || !Array.isArray(parsed.bulletins)) throw new Error('bad state')
    return parsed
  } catch {
    const seed = createSeedState()
    savePublishState(seed)
    bootstrapRelatedData()
    return seed
  }
}

export function savePublishState(state: PublishState): void {
  if (typeof localStorage === 'undefined') return
  window.localStorage.setItem(PUBLISH_STORAGE_KEY, JSON.stringify(state))
}

export function resetPublishState(): PublishState {
  const seed = createSeedState()
  savePublishState(seed)
  resetRelatedData()
  bootstrapRelatedData()
  return seed
}

function nextId(rows: { id: number }[]): number {
  return Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1
}

function appendRow(key: 'report' | 'audit' | 'review', row: Record<string, string | number | boolean>): void {
  const rows = listRows(key)
  saveRows(key, [...rows, { id: nextId(rows), status: '拟稿', pending: true, abnormal: false, ...row }])
}

/** 把合成场景联动播种到既有模块（已存在同标识记录时不重复写入）。 */
export function bootstrapRelatedData(): void {
  try {
    ensureSeedProofs(false)
  } catch {
    // 校样播种失败不应阻断通报页
  }

  const reports = listRows('report')
  if (!reports.some((row) => String(row['报表标识']) === 'RPT-SYN-90')) {
    saveRows('report', [
      ...reports,
      {
        id: nextId(reports),
        status: '已核准',
        pending: false,
        abnormal: false,
        试卷编号: SCENARIO_PAPER,
        审校通过率: '90%',
        平均难度: '中等（合成样本）',
        报表标识: 'RPT-SYN-90',
        经手审校员: '林统计（统计员）',
        登记日期: '2026-12-10',
        备注: '合格稽核后保存的已核准汇总，随原 90% 通报发布。',
      },
    ])
  }

  const audits = listRows('audit')
  if (!audits.some((row) => String(row['稽核标识']) === 'ADT-SYN-01')) {
    saveRows('audit', [
      ...audits,
      {
        id: nextId(audits),
        status: '已核准',
        pending: false,
        abnormal: false,
        试卷编号: SCENARIO_PAPER,
        稽核结论: '合格（样本卷数更正已由稽核员单独核实）',
        稽核日期: '2026-12-10',
        稽核标识: 'ADT-SYN-01',
        经手审校员: '稽核员（合成）',
        登记日期: '2026-12-10',
        备注: '内部稽核原话与卷数核实材料仅在教务发布看板维护区留存，不进入学校页面与公开 HTML。',
      },
    ])
  }

  const reviews = listRows('review')
  if (!reviews.some((row) => String(row['复核标识']) === 'REV-SYN-01')) {
    saveRows('review', [
      ...reviews,
      {
        id: nextId(reviews),
        status: '拟稿',
        pending: true,
        abnormal: false,
        题目编号: SCENARIO_PAPER,
        复核结论: '需复查，教务讨论',
        复核日期: '2026-12-09',
        复核标识: 'REV-SYN-01',
        经手审校员: '高主管（质量主管）',
        登记日期: '2026-12-09',
        备注: '内部复查登记；讨论日期与原话不进入学校页面和 HTML。',
      },
    ])
  }
}

/** 重置时清除联动写入通用模块的合成场景行，再由 bootstrap 重新播种。 */
function resetRelatedData(): void {
  for (const [key, markerField] of Object.entries(SCENARIO_MARKERS)) {
    const rows = listRows(key)
    saveRows(
      key,
      rows.filter((row) => !SCENARIO_IDS.has(String(row[markerField] ?? ''))),
    )
  }
  try {
    ensureSeedProofs(true)
  } catch {
    // ignore
  }
}

/** 看板保存拟稿 60% 时，同步一条统计报表行（拟稿），让统计报表同时列出 90% 与 60%。 */
export function syncDraftSixtyReport(): void {
  const reports = listRows('report')
  if (reports.some((row) => String(row['报表标识']) === 'RPT-SYN-60')) return
  appendRow('report', {
    试卷编号: SCENARIO_PAPER,
    审校通过率: '60%（复查拟稿）',
    平均难度: '待定',
    报表标识: 'RPT-SYN-60',
    经手审校员: '林统计（统计员）',
    登记日期: new Date().toISOString().slice(0, 10),
    备注: '主管登记需复查、教务讨论后保存的拟稿；未核准、不签发，复查期间不替代 90%。',
  })
  // appendRow 默认状态是第一个状态「拟稿」，符合要求。
}

/** 整份修订核准后，把统计报表里的 60% 拟稿行转为已核准。 */
export function approveDraftSixtyReport(): void {
  const reports = listRows('report')
  const index = reports.findIndex((row) => String(row['报表标识']) === 'RPT-SYN-60')
  if (index < 0) {
    syncDraftSixtyReport()
    return approveDraftSixtyReport()
  }
  const next = [...reports]
  next[index] = { ...next[index], status: '已核准', pending: false, 备注: '60% 与更正样本范围一并核准，随整份修订通报发布。' }
  saveRows('report', next)
}
