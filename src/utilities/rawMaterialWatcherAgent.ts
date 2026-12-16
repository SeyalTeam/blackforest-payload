import axios from 'axios'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'
import type { Payload } from 'payload'
import {
  DEFAULT_VERIFICATION,
  buildUpdatedVerification,
  getVerificationRules,
  type VerificationRecord,
  type VerificationStatus,
} from './reportVerification'
import { sendReportRejectionMessage } from './rejectionMessaging'

dayjs.extend(utc)
dayjs.extend(timezone)

export interface WatcherAgentRunOptions {
  mode?: 'shadow' | 'live'
  maxBills?: number
  bypassWorkingHours?: boolean
  bypassMinAge?: boolean
  billId?: string
}

export interface WatcherBillInspectionResult {
  billId: string
  dealerName: string
  total: number
  decision: 'verified' | 'rejected' | 'uncertain'
  notes: string
  applied: boolean
  reason?: string
}

export interface WatcherAgentRunSummary {
  mode: 'shadow' | 'live'
  skippedReason?: string
  checkedCount: number
  updatedCount: number
  results: WatcherBillInspectionResult[]
}

const DEFAULT_START_HOUR_IST = 9
const DEFAULT_END_HOUR_IST = 21
const DEFAULT_MIN_BILL_AGE_MINUTES = 20
const DEFAULT_MAX_BILLS_PER_RUN = 5

const APPROVAL_NOTES_POOL = [
  'bill ok',
  'bill copy and photos checked ok',
  'checked ok',
  'all photos clear, bill verified',
  'original bill ok, qty checked',
  'delivery & item photo ok',
  'bill amount & photo ok',
  '',
]

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function pickRandomApprovalNote(aiNote?: string): string {
  // Occasionally leave blank or use a short casual TN-style note
  const roll = Math.random()
  if (roll < 0.15) return ''
  if (aiNote && aiNote.trim().length > 0 && aiNote.trim().length <= 45 && roll < 0.55) {
    return aiNote.trim().toLowerCase()
  }
  return APPROVAL_NOTES_POOL[randomInt(0, APPROVAL_NOTES_POOL.length - 1)]
}

function resolveMediaUrl(mediaDoc: any): string | null {
  if (!mediaDoc) return null
  const rawUrl = typeof mediaDoc === 'object' ? mediaDoc.url : null
  if (!rawUrl || typeof rawUrl !== 'string') return null
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl
  }
  const base = (process.env.PAYLOAD_PUBLIC_SERVER_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '')
  return `${base}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`
}

async function fetchImageAsInlinePart(
  url: string,
): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  try {
    const res = await axios.get<ArrayBuffer>(url, {
      responseType: 'arraybuffer',
      timeout: 15000,
    })
    const contentType = String(res.headers['content-type'] || 'image/jpeg').split(';')[0].trim()
    if (!contentType.startsWith('image/')) return null
    const base64 = Buffer.from(res.data).toString('base64')
    return {
      inlineData: {
        mimeType: contentType,
        data: base64,
      },
    }
  } catch (err: any) {
    console.warn(`[watcher-agent] Failed to fetch image ${url}:`, err?.message || err)
    return null
  }
}

async function findWatcherUser(payload: Payload): Promise<any | null> {
  const watcherRes = await payload.find({
    collection: 'users',
    where: { role: { equals: 'watcher' } },
    limit: 1,
    overrideAccess: true,
  })
  if (watcherRes.docs?.[0]) return watcherRes.docs[0]

  const adminRes = await payload.find({
    collection: 'users',
    where: { role: { in: ['admin', 'superadmin'] } },
    limit: 1,
    overrideAccess: true,
  })
  return adminRes.docs?.[0] || null
}

