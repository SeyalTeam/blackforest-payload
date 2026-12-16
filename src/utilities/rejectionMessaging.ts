import { normalizeRelationshipID } from './messaging'
import type { VerificationStatus, VerificationStep } from './reportVerification'

export type RejectionReportType =
  | 'raw_material'
  | 'dealer_billing'
  | 'expense'
  | 'closing_entry'
  | 'return_order'
  | 'stock_order'

const REPORT_LABELS: Record<RejectionReportType, string> = {
  raw_material: 'Raw Material Bill',
  dealer_billing: 'Other Products / Dealer Bill',
  expense: 'Expense Entry',
  closing_entry: 'Closing Entry',
  return_order: 'Return Order',
  stock_order: 'Stock Order',
}

const STEP_LABELS: Record<VerificationStep, string> = {
  manager: 'Manager',
  watcher: 'Watcher',
  accountant: 'Accountant',
}

export function resolveAssistantNameForUserRole(role?: string | null): 'Maya' | 'Sarah' {
  const normalized = (role || '').trim().toLowerCase().replace(/[\s_]+/g, '')
  if (normalized === 'chef' || normalized === 'kitchen') {
    return 'Maya'
  }
  return 'Sarah'
}

function toNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function formatAmount(amount: number | null): string {
  if (amount === null) return ''
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

async function resolveDisplayName(
  payload: any,
  collection: string,
  ref: unknown,
  fieldCandidates: string[],
): Promise<string | null> {
  if (!ref) return null
  if (typeof ref === 'object' && ref !== null) {
    for (const key of fieldCandidates) {
      const val = (ref as Record<string, unknown>)[key]
      if (typeof val === 'string' && val.trim().length > 0) {
        return val.trim()
      }
    }
  }

  const id = normalizeRelationshipID(ref)
  if (!id) return null

  try {
    const doc = await payload.findByID({
      collection,
      id,
      depth: 0,
      overrideAccess: true,
    })
    if (doc) {
      for (const key of fieldCandidates) {
        const val = doc[key]
        if (typeof val === 'string' && val.trim().length > 0) {
          return val.trim()
        }
      }
    }
  } catch {
    // Ignore lookup failure
  }
  return null
}

async function resolveCreatorUser(payload: any, doc: any): Promise<any | null> {
  const candidateUserIds: string[] = []

  const directCreatedBy = normalizeRelationshipID(doc?.createdBy)
  if (directCreatedBy) {
    candidateUserIds.push(directCreatedBy)
  }

  for (const uid of candidateUserIds) {
    try {
      const found = await payload.findByID({
        collection: 'users',
        id: uid,
        depth: 0,
        overrideAccess: true,
      })
      if (found) return found
    } catch {
      // Try next fallback
    }
  }

  const cashierId = typeof doc?.cashierId === 'string' ? doc.cashierId.trim() : ''
  if (cashierId) {
    try {
      const byEmployee = await payload.find({
        collection: 'users',
        where: { employee: { equals: cashierId } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      if (byEmployee?.docs?.length > 0) return byEmployee.docs[0]

      const byUserId = await payload.findByID({
        collection: 'users',
        id: cashierId,
        depth: 0,
        overrideAccess: true,
      })
      if (byUserId) return byUserId
    } catch {
      // Try next fallback
    }
  }

  if (Array.isArray(doc?.details)) {
    for (const item of doc.details) {
      const empId = normalizeRelationshipID(item?.employee)
      if (!empId) continue
      try {
        const res = await payload.find({
          collection: 'users',
          where: { employee: { equals: empId } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
        if (res?.docs?.length > 0) return res.docs[0]
      } catch {
        // Continue
      }
    }
  }

  const branchId = normalizeRelationshipID(doc?.branch)
  if (branchId) {
    try {
      const branchUsers = await payload.find({
        collection: 'users',
        where: {
          and: [{ role: { equals: 'branch' } }, { branch: { equals: branchId } }],
        },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      if (branchUsers?.docs?.length > 0) return branchUsers.docs[0]
    } catch {
      // Try next fallback
    }
  }

  const companyId = normalizeRelationshipID(doc?.company)
  if (companyId) {
    try {
      const storeKeepers = await payload.find({
        collection: 'users',
        where: {
          or: [
            { storekeeper_companies: { equals: companyId } },
            { company: { equals: companyId } },
          ],
        },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      if (storeKeepers?.docs?.length > 0) return storeKeepers.docs[0]
    } catch {
      // Ignore
    }
  }

  return null
}

async function ensureOpenThreadForUser(payload: any, staffUserId: string): Promise<any | null> {
  const existing = await payload.find({
    collection: 'message-threads',
    where: { staffUser: { equals: staffUserId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })

  if (existing?.docs?.length > 0) {
    const thread = existing.docs[0]
    if (thread.status !== 'open') {
      return await payload.update({
        collection: 'message-threads',
        id: thread.id,
        data: { status: 'open' },
        overrideAccess: true,
      })
    }
    return thread
  }

  return await payload.create({
    collection: 'message-threads',
    data: {
      staffUser: staffUserId,
      status: 'open',
    },
    overrideAccess: true,
  })
}

export async function sendReportRejectionMessage(params: {
  payload: any
  reportType: RejectionReportType
  doc: any
  step: VerificationStep
  status: VerificationStatus
  notes?: unknown
  verifier: any
  itemContext?: {
    itemName?: string | null
    itemAmount?: number | null
    itemQuantity?: number | null
  } | null
}): Promise<void> {
  const { payload, reportType, doc, step, status, notes, verifier, itemContext } = params
  if (status !== 'rejected' || !doc || !verifier?.id) return

  try {
    const creatorUser = await resolveCreatorUser(payload, doc)
    if (!creatorUser?.id) return

    const thread = await ensureOpenThreadForUser(payload, String(creatorUser.id))
    if (!thread?.id) return

    const assistantName = resolveAssistantNameForUserRole(creatorUser.role)
    const reportLabel = REPORT_LABELS[reportType]
    const rejectedByRole = STEP_LABELS[step]
    const rejectionNotes =
      typeof notes === 'string' && notes.trim().length > 0
        ? notes.trim()
        : 'Rejected without additional remarks.'
    const rejectedAt = new Date().toISOString()

    let billNumber = String(doc.id || doc._id || '')
    let totalAmount: number | null = null
    let billDate: string | null =
      typeof doc.date === 'string'
        ? doc.date
        : typeof doc.createdAt === 'string'
          ? doc.createdAt
          : null
    let branchOrCompanyName: string | null = null
    let dealerName: string | null = null

    if (reportType === 'raw_material') {
      const billNums = Array.isArray(doc.bills)
        ? doc.bills.map((b: any) => b?.invoiceNumber).filter((v: any) => typeof v === 'string' && v.trim())
        : []
      if (billNums.length > 0) billNumber = billNums.join(', ')
      totalAmount = toNumberOrNull(doc.total)
      branchOrCompanyName = await resolveDisplayName(payload, 'companies', doc.company, ['name'])
      dealerName = await resolveDisplayName(payload, 'raw-material-dealers', doc.dealer, [
        'companyName',
        'name',
      ])
    } else if (reportType === 'dealer_billing') {
      const billNums = Array.isArray(doc.bills)
        ? doc.bills.map((b: any) => b?.invoiceNumber).filter((v: any) => typeof v === 'string' && v.trim())
        : []
      if (billNums.length > 0) billNumber = billNums.join(', ')
      totalAmount = toNumberOrNull(doc.total)
      branchOrCompanyName = await resolveDisplayName(payload, 'branches', doc.branch, ['name'])
      dealerName = await resolveDisplayName(payload, 'dealers', doc.dealer, ['companyName', 'name'])
    } else if (reportType === 'expense') {
      if (typeof doc.invoiceNumber === 'string' && doc.invoiceNumber.trim()) {
        billNumber = doc.invoiceNumber.trim()
      }
      totalAmount = toNumberOrNull(doc.total)
      branchOrCompanyName = await resolveDisplayName(payload, 'branches', doc.branch, ['name'])
    } else if (reportType === 'closing_entry') {
      if (typeof doc.closingNumber === 'string' && doc.closingNumber.trim()) {
        billNumber = doc.closingNumber.trim()
      }
      totalAmount =
        toNumberOrNull(doc.totalSales) ?? toNumberOrNull(doc.net) ?? toNumberOrNull(doc.total)
      branchOrCompanyName = await resolveDisplayName(payload, 'branches', doc.branch, ['name'])
    } else if (reportType === 'return_order') {
      if (typeof doc.returnNumber === 'string' && doc.returnNumber.trim()) {
        billNumber = doc.returnNumber.trim()
      } else if (typeof doc.orderNumber === 'string' && doc.orderNumber.trim()) {
        billNumber = doc.orderNumber.trim()
      }
      totalAmount =
        toNumberOrNull(itemContext?.itemAmount) ??
        toNumberOrNull(doc.totalAmount) ??
        toNumberOrNull(doc.total)
      branchOrCompanyName = await resolveDisplayName(payload, 'branches', doc.branch, ['name'])
    } else if (reportType === 'stock_order') {
      if (typeof doc.invoiceNumber === 'string' && doc.invoiceNumber.trim()) {
        billNumber = doc.invoiceNumber.trim()
      }
      totalAmount =
        toNumberOrNull(itemContext?.itemAmount) ??
        toNumberOrNull(doc.totalAmount) ??
        toNumberOrNull(doc.total)
      branchOrCompanyName = await resolveDisplayName(payload, 'branches', doc.branch, ['name'])
    }

    const amountDisplay = formatAmount(totalAmount)
    const itemSummary =
      itemContext?.itemName && itemContext.itemName.trim().length > 0
        ? itemContext.itemQuantity != null
          ? `${itemContext.itemName.trim()} (Qty: ${itemContext.itemQuantity})`
          : itemContext.itemName.trim()
        : null

    const summaryHeader = [
      `${reportLabel}${billNumber ? ` #${billNumber}` : ''}`,
      amountDisplay ? `(${amountDisplay})` : '',
    ]
      .filter(Boolean)
      .join(' ')

    const fallbackLines = [
      `⚠️ ${assistantName}: ${summaryHeader} was rejected by ${rejectedByRole}.`,
      branchOrCompanyName ? `Location: ${branchOrCompanyName}` : null,
      dealerName ? `Dealer: ${dealerName}` : null,
      itemSummary ? `Item: ${itemSummary}` : null,
      `Note: ${rejectionNotes}`,
    ].filter(Boolean)

    const metadata = {
      assistantName,
      reportType,
      reportLabel,
      recordId: String(doc.id || doc._id || ''),
      billNumber,
      branchOrCompanyName,
      dealerName,
      totalAmount,
      amountDisplay,
      billDate,
      rejectedByRole,
      rejectedAt,
      rejectionNotes,
      itemSummary,
    }

    await payload.create({
      collection: 'messages',
      data: {
        thread: String(thread.id),
        recipientAudience: 'staff',
        messageType: 'report_rejection',
        text: fallbackLines.join('\n'),
        metadata,
      },
      req: {
        payload,
        user: verifier,
      } as any,
      overrideAccess: true,
    })
  } catch (err) {
    console.error('[RejectionMessaging] Failed to send rejection chat message:', err)
  }
}
