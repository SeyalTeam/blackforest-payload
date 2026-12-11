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
    const { expenseId, billId, id, step, status, notes, skipReason } = body || {}
    const targetId = expenseId || billId || id

    if (!targetId) {
      return Response.json({ message: 'Missing expense ID (expenseId)' }, { status: 400 })
    }

    if (!step || !['accountant', 'watcher', 'manager'].includes(step)) {
      return Response.json({ message: 'Invalid verification step. Must be accountant, watcher, or manager.' }, { status: 400 })
    }

    if (!status || !['verified', 'rejected', 'skipped', 'pending'].includes(status)) {
      return Response.json({ message: 'Invalid verification status' }, { status: 400 })
    }

    const userRole = user.role || ''
    const roleError = validateVerificationRole(userRole, step as VerificationStep, status as VerificationStatus)
    if (roleError) return roleError

    const existingExpense = await payload.findByID({
      collection: 'expenses',
      id: targetId,
      overrideAccess: true,
    })

    if (!existingExpense) {
      return Response.json({ message: 'Expense not found' }, { status: 404 })
    }

    const currentVerification = (existingExpense as any).verification || DEFAULT_VERIFICATION
    const rules = await getVerificationRules(payload, 'expense')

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

    const updated = await (payload as any).update({
      collection: 'expenses',
      id: targetId,
      data: {
        verification: newVerification,
        notes: combinedNotes || '',
      },
      overrideAccess: true,
    })

    await sendReportRejectionMessage({
      payload,
      reportType: 'expense',
      doc: updated || existingExpense,
      step: step as VerificationStep,
      status: status as VerificationStatus,
      notes,
      verifier: user,
    })

    return Response.json({
      success: true,
      id: (updated as any)?.id || targetId,
      verification: (updated as any)?.verification || newVerification,
      notes: (updated as any)?.notes || combinedNotes,
    })
  } catch (error: any) {
    console.error('Error updating expense verification:', error)
    return Response.json({ message: error.message || 'Error updating verification' }, { status: 500 })
  }
}
