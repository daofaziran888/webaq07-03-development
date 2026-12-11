// @ts-nocheck
import { describe, expect, it } from 'vitest'
import { buildSchoolDeliveryHTML } from '../delivery-html'
import * as m from '../model'

function fresh(): m.PublishState {
  return m.createSeedState()
}

function seedStep1(s: m.PublishState) {
  let out = m.issueOriginal90(s)
  expect(out.ok, out.message).toBe(true)
  s = out.state
  const receipt = m.recordBulletinReceipt(s, m.BULLETIN_B1_ID, '试卷校样交付入口')
  expect(receipt.ok, receipt.message).toBe(true)
  s = receipt.state
  const created = m.createApplication(s)
  expect(created.ok, created.message).toBe(true)
  s = created.state
  const jia = m.registerJiaSignReceipt(s)
  expect(jia.ok, jia.message).toBe(true)
  s = jia.state
  return { state: s, receipt: receipt.receipt }
}

function seedStep2Staff(s: m.PublishState) {
  s = m.registerReview(s, { discussionDate: m.INTERNAL_DISCUSSION_DATE }).state
  s = m.saveDraftSixty(s).state
  s = m.confirmCorrectedScope(s).state
  return s
}

function assertNoInternalLeakage(s: m.PublishState) {
  const forbidden = [m.INTERNAL_AUDIT_WORDS, m.INTERNAL_DISCUSSION_DATE, '稽核原话密记', '复查讨论密记', '教务讨论日期']
  const publicBlobs = [
    ...s.bulletins.map((b) => m.publicTextOf(b)),
    ...s.bulletinReceipts.map((r) => m.publicTextOf(r.citedSnapshot)),
  ]
  for (const blob of publicBlobs) {
    for (const token of forbidden) {
      expect(blob, `公开投影泄漏内部信息：${token}`).not.toContain(token)
    }
  }
}

