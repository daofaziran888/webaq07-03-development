/**
 * 学校校样交付 HTML 生成：
 *  - 保留获准校样正文与正常强调（proofHTML 已按 P/BR/EM/STRONG/OL/UL/LI 白名单消毒）；
 *  - 附可公开通报：只输出获准汇总、范围、复查状态与公开提示；
 *  - 历史通报以冻结快照嵌入 <details>，支持离线回查；
 *  - 本模块只接收 PublicBulletinSnapshot / SchoolView 等公开投影，
 *    从结构上保证稽核原话、讨论日期等内部字段不会进入 HTML。
 */
import {
  publicTextOf,
  type Bulletin,
  type PublishState,
  type SchoolView,
} from './model'

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface SafeProofSection {
  number: string
  /** 已经过 proofHTML 白名单消毒的校样正文 HTML。 */
  safeHtml: string
}

function summaryHTML(b: Bulletin): string {
  if (b.summary.state === 'suspended' || b.summary.value === null) {
    return `<p class="bulletin-summary suspended"><span class="k">${escapeHtml(b.summary.label)}</span>` +
      `<strong>暂停引用</strong><span class="hint">${escapeHtml(b.summary.note)}</span></p>`
  }
  return `<p class="bulletin-summary approved"><span class="k">${escapeHtml(b.summary.label)}</span>` +
    `<strong>${escapeHtml(b.summary.value)}</strong><span class="hint">${escapeHtml(b.summary.note)}</span></p>`
}

function scopeHTML(b: Bulletin): string {
  const rows = b.scope.volumes
    .map(
      (v) =>
        `<tr class="${v.included ? 'in-scope' : 'out-scope'}"><td>${escapeHtml(v.label)}</td>` +
        `<td><code>${escapeHtml(v.code)}</code></td><td>${v.included ? '在获准范围内' : '范围外·排除'}</td>` +
        `<td>${escapeHtml(v.reason)}</td></tr>`,
    )
    .join('')
  return (
    `<div class="bulletin-scope"><h4>${escapeHtml(b.scope.title)}</h4>` +
    `<p class="scope-text">写明样本卷数 <strong>${escapeHtml(String(b.scope.declaredCount))}</strong> 卷；${escapeHtml(b.scope.scopeText)}</p>` +
    `<table class="scope-table"><thead><tr><th>卷</th><th>卷号</th><th>范围归属</th><th>说明</th></tr></thead><tbody>${rows}</tbody></table>` +
    `<p class="scope-by">获准依据：${escapeHtml(b.scope.approvedBy)}</p></div>`
  )
}

function noticeHTML(b: Bulletin): string {
  if (!b.notice) return ''
  return `<div class="notice notice-${escapeHtml(b.notice.tone)}" role="status"><h4>${escapeHtml(b.notice.title)}</h4><p>${escapeHtml(b.notice.body)}</p></div>`
}

function bulletinCardHTML(b: Bulletin, options: { current?: boolean; paused?: boolean } = {}): string {
  const badge = options.paused
    ? '<span class="badge badge-paused">已停用·暂停</span>'
    : b.status === '现行'
      ? '<span class="badge badge-current">现行通报</span>'
      : `<span class="badge badge-history">历史·${escapeHtml(b.status)}</span>`
  return (
    `<article class="bulletin-card${options.current ? ' current' : ''}${options.paused ? ' paused' : ''}" id="bulletin-${escapeHtml(b.bulletinId)}" data-bulletin="${escapeHtml(b.bulletinId)}">` +
    `<header class="bulletin-head"><div><h3>${escapeHtml(b.title)}</h3>` +
    `<p class="bulletin-meta"><code>${escapeHtml(b.code)}</code> · ${escapeHtml(b.typeLabel)} · 发布日期 ${escapeHtml(b.issuedAt.slice(0, 10))} · ${escapeHtml(b.issuedBy)}</p></div>${badge}</header>` +
    `<p class="review-status">复查状态：<strong>${escapeHtml(b.reviewStatus)}</strong></p>` +
    summaryHTML(b) +
    scopeHTML(b) +
    noticeHTML(b) +
    `</article>`
  )
}

