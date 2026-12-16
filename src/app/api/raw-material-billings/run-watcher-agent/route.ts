import { NextRequest } from 'next/server'
import { getPayload } from 'payload'
import configPromise from '@payload-config'
import { runRawMaterialWatcherAgent } from '@/utilities/rawMaterialWatcherAgent'

export async function POST(request: NextRequest) {
  try {
    const payload = await getPayload({ config: configPromise })
    const authResult = await payload.auth({ headers: request.headers })
    const user = authResult?.user as any

    if (!user || !['superadmin', 'admin', 'watcher'].includes(user.role || '')) {
      return Response.json(
        { message: 'Only Super Admin, Office Admin, or Watcher can trigger the Watcher Agent.' },
        { status: 403 },
      )
    }

    const body = await request.json().catch(() => ({}))
    const mode = body?.mode === 'live' ? 'live' : body?.mode === 'shadow' ? 'shadow' : undefined
    const maxBills = typeof body?.maxBills === 'number' ? body.maxBills : undefined
    const bypassWorkingHours = Boolean(body?.bypassWorkingHours)
    const bypassMinAge = Boolean(body?.bypassMinAge)
    const billId = typeof body?.billId === 'string' ? body.billId : undefined

    const summary = await runRawMaterialWatcherAgent(payload, {
      mode,
      maxBills,
      bypassWorkingHours,
      bypassMinAge,
      billId,
    })

    return Response.json({ success: true, ...summary })
  } catch (error: any) {
    console.error('[watcher-agent] Manual trigger error:', error)
    return Response.json(
      { message: error?.message || 'Failed to run Watcher Agent' },
      { status: 500 },
    )
  }
}
