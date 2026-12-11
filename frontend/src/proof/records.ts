export type Audience = '考生' | '内部'
export type ProofStatus = '待校' | '准印' | '退回'

export interface ProofInput {
  paper: string
  number: string
  body: string
  audience: Audience
  note: string
}

export interface Proof extends ProofInput {
  id: string
  status: ProofStatus
  enteredAt: string
}

const KEY = 'exam-proof-desk:print-proof-v1'

/** 合成学校校样交付场景的准印考生校样：保留段落与 <strong>/<em> 正常强调。 */
export function syntheticProofs(): Proof[] {
  const enteredAt = '2026-12-10T08:30:00.000Z'
  return [
    {
      id: 'proof-syn-1',
      paper: 'EDITION-01',
      number: '1',
      audience: '考生',
      status: '准印',
      note: '',
      enteredAt,
      body:
        '<p>1. 本次样本核收以<strong>通报所载获准范围</strong>为准，不得继续按原通报卷数自行估算。</p>' +
        '<p>下列做法正确的是（　）</p>' +
        '<p>A. 把范围外的卷一并计入稽核<br>B. <em>更正范围生效后，按新通报范围重新核收</em><br>C. 停用后直接拒绝全部在途申请</p>',
    },
    {
      id: 'proof-syn-2',
      paper: 'EDITION-01',
      number: '2',
      audience: '考生',
      status: '准印',
      note: '',
      enteredAt,
      body:
        '<p>2. 阅读下列样本材料，完成核收登记。</p>' +
        '<ul><li>材料一：样本卷逐卷核对通报范围与签收回执。</li>' +
        '<li>材料二：<strong>签收在途的同一卷应接回原申请单</strong>，不得重复验收。</li></ul>' +
        '<p>核收结果须区分<em>在获准范围内</em>与范围外卷。</p>',
    },
    {
      id: 'proof-syn-3-internal',
      paper: 'EDITION-01',
      number: '9',
      audience: '内部',
      status: '准印',
      note: '内部备注：稽核原话、讨论日期与调试资料只留维护端，不进入学校交付 HTML。',
      enteredAt,
      body: '<p>内部校样（不随考生校样交付）</p>',
    },
  ]
}

export function ensureSeedProofs(force = false): Proof[] {
  const existing = listProofs()
  const hasScenario = existing.some((proof) => proof.paper === 'EDITION-01')
  if (!hasScenario || force) {
    const seeded = force
      ? syntheticProofs()
      : [...existing, ...syntheticProofs().filter((seed) => !existing.some((p) => p.id === seed.id))]
    saveProofs(seeded)
    return seeded
  }
  return existing
}

export function listProofs(): Proof[] {
  const value = localStorage.getItem(KEY)
  return value ? JSON.parse(value) as Proof[] : []
}

function saveProofs(proofs: Proof[]): void {
  localStorage.setItem(KEY, JSON.stringify(proofs))
}

export function registerProof(input: ProofInput): Proof {
  const proof: Proof = {
    ...input,
    paper: input.paper.trim(),
    number: input.number.trim(),
    id: crypto.randomUUID(),
    status: '待校',
    enteredAt: new Date().toISOString(),
  }
  if (!proof.paper || !proof.number || !proof.body.trim()) {
    throw new Error('请输入试卷号、题号和校样正文')
  }
  saveProofs([...listProofs(), proof])
  return proof
}

export function markProof(id: string, status: Exclude<ProofStatus, '待校'>): void {
  const proofs = listProofs()
  const proof = proofs.find((entry) => entry.id === id)
  if (!proof) throw new Error('找不到该份校样')
  proof.status = status
  saveProofs(proofs)
}
