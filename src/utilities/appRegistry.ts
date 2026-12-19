export type CanonicalAppKey = 'tracker' | 'billing' | 'branch' | 'admin'

export interface ManagedAppDefinition {
  key: CanonicalAppKey
  name: string
  aliases: string[]
}

export const MANAGED_APPS: ManagedAppDefinition[] = [
  {
    key: 'tracker',
    name: 'Tracker App',
    aliases: ['tracker', 'tracker-app'],
  },
  {
    key: 'billing',
    name: 'Billing App',
    aliases: ['billing', 'billing-app', 'blackforest-app', 'blackforest_app', 'waiter', 'waiter-app'],
  },
  {
    key: 'branch',
    name: 'Branch App',
    aliases: ['branch', 'branch-app', 'blackforest-branch'],
  },
  {
    key: 'admin',
    name: 'Admin App',
    aliases: ['admin', 'admin-app', 'bs-admin', 'bs_admin', 'blackforest-admin'],
  },
]

export const MANAGED_APP_OPTIONS = MANAGED_APPS.map((app) => ({
  label: app.name,
  value: app.key,
}))

export const normalizeSlug = (value: unknown): string =>
  (typeof value === 'string' ? value.trim().toLowerCase() : '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')

export const resolveCanonicalAppKey = (value: unknown): string => {
  const slug = normalizeSlug(value)
  if (!slug) return ''

  for (const app of MANAGED_APPS) {
    if (app.key === slug || app.aliases.includes(slug)) {
      return app.key
    }
  }

  return slug
}

export const getManagedAppName = (appKey: string): string => {
  const canonical = resolveCanonicalAppKey(appKey)
  const found = MANAGED_APPS.find((app) => app.key === canonical)
  return found?.name || appKey
}

export const resolveAppKeyFromSecret = (secret?: string | null): CanonicalAppKey | null => {
  const value = (secret || '').trim()
  if (!value) return null

  const trackerSecrets = [
    process.env.APP_SECRET_TRACKER_APP,
    'bf_tracker_4b5c6d7e8f9a0b1c',
  ].filter(Boolean)
  if (trackerSecrets.includes(value)) return 'tracker'

  const billingSecrets = [
    process.env.BLACKFOREST_APP_SECRET,
    process.env.APP_SECRET_WAITER_POS,
    'bf_sec_2026_k9x2m8q4v7',
    'bf_pos_9f8d7e6c5b4a3210',
  ].filter(Boolean)
  if (billingSecrets.includes(value)) return 'billing'

  const branchSecrets = [
    process.env.APP_SECRET_BRANCH_APP,
    'bf_branch_3a2b1c4d5e6f7a8b',
  ].filter(Boolean)
  if (branchSecrets.includes(value)) return 'branch'

  const adminSecrets = [
    process.env.APP_SECRET_ADMIN_APP,
    'BF_REPORT_SECRET_2024',
  ].filter(Boolean)
  if (adminSecrets.includes(value)) return 'admin'

  return null
}

export interface ParsedAppVersion {
  raw: string
  isTagNumber: boolean
  tagNumber: number | null
  semverParts: number[]
  buildNumber: number | null
}

/**
 * Parses versions like "v7", "v8", "7", "2.0.1", "v2.0.1+12", "1.0.0+7".
 */
export const parseAppVersion = (
  versionInput?: string | null,
  buildInput?: string | number | null,
): ParsedAppVersion => {
  const raw = (versionInput || '').trim()
  const cleaned = raw.replace(/^v/i, '').trim()
  const [mainPartRaw, plusPartRaw] = cleaned.split('+')
  const mainPart = (mainPartRaw || '').trim()

  let parsedBuild: number | null = null
  if (buildInput !== undefined && buildInput !== null && String(buildInput).trim() !== '') {
    const num = parseInt(String(buildInput).trim(), 10)
    if (!Number.isNaN(num)) parsedBuild = num
  } else if (plusPartRaw) {
    const num = parseInt(plusPartRaw.trim(), 10)
    if (!Number.isNaN(num)) parsedBuild = num
  }

  const singleIntMatch = mainPart.match(/^(\d+)$/)
  if (singleIntMatch) {
    const tagNum = parseInt(singleIntMatch[1], 10)
    return {
      raw,
      isTagNumber: true,
      tagNumber: tagNum,
      semverParts: [tagNum, 0, 0],
      buildNumber: parsedBuild ?? tagNum,
    }
  }

  const semverParts = mainPart
    .split('.')
    .filter((part) => part.length > 0)
    .map((part) => {
      const match = part.match(/\d+/)
      const num = match ? parseInt(match[0], 10) : 0
      return Number.isNaN(num) ? 0 : num
    })

  return {
    raw,
    isTagNumber: false,
    tagNumber: null,
    semverParts: semverParts.length > 0 ? semverParts : [0],
    buildNumber: parsedBuild,
  }
}

/**
 * Compares client version vs target version.
 * Returns:
 *  -1 if client < target
 *   0 if client == target
 *   1 if client > target
 */
export const compareAppVersions = (
  clientVersion: string,
  targetVersion: string,
  clientBuild?: string | number | null,
): number => {
  const client = parseAppVersion(clientVersion, clientBuild)
  const target = parseAppVersion(targetVersion)

  // When server defines a simple release tag like "v7" or "v8"
  if (target.isTagNumber && target.tagNumber !== null) {
    if (client.isTagNumber && client.tagNumber !== null) {
      if (client.tagNumber < target.tagNumber) return -1
      if (client.tagNumber > target.tagNumber) return 1
      return 0
    }

    // If Flutter sends Android versionCode (buildNumber) alongside semver (e.g. 1.0.0+7 vs v7),
    // compare against the build number first so v7/v8 release tags work cleanly.
    if (client.buildNumber !== null) {
      if (client.buildNumber < target.tagNumber) return -1
      if (client.buildNumber > target.tagNumber) return 1
      return 0
    }
  }

  const maxLen = Math.max(client.semverParts.length, target.semverParts.length)
  for (let i = 0; i < maxLen; i++) {
    const c = client.semverParts[i] ?? 0
    const t = target.semverParts[i] ?? 0
    if (c < t) return -1
    if (c > t) return 1
  }

  if (target.buildNumber !== null && client.buildNumber !== null) {
    if (client.buildNumber < target.buildNumber) return -1
    if (client.buildNumber > target.buildNumber) return 1
  }

  return 0
}
