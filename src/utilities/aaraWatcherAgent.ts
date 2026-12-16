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
  type VerificationSettingsKey,
  type VerificationStatus,
} from './reportVerification'
import { sendReportRejectionMessage } from './rejectionMessaging'

dayjs.extend(utc)
dayjs.extend(timezone)

export type AaraReportKey =
  | 'raw_material'
  | 'dealer_billing'
  | 'expense'
  | 'return_order'
  | 'closing_entry'

export interface AaraAgentRunOptions {
  mode?: 'shadow' | 'live'
  reports?: AaraReportKey[]
  maxPerReport?: number
  bypassWorkingHours?: boolean
  bypassMinAge?: boolean
}

export interface AaraInspectionResult {
  report: AaraReportKey
  docId: string
  label: string
  amount: number
  decision: 'verified' | 'rejected' | 'uncertain'
  notes: string
  applied: boolean
  reason?: string
}

export interface AaraReportSummary {
  report: AaraReportKey
  collection: string
  skippedReason?: string
  checkedCount: number
  updatedCount: number
  results: AaraInspectionResult[]
}

export interface AaraAgentRunSummary {
  agent: 'Aara'
  mode: 'shadow' | 'live'
  skippedReason?: string
  totalChecked: number
  totalUpdated: number
  reports: AaraReportSummary[]
}

interface ReportConfig {
  key: AaraReportKey
  collection: 'raw-material-billings' | 'dealer-billings' | 'expenses' | 'return-orders' | 'closing-entries'
  settingsKey: VerificationSettingsKey
  rejectionReportType: 'raw_material' | 'dealer_billing' | 'expense' | 'return_order' | 'closing_entry'
}

const REPORT_CONFIGS: Record<AaraReportKey, ReportConfig> = {
  raw_material: {
    key: 'raw_material',
    collection: 'raw-material-billings',
    settingsKey: 'rawMaterial',
    rejectionReportType: 'raw_material',
  },
  dealer_billing: {
    key: 'dealer_billing',
    collection: 'dealer-billings',
    settingsKey: 'otherProducts',
    rejectionReportType: 'dealer_billing',
  },
  expense: {
    key: 'expense',
    collection: 'expenses',
    settingsKey: 'expense',
    rejectionReportType: 'expense',
  },
  return_order: {
    key: 'return_order',
    collection: 'return-orders',
    settingsKey: 'returnOrder',
    rejectionReportType: 'return_order',
  },
  closing_entry: {
    key: 'closing_entry',
    collection: 'closing-entries',
    settingsKey: 'closingEntry',
    rejectionReportType: 'closing_entry',
  },
}

const DEFAULT_START_HOUR_IST = 9
const DEFAULT_END_HOUR_IST = 21
const DEFAULT_MIN_AGE_MINUTES = 20
const DEFAULT_MAX_PER_REPORT = 5

const APPROVAL_NOTES_POOL = [
  'ok verified',
  'checked ok',
  'bill ok',
  'all clear ok',
  'photos and amount ok',
  'verified ok',
  '',
]

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function pickRandomApprovalNote(aiNote?: string): string {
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
    return {
      inlineData: {
        mimeType: contentType,
        data: Buffer.from(res.data).toString('base64'),
      },
    }
  } catch (err: any) {
    console.warn(`[Aara] Failed to fetch image ${url}:`, err?.message || err)
    return null
  }
}

