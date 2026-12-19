import type { PayloadHandler, PayloadRequest } from 'payload'
import { resolveAppVersionStatus } from '../utilities/appVersionGuard'

/**
 * GET /api/check-app-version?appKey=tracker
 *
 * The Flutter apps call this endpoint on startup, in heartbeats, and from
 * the in-app Settings -> App Update menu to check for new APK releases.
 *
 * - Version <  minVersion     → 426 { error: 'app_version_outdated', allowed: false, downloadUrl, latestVersion, ... }
 * - Version >= minVersion     → 200 { allowed: true, hasUpdate, latestVersion, downloadUrl, ... }
 */
export const checkAppVersionHandler: PayloadHandler = async (
  req: PayloadRequest,
): Promise<Response> => {
  const status = await resolveAppVersionStatus(req)

  if (!status.allowed) {
    return Response.json(
      {
        error: 'app_version_outdated',
        ...status,
      },
      { status: 426 },
    )
  }

  return Response.json(status)
}