/** 生成通报区 HTML 片段（供下载的校样文档或独立交付页嵌入）。 */
export function buildBulletinSectionHTML(state: PublishState, view: SchoolView): string {
  const parts: string[] = ['<section id="school-bulletin" class="school-bulletin">', '<h2>试卷所附学校通报（公开）</h2>']
  if (view.stage === 'empty' || !view.current) {
    parts.push('<p class="empty-bulletin">本试卷暂无可公开的已签发学校通报；通报签发后将随校样交付。</p>')
    parts.push('</section>')
    return parts.join('\n')
  }

  if (view.stage === 'paused' && view.pauseNotice) {
    parts.push(
      `<div class="notice notice-pause" role="alert"><h3>${escapeHtml(view.pauseNotice.title)}</h3><p>${escapeHtml(view.pauseNotice.body)}</p></div>`,
    )
  }

  // 当次通报：paused 阶段展示停用的原通报卡片（带停用标识），其余阶段展示 current。
  parts.push(bulletinCardHTML(view.current, { current: view.stage !== 'paused', paused: view.stage === 'paused' }))

  // 历史通报（含旧原文快照），按时间正序、去掉已作为当次展示的那张。
  const historyOthers = view.history.filter((b) => b.bulletinId !== view.current?.bulletinId)
  if (historyOthers.length) {
    parts.push('<details class="history-archive" open><summary>历史通报回查（' + historyOthers.length + ' 份，原文留存）</summary>')
    for (const b of historyOthers) {
      parts.push(bulletinCardHTML(b))
    }
    parts.push('</details>')
  } else if (view.stage !== 'initial') {
    // 即便没有其他版本，也把当次通报的冻结纯文本作为可回查原文附上。
    parts.push(
      `<details class="history-archive"><summary>查看本通报签发时原文（冻结快照）</summary><pre class="snapshot-text">${escapeHtml(publicTextOf(view.current))}</pre></details>`,
    )
  }

  parts.push(
    '<p class="public-footnote">本页通报仅展示获准汇总、样本范围与复查状态；内部稽核记录与复查讨论材料不进入学校页面与交付 HTML。历史回执继续指向其登记时的通报原文。</p>',
  )
  parts.push('</section>')
  return parts.join('\n')
}

