import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionAfterReadHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
} from 'payload'
import {
  buildAbsoluteDownloadURL,
  resolveAppDownloadBaseURL,
} from '../globals/AppDownloadSettings'
import {
  getManagedAppName,
  MANAGED_APP_OPTIONS,
  resolveCanonicalAppKey,
} from '../utilities/appRegistry'

const canManageApkFiles = (role?: string): boolean => ['superadmin', 'admin'].includes(role || '')

const normalizeAbsoluteURL = (value?: string | null): string => {
  const input = value?.trim() || ''
  if (!input) return ''

  try {
    return new URL(input).toString().replace(/\/+$/, '')
  } catch (_error) {
    try {
      return new URL(`https://${input}`).toString().replace(/\/+$/, '')
    } catch (_nestedError) {
      return ''
    }
  }
}

const buildPublicFileURL = (baseURL: string, ...pathSegments: string[]): string | null => {
  const normalizedBaseURL = normalizeAbsoluteURL(baseURL)
  if (!normalizedBaseURL) return null

  const normalizedPath = pathSegments
    .filter(Boolean)
    .join('/')
    .replace(/\/+/g, '/')
    .replace(/^\/+/, '')

  if (!normalizedPath) return normalizedBaseURL

  const encodedPath = normalizedPath
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/')

  try {
    return new URL(encodedPath, `${normalizedBaseURL}/`).toString()
  } catch (_error) {
    return null
  }
}

const buildVersionedDownloadURL = (baseURL: string, appKey: string, version?: string): string => {
  const base = buildAbsoluteDownloadURL(baseURL, appKey)
  const trimmedVersion = (version || '').trim()
  if (!trimmedVersion) return base

  const separator = base.includes('?') ? '&' : '?'
  return `${base}${separator}version=${encodeURIComponent(trimmedVersion)}`
}

const extractID = (value: unknown): string | null => {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id?: unknown }).id
    if (typeof id === 'string' || typeof id === 'number') return String(id)
  }
  return null
}

const prepareApkMetadataBeforeValidate: CollectionBeforeValidateHook = async ({
  data,
  originalDoc,
  req,
}) => {
  const nextData = { ...(data || {}) } as Record<string, unknown>
  const rawAppKey =
    nextData.appKey ??
    (originalDoc as Record<string, unknown> | undefined)?.appKey ??
    nextData.alt
  const resolvedAppKey = resolveCanonicalAppKey(rawAppKey)
  const version = String(
    nextData.version ?? (originalDoc as Record<string, unknown> | undefined)?.version ?? '',
  ).trim()

  if (resolvedAppKey) {
    nextData.appKey = resolvedAppKey
    const baseURL = resolveAppDownloadBaseURL(req)
    nextData.downloadURL = buildAbsoluteDownloadURL(baseURL, resolvedAppKey)
    nextData.versionDownloadURL = buildVersionedDownloadURL(baseURL, resolvedAppKey, version)
  }

  if (version) {
    nextData.version = version
  }

  return nextData
}

const addPublicURL: CollectionAfterReadHook = ({ doc, req }) => {
  const publicURL = process.env.NEXT_PUBLIC_S3_PUBLIC_URL || process.env.S3_PUBLIC_URL

  if (publicURL && doc && doc.filename) {
    const rootPrefix = 'blackforest/uploads/apk'
    const publicFileURL = buildPublicFileURL(publicURL, rootPrefix, doc.filename)
    if (publicFileURL) {
      doc.url = publicFileURL
    }
  }

  if (doc && doc.appKey) {
    const canonicalKey = resolveCanonicalAppKey(doc.appKey)
    const baseURL = resolveAppDownloadBaseURL(req)
    doc.downloadURL = buildAbsoluteDownloadURL(baseURL, canonicalKey)
    doc.versionDownloadURL = buildVersionedDownloadURL(
      baseURL,
      canonicalKey,
      typeof doc.version === 'string' ? doc.version : '',
    )
  }

  return doc
}

