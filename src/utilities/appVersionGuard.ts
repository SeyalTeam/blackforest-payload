import type { PayloadRequest } from 'payload'
import {
  buildAbsoluteDownloadURL,
  resolveAppDownloadBaseURL,
} from '../globals/AppDownloadSettings'
import {
  compareAppVersions,
  getManagedAppName,
  resolveAppKeyFromSecret,
  resolveCanonicalAppKey,
} from './appRegistry'

const APP_VERSION_HEADER = 'x-app-version'
const APP_BUILD_HEADER = 'x-app-build'
const APP_ID_HEADER = 'x-bf-app-key'
const APP_VERSION_SETTINGS_SLUG = 'app-version-settings'
const APP_DOWNLOAD_SETTINGS_SLUG = 'app-download-settings'

export interface AppVersionCheckResult {
  allowed: boolean
  appKey: string | null
  appName: string | null
  clientVersion: string | null
  clientBuild: string | null
  latestVersion: string | null
  minVersion: string
  hasUpdate: boolean
  forceUpdate: boolean
  updateRequired: boolean
  hasApk: boolean
  downloadUrl: string | null
  releaseNotes: string | null
  message: string
}

/**
 * Returns true if `version` is >= `minVersion`.
 */
export const isVersionAllowed = (
  version: string,
  minVersion: string,
  clientBuild?: string | number | null,
): boolean => compareAppVersions(version, minVersion, clientBuild) >= 0

const getQueryParam = (req: PayloadRequest, key: string): string => {
  try {
    if (req.query && typeof req.query === 'object' && key in req.query) {
      const val = (req.query as Record<string, unknown>)[key]
      if (typeof val === 'string') return val.trim()
    }
    if (req.url) {
      const parsed = new URL(req.url, 'http://localhost')
      return parsed.searchParams.get(key)?.trim() || ''
    }
  } catch {
    // ignore URL parsing errors
  }
  return ''
}

const resolveRequestedAppKey = (req: PayloadRequest): string | null => {
  const queryApp = getQueryParam(req, 'appKey') || getQueryParam(req, 'app')
  if (queryApp) {
    const resolved = resolveCanonicalAppKey(queryApp)
    if (resolved) return resolved
  }

  const headerApp = req.headers.get(APP_ID_HEADER)?.trim()
  if (headerApp) {
    const resolved = resolveCanonicalAppKey(headerApp)
    if (resolved) return resolved
  }

  const secret =
    req.headers.get('x-app-secret')?.trim() ||
    req.headers.get('x-app-key')?.trim() ||
    req.headers.get('x-blackforest-key')?.trim()

  return resolveAppKeyFromSecret(secret)
}

/**
 * Reads the global minimum app version from AppVersionSettings.
 * Falls back to '1.0.0' on any error.
 */
const fetchGlobalMinAppVersion = async (
  req: PayloadRequest,
): Promise<{ minVersion: string; updateMessage: string }> => {
  try {
    const settings = (await req.payload.findGlobal({
      slug: APP_VERSION_SETTINGS_SLUG as Parameters<typeof req.payload.findGlobal>[0]['slug'],
      overrideAccess: true,
    })) as { minAppVersion?: string | null; updateMessage?: string | null }

    return {
      minVersion: settings?.minAppVersion?.trim() || '1.0.0',
      updateMessage:
        settings?.updateMessage?.trim() ||
        'This version of the app is no longer supported. Please update to continue.',
    }
  } catch {
    return {
      minVersion: '1.0.0',
      updateMessage: 'This version of the app is no longer supported. Please update to continue.',
    }
  }
}

interface AppRowMatch {
  appKey: string
  appName: string
  latestVersion: string
  minVersion: string
  forceUpdate: boolean
  releaseNotes: string
  hasApk: boolean
  downloadUrl: string
}

