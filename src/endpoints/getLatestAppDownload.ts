import type { PayloadHandler, PayloadRequest } from 'payload'
import type { Config } from '../payload-types'
import { resolveCanonicalAppKey } from '../utilities/appRegistry'

type ApkDocument = {
  id?: string
  url?: string | null
  version?: string | null
}

type AppDownloadSettingsRow = {
  appName?: string | null
  appKey?: string | null
  apkFile?: string | ApkDocument | null
}

const APP_DOWNLOAD_SETTINGS_SLUG = 'app-download-settings' as keyof Config['globals']
const APP_DOWNLOAD_PARAM = 'appKey'
const APP_DOWNLOAD_FALLBACK_ROUTE = 'latest'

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

const redirectToApkUrl = (req: PayloadRequest, fileURL: string): Response => {
  const redirectURL =
    fileURL.startsWith('http://') || fileURL.startsWith('https://')
      ? fileURL
      : new URL(fileURL, req.url).toString()

  return Response.redirect(redirectURL, 302)
}

export const getLatestAppDownloadHandler: PayloadHandler = async (
  req: PayloadRequest,
): Promise<Response> => {
  try {
    const rawParamKey = (req.routeParams as Record<string, unknown> | undefined)?.[
      APP_DOWNLOAD_PARAM
    ]
    const requestedKey = resolveCanonicalAppKey(rawParamKey)
    const requestedVersion = getQueryParam(req, 'version')

    // 1. If a specific version was requested (e.g. /api/app-download/tracker.apk?version=v7)
    if (requestedKey && requestedVersion) {
      const versionMatches = await req.payload.find({
        collection: 'apk-files',
        where: {
          and: [
            { appKey: { equals: requestedKey } },
            { version: { equals: requestedVersion } },
          ],
        },
        sort: '-updatedAt',
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })

      const matchedDoc = versionMatches.docs[0] as ApkDocument | undefined
      const versionFileURL = typeof matchedDoc?.url === 'string' ? matchedDoc.url.trim() : ''
      if (!versionFileURL) {
        return Response.json(
          { error: `No APK found for ${requestedKey} version ${requestedVersion}.` },
          { status: 404 },
        )
      }
      return redirectToApkUrl(req, versionFileURL)
    }

    // 2. Check AppDownloadSettings (synced with active APKFiles builds)
    const settings = (await req.payload.findGlobal({
      slug: APP_DOWNLOAD_SETTINGS_SLUG,
      depth: 1,
      overrideAccess: true,
    })) as { apps?: AppDownloadSettingsRow[] }

    const apps = Array.isArray(settings?.apps) ? settings.apps : []
    const selectedRow = requestedKey
      ? apps.find(
          (app) => resolveCanonicalAppKey(app?.appKey || app?.appName) === requestedKey,
        )
      : apps.find((app) => Boolean(app?.apkFile))

    const apkFile =
      selectedRow?.apkFile && typeof selectedRow.apkFile === 'object'
        ? (selectedRow.apkFile as ApkDocument)
        : null
    let fileURL = typeof apkFile?.url === 'string' ? apkFile.url.trim() : ''

    // 3. Fallback: look directly in apk-files for active build (or newest build) of requestedKey
    if (!fileURL && requestedKey) {
      const activeRes = await req.payload.find({
        collection: 'apk-files',
        where: {
          and: [{ appKey: { equals: requestedKey } }, { isActive: { equals: true } }],
        },
        sort: '-updatedAt',
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })

      let fallbackDoc = activeRes.docs[0] as ApkDocument | undefined
      if (!fallbackDoc) {
        const latestRes = await req.payload.find({
          collection: 'apk-files',
          where: { appKey: { equals: requestedKey } },
          sort: '-updatedAt',
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
        fallbackDoc = latestRes.docs[0] as ApkDocument | undefined
      }

      if (typeof fallbackDoc?.url === 'string') {
        fileURL = fallbackDoc.url.trim()
      }
    }

    if (!fileURL) {
      const errorMessage = requestedKey
        ? `APK is not uploaded for app key: ${requestedKey}`
        : `No APK found. Use /api/app-download/${APP_DOWNLOAD_FALLBACK_ROUTE}.apk only after at least one app is uploaded.`
      return Response.json({ error: errorMessage }, { status: 404 })
    }

    return redirectToApkUrl(req, fileURL)
  } catch (error) {
    req.payload.logger.error({
      err: error,
      msg: 'Failed to resolve latest APK download link.',
    })

    return Response.json({ error: 'Failed to fetch APK download URL.' }, { status: 500 })
  }
}