async function callGeminiVision(parts: any[]): Promise<{
  decision: 'verified' | 'rejected' | 'uncertain'
  notes: string
  errorReason?: string
}> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    return { decision: 'uncertain', notes: '', errorReason: 'GEMINI_API_KEY not configured' }
  }

  const model = process.env.WATCHER_AGENT_GEMINI_MODEL || 'gemini-2.5-flash'
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`

  try {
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

    const rawText = response.data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '{}'
    let parsed: any = {}
    try {
      parsed = JSON.parse(rawText)
    } catch {
      const match = rawText.match(/\{[\s\S]*\}/)
      if (match) parsed = JSON.parse(match[0])
    }

    const decision: 'verified' | 'rejected' | 'uncertain' =
      parsed.decision === 'verified' || parsed.decision === 'rejected' ? parsed.decision : 'uncertain'

    const notes =
      decision === 'verified'
        ? pickRandomApprovalNote(parsed.tnNote)
        : String(parsed.tnNote || 'photo or bill not clear, please check').trim().toLowerCase()

    return { decision, notes }
  } catch (err: any) {
    const status = err?.response?.status
    const msg = err?.response?.data?.error?.message || err?.message || 'Gemini request failed'
    return {
      decision: 'uncertain',
      notes: '',
      errorReason: status ? `Gemini HTTP ${status}: ${msg}` : msg,
    }
  }
}

async function inspectBillingDoc(
  doc: any,
  kind: 'raw_material' | 'dealer_billing',
): Promise<{ decision: 'verified' | 'rejected' | 'uncertain'; notes: string; errorReason?: string }> {
  const billCopyUrl = resolveMediaUrl(doc.billCopyPhoto)
  const deliveryPersonUrl = resolveMediaUrl(doc.deliveryPersonPhoto)
  const productUrls: string[] = Array.isArray(doc.productsPhoto)
    ? doc.productsPhoto.map(resolveMediaUrl).filter((u: string | null): u is string => Boolean(u))
    : []

  const itemList = kind === 'raw_material' ? doc.rawMaterialsList : doc.productsList
  const itemPhotoUrls: string[] = Array.isArray(itemList)
    ? itemList.map((r: any) => resolveMediaUrl(r?.photo)).filter((u: string | null): u is string => Boolean(u))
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
  const billPart = await fetchImageAsInlinePart(billCopyUrl)
  if (billPart) parts.push({ text: 'BILL COPY PHOTO:' }, billPart)

  const deliveryPart = await fetchImageAsInlinePart(deliveryPersonUrl)
  if (deliveryPart) parts.push({ text: 'DELIVERY PERSON PHOTO:' }, deliveryPart)

  let loadedProducts = 0
  for (let i = 0; i < Math.min(productUrls.length, 3); i++) {
    const p = await fetchImageAsInlinePart(productUrls[i])
    if (p) {
      parts.push({ text: `PRODUCT PHOTO #${i + 1}:` }, p)
      loadedProducts++
    }
  }
  for (let i = 0; i < Math.min(itemPhotoUrls.length, 3); i++) {
    const p = await fetchImageAsInlinePart(itemPhotoUrls[i])
    if (p) parts.push({ text: `ITEM PHOTO #${i + 1}:` }, p)
  }

  if (!billPart || !deliveryPart || loadedProducts === 0) {
    return { decision: 'uncertain', notes: '', errorReason: 'Could not load required images' }
  }

  const billsSummary = Array.isArray(doc.bills)
    ? doc.bills.map((b: any) => `Invoice #${b.invoiceNumber || '?'} = ₹${b.amount ?? '?'}`).join(', ')
    : ''
  const dealerName = typeof doc.dealer === 'object' ? doc.dealer?.name || doc.dealer?.companyName || '' : ''

  parts.push({
    text: [
      `You are Aara, a human store watcher in Tamil Nadu, India checking a ${kind === 'raw_material' ? 'raw material' : 'dealer'} bill.`,
      `Dealer: ${dealerName || 'Unknown'} | Total: ₹${doc.total ?? '?'} | Bills: ${billsSummary || 'N/A'}`,
      'Verify: (1) Bill copy is readable and matches total/invoice, (2) Delivery person photo shows a person, (3) Product photos show delivered goods.',
      'Return ONLY JSON: { "decision": "verified" | "rejected" | "uncertain", "tnNote": "<short casual Tamil Nadu English note, max 8 words, lowercase>" }',
    ].join('\n'),
  })

  return callGeminiVision(parts)
}