describe('学校通报状态机', () => {
  it('步骤1：稽核合格后签发 90% 通报，学校登记回执并建甲乙原申请、登记甲在途签收', () => {
    const { state: s, receipt } = seedStep1(fresh())
    expect(s.bulletins).toHaveLength(1)
    const b1 = s.bulletins[0]
    expect(b1.code).toBe(m.B1_CODE)
    expect(b1.status).toBe('现行')
    expect(b1.summary.value).toBe('90%')
    expect(b1.scope.declaredCount).toBe(2)
    expect(b1.scope.volumes.find((v) => v.code === 'VOL-YI')!.included).toBe(true)
    expect(receipt.citedSnapshot.code).toBe(m.B1_CODE)
    expect(receipt.citedSnapshot.summary.value).toBe('90%')
    expect(s.applications[0].lines.map((l) => l.volumeCode)).toEqual(['VOL-JIA', 'VOL-YI'])
    expect(s.signReceipts[0].id).toBe(m.JIA_RECEIPT_ID)
    expect(s.signReceipts[0].verified).toBe(true)
    expect(s.signReceipts[0].arrivedAt).toBeNull()
    expect(m.deriveSchoolView(s).stage).toBe('initial')
  })

  it('90% 通报不可重复签发；未完成复查链条不能发起更正', () => {
    let s = seedStep1(fresh()).state
    expect(m.issueOriginal90(s).ok).toBe(false)
    expect(m.issueScopeCorrection(s).ok).toBe(false)
    expect(m.deactivateOriginal(s).ok).toBe(false)
    s = m.registerReview(s, { discussionDate: '2026-12-09' }).state
    expect(m.issueScopeCorrection(s).ok).toBe(false) // 还没存 60 拟稿与范围更正
  })

  it('停用阶段且没有既有申请时，禁止新建核收申请', () => {
    let s = fresh()
    s = m.issueOriginal90(s).state
    s = seedStep2Staff(s)
    s = m.deactivateOriginal(s).state
    const blocked = m.createApplication(s)
    expect(blocked.ok).toBe(false)
    expect(blocked.message).toContain('停用')
    expect(s.applications).toHaveLength(0)
  })

  it('路径 A：范围更正先行 → 甲原单办结计一次、乙排除 → B3 修订后仍只计一次，旧回执锁定 B1 原文', () => {
    const seeded = seedStep1(fresh())
    let s = seedStep2Staff(seeded.state)

    // 另一个入口（校样交付入口）发起的更正同样进入同一状态层并参与本次核收
    const corrected = m.issueScopeCorrection(s, 'print-proofs')
    expect(corrected.ok, corrected.message).toBe(true)
    s = corrected.state
    const b2 = s.bulletins.find((b) => b.bulletinId === m.BULLETIN_B2_ID)!
    expect(b2.entrySource).toBe('print-proofs')
    expect(b2.status).toBe('现行')
    expect(b2.summary.state).toBe('suspended')
    expect(b2.summary.value).toBeNull()
    expect(b2.scope.declaredCount).toBe(1)
    expect(b2.scope.volumes.find((v) => v.code === 'VOL-JIA')!.included).toBe(true)
    expect(b2.scope.volumes.find((v) => v.code === 'VOL-YI')!.included).toBe(false)
    expect(s.bulletins.find((b) => b.bulletinId === m.BULLETIN_B1_ID)!.status).toBe('历史')
    expect(m.deriveSchoolView(s).stage).toBe('scope')

    // 复查期间没有任何 60% 通报签发
    expect(s.bulletins.some((b) => b.summary.value === '60%')).toBe(false)

    const reprocess = m.reprocessOriginalApplication(s)
    expect(reprocess.ok, reprocess.message).toBe(true)
    expect(reprocess.suspended).toBeUndefined()
    s = reprocess.state
    const app = s.applications[0]
    expect(app.status).toBe('已办结')
    expect(app.totalCounted).toBe(1)
    expect(m.countVolumes(s)).toEqual({ jiaCounted: 1, yiCounted: 0, total: 1 })
    const jiaLine = app.lines.find((l) => l.volumeCode === 'VOL-JIA')!
    const yiLine = app.lines.find((l) => l.volumeCode === 'VOL-YI')!
    expect(jiaLine.result.state).toBe('原单办结·已计入')
    expect((jiaLine.result as any).receiptId).toBe(m.JIA_RECEIPT_ID)
    expect(yiLine.result.state).toBe('范围外·不计入')
    expect((yiLine.result as any).bulletinCode).toBe(m.B2_CODE)

    // 甲签收到达教务端不改变计数
    s = m.markJiaReceiptArrived(s).state
    expect(s.signReceipts[0].arrivedAt).not.toBeNull()

    // 核准 60% + 范围，签发 B3
    const revision = m.issueFullRevision(s)
    expect(revision.ok, revision.message).toBe(true)
    s = revision.state
    const b3 = s.bulletins.find((b) => b.bulletinId === m.BULLETIN_B3_ID)!
    expect(b3.summary.value).toBe('60%')
    expect(b3.summary.state).toBe('approved')
    expect(b3.status).toBe('现行')
    expect(s.statistics.find((x) => x.id === 'RPT-SYN-60')!.status).toBe('已核准')
    expect(s.bulletins.find((b) => b.bulletinId === m.BULLETIN_B2_ID)!.status).toBe('历史')
    expect(m.deriveSchoolView(s).stage).toBe('revised')

    // 已办结单再续办是幂等的，甲绝不重复计数
    const resumeAgain = m.resumeSuspendedApplication(s)
    expect(resumeAgain.ok).toBe(true)
    expect(m.countVolumes(s)).toEqual({ jiaCounted: 1, yiCounted: 0, total: 1 })
    const reprocessAgain = m.reprocessOriginalApplication(s)
    expect(reprocessAgain.ok).toBe(true)
    expect(m.countVolumes(reprocessAgain.state)).toEqual({ jiaCounted: 1, yiCounted: 0, total: 1 })

    // 旧回执仍指向当时的 90% 通报原文（含写错的 2 卷范围）
    const oldReceipt = seeded.receipt
    expect(oldReceipt.citedSnapshot.code).toBe(m.B1_CODE)
    expect(oldReceipt.citedSnapshot.summary.value).toBe('90%')
    expect(oldReceipt.citedSnapshot.scope.declaredCount).toBe(2)
    expect(oldReceipt.citedSnapshot.scope.volumes[1].code).toBe('VOL-YI')
    expect(m.publicTextOf(oldReceipt.citedSnapshot)).toContain('90%')
    expect(m.publicTextOf(oldReceipt.citedSnapshot)).toContain('乙卷')

    assertNoInternalLeakage(s)
  })

  it('路径 B：先停用 → 甲回执留存、原申请暂挂且不新发结果、乙阻塞 → B3 后凭同一申请续办甲一次', () => {
    const seeded = seedStep1(fresh())
    let s = seedStep2Staff(seeded.state)

    const deactivate = m.deactivateOriginal(s)
    expect(deactivate.ok, deactivate.message).toBe(true)
    s = deactivate.state
    expect(s.bulletins[0].status).toBe('已停用')
    expect(m.deriveSchoolView(s).stage).toBe('paused')
    expect(m.deriveSchoolView(s).pauseNotice?.title).toContain('暂停提示')

    // 既有原申请仍在；重复创建只返回原单，不会另开申请
    const recreate = m.createApplication(s)
    expect(recreate.ok).toBe(true)
    expect(s.applications).toHaveLength(1)

    // 学校持原申请再办甲乙 → 暂挂分支
    const reprocess = m.reprocessOriginalApplication(s)
    expect(reprocess.ok).toBe(true)
    expect(reprocess.suspended).toBe(true)
    s = reprocess.state
    const app = s.applications[0]
    expect(app.status).toBe('暂挂')
    expect(app.totalCounted).toBe(0)
    expect(m.countVolumes(s)).toEqual({ jiaCounted: 0, yiCounted: 0, total: 0 })
    const jiaLine = app.lines.find((l) => l.volumeCode === 'VOL-JIA')!
    const yiLine = app.lines.find((l) => l.volumeCode === 'VOL-YI')!
    expect(jiaLine.result.state).toBe('已核验回执留存·申请暂挂')
    expect((jiaLine.result as any).receiptId).toBe(m.JIA_RECEIPT_ID)
    expect(yiLine.result.state).toBe('暂挂·待修订范围')
    // 甲的已核验回执仍在，且没有被重新签发/重复登记
    expect(s.signReceipts).toHaveLength(1)
    expect(s.signReceipts[0].verified).toBe(true)

    // 签收到达教务端
    s = m.markJiaReceiptArrived(s).state

    // 此时直接续办应被拒绝（B3 未签发）
    expect(m.resumeSuspendedApplication(s).ok).toBe(false)

    // 核准 60% 与范围并签发 B3（停用路径）
    const revision = m.issueFullRevision(s)
    expect(revision.ok, revision.message).toBe(true)
    s = revision.state
    expect(m.deriveSchoolView(s).stage).toBe('revised')
    expect(s.bulletins.find((b) => b.bulletinId === m.BULLETIN_B1_ID)!.status).toBe('已停用')

    // 从同一暂挂申请实际续办甲
    const resume = m.resumeSuspendedApplication(s)
    expect(resume.ok, resume.message).toBe(true)
    s = resume.state
    const done = s.applications[0]
    expect(done.status).toBe('已办结')
    expect(done.totalCounted).toBe(1)
    expect(m.countVolumes(s)).toEqual({ jiaCounted: 1, yiCounted: 0, total: 1 })
    const jiaFinal = done.lines.find((l) => l.volumeCode === 'VOL-JIA')!
    const yiFinal = done.lines.find((l) => l.volumeCode === 'VOL-YI')!
    expect(jiaFinal.result.state).toBe('原单续办办结·已计入')
    expect((jiaFinal.result as any).receiptId).toBe(m.JIA_RECEIPT_ID)
    expect(yiFinal.result.state).toBe('范围外·不计入')
    expect((yiFinal.result as any).bulletinCode).toBe(m.B3_CODE)

    // 再次续办幂等，甲只记一次
    const again = m.resumeSuspendedApplication(s)
    expect(again.ok).toBe(true)
    expect(m.countVolumes(again.state)).toEqual({ jiaCounted: 1, yiCounted: 0, total: 1 })
    expect(s.signReceipts).toHaveLength(1)

    // 旧回执仍打开当时 90% 原文
    expect(seeded.receipt.citedSnapshot.summary.value).toBe('90%')
    assertNoInternalLeakage(s)
  })

  it('公开交付 HTML：保留校样强调，通报只含获准内容，且无内部原话/讨论日期', () => {
    let s = seedStep2Staff(seedStep1(fresh()).state)
    s = m.issueScopeCorrection(s, 'board').state
    s = m.reprocessOriginalApplication(s).state
    s = m.issueFullRevision(s).state
    const view = m.deriveSchoolView(s)
    const html = buildSchoolDeliveryHTML({
      paper: s.paper,
      paperTitle: s.paperTitle,
      proofSections: [
        { number: '1', safeHtml: '<p>以<strong>通报范围</strong>为准，<em>按新范围核收</em></p>' },
      ],
      state: s,
      view,
      generatedAt: '2026-12-11T08:00:00.000Z',
    })
    expect(html).toContain('<strong>通报范围</strong>')
    expect(html).toContain('<em>按新范围核收</em>')
    expect(html).toContain('60%')
    expect(html).toContain(m.B3_CODE)
    expect(html).toContain('范围外·排除')
    for (const token of [m.INTERNAL_AUDIT_WORDS, m.INTERNAL_DISCUSSION_DATE, '稽核原话密记', '教务讨论密记']) {
      expect(html).not.toContain(token)
    }
    // 历史 B1 原文也嵌入 HTML，且仍是 90%
    expect(html).toContain(m.B1_CODE)
    expect(html).toContain('90%')
  })
})