export async function inspectBillWithGemini(bill: any): Promise<{
  decision: 'verified' | 'rejected' | 'uncertain'
  notes: string
}> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured')
  }

  const billCopyUrl = resolveMediaUrl(bill.billCopyPhoto)
  const deliveryPersonUrl = resolveMediaUrl(bill.deliveryPersonPhoto)
  const productUrls: string[] = Array.isArray(bill.productsPhoto)
    ? bill.productsPhoto.map(resolveMediaUrl).filter((u: string | null): u is string => Boolean(u))
    : []
  const itemPhotoUrls: string[] = Array.isArray(bill.rawMaterialsList)
    ? bill.rawMaterialsList
        .map((row: any) => resolveMediaUrl(row?.photo))
        .filter((u: string | null): u is string => Boolean(u))
    : []

  if (!billCopyUrl || !deliveryPersonUrl || productUrls.length === 0) {
    const missing: string[] = []
    if (!billCopyUrl) missing.push('bill copy')
    if (productUrls.length === 0) missing.push('product photo')
    if (!deliveryPersonUrl) missing.push('delivery person photo')
    return {
      decision: 'rejected',
      notes: `${missing.join(', ')} missing, please upload`,
    }
  }

  const parts: any[] = []
  const imageLabels: string[] = []

  const billPart = await fetchImageAsInlinePart(billCopyUrl)
  if (billPart) {
    parts.push({ text: 'IMAGE 1 (Bill Copy Photo):' }, billPart)
    imageLabels.push('Bill Copy')
  }

  const deliveryPart = await fetchImageAsInlinePart(deliveryPersonUrl)
  if (deliveryPart) {
    parts.push({ text: 'IMAGE 2 (Delivery Person Photo):' }, deliveryPart)
    imageLabels.push('Delivery Person')
  }

  for (let i = 0; i < Math.min(productUrls.length, 3); i++) {
    const prodPart = await fetchImageAsInlinePart(productUrls[i])
    if (prodPart) {
      parts.push({ text: `PRODUCT PHOTO #${i + 1}:` }, prodPart)
      imageLabels.push(`Product #${i + 1}`)
    }
  }

  for (let i = 0; i < Math.min(itemPhotoUrls.length, 3); i++) {
    const itemPart = await fetchImageAsInlinePart(itemPhotoUrls[i])
    if (itemPart) {
      parts.push({ text: `INDIVIDUAL ITEM PHOTO #${i + 1}:` }, itemPart)
      imageLabels.push(`Item #${i + 1}`)
    }
  }

  if (!billPart || !deliveryPart || imageLabels.filter((l) => l.startsWith('Product')).length === 0) {
    return {
      decision: 'uncertain',
      notes: 'image could not be loaded for check',
    }
  }

  const billsSummary = Array.isArray(bill.bills)
    ? bill.bills.map((b: any) => `Invoice #${b.invoiceNumber || '?'} = ₹${b.amount ?? '?'}`).join(', ')
    : ''
  const dealerName = typeof bill.dealer === 'object' ? bill.dealer?.name || bill.dealer?.companyName || '' : ''
  const itemsSummary = Array.isArray(bill.rawMaterialsList)
    ? bill.rawMaterialsList
        .map((r: any) => {
          const matName = typeof r.rawMaterial === 'object' ? r.rawMaterial?.name : ''
          return `${matName || 'item'} qty=${r.quantity ?? '?'}`
        })
        .join(', ')
    : ''

  const prompt = [
    'You are a human store watcher in Tamil Nadu, India checking a raw material delivery bill.',
    `Dealer: ${dealerName || 'Unknown'} | Total: ₹${bill.total ?? '?'} | Bills: ${billsSummary || 'N/A'} | Items: ${itemsSummary || 'N/A'}`,
    'Check:',
    '1. Is the Bill Copy photo clear/readable and does the bill total/invoice look consistent with the entered data?',
    '2. Does the Delivery Person photo clearly show a person?',
    '3. Do the Product photos clearly show delivered raw material goods?',
    'Return ONLY valid JSON with keys:',
    '{ "decision": "verified" | "rejected" | "uncertain", "tnNote": "<short casual Tamil Nadu English note, max 8 words, lowercase, no punctuation clutter, e.g. bill ok / photos clear ok / bill photo blur reupload / amount mismatch on bill>" }',
    'Use "uncertain" if anything is borderline so a human can check.',
  ].join('\n')

  parts.push({ text: prompt })

  const model = process.env.WATCHER_AGENT_GEMINI_MODEL || 'gemini-2.5-flash'
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`

  const response = await axios.post(
    endpoint,
    {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    },
    { timeout: 30000 },
  )

  const rawText =
    response.data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '{}'
  let parsed: any = {}
  try {
    parsed = JSON.parse(rawText)
  } catch {
    const match = rawText.match(/\{[\s\S]*\}/)
    if (match) parsed = JSON.parse(match[0])
  }

  const decision: 'verified' | 'rejected' | 'uncertain' =
    parsed.decision === 'verified' || parsed.decision === 'rejected' ? parsed.decision : 'uncertain'

  const tnNote =
    decision === 'verified'
      ? pickRandomApprovalNote(parsed.tnNote)
      : String(parsed.tnNote || 'photo or bill not clear, please check').trim().toLowerCase()

  return { decision, notes: tnNote }
}

/**
 * Runs one pass of the automated Raw Material Watcher Agent.
 * Respects working hours, minimum bill age, and staggered human-like delays.
 */
export async function runRawMaterialWatcherAgent(
  payload: Payload,
  options: WatcherAgentRunOptions = {},
): Promise<WatcherAgentRunSummary> {
  const mode: 'shadow' | 'live' =
    options.mode || (process.env.WATCHER_AGENT_MODE === 'live' ? 'live' : 'shadow')
  const maxBills = options.maxBills ?? Number(process.env.WATCHER_AGENT_MAX_BILLS || DEFAULT_MAX_BILLS_PER_RUN)

  const nowIst = dayjs().tz('Asia/Kolkata')
  const startHour = Number(process.env.WATCHER_AGENT_START_HOUR || DEFAULT_START_HOUR_IST)
  const endHour = Number(process.env.WATCHER_AGENT_END_HOUR || DEFAULT_END_HOUR_IST)

  if (!options.bypassWorkingHours && (nowIst.hour() < startHour || nowIst.hour() >= endHour)) {
    return {
      mode,
      skippedReason: `Outside working hours (${startHour}:00-${endHour}:00 IST, current ${nowIst.format('HH:mm')})`,
      checkedCount: 0,
      updatedCount: 0,
      results: [],
    }
  }

  const rules = await getVerificationRules(payload, 'rawMaterial')
  if (!rules.requireWatcher) {
    return {
      mode,
      skippedReason: 'Watcher verification is disabled in ReportVerificationSettings',
      checkedCount: 0,
      updatedCount: 0,
      results: [],
    }
  }

  const watcherUser = await findWatcherUser(payload)
  if (!watcherUser) {
    return {
      mode,
      skippedReason: 'No watcher or admin user found for attribution',
      checkedCount: 0,
      updatedCount: 0,
      results: [],
    }
  }

  const whereClause: any = options.billId
    ? { id: { equals: options.billId } }
    : {
        and: [
          { status: { not_equals: 'cancelled' } },
          {
            or: [
              { 'verification.watcher.status': { equals: 'pending' } },
              { 'verification.watcher.status': { exists: false } },
            ],
          },
        ],
      }

  const pendingRes = await payload.find({
    collection: 'raw-material-billings',
    where: whereClause,
    sort: 'createdAt',
    limit: Math.max(maxBills * 3, 15),
    depth: 2,
    overrideAccess: true,
  })

  const minAgeMinutes = Number(process.env.WATCHER_AGENT_MIN_AGE_MIN || DEFAULT_MIN_BILL_AGE_MINUTES)
  const results: WatcherBillInspectionResult[] = []
  let updatedCount = 0

  for (const bill of pendingRes.docs || []) {
    if (results.length >= maxBills) break

    const currentVerification: VerificationRecord = (bill as any).verification || DEFAULT_VERIFICATION
    const accStatus = currentVerification.accountant?.status || 'pending'
    const mgrStatus = currentVerification.manager?.status || 'pending'

    if (rules.flowType !== 'any') {
      if (rules.requireAccountant && accStatus !== 'verified' && accStatus !== 'skipped') {
        continue
      }
      if (!rules.requireAccountant && rules.requireManager && mgrStatus !== 'verified' && mgrStatus !== 'skipped') {
        continue
      }
    }

    if (!options.bypassMinAge) {
      const createdAt = dayjs((bill as any).createdAt)
      const jitterMinutes = minAgeMinutes + randomInt(0, 15)
      if (dayjs().diff(createdAt, 'minute') < jitterMinutes) {
        continue
      }
    }

    const dealerName =
      typeof (bill as any).dealer === 'object'
        ? (bill as any).dealer?.name || (bill as any).dealer?.companyName || 'Unknown'
        : 'Unknown'

    try {
      const inspection = await inspectBillWithGemini(bill)
      let applied = false

      if (mode === 'live' && (inspection.decision === 'verified' || inspection.decision === 'rejected')) {
        const { newVerification, combinedNotes } = buildUpdatedVerification({
          user: watcherUser,
          step: 'watcher',
          status: inspection.decision as VerificationStatus,
          notes: inspection.notes,
          skipReason: '',
          currentVerification,
          rules,
        })

        const updated = await (payload as any).update({
          collection: 'raw-material-billings',
          id: bill.id,
          data: {
            verification: newVerification,
            notes: combinedNotes || '',
          },
          overrideAccess: true,
        })

        await sendReportRejectionMessage({
          payload,
          reportType: 'raw_material',
          doc: updated || bill,
          step: 'watcher',
          status: inspection.decision as VerificationStatus,
          notes: inspection.notes,
          verifier: watcherUser,
        })

        applied = true
        updatedCount += 1
      }

      results.push({
        billId: String(bill.id),
        dealerName,
        total: Number((bill as any).total || 0),
        decision: inspection.decision,
        notes: inspection.notes,
        applied,
      })

      // Human-like stagger between consecutive bills in the same run
      if (mode === 'live' && results.length < maxBills && (pendingRes.docs?.length || 0) > 1) {
        await sleep(randomInt(15000, 45000))
      }
    } catch (err: any) {
      results.push({
        billId: String(bill.id),
        dealerName,
        total: Number((bill as any).total || 0),
        decision: 'uncertain',
        notes: '',
        applied: false,
        reason: err?.message || 'Inspection error',
      })
    }
  }

  return {
    mode,
    checkedCount: results.length,
    updatedCount,
    results,
  }
}
