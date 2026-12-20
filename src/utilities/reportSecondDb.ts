import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { MongoClient } from 'mongodb'
import mongoose, { type Connection } from 'mongoose'
import {
  APIError,
  defaultBeginTransaction,
  type CollectionBeforeOperationHook,
  type Payload,
  type PayloadHandler,
  type PayloadRequest,
} from 'payload'

export const REPORT_DATA_SOURCE_OPTIONS = [
  { label: 'All Report', value: 'all-report' },
  { label: 'Attendance Report', value: 'attendance' },
  { label: 'Branch Billing Report', value: 'branch-billing' },
  { label: 'GST Report', value: 'gst-report' },
  { label: 'Time Wise Report', value: 'time-wise' },
  { label: 'Category Wise Report', value: 'category-wise' },
  { label: 'Product Wise Report', value: 'product-wise' },
  { label: 'Product Time / Preparation Report', value: 'product-time' },
  { label: 'Chef Report', value: 'chef-report' },
  { label: 'Closing Entry Report', value: 'closing-entry' },
  { label: 'Waiter Wise Billing Report', value: 'waiter-wise' },
  { label: 'Inventory Report', value: 'inventory' },
  { label: 'Stock Order Report', value: 'stock-order' },
  { label: 'Season Report', value: 'season' },
  { label: 'Afterstock Customer Report', value: 'afterstock-customer' },
  { label: 'Instock Entry Report', value: 'instock-entry' },
  { label: 'Accounts Bills Report', value: 'accounts-bills' },
  { label: 'Bill Summary', value: 'bill-summary' },
  { label: 'Bank Statement Upload', value: 'bank-statement-upload' },
  { label: 'Other Products Inventory Report', value: 'other-products-inventory' },
  { label: 'Raw Material Inventory Report', value: 'raw-material-inventory' },
  { label: 'Raw Material Billing Report', value: 'raw-material-billing' },
  { label: 'Review Report', value: 'review' },
  { label: 'Expense Report', value: 'expense' },
  { label: 'Dealer Report', value: 'dealer' },
  { label: 'Return Order Report', value: 'return-order' },
  { label: 'Report Card', value: 'report-card' },
  { label: 'Report Graph', value: 'report-graph' },
  { label: 'Tally Export', value: 'tally-export' },
  { label: 'Dashboard Stats', value: 'dashboard' },
  { label: 'Checking Report (Live Staff)', value: 'checking' },
  { label: 'Message Chat', value: 'messages-chat' },
  { label: 'Work Board / Tasks', value: 'work-tasks' },
  { label: 'Work GPS', value: 'work-gps' },
  { label: 'CCTV Reports', value: 'cctv-reports' },
] as const

export const REPORT_SELECT_OPTIONS = [
  { label: 'All Reports (Select All)', value: 'all' },
  ...REPORT_DATA_SOURCE_OPTIONS.map((opt) => ({
    label: opt.label,
    value: opt.value,
  })),
]

export type ReportDataSourceKey = (typeof REPORT_DATA_SOURCE_OPTIONS)[number]['value']

const REPORT_TO_COLLECTIONS_MAP: Partial<Record<ReportDataSourceKey, string[]>> = {
  'messages-chat': ['messages', 'message-threads', 'message-receipts', 'message-attachments'],
  'bank-statement-upload': ['bank-statements'],
  'work-tasks': ['tasks', 'task-columns', 'task-completions', 'task-photo-audits'],
  'cctv-reports': ['cctv-reports'],
}

const COLLECTION_TO_REPORT_MAP: Record<string, ReportDataSourceKey[]> = {}
for (const [reportKey, slugs] of Object.entries(REPORT_TO_COLLECTIONS_MAP)) {
  for (const slug of slugs || []) {
    if (!COLLECTION_TO_REPORT_MAP[slug]) {
      COLLECTION_TO_REPORT_MAP[slug] = []
    }
    COLLECTION_TO_REPORT_MAP[slug].push(reportKey as ReportDataSourceKey)
  }
}

const EXCLUDED_COLLECTION_SLUGS = new Set(['idempotency-keys'])

export interface CachedSettings {
  enabled: boolean
  allowEdit: boolean
  secondDbUri: string
  selectAllReports: boolean
  selectedReports: Set<string>
  selectAllCollections: boolean
  selectedCollections: Set<string>
  fetchedAt: number
}

interface CachedSecondaryInstance {
  uri: string
  connection: Connection
  basePayload: Payload
  readOnlyPayload: Payload
}