async function inspectExpenseDoc(
  doc: any,
): Promise<{ decision: 'verified' | 'rejected' | 'uncertain'; notes: string; errorReason?: string }> {
  const details = Array.isArray(doc.details) ? doc.details : []
  if (details.length === 0) {
    return { decision: 'rejected', notes: 'expense details missing, please check' }
  }

  const detailsSum = details.reduce((sum: number, d: any) => sum + Number(d?.amount || 0), 0)
  const total = Number(doc.total || 0)
  if (Math.abs(detailsSum - total) > 1) {
    return {
      decision: 'rejected',
      notes: `expense total mismatch (${detailsSum} vs ${total})`,
    }
  }

  const imageUrls: string[] = details
    .map((d: any) => resolveMediaUrl(d?.image))
    .filter((u: string | null): u is string => Boolean(u))

  if (imageUrls.length === 0) {
    return { decision: 'rejected', notes: 'expense bill photo missing, please upload' }
  }

  const parts: any[] = []
  let loaded = 0
  for (let i = 0; i < Math.min(imageUrls.length, 4); i++) {
    const p = await fetchImageAsInlinePart(imageUrls[i])
    if (p) {
      parts.push({ text: `EXPENSE RECEIPT #${i + 1}:` }, p)
      loaded++
    }
  }
  if (loaded === 0) {
    return { decision: 'uncertain', notes: '', errorReason: 'Could not load expense photos' }
  }

  const summary = details
    .map((d: any) => `${d.source || 'item'}: ₹${d.amount ?? '?'} (${d.reason || 'no reason'})`)
    .join('; ')

  parts.push({
    text: [
      'You are Aara, a human store watcher in Tamil Nadu, India checking an expense entry.',
      `Invoice: ${doc.invoiceNumber || 'N/A'} | Total: ₹${total} | Items: ${summary}`,
      'Verify that the receipt/proof photos are clear and reasonable for the entered amounts.',
      'Return ONLY JSON: { "decision": "verified" | "rejected" | "uncertain", "tnNote": "<short casual Tamil Nadu English note, max 8 words, lowercase>" }',
    ].join('\n'),
  })

  return callGeminiVision(parts)
}

async function inspectReturnOrderDoc(
  doc: any,
): Promise<{ decision: 'verified' | 'rejected' | 'uncertain'; notes: string; errorReason?: string }> {
  const items = Array.isArray(doc.items) ? doc.items : []
  if (items.length === 0) {
    return { decision: 'rejected', notes: 'return items missing, please check' }
  }

  const itemsSum = items.reduce((sum: number, it: any) => sum + Number(it?.subtotal || 0), 0)
  const totalAmount = Number(doc.totalAmount || 0)
  if (Math.abs(itemsSum - totalAmount) > 1) {
    return {
      decision: 'rejected',
      notes: `return total mismatch (${itemsSum} vs ${totalAmount})`,
    }
  }

  const proofUrls: string[] = items
    .map((it: any) => resolveMediaUrl(it?.proofPhoto))
    .filter((u: string | null): u is string => Boolean(u))

  if (proofUrls.length === 0) {
    return { decision: 'rejected', notes: 'return proof photo missing, please upload' }
  }

  const parts: any[] = []
  let loaded = 0
  for (let i = 0; i < Math.min(proofUrls.length, 4); i++) {
    const p = await fetchImageAsInlinePart(proofUrls[i])
    if (p) {
      parts.push({ text: `RETURN PROOF PHOTO #${i + 1}:` }, p)
      loaded++
    }
  }
  if (loaded === 0) {
    return { decision: 'uncertain', notes: '', errorReason: 'Could not load return proof photos' }
  }

  const summary = items
    .map((it: any) => `${it.name || 'item'} qty=${it.quantity ?? '?'} subtotal=₹${it.subtotal ?? '?'}`)
    .join('; ')

  parts.push({
    text: [
      'You are Aara, a human store watcher in Tamil Nadu, India checking a return order.',
      `Return #: ${doc.returnNumber || 'N/A'} | Total: ₹${totalAmount} | Items: ${summary}`,
      'Verify that the return proof photos are clear and show returned products.',
      'Return ONLY JSON: { "decision": "verified" | "rejected" | "uncertain", "tnNote": "<short casual Tamil Nadu English note, max 8 words, lowercase>" }',
    ].join('\n'),
  })

  return callGeminiVision(parts)
}

