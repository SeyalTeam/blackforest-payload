import type {
  GlobalAfterReadHook,
  GlobalBeforeValidateHook,
  GlobalConfig,
  PayloadRequest,
} from 'payload'
import {
  getManagedAppName,
  normalizeSlug,
  resolveCanonicalAppKey,
} from '../utilities/appRegistry'

export const APP_DOWNLOAD_BASE_PATH = '/api/app-download'
const DEFAULT_APP_DOWNLOAD_DOMAIN = 'http://localhost:3000'

const canUpdateAppDownloadSettings = (role?: string): boolean =>
  ['superadmin', 'admin'].includes(role || '')

const normalizeText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const getFirstCommaSeparatedValue = (value: string | null): string =>
  (value || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)[0] || ''

const toOrigin = (value: string): string => {
  const input = normalizeText(value)
  if (!input) return ''

  try {
    return new URL(input).origin
  } catch (_error) {
    try {
      return new URL(`https://${input}`).origin
    } catch (_nestedError) {
      return ''
    }
  }
}

export const resolveAppDownloadBaseURL = (req?: PayloadRequest): string => {
  if (!req) return DEFAULT_APP_DOWNLOAD_DOMAIN

  const serverURL = toOrigin(normalizeText(req.payload?.config?.serverURL))
  if (serverURL) return serverURL

  const forwardedProto = getFirstCommaSeparatedValue(
    req.headers.get('x-forwarded-proto'),
  ).toLowerCase()
  const forwardedHost = getFirstCommaSeparatedValue(req.headers.get('x-forwarded-host'))
  const host = forwardedHost || getFirstCommaSeparatedValue(req.headers.get('host'))

  if (host) {
    const protocol =
      forwardedProto ||
      (host.includes('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https')
    const fromHeaders = toOrigin(`${protocol}://${host}`)
    if (fromHeaders) return fromHeaders
  }

  const fromRequestURL = toOrigin(normalizeText(req.url))
  return fromRequestURL || DEFAULT_APP_DOWNLOAD_DOMAIN
}

export const buildAbsoluteDownloadURL = (baseURL: string, appKey: string): string => {
  const normalizedBaseURL = toOrigin(baseURL)
  const downloadPath = `${APP_DOWNLOAD_BASE_PATH}/${appKey}.apk`

  if (!normalizedBaseURL) return downloadPath

  return new URL(downloadPath, `${normalizedBaseURL}/`).toString()
}

const normalizeAppsBeforeSave: GlobalBeforeValidateHook = async ({ data, originalDoc, req }) => {
  const rawApps = Array.isArray((data as { apps?: unknown[] } | null)?.apps)
    ? (((data as { apps?: unknown[] }).apps || []) as unknown[])
    : []

  const originalApps = Array.isArray((originalDoc as { apps?: unknown[] } | null)?.apps)
    ? (((originalDoc as { apps?: unknown[] }).apps || []) as unknown[])
    : []

  const originalKeyByRowID = new Map<string, string>()

  for (const row of originalApps) {
    const rowID = normalizeText((row as { id?: unknown } | null)?.id)
    const appKey = resolveCanonicalAppKey((row as { appKey?: unknown } | null)?.appKey)
    if (rowID && appKey) {
      originalKeyByRowID.set(rowID, appKey)
    }
  }

  const baseURL = resolveAppDownloadBaseURL(req)
  const byKey = new Map<string, Record<string, unknown>>()

  rawApps.forEach((rawRow, index) => {
    const row = (rawRow || {}) as Record<string, unknown>
    const rawAppName = normalizeText(row.appName)
    const rowID = normalizeText(row.id)
    const preservedKey = rowID ? originalKeyByRowID.get(rowID) || '' : ''
    const resolvedKey =
      resolveCanonicalAppKey(row.appKey) ||
      preservedKey ||
      resolveCanonicalAppKey(rawAppName) ||
      normalizeSlug(rawAppName) ||
      `app-${index + 1}`

    const appName = rawAppName || getManagedAppName(resolvedKey)

    byKey.set(resolvedKey, {
      ...row,
      appName,
      appKey: resolvedKey,
      latestVersion: normalizeText(row.latestVersion),
      minVersion: normalizeText(row.minVersion),
      forceUpdate: Boolean(row.forceUpdate),
      releaseNotes: normalizeText(row.releaseNotes),
      downloadURL: buildAbsoluteDownloadURL(baseURL, resolvedKey),
    })
  })

  return {
    ...(data || {}),
    apps: Array.from(byKey.values()),
  }
}

const hydrateAbsoluteDownloadURLsAfterRead: GlobalAfterReadHook = async ({ doc, req }) => {
  const rawApps = Array.isArray((doc as { apps?: unknown[] } | null)?.apps)
    ? (((doc as { apps?: unknown[] }).apps || []) as unknown[])
    : []

  if (!rawApps.length) return doc

  const baseURL = resolveAppDownloadBaseURL(req)
  const appsWithAbsoluteURL = rawApps.map((rawRow, index) => {
    const row = (rawRow || {}) as Record<string, unknown>
    const appKey =
      resolveCanonicalAppKey(row.appKey) ||
      resolveCanonicalAppKey(row.appName) ||
      `app-${index + 1}`

    return {
      ...row,
      appKey,
      appName: normalizeText(row.appName) || getManagedAppName(appKey),
      downloadURL: buildAbsoluteDownloadURL(baseURL, appKey),
    }
  })

  return {
    ...(doc as Record<string, unknown>),
    apps: appsWithAbsoluteURL,
  }
}

export const AppDownloadSettings: GlobalConfig = {
  slug: 'app-download-settings',
  label: 'App Downloads',
  admin: {
    hidden: true,
    group: 'Settings',
    components: {
      views: {
        edit: {
          root: {
            Component: '/components/WidgetSettings/index.tsx#default',
          },
        },
      },
    },
  },
  access: {
    read: () => true,
    update: ({ req }) => canUpdateAppDownloadSettings(req.user?.role),
  },
  hooks: {
    beforeValidate: [normalizeAppsBeforeSave],
    afterRead: [hydrateAbsoluteDownloadURLsAfterRead],
  },
  fields: [
    {
      name: 'apps',
      label: 'Apps',
      type: 'array',
      labels: {
        singular: 'App',
        plural: 'Apps',
      },
      admin: {
        description:
          'Add or update each app with name, version, and APK upload. Every app keeps a stable download URL.',
        initCollapsed: true,
      },
      fields: [
        {
          name: 'appName',
          label: 'App Name',
          type: 'text',
          required: true,
        },
        {
          name: 'apkFile',
          label: 'Upload APK',
          type: 'upload',
          relationTo: 'apk-files',
          required: false,
        },
        {
          name: 'latestVersion',
          label: 'Latest Version',
          type: 'text',
          required: false,
          admin: {
            description: 'e.g. v7, v8, or 2.0.1',
          },
        },
        {
          name: 'minVersion',
          label: 'Minimum Supported Version',
          type: 'text',
          required: false,
          admin: {
            description: 'Optional minimum version below which users are forced to update.',
          },
        },
        {
          name: 'forceUpdate',
          label: 'Force Update',
          type: 'checkbox',
          defaultValue: false,
        },
        {
          name: 'releaseNotes',
          label: 'Release Notes',
          type: 'textarea',
          required: false,
        },
        {
          name: 'downloadURL',
          label: 'Download Link',
          type: 'text',
          required: true,
          admin: {
            readOnly: true,
            description: 'Share this link with teammates for this app.',
          },
        },
        {
          name: 'appKey',
          type: 'text',
          required: true,
          admin: {
            readOnly: true,
            hidden: true,
          },
        },
      ],
    },
  ],
}