const fetchPerAppReleaseInfo = async (
  req: PayloadRequest,
  appKey: string | null,
): Promise<AppRowMatch | null> => {
  if (!appKey) return null

  const canonicalKey = resolveCanonicalAppKey(appKey)
  const baseURL = resolveAppDownloadBaseURL(req)

  try {
    const settings = (await req.payload.findGlobal({
      slug: APP_DOWNLOAD_SETTINGS_SLUG as Parameters<typeof req.payload.findGlobal>[0]['slug'],
      depth: 1,
      overrideAccess: true,
    })) as { apps?: Array<Record<string, unknown>> }

    const apps = Array.isArray(settings?.apps) ? settings.apps : []
    const matched = apps.find(
      (row) => resolveCanonicalAppKey(row.appKey || row.appName) === canonicalKey,
    )

    if (matched && matched.apkFile) {
      const latestVersion = String(matched.latestVersion || '').trim()
      const forceUpdate = Boolean(matched.forceUpdate)
      const minVersion =
        String(matched.minVersion || '').trim() || (forceUpdate ? latestVersion : '')
      return {
        appKey: canonicalKey,
        appName: String(matched.appName || '').trim() || getManagedAppName(canonicalKey),
        latestVersion,
        minVersion,
        forceUpdate,
        releaseNotes: String(matched.releaseNotes || '').trim(),
        hasApk: true,
        downloadUrl:
          String(matched.downloadURL || '').trim() ||
          buildAbsoluteDownloadURL(baseURL, canonicalKey),
      }
    }

    // Fallback: check apk-files directly in case global wasn't synced yet
    const apkRes = await req.payload.find({
      collection: 'apk-files',
      where: {
        and: [{ appKey: { equals: canonicalKey } }, { isActive: { equals: true } }],
      },
      sort: '-updatedAt',
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })

    const apkDoc = apkRes.docs[0] as unknown as Record<string, unknown> | undefined
    if (apkDoc) {
      const latestVersion = String(apkDoc.version || '').trim()
      const forceUpdate = Boolean(apkDoc.forceUpdate)
      const minVersion =
        String(apkDoc.minVersion || '').trim() || (forceUpdate ? latestVersion : '')
      return {
        appKey: canonicalKey,
        appName: getManagedAppName(canonicalKey),
        latestVersion,
        minVersion,
        forceUpdate,
        releaseNotes: String(apkDoc.releaseNotes || '').trim(),
        hasApk: true,
        downloadUrl: buildAbsoluteDownloadURL(baseURL, canonicalKey),
      }
    }
  } catch {
    // Fallback cleanly if DB read fails
  }

  return null
}

export const resolveAppVersionStatus = async (
  req: PayloadRequest,
): Promise<AppVersionCheckResult> => {
  const clientVersion =
    req.headers.get(APP_VERSION_HEADER)?.trim() || getQueryParam(req, 'version') || null
  const clientBuild =
    req.headers.get(APP_BUILD_HEADER)?.trim() || getQueryParam(req, 'build') || null
  const appKey = resolveRequestedAppKey(req)

  const [globalSettings, appRelease] = await Promise.all([
    fetchGlobalMinAppVersion(req),
    fetchPerAppReleaseInfo(req, appKey),
  ])

  const effectiveMinVersion = appRelease?.minVersion || globalSettings.minVersion
  const latestVersion = appRelease?.latestVersion || null
  const hasApk = Boolean(appRelease?.hasApk)

  const hasUpdate = Boolean(
    hasApk &&
      latestVersion &&
      clientVersion &&
      compareAppVersions(clientVersion, latestVersion, clientBuild) < 0,
  )

  const blockedByMinVersion = Boolean(
    clientVersion &&
      effectiveMinVersion &&
      !isVersionAllowed(clientVersion, effectiveMinVersion, clientBuild),
  )

  const forceUpdate = Boolean(blockedByMinVersion || (hasUpdate && appRelease?.forceUpdate))
  const allowed = !blockedByMinVersion

  return {
    allowed,
    appKey,
    appName: appRelease?.appName || (appKey ? getManagedAppName(appKey) : null),
    clientVersion,
    clientBuild,
    latestVersion,
    minVersion: effectiveMinVersion,
    hasUpdate,
    forceUpdate,
    updateRequired: !allowed,
    hasApk,
    downloadUrl: appRelease?.downloadUrl || null,
    releaseNotes: appRelease?.releaseNotes || null,
    message: allowed
      ? hasUpdate
        ? `Update ${latestVersion} is available for ${appRelease?.appName || 'this app'}.`
        : 'App is up to date.'
      : globalSettings.updateMessage,
  }
}

/**
 * Checks the X-App-Version header against the configured minimum.
 *
 * - If the header is MISSING → allowed (browser/Postman/web calls pass through)
 * - If the header is PRESENT and too low → returns 426 Upgrade Required
 * - If the header is PRESENT and OK → returns null (proceed normally)
 */
export const enforceMinAppVersion = async (req: PayloadRequest): Promise<Response | null> => {
  const clientVersion = req.headers.get(APP_VERSION_HEADER)?.trim()

  // No header = not a Flutter app request, allow it through
  if (!clientVersion) return null

  const status = await resolveAppVersionStatus(req)
  if (status.allowed) return null

  return Response.json(
    {
      error: 'app_version_outdated',
      ...status,
    },
    { status: 426 },
  )
}