function inspectClosingEntryDoc(doc: any): {
  decision: 'verified' | 'rejected' | 'uncertain'
  notes: string
} {
  const denom = doc.denominations || {}
  const denomCash =
    Number(denom.count2000 || 0) * 2000 +
    Number(denom.count500 || 0) * 500 +
    Number(denom.count200 || 0) * 200 +
    Number(denom.count100 || 0) * 100 +
    Number(denom.count50 || 0) * 50 +
    Number(denom.count20 || 0) * 20 +
    Number(denom.count10 || 0) * 10 +
    Number(denom.count5 || 0) * 5

  const cash = Number(doc.cash || 0)
  if (Math.abs(denomCash - cash) > 1) {
    return {
      decision: 'rejected',
      notes: `cash denomination mismatch (${denomCash} vs ${cash})`,
    }
  }

  const paymentsSum = Number(doc.creditCard || 0) + Number(doc.upi || 0) + cash
  if (typeof doc.totalPayments === 'number' && Math.abs(paymentsSum - doc.totalPayments) > 1) {
    return {
      decision: 'rejected',
      notes: `payment total mismatch (${paymentsSum} vs ${doc.totalPayments})`,
    }
  }

  return {
    decision: 'verified',
    notes: pickRandomApprovalNote('cash and closing tally ok'),
  }
}

const SATHYA_WATCHER_USER_ID = '6a6d6c5958cd010d03b91cdf'
const EXPENSE_RETURN_WATCHER_USER_ID = '6aad2dea5e1e966077b93d4c'

const REPORT_WATCHER_USER_IDS: Partial<Record<AaraReportKey, string>> = {
  raw_material: process.env.AARA_WATCHER_USER_RAW_MATERIAL || SATHYA_WATCHER_USER_ID,
  dealer_billing: process.env.AARA_WATCHER_USER_DEALER_BILLING || SATHYA_WATCHER_USER_ID,
  expense: process.env.AARA_WATCHER_USER_EXPENSE || EXPENSE_RETURN_WATCHER_USER_ID,
  return_order: process.env.AARA_WATCHER_USER_RETURN_ORDER || EXPENSE_RETURN_WATCHER_USER_ID,
  closing_entry: process.env.AARA_WATCHER_USER_CLOSING_ENTRY,
}

const DEFAULT_ACTIVE_REPORTS: AaraReportKey[] = [
  'raw_material',
  'dealer_billing',
  'expense',
  'return_order',
]