const syncApkToDownloadSettings: CollectionAfterChangeHook = async ({ doc, req }) => {
  if (req.context?.skipApkSync) return doc

  const appKey = resolveCanonicalAppKey((doc as { appKey?: unknown })?.appKey)
  if (!appKey) return doc

  const docId = String((doc as { id: string | number }).id)
  const isActive = Boolean((doc as { isActive?: boolean | null }).isActive)
  const version = String((doc as { version?: string | null }).version || '').trim()
  const rawMinVersion = String((doc as { minVersion?: string | null }).minVersion || '').trim()
  const forceUpdate = Boolean((doc as { forceUpdate?: boolean | null }).forceUpdate)
  const releaseNotes = String((doc as { releaseNotes?: string | null }).releaseNotes || '').trim()

  try {
    if (isActive) {
      // Mark previous builds of the same app as inactive while keeping their APK history intact.
      const existingActive = await req.payload.find({
        collection: 'apk-files',
        where: {
          and: [
            { appKey: { equals: appKey } },
            { isActive: { equals: true } },
            { id: { not_equals: docId } },
          ],
        },
        limit: 100,
        depth: 0,
        overrideAccess: true,
      })

      for (const prevDoc of existingActive.docs) {
        await req.payload.update({
          collection: 'apk-files',
          id: prevDoc.id,
          data: { isActive: false } as Record<string, unknown>,
          overrideAccess: true,
          context: { skipApkSync: true },
        })
      }

      const settings = (await req.payload.findGlobal({
        slug: 'app-download-settings',
        depth: 0,
        overrideAccess: true,
      })) as { apps?: Array<Record<string, unknown>> }

      const currentApps = Array.isArray(settings?.apps) ? settings.apps : []
      const baseURL = resolveAppDownloadBaseURL(req)
      const effectiveMinVersion = rawMinVersion || (forceUpdate ? version : '')
      const updatedRow: Record<string, unknown> = {
        appKey,
        appName: getManagedAppName(appKey),
        apkFile: docId,
        latestVersion: version,
        minVersion: effectiveMinVersion,
        forceUpdate,
        releaseNotes,
        downloadURL: buildAbsoluteDownloadURL(baseURL, appKey),
      }

      let found = false
      const nextApps: Array<Record<string, unknown>> = currentApps.map((row) => {
        const rowKey = resolveCanonicalAppKey(row.appKey || row.appName)
        if (rowKey === appKey) {
          found = true
          return {
            ...row,
            ...updatedRow,
            apkFile: docId,
          }
        }
        return {
          ...row,
          apkFile: extractID(row.apkFile),
        }
      })

      if (!found) {
        nextApps.push(updatedRow)
      }

      await req.payload.updateGlobal({
        slug: 'app-download-settings',
        data: { apps: nextApps },
        overrideAccess: true,
      })
    } else {
      // If this APK was deactivated while still referenced as live, refresh metadata if matched.
      const settings = (await req.payload.findGlobal({
        slug: 'app-download-settings',
        depth: 0,
        overrideAccess: true,
      })) as { apps?: Array<Record<string, unknown>> }

      const currentApps = Array.isArray(settings?.apps) ? settings.apps : []
      const matchedRow = currentApps.find(
        (row) =>
          resolveCanonicalAppKey(row.appKey || row.appName) === appKey &&
          extractID(row.apkFile) === docId,
      )

      if (matchedRow) {
        const fallback = await req.payload.find({
          collection: 'apk-files',
          where: {
            and: [{ appKey: { equals: appKey } }, { isActive: { equals: true } }],
          },
          sort: '-updatedAt',
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })

        const replacement = fallback.docs[0] as unknown as Record<string, unknown> | undefined
        const nextApps = currentApps.map((row) => {
          if (resolveCanonicalAppKey(row.appKey || row.appName) !== appKey) {
            return { ...row, apkFile: extractID(row.apkFile) }
          }
          if (replacement) {
            const repVersion = String(replacement.version || '').trim()
            const repForce = Boolean(replacement.forceUpdate)
            const repMin = String(replacement.minVersion || '').trim() || (repForce ? repVersion : '')
            return {
              ...row,
              apkFile: String(replacement.id),
              latestVersion: repVersion,
              minVersion: repMin,
              forceUpdate: repForce,
              releaseNotes: String(replacement.releaseNotes || '').trim(),
            }
          }
          return {
            ...row,
            apkFile: null,
          }
        })

        await req.payload.updateGlobal({
          slug: 'app-download-settings',
          data: { apps: nextApps },
          overrideAccess: true,
        })
      }
    }
  } catch (error) {
    req.payload.logger.error({
      err: error,
      msg: `Failed syncing APK file ${docId} (${appKey}) to app-download-settings`,
    })
  }

  return doc
}

