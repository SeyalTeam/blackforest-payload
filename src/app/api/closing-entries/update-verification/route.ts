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
    const { entryId, billId, id, step, status, notes, skipReason } = body || {}
    const closingId = entryId || billId || id

    if (!closingId) {
      return Response.json({ message: 'Missing closing entry ID (entryId)' }, { status: 400 })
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

    const existingEntry = await payload.findByID({
      collection: 'closing-entries',
      id: closingId,
      overrideAccess: true,
    })

    if (!existingEntry) {
      return Response.json({ message: 'Closing entry not found' }, { status: 404 })
    }

    const currentVerification = (existingEntry as any).verification || DEFAULT_VERIFICATION
    const rules = await getVerificationRules(payload, 'closingEntry')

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
      collection: 'closing-entries',
      id: closingId,
      data: {
        verification: newVerification,
        notes: combinedNotes || '',
      },
      overrideAccess: true,
    })

    await sendReportRejectionMessage({
      payload,
      reportType: 'closing_entry',
      doc: updated || existingEntry,
      step: step as VerificationStep,
      status: status as VerificationStatus,
      notes,
      verifier: user,
    })

    return Response.json({
      success: true,
      id: (updated as any)?.id || closingId,
      verification: (updated as any)?.verification || newVerification,
      notes: (updated as any)?.notes || combinedNotes,
    })
  } catch (error: any) {
    console.error('Error updating closing entry verification:', error)
    return Response.json({ message: error.message || 'Error updating verification' }, { status: 500 })
  }
}