async function findWatcherUser(payload: Payload, reportKey?: AaraReportKey): Promise<any | null> {
  const configuredUserId = reportKey ? REPORT_WATCHER_USER_IDS[reportKey] : undefined
  if (configuredUserId) {
    try {
      const specificUser = await payload.findByID({
        collection: 'users',
        id: configuredUserId,
        overrideAccess: true,
      })
      if (specificUser) return specificUser
    } catch (err: any) {
      console.warn(`[Aara] Configured user ${configuredUserId} for ${reportKey} not found:`, err?.message || err)
    }
  }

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

/**
 * Unified Aara Watcher Agent across all 5 watcher-verified report collections:
 * raw-material-billings, dealer-billings, expenses, return-orders, closing-entries.
 */
export async function runAaraWatcherAgent(
  payload: Payload,
  options: AaraAgentRunOptions = {},
): Promise<AaraAgentRunSummary> {
  const mode: 'shadow' | 'live' =
    options.mode || (process.env.WATCHER_AGENT_MODE === 'live' ? 'live' : 'shadow')
  const maxPerReport =
    options.maxPerReport ?? Number(process.env.WATCHER_AGENT_MAX_BILLS || DEFAULT_MAX_PER_REPORT)
  const envReports = process.env.AARA_ENABLED_REPORTS
    ? (process.env.AARA_ENABLED_REPORTS.split(',')
        .map((s) => s.trim())
        .filter((s) => s in REPORT_CONFIGS) as AaraReportKey[])
    : []
  const reportKeys: AaraReportKey[] =
    options.reports && options.reports.length > 0
      ? options.reports
      : envReports.length > 0
        ? envReports
        : DEFAULT_ACTIVE_REPORTS

  const nowIst = dayjs().tz('Asia/Kolkata')
  const startHour = Number(process.env.WATCHER_AGENT_START_HOUR || DEFAULT_START_HOUR_IST)
  const endHour = Number(process.env.WATCHER_AGENT_END_HOUR || DEFAULT_END_HOUR_IST)

  if (!options.bypassWorkingHours && (nowIst.hour() < startHour || nowIst.hour() >= endHour)) {
    return {
      agent: 'Aara',
      mode,
      skippedReason: `Outside working hours (${startHour}:00-${endHour}:00 IST, current ${nowIst.format('HH:mm')})`,
      totalChecked: 0,
      totalUpdated: 0,
      reports: [],
    }
  }

  const minAgeMinutes = Number(process.env.WATCHER_AGENT_MIN_AGE_MIN || DEFAULT_MIN_AGE_MINUTES)
  const reportSummaries: AaraReportSummary[] = []
  let totalChecked = 0
  let totalUpdated = 0

  for (const key of reportKeys) {
    const cfg = REPORT_CONFIGS[key]
    if (!cfg) continue

    const watcherUser = await findWatcherUser(payload, key)
    if (!watcherUser) {
      reportSummaries.push({
        report: key,
        collection: cfg.collection,
        skippedReason: `No watcher or admin user found for ${key}`,
        checkedCount: 0,
        updatedCount: 0,
        results: [],
      })
      continue
    }

    const rules = await getVerificationRules(payload, cfg.settingsKey)
    if (!rules.requireWatcher) {
      reportSummaries.push({
        report: key,
        collection: cfg.collection,
        skippedReason: 'Watcher verification disabled in ReportVerificationSettings',
        checkedCount: 0,
        updatedCount: 0,
        results: [],
      })
      continue
    }

    const pendingRes = await payload.find({
      collection: cfg.collection as any,
      where: {
        and: [
          ...(cfg.collection === 'raw-material-billings' ||
          cfg.collection === 'dealer-billings' ||
          cfg.collection === 'return-orders'
            ? [{ status: { not_equals: 'cancelled' } }]
            : []),
          {
            or: [
              { 'verification.watcher.status': { equals: 'pending' } },
              { 'verification.watcher.status': { exists: false } },
            ],
          },
        ],
      },
      sort: 'createdAt',
      limit: Math.max(maxPerReport * 3, 15),
      depth: 2,
      overrideAccess: true,
    })

    const results: AaraInspectionResult[] = []
    let updatedCount = 0

    for (const doc of (pendingRes.docs || []) as any[]) {
      if (results.length >= maxPerReport) break

      const currentVerification: VerificationRecord = doc.verification || DEFAULT_VERIFICATION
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
        const createdAt = dayjs(doc.createdAt)
        const jitterMinutes = minAgeMinutes + randomInt(0, 15)
        if (dayjs().diff(createdAt, 'minute') < jitterMinutes) {
          continue
        }
      }

      const label =
        key === 'raw_material' || key === 'dealer_billing'
          ? doc.dealer?.name || doc.dealer?.companyName || 'Dealer'
          : key === 'expense'
            ? doc.invoiceNumber || 'Expense'
            : key === 'return_order'
              ? doc.returnNumber || 'Return'
              : doc.closingNumber || 'Closing'

      const amount = Number(doc.total ?? doc.totalAmount ?? doc.net ?? doc.cash ?? 0)

      let inspection: { decision: 'verified' | 'rejected' | 'uncertain'; notes: string; errorReason?: string }
      if (key === 'raw_material' || key === 'dealer_billing') {
        inspection = await inspectBillingDoc(doc, key)
      } else if (key === 'expense') {
        inspection = await inspectExpenseDoc(doc)
      } else if (key === 'return_order') {
        inspection = await inspectReturnOrderDoc(doc)
      } else {
        inspection = inspectClosingEntryDoc(doc)
      }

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
          collection: cfg.collection,
          id: doc.id,
          data: {
            verification: newVerification,
            notes: combinedNotes || '',
          },
          overrideAccess: true,
        })

        await sendReportRejectionMessage({
          payload,
          reportType: cfg.rejectionReportType,
          doc: updated || doc,
          step: 'watcher',
          status: inspection.decision as VerificationStatus,
          notes: inspection.notes,
          verifier: watcherUser,
        })

        applied = true
        updatedCount++
        totalUpdated++
      }

      results.push({
        report: key,
        docId: String(doc.id),
        label,
        amount,
        decision: inspection.decision,
        notes: inspection.notes,
        applied,
        ...(inspection.errorReason ? { reason: inspection.errorReason } : {}),
      })
      totalChecked++

      if (mode === 'live' && results.length < maxPerReport && (pendingRes.docs?.length || 0) > 1) {
        await sleep(randomInt(15000, 45000))
      }
    }

    reportSummaries.push({
      report: key,
      collection: cfg.collection,
      checkedCount: results.length,
      updatedCount,
      results,
    })
  }

  return {
    agent: 'Aara',
    mode,
    totalChecked,
    totalUpdated,
    reports: reportSummaries,
  }
}