const syncApkAfterDelete: CollectionAfterDeleteHook = async ({ doc, req }) => {
  const appKey = resolveCanonicalAppKey((doc as { appKey?: unknown })?.appKey)
  const docId = String((doc as { id: string | number }).id)
  if (!appKey) return doc

  try {
    const settings = (await req.payload.findGlobal({
      slug: 'app-download-settings',
      depth: 0,
      overrideAccess: true,
    })) as { apps?: Array<Record<string, unknown>> }

    const currentApps = Array.isArray(settings?.apps) ? settings.apps : []
    const referencesDeleted = currentApps.some(
      (row) =>
        resolveCanonicalAppKey(row.appKey || row.appName) === appKey &&
        extractID(row.apkFile) === docId,
    )

    if (!referencesDeleted) return doc

    const latestRemaining = await req.payload.find({
      collection: 'apk-files',
      where: {
        and: [{ appKey: { equals: appKey } }, { id: { not_equals: docId } }],
      },
      sort: '-updatedAt',
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })

    const replacement = latestRemaining.docs[0] as unknown as Record<string, unknown> | undefined
    if (replacement && !replacement.isActive) {
      await req.payload.update({
        collection: 'apk-files',
        id: String(replacement.id),
        data: { isActive: true } as Record<string, unknown>,
        overrideAccess: true,
        context: { skipApkSync: true },
      })
    }

    const nextApps = currentApps.map((row) => {
      if (resolveCanonicalAppKey(row.appKey || row.appName) !== appKey) {
        return { ...row, apkFile: extractID(row.apkFile) }
      }
      if (replacement) {
        const repVersion = String(replacement.version || '').trim()
        const repForce = Boolean(replacement.forceUpdate)
        const repMin = String(replacement.minVersion || '').trim() || (repForce ? repVersion : '')
        return {
          ...row,
          apkFile: String(replacement.id),
          latestVersion: repVersion,
          minVersion: repMin,
          forceUpdate: repForce,
          releaseNotes: String(replacement.releaseNotes || '').trim(),
        }
      }
      return {
        ...row,
        apkFile: null,
        latestVersion: '',
        minVersion: '',
        forceUpdate: false,
        releaseNotes: '',
      }
    })

    await req.payload.updateGlobal({
      slug: 'app-download-settings',
      data: { apps: nextApps },
      overrideAccess: true,
    })
  } catch (error) {
    req.payload.logger.error({
      err: error,
      msg: `Failed updating app-download-settings after deleting APK ${docId}`,
    })
  }

  return doc
}

const APKFiles: CollectionConfig = {
  slug: 'apk-files',
  labels: {
    singular: 'APK File',
    plural: 'APK Files',
  },
  admin: {
    group: 'Settings',
    useAsTitle: 'filename',
    defaultColumns: ['appKey', 'version', 'isActive', 'filename', 'downloadURL', 'updatedAt'],
    hidden: false,
    description:
      'Choose an application (Tracker, Billing, Branch, Admin), specify its version (e.g. v7, v8), and upload the APK. The active build automatically updates that app’s live download & in-app update link.',
  },
  access: {
    read: () => true,
    create: ({ req }) => canManageApkFiles(req.user?.role),
    update: ({ req }) => canManageApkFiles(req.user?.role),
    delete: ({ req }) => canManageApkFiles(req.user?.role),
  },
  upload: {
    staticDir: 'uploads/apk',
  },
  hooks: {
    beforeValidate: [prepareApkMetadataBeforeValidate],
    afterRead: [addPublicURL],
    afterChange: [syncApkToDownloadSettings],
    afterDelete: [syncApkAfterDelete],
  },
  fields: [
    {
      name: 'appKey',
      label: 'Application',
      type: 'select',
      required: true,
      options: MANAGED_APP_OPTIONS,
      admin: {
        description: 'Select which Blackforest app this APK belongs to.',
      },
    },
    {
      name: 'version',
      label: 'App Version',
      type: 'text',
      required: true,
      admin: {
        placeholder: 'e.g. v7, v8, or 2.0.1',
        description: 'Version tag for this build (e.g. v7, v8). Newer versions prompt in-app updates.',
      },
    },
    {
      name: 'isActive',
      label: 'Active Live Build (Use for App Update Link)',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        description:
          'When checked, this APK becomes the live download & in-app update target for the selected app.',
      },
    },
    {
      name: 'forceUpdate',
      label: 'Force Update',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description:
          'When checked, users on older versions are required to update before continuing.',
      },
    },
    {
      name: 'minVersion',
      label: 'Minimum Supported Version (Optional)',
      type: 'text',
      required: false,
      admin: {
        placeholder: 'e.g. v7',
        description:
          'Optional minimum version. Versions below this are blocked (defaults to this version when Force Update is checked).',
      },
    },
    {
      name: 'releaseNotes',
      label: 'Release Notes',
      type: 'textarea',
      required: false,
      admin: {
        placeholder: 'What changed in this release?',
      },
    },
    {
      name: 'downloadURL',
      label: 'Stable App Update Link',
      type: 'text',
      required: false,
      admin: {
        readOnly: true,
        description: 'Always serves the currently active build for this application.',
      },
    },
    {
      name: 'versionDownloadURL',
      label: 'Direct Version Link',
      type: 'text',
      required: false,
      admin: {
        readOnly: true,
        description: 'Direct link to download this specific version.',
      },
    },
  ],
}

export default APKFiles
