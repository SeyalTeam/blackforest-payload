export type VerificationStep = 'accountant' | 'watcher' | 'manager'
export type VerificationStatus = 'verified' | 'rejected' | 'skipped' | 'pending'
export type VerificationSettingsKey =
  | 'rawMaterial'
  | 'closingEntry'
  | 'stockOrder'
  | 'returnOrder'
  | 'otherProducts'
  | 'expense'

export interface StepVerificationData {
  status?: string
  notes?: string
  verifiedBy?: string
  verifiedByName?: string
  verifiedByRole?: string
  verifiedAt?: string
}

export interface VerificationRecord {
  overallStatus?: string
  accountant?: StepVerificationData
  watcher?: StepVerificationData
  manager?: StepVerificationData
}

export const DEFAULT_VERIFICATION: VerificationRecord = {
  overallStatus: 'pending',
  accountant: { status: 'pending', notes: '' },
  watcher: { status: 'pending', notes: '' },
  manager: { status: 'pending', notes: '' },
}

export function validateVerificationRole(
  userRole: string,
  step: VerificationStep,
  status: VerificationStatus,
): Response | null {
  if (['superadmin', 'admin'].includes(userRole)) {
    return null
  }
  if (step === 'accountant' && userRole !== 'account') {
    return Response.json(
      { message: 'Only Accountant, Office Admin, or Super Admin can verify the Accountant step.' },
      { status: 403 },
    )
  }
  if (step === 'watcher' && userRole !== 'watcher') {
    return Response.json(
      { message: 'Only Watcher, Office Admin, or Super Admin can verify the Watcher step.' },
      { status: 403 },
    )
  }
  if (step === 'manager' && userRole !== 'manager') {
    return Response.json(
      { message: 'Only Manager, Office Admin, or Super Admin can verify the Manager step.' },
      { status: 403 },
    )
  }
  if (status === 'skipped') {
    return Response.json(
      { message: 'Only Office Admin or Super Admin can skip a verification step.' },
      { status: 403 },
    )
  }
  return null
}

export async function getVerificationRules(payload: any, settingsKey: VerificationSettingsKey) {
  let settings: any = null
  try {
    settings = await payload.findGlobal({
      slug: 'report-verification-settings',
    })
  } catch {
    // Use defaults if global is unavailable
  }

  const section = settings?.[settingsKey] || {}
  return {
    flowType: (section.flowType as 'sequential' | 'any') || 'sequential',
    requireManager: section.requireManager ?? true,
    requireAccountant: section.requireAccountant ?? true,
    requireWatcher: section.requireWatcher ?? true,
  }
}

export function validateSequentialStep(
  userRole: string,
  step: VerificationStep,
  currentVerification: VerificationRecord,
  rules: {
    flowType: 'sequential' | 'any'
    requireManager: boolean
    requireAccountant: boolean
  },
): Response | null {
  if (['superadmin', 'admin'].includes(userRole) || rules.flowType === 'any') {
    return null
  }

  const mgrStatus = currentVerification.manager?.status || 'pending'
  const accStatus = currentVerification.accountant?.status || 'pending'

  if (step === 'accountant' && rules.requireManager) {
    if (mgrStatus !== 'verified' && mgrStatus !== 'skipped') {
      return Response.json(
        { message: 'Step 1 (Manager) must be verified or skipped before Accountant verification can proceed.' },
        { status: 400 },
      )
    }
  }

  if (step === 'watcher') {
    if (rules.requireAccountant) {
      if (accStatus !== 'verified' && accStatus !== 'skipped') {
        return Response.json(
          { message: 'Step 2 (Accountant) must be verified or skipped before Watcher verification can proceed.' },
          { status: 400 },
        )
      }
    } else if (rules.requireManager && mgrStatus !== 'verified' && mgrStatus !== 'skipped') {
      return Response.json(
        { message: 'Step 1 (Manager) must be verified or skipped before Watcher verification can proceed.' },
        { status: 400 },
      )
    }
  }

  return null
}

export function buildUpdatedVerification(params: {
  user: any
  step: VerificationStep
  status: VerificationStatus
  notes: unknown
  skipReason: unknown
  currentVerification: VerificationRecord
  rules: {
    requireManager: boolean
    requireAccountant: boolean
    requireWatcher: boolean
  }
}) {
  const { user, step, status, notes, skipReason, currentVerification, rules } = params

  let finalNotes =
    typeof notes === 'string' ? notes.trim() : currentVerification[step]?.notes || ''
  if (status === 'skipped' && typeof skipReason === 'string' && skipReason.trim()) {
    finalNotes = finalNotes
      ? `${finalNotes} (Skipped: ${skipReason.trim()})`
      : `Skipped: ${skipReason.trim()}`
  }

  const updatedStepData: StepVerificationData = {
    status,
    notes: finalNotes,
    verifiedBy: user.id,
    verifiedByName: user.name || user.username || user.email || 'Admin',
    verifiedByRole: user.role || 'admin',
    verifiedAt: new Date().toISOString(),
  }

  const newVerification: VerificationRecord = {
    ...currentVerification,
    [step]: updatedStepData,
  }

  const accSt = newVerification.accountant?.status || 'pending'
  const watSt = newVerification.watcher?.status || 'pending'
  const mgrSt = newVerification.manager?.status || 'pending'

  const isAccOk = !rules.requireAccountant || accSt === 'verified' || accSt === 'skipped'
  const isWatOk = !rules.requireWatcher || watSt === 'verified' || watSt === 'skipped'
  const isMgrOk = !rules.requireManager || mgrSt === 'verified' || mgrSt === 'skipped'

  let overallStatus: 'pending' | 'partially_verified' | 'verified' | 'rejected' = 'pending'
  if (accSt === 'rejected' || watSt === 'rejected' || mgrSt === 'rejected') {
    overallStatus = 'rejected'
  } else if (isAccOk && isWatOk && isMgrOk) {
    overallStatus = 'verified'
  } else if (
    (rules.requireAccountant && (accSt === 'verified' || accSt === 'skipped')) ||
    (rules.requireWatcher && (watSt === 'verified' || watSt === 'skipped')) ||
    (rules.requireManager && (mgrSt === 'verified' || mgrSt === 'skipped'))
  ) {
    overallStatus = 'partially_verified'
  }

  newVerification.overallStatus = overallStatus

  const combinedNotes = [
    newVerification.accountant?.notes ? `[Accountant: ${newVerification.accountant.notes}]` : null,
    newVerification.watcher?.notes ? `[Watcher: ${newVerification.watcher.notes}]` : null,
    newVerification.manager?.notes ? `[Manager: ${newVerification.manager.notes}]` : null,
  ]
    .filter(Boolean)
    .join(' ')

  return { newVerification, combinedNotes }
}