const DELIVERY_CSS = `
body{font-family:"PingFang SC","Microsoft YaHei",Inter,sans-serif;color:#192e27;background:#f2f5f0;margin:0;line-height:1.7}
main{max-width:920px;margin:0 auto;padding:28px 22px 64px}
h1{font-size:26px;margin:0 0 4px} h2{font-size:21px;margin:28px 0 12px;border-bottom:2px solid #175849;padding-bottom:6px}
h3{font-size:17px;margin:0 0 6px} h4{font-size:14px;margin:14px 0 6px;color:#344e40}
.meta{color:#50665e;font-size:13px;margin:0 0 18px}
.proof-card{background:#fff;border:1px solid #cfdbd5;border-radius:10px;padding:16px 18px;margin:12px 0}
.proof-card h3{color:#175849}
.proof-body p{margin:8px 0} .proof-body strong{color:#0f3d2e} .proof-body em{color:#8a4b12}
.proof-body ul,.proof-body ol{margin:8px 0;padding-left:22px}
.school-bulletin{background:#fff;border:1px solid #cfdbd5;border-radius:12px;padding:18px 20px;margin-top:26px}
.bulletin-card{border:1px solid #cfdbd5;border-radius:10px;padding:14px 16px;margin:12px 0;background:#fbfdfb}
.bulletin-card.current{border-color:#175849;box-shadow:0 0 0 1px #175849 inset}
.bulletin-card.paused{border-color:#b42318;background:#fff7f6}
.bulletin-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap}
.bulletin-meta{font-size:12px;color:#50665e;margin:2px 0 0}
.badge{font-size:12px;border-radius:999px;padding:2px 10px;white-space:nowrap}
.badge-current{background:#dce9cc;color:#163e32;font-weight:700}
.badge-paused{background:#fde2e0;color:#b42318;font-weight:700}
.badge-history{background:#e6ede7;color:#344e40}
.review-status{font-size:14px;margin:10px 0}
.bulletin-summary{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;background:#eef5ef;border-radius:8px;padding:10px 12px;font-size:14px}
.bulletin-summary .k{color:#50665e} .bulletin-summary strong{font-size:20px;color:#175849}
.bulletin-summary.suspended strong{color:#b42318;font-size:16px}
.bulletin-summary .hint{width:100%;font-size:12px;color:#50665e;margin:0}
.scope-table{width:100%;border-collapse:collapse;margin:8px 0;font-size:13px}
.scope-table th,.scope-table td{border:1px solid #cfdbd5;padding:6px 8px;text-align:left}
.scope-table th{background:#e6ede7}
tr.out-scope td{color:#8a2b22;background:#fdf3f2}
.scope-by{font-size:12px;color:#50665e}
.notice{border-radius:8px;padding:12px 14px;margin:12px 0;font-size:14px;border:1px solid}
.notice h3,.notice h4{margin-top:0}
.notice-info{background:#eef5ef;border-color:#9fc3b3}
.notice-pause{background:#fde2e0;border-color:#e0a09a;color:#7a1d14}
.notice-resume{background:#e7f4ec;border-color:#7fc49a;color:#14532d}
.history-archive{margin-top:14px;border-top:1px dashed #cfdbd5;padding-top:10px}
.history-archive summary{cursor:pointer;font-weight:700;color:#175849}
.snapshot-text{white-space:pre-wrap;background:#f4f7f4;border:1px solid #cfdbd5;border-radius:8px;padding:10px;font-size:12px}
.public-footnote{font-size:12px;color:#50665e;margin-top:16px;border-top:1px solid #e6ede7;padding-top:10px}
`

export interface BuildDeliveryOptions {
  paper: string
  paperTitle: string
  proofSections: SafeProofSection[]
  state: PublishState
  view: SchoolView
  generatedAt?: string
}

/** 生成完整、自包含的学校校样交付 HTML 文档字符串。 */
export function buildSchoolDeliveryHTML(options: BuildDeliveryOptions): string {
  const { paper, paperTitle, proofSections, state, view, generatedAt } = options
  const proofsHTML = proofSections
    .map(
      (section) =>
        `<article class="proof-card"><h3>第 ${escapeHtml(section.number)} 题</h3><div class="proof-body">${section.safeHtml}</div></article>`,
    )
    .join('\n')
  const bulletinHTML = buildBulletinSectionHTML(state, view)
  const genAt = generatedAt ?? new Date().toISOString()
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>学校校样交付 · ${escapeHtml(paper)} · 试卷通报</title>
<style>${DELIVERY_CSS}</style>
</head>
<body>
<main>
<header class="delivery-head">
  <h1>试卷校样交付与学校通报</h1>
  <p class="meta">试卷号：${escapeHtml(paper)}　试卷名称：${escapeHtml(paperTitle)}　学校：${escapeHtml(
    state.school.name,
  )}　生成时间：${escapeHtml(genAt.slice(0, 16).replace('T', ' '))}</p>
</header>
<section id="approved-proof" class="approved-proof">
  <h2>获准校样正文（考生版 · 已准印）</h2>
  ${proofsHTML || '<p class="meta">当前试卷没有可交付的已准印考生校样。</p>'}
</section>
${bulletinHTML}
</main>
</body>
</html>
`
}

export function downloadSchoolDeliveryHTML(options: BuildDeliveryOptions): void {
  const html = buildSchoolDeliveryHTML(options)
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `school-delivery-${options.paper}.html`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