const SETTINGS_CACHE_TTL_MS = 5000
let settingsCache: CachedSettings | null = null
let secondaryCache: CachedSecondaryInstance | null = null
let pendingSecondaryConnect: { uri: string; promise: Promise<CachedSecondaryInstance> } | null = null

export function invalidateReportDatabaseSettingsCache(): void {
  settingsCache = null
}

function isValidMongoUri(uri: string): boolean {
  const trimmed = uri.trim()
  return trimmed.startsWith('mongodb://') || trimmed.startsWith('mongodb+srv://')
}

export function maskMongoUri(uri: string): string {
  const trimmed = uri.trim()
  if (!trimmed) return ''
  return trimmed.replace(/^(mongodb(?:\+srv)?:\/\/[^:/?#]+:)([^@]+)(@)/i, '$1****$3')
}

export async function getReportDatabaseSettings(payload: Payload): Promise<CachedSettings> {
  const now = Date.now()
  if (settingsCache && now - settingsCache.fetchedAt < SETTINGS_CACHE_TTL_MS) {
    return settingsCache
  }

  try {
    const doc = (await payload.findGlobal({
      slug: 'report-database-settings' as any,
      depth: 0,
      overrideAccess: true,
      context: { skipSecondDb: true },
    })) as Record<string, any> | null

    const enabled = Boolean(doc?.enabled)
    const allowEdit = Boolean(doc?.allowEdit)
    const secondDbUri = typeof doc?.secondDbUri === 'string' ? doc.secondDbUri.trim() : ''
    const selectAllReports = Boolean(doc?.selectAllReports)
    const rawReports = Array.isArray(doc?.selectedReports) ? doc.selectedReports : []
    const selectedReports = new Set<string>(
      rawReports.filter((item): item is string => typeof item === 'string' && item.length > 0),
    )
    const selectAllCollections = Boolean(doc?.selectAllCollections)
    const rawCollections = Array.isArray(doc?.selectedCollections) ? doc.selectedCollections : []
    const selectedCollections = new Set<string>(
      rawCollections.filter((item): item is string => typeof item === 'string' && item.length > 0),
    )

    settingsCache = {
      enabled,
      allowEdit,
      secondDbUri,
      selectAllReports,
      selectedReports,
      selectAllCollections,
      selectedCollections,
      fetchedAt: now,
    }
  } catch {
    settingsCache = {
      enabled: false,
      allowEdit: false,
      secondDbUri: '',
      selectAllReports: false,
      selectedReports: new Set<string>(),
      selectAllCollections: false,
      selectedCollections: new Set<string>(),
      fetchedAt: now,
    }
  }

  return settingsCache
}

export function isReportRoutedToSecondDb(
  settings: CachedSettings,
  reportKey: string,
): boolean {
  if (!settings.enabled || !settings.secondDbUri) return false
  return (
    settings.selectAllReports ||
    settings.selectedReports.has('all') ||
    settings.selectedReports.has(reportKey)
  )
}

export function isCollectionRoutedToSecondDb(
  settings: CachedSettings,
  collectionSlug: string,
  headerReportSource?: string | null,
): boolean {
  if (!settings.enabled || !settings.secondDbUri) return false
  if (EXCLUDED_COLLECTION_SLUGS.has(collectionSlug)) return false

  if (
    settings.selectAllCollections ||
    settings.selectedCollections.has('all') ||
    settings.selectedCollections.has(collectionSlug)
  ) {
    return true
  }

  if (headerReportSource && isReportRoutedToSecondDb(settings, headerReportSource)) {
    return true
  }

  const mappedReports = COLLECTION_TO_REPORT_MAP[collectionSlug]
  if (mappedReports) {
    for (const reportKey of mappedReports) {
      if (isReportRoutedToSecondDb(settings, reportKey)) {
        return true
      }
    }
  }

  return false
}

function createReadOnlyError(operation: string): Error {
  return new Error(
    `Second DB is read-only for reports and collections; "${operation}" is not allowed. Enable "Allow Read & Edit" in Report Database Settings to edit.`,
  )
}

async function buildSecondaryInstance(
  primaryPayload: Payload,
  secondDbUri: string,
): Promise<CachedSecondaryInstance> {
  if (!isValidMongoUri(secondDbUri)) {
    throw new Error('Invalid Second DB MongoDB URI. Must start with mongodb:// or mongodb+srv://')
  }

  const connection = await mongoose
    .createConnection(secondDbUri, {
      autoIndex: false,
      maxPoolSize: 20,
      minPoolSize: 1,
      maxIdleTimeMS: 30000,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      retryReads: true,
    })
    .asPromise()

  const basePayload = Object.assign(
    Object.create(Object.getPrototypeOf(primaryPayload)),
    primaryPayload,
  ) as Payload

  const adapterFactory = mongooseAdapter({
    url: secondDbUri,
    ensureIndexes: false,
  })
  const adapter = adapterFactory.init({ payload: basePayload }) as any
  adapter.connection = connection
  adapter.init()

  try {
    const client = connection.getClient()
    if (!client?.options?.replicaSet) {
      adapter.transactionOptions = false
      adapter.beginTransaction = defaultBeginTransaction()
    }
  } catch {
    adapter.transactionOptions = false
    adapter.beginTransaction = defaultBeginTransaction()
  }

  basePayload.db = adapter
  ;(basePayload as any).__isSecondaryPayload = true

  const readOnlyPayload = Object.assign(
    Object.create(Object.getPrototypeOf(basePayload)),
    basePayload,
  ) as Payload
  ;(readOnlyPayload as any).__isSecondaryPayload = true
  ;(readOnlyPayload as any).create = async () => {
    throw createReadOnlyError('create')
  }
  ;(readOnlyPayload as any).update = async () => {
    throw createReadOnlyError('update')
  }
  ;(readOnlyPayload as any).delete = async () => {
    throw createReadOnlyError('delete')
  }
  ;(readOnlyPayload as any).updateGlobal = async () => {
    throw createReadOnlyError('updateGlobal')
  }

  return {
    uri: secondDbUri,
    connection,
    basePayload,
    readOnlyPayload,
  }
}

export async function getSecondaryPayload(
  primaryPayload: Payload,
  secondDbUri: string,
  allowEdit = false,
): Promise<Payload> {
  const normalizedUri = secondDbUri.trim()

  if (
    secondaryCache &&
    secondaryCache.uri === normalizedUri &&
    secondaryCache.connection.readyState === 1
  ) {
    return allowEdit ? secondaryCache.basePayload : secondaryCache.readOnlyPayload
  }

  if (pendingSecondaryConnect && pendingSecondaryConnect.uri === normalizedUri) {
    const instance = await pendingSecondaryConnect.promise
    return allowEdit ? instance.basePayload : instance.readOnlyPayload
  }

  const previousCache = secondaryCache
  const connectPromise = (async () => {
    const instance = await buildSecondaryInstance(primaryPayload, normalizedUri)

    if (previousCache && previousCache.connection !== instance.connection) {
      previousCache.connection.close().catch(() => {})
    }

    secondaryCache = instance
    return instance
  })()

  pendingSecondaryConnect = { uri: normalizedUri, promise: connectPromise }
  try {
    const instance = await connectPromise
    return allowEdit ? instance.basePayload : instance.readOnlyPayload
  } finally {
    if (pendingSecondaryConnect?.promise === connectPromise) {
      pendingSecondaryConnect = null
    }
  }
}

function getHeaderReportSource(req: PayloadRequest): string | null {
  try {
    const headerVal =
      typeof req.headers?.get === 'function' ? req.headers.get('x-report-source') : null
    const trimmed = typeof headerVal === 'string' ? headerVal.trim() : ''
    return trimmed.length > 0 ? trimmed : null
  } catch {
    return null
  }
}

function createSecondaryRequest(req: PayloadRequest, secondaryPayload: Payload): PayloadRequest {
  const nextContext = {
    ...(req.context || {}),
    skipSecondDb: true,
  }
  const cloned = Object.assign(Object.create(Object.getPrototypeOf(req)), req, {
    payload: secondaryPayload,
    context: nextContext,
  }) as PayloadRequest
  delete (cloned as any).transactionID
  return cloned
}

export async function getReportRequest(
  req: PayloadRequest,
  reportKey: ReportDataSourceKey | ReportDataSourceKey[],
): Promise<PayloadRequest> {
  if ((req.payload as any)?.__isSecondaryPayload) {
    return req
  }

  const settings = await getReportDatabaseSettings(req.payload)
  if (!settings.enabled || !settings.secondDbUri) {
    return req
  }

  const headerSource = getHeaderReportSource(req)
  const keys = Array.isArray(reportKey) ? reportKey : [reportKey]
  const shouldUseSecondDb = headerSource
    ? isReportRoutedToSecondDb(settings, headerSource) ||
      (headerSource === 'bill-summary' && isReportRoutedToSecondDb(settings, 'accounts-bills'))
    : keys.some((key) => isReportRoutedToSecondDb(settings, key))

  if (!shouldUseSecondDb) {
    return req
  }

  const secondaryPayload = await getSecondaryPayload(
    req.payload,
    settings.secondDbUri,
    settings.allowEdit,
  )
  return createSecondaryRequest(req, secondaryPayload)
}

export function withReportSecondDb(
  reportKey: ReportDataSourceKey | ReportDataSourceKey[],
  handler: PayloadHandler,
  options?: { requireEdit?: boolean },
): PayloadHandler {
  return async (req: PayloadRequest): Promise<Response> => {
    let effectiveReq: PayloadRequest
    try {
      effectiveReq = await getReportRequest(req, reportKey)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      req.payload.logger.error({
        msg: `[ReportSecondDb] Failed to connect to Second DB for report "${String(reportKey)}"`,
        error: message,
      } as any)
      return Response.json(
        {
          error: `Failed to connect to Second DB for "${String(reportKey)}": ${message}`,
        },
        { status: 503 },
      )
    }

    if (options?.requireEdit && (effectiveReq.payload as any)?.__isSecondaryPayload) {
      const settings = await getReportDatabaseSettings(req.payload)
      if (!settings.allowEdit) {
        return Response.json(
          {
            error: createReadOnlyError('edit').message,
            message: createReadOnlyError('edit').message,
          },
          { status: 403 },
        )
      }
    }

    return handler(effectiveReq)
  }
}

export function createCollectionSecondDbHook(
  collectionSlug: string,
): CollectionBeforeOperationHook {
  return async ({ args, operation, req }) => {
    if (!req?.payload) return args
    if (req.context?.skipSecondDb || (req.payload as any).__isSecondaryPayload) {
      return args
    }
    if (!['read', 'count', 'create', 'update', 'delete'].includes(operation)) {
      return args
    }
    // Never redirect unauthenticated session/JWT user lookups away from primary DB.
    if (collectionSlug === 'users' && !req.user && operation === 'read') {
      return args
    }

    const settings = await getReportDatabaseSettings(req.payload)
    const headerReportSource = getHeaderReportSource(req)
    if (!isCollectionRoutedToSecondDb(settings, collectionSlug, headerReportSource)) {
      return args
    }

    if (!settings.allowEdit && ['create', 'update', 'delete'].includes(operation)) {
      throw new APIError(createReadOnlyError(operation).message, 403)
    }

    const primaryTxId = (req as any).transactionID
    if (primaryTxId && !(primaryTxId instanceof Promise)) {
      try {
        await req.payload.db.rollbackTransaction(primaryTxId)
      } catch {
        // Ignore rollback failure on primary DB before switching request
      }
      delete (req as any).transactionID
    }

    const secondaryPayload = await getSecondaryPayload(
      req.payload,
      settings.secondDbUri,
      settings.allowEdit,
    )
    const secondaryReq = createSecondaryRequest(req, secondaryPayload)
    return {
      ...args,
      req: secondaryReq,
      disableTransaction: true,
    }
  }
}

export async function testSecondDbConnection(secondDbUri: string): Promise<{
  success: boolean
  dbName?: string
  collections?: Array<{ name: string; count: number }>
  error?: string
}> {
  const uri = secondDbUri.trim()
  if (!uri) {
    return { success: false, error: 'Please enter a Second DB MongoDB connection string.' }
  }
  if (!isValidMongoUri(uri)) {
    return {
      success: false,
      error: 'Invalid MongoDB URI. Must start with mongodb:// or mongodb+srv://',
    }
  }

  let client: MongoClient | null = null
  try {
    client = new MongoClient(uri, {
      connectTimeoutMS: 10000,
      serverSelectionTimeoutMS: 10000,
    })
    await client.connect()

    const db = client.db()
    const collectionInfos = await db.listCollections().toArray()
    const collectionNames = collectionInfos.map((c) => c.name).sort()

    const keyCollections = [
      'attendance',
      'attendances',
      'bank-statements',
      'billings',
      'branches',
      'cctv-reports',
      'employees',
      'users',
      'expenses',
      'closing-entries',
      'stock-orders',
      'return-orders',
      'products',
      'categories',
      'dealers',
      'dealer-billings',
      'messages',
      'message-threads',
      'message-receipts',
      'reviews',
      'tasks',
    ]

    const targetList = collectionNames.filter((name) => keyCollections.includes(name))
    const listToCount = targetList.length > 0 ? targetList : collectionNames.slice(0, 15)

    const counts = await Promise.all(
      listToCount.map(async (name) => {
        try {
          const count = await db.collection(name).countDocuments()
          return { name, count }
        } catch {
          return { name, count: 0 }
        }
      }),
    )

    return {
      success: true,
      dbName: db.databaseName,
      collections: counts,
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }
  } finally {
    if (client) {
      await client.close().catch(() => {})
    }
  }
}
