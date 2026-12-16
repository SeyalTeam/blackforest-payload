import { NextRequest } from 'next/server'
import { getPayload } from 'payload'
import configPromise from '@payload-config'
import {
  DEFAULT_VERIFICATION,
  buildUpdatedVerification,
  getVerificationRules,
  validateSequentialStep,
  validateVerificationRole,
  type VerificationStatus,
  type VerificationStep,
} from '@/utilities/reportVerification'
import { sendReportRejectionMessage } from '@/utilities/rejectionMessaging'

export async function POST(request: NextRequest) {
  try {
    const payload = await getPayload({ config: configPromise })
    const authResult = await payload.auth({ headers: request.headers })
    const user = authResult?.user as any

    if (!user) {
      return Response.json({ message: 'Authentication required' }, { status: 401 })
    }

    const body = await request.json()
    const { stockOrderId, orderId, billId, id, itemId, itemIndex, step, status, notes, skipReason } = body || {}
    const targetId = stockOrderId || orderId || billId || id

    if (!targetId) {
      return Response.json({ message: 'Missing stock order ID (stockOrderId)' }, { status: 400 })
    }

    if (!step || !['accountant', 'watcher', 'manager'].includes(step)) {
      return Response.json(
        { message: 'Invalid verification step. Must be accountant, watcher, or manager.' },
        { status: 400 },
      )
    }

    if (!status || !['verified', 'rejected', 'skipped', 'pending'].includes(status)) {
      return Response.json({ message: 'Invalid verification status' }, { status: 400 })
    }

    const userRole = user.role || ''
    const roleError = validateVerificationRole(userRole, step as VerificationStep, status as VerificationStatus)
    if (roleError) return roleError

    const existingOrder = await payload.findByID({
      collection: 'stock-orders',
      id: targetId,
      depth: 0,
      overrideAccess: true,
    })

    if (!existingOrder) {
      return Response.json({ message: 'Stock order not found' }, { status: 404 })
    }

    const orderItems: any[] = Array.isArray((existingOrder as any).items) ? (existingOrder as any).items : []
    const hasItemIndex = typeof itemIndex === 'number' && itemIndex >= 0 && itemIndex < orderItems.length
    const hasItemId = typeof itemId === 'string' ? itemId.trim().length > 0 : Boolean(itemId)
    const isItemLevel = hasItemId || hasItemIndex

    let targetItemIndex = -1
    if (hasItemId) {
      targetItemIndex = orderItems.findIndex((it: any) => String(it?.id || it?._id || '') === String(itemId))
    }
    if (targetItemIndex === -1 && hasItemIndex) {
      targetItemIndex = itemIndex
    }

    if (isItemLevel && targetItemIndex === -1) {
      return Response.json({ message: 'Stock order item not found' }, { status: 404 })
    }

    const currentVerification = isItemLevel
      ? orderItems[targetItemIndex]?.verification || DEFAULT_VERIFICATION
      : (existingOrder as any).verification || DEFAULT_VERIFICATION

    const rules = await getVerificationRules(payload, 'stockOrder')

    const seqError = validateSequentialStep(userRole, step as VerificationStep, currentVerification, rules)
    if (seqError) return seqError

    const { newVerification, combinedNotes } = buildUpdatedVerification({
      user,
      step: step as VerificationStep,
      status: status as VerificationStatus,
      notes,
      skipReason,
      currentVerification,
      rules,
    })

    if (isItemLevel) {
      const updatedItems = orderItems.map((it: any, idx: number) =>
        idx === targetItemIndex ? { ...it, verification: newVerification } : it,
      )

      const itemStatuses = updatedItems.map((it: any) => it?.verification?.overallStatus || 'pending')
      let parentOverallStatus: 'pending' | 'partially_verified' | 'verified' | 'rejected' = 'pending'
      if (itemStatuses.some((s) => s === 'rejected')) {
        parentOverallStatus = 'rejected'
      } else if (itemStatuses.length > 0 && itemStatuses.every((s) => s === 'verified')) {
        parentOverallStatus = 'verified'
      } else if (itemStatuses.some((s) => s === 'verified' || s === 'partially_verified')) {
        parentOverallStatus = 'partially_verified'
      }

      const existingOrderVer = (existingOrder as any).verification || DEFAULT_VERIFICATION
      const updated = await (payload as any).update({
        collection: 'stock-orders',
        id: targetId,
        data: {
          items: updatedItems,
          verification: {
            ...existingOrderVer,
            overallStatus: parentOverallStatus,
          },
        },
        overrideAccess: true,
      })

      const savedItem = Array.isArray((updated as any)?.items) ? (updated as any).items[targetItemIndex] : null
      const rejectedItem = savedItem || orderItems[targetItemIndex]
      await sendReportRejectionMessage({
        payload,
        reportType: 'stock_order',
        doc: updated || existingOrder,
        step: step as VerificationStep,
        status: status as VerificationStatus,
        notes,
        verifier: user,
        itemContext: rejectedItem
          ? {
              itemName: rejectedItem.name || null,
              itemAmount:
                typeof rejectedItem.receivedAmount === 'number' && rejectedItem.receivedAmount > 0
                  ? rejectedItem.receivedAmount
                  : typeof rejectedItem.confirmedAmount === 'number' && rejectedItem.confirmedAmount > 0
                    ? rejectedItem.confirmedAmount
                    : typeof rejectedItem.requiredAmount === 'number'
                      ? rejectedItem.requiredAmount
                      : null,
              itemQuantity:
                typeof rejectedItem.receivedQty === 'number' && rejectedItem.receivedQty > 0
                  ? rejectedItem.receivedQty
                  : typeof rejectedItem.confirmedQty === 'number' && rejectedItem.confirmedQty > 0
                    ? rejectedItem.confirmedQty
                    : typeof rejectedItem.requiredQty === 'number'
                      ? rejectedItem.requiredQty
                      : null,
            }
          : null,
      })

      return Response.json({
        success: true,
        id: (updated as any)?.id || targetId,
        itemId: rejectedItem?.id || itemId || null,
        itemIndex: targetItemIndex,
        verification: savedItem?.verification || newVerification,
        notes: combinedNotes,
      })
    }

    const updated = await (payload as any).update({
      collection: 'stock-orders',
      id: targetId,
      data: {
        verification: newVerification,
        notes: combinedNotes || '',
      },
      overrideAccess: true,
    })

    await sendReportRejectionMessage({
      payload,
      reportType: 'stock_order',
      doc: updated || existingOrder,
      step: step as VerificationStep,
      status: status as VerificationStatus,
      notes,
      verifier: user,
    })

    return Response.json({
      success: true,
      id: (updated as any)?.id || targetId,
      verification: (updated as any)?.verification || newVerification,
      notes: combinedNotes,
    })
  } catch (error: any) {
    console.error('[update-stock-order-verification] Error:', error)
    return Response.json(
      { message: error?.message || 'Failed to update stock order verification' },
      { status: 500 },
    )
  }
}
