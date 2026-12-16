import { NextRequest } from 'next/server'
import { getPayload } from 'payload'
import configPromise from '@payload-config'
import { runAaraWatcherAgent, type AaraReportKey } from '@/utilities/aaraWatcherAgent'

const VALID_REPORTS = new Set<AaraReportKey>([
  'raw_material',
  'dealer_billing',
  'expense',
  'return_order',
  'closing_entry',
])

export async function POST(request: NextRequest) {
  try {
    const payload = await getPayload({ config: configPromise })
    const authResult = await payload.auth({ headers: request.headers })
    const user = authResult?.user as any

    if (!user || !['superadmin', 'admin', 'watcher'].includes(user.role || '')) {
      return Response.json(
        { message: 'Only Super Admin, Office Admin, or Watcher can trigger Aara Watcher Agent.' },
        { status: 403 },
      )
    }

    const body = await request.json().catch(() => ({}))
    const mode = body?.mode === 'live' ? 'live' : body?.mode === 'shadow' ? 'shadow' : undefined
    const maxPerReport = typeof body?.maxPerReport === 'number' ? body.maxPerReport : undefined
    const bypassWorkingHours = Boolean(body?.bypassWorkingHours)
    const bypassMinAge = Boolean(body?.bypassMinAge)
    const reports = Array.isArray(body?.reports)
      ? (body.reports.filter((r: any) => VALID_REPORTS.has(r)) as AaraReportKey[])
      : undefined

    const summary = await runAaraWatcherAgent(payload, {
      mode,
      reports,
      maxPerReport,
      bypassWorkingHours,
      bypassMinAge,
    })

    return Response.json({ success: true, ...summary })
  } catch (error: any) {
    console.error('[Aara] Manual trigger error:', error)
    return Response.json(
      { message: error?.message || 'Failed to run Aara Watcher Agent' },
      { status: 500 },
    )
  }
}
