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
  // Current DB (MongoDB Read / Edit Mode for DB 2 Tab)
  currentDbEnabled: boolean
  currentDbAllowEdit: boolean
  currentDbUri: string
  currentDbSelectAllReports: boolean
  currentDbSelectedReports: Set<string>
  currentDbSelectAllCollections: boolean
  currentDbSelectedCollections: Set<string>
  fetchedAt: number
}

export interface EffectiveDbRoutingConfig {
  enabled: boolean
  allowEdit: boolean
  uri: string
  selectAllReports: boolean
  selectedReports: Set<string>
  selectAllCollections: boolean
  selectedCollections: Set<string>
}

interface CachedSecondaryInstance {
  uri: string
  connection: Connection
  basePayload: Payload
  readOnlyPayload: Payload
}

const SETTINGS_CACHE_TTL_MS = 5000
let settingsCache: CachedSettings | null = null
const secondaryCacheByUri = new Map<string, CachedSecondaryInstance>()
const pendingSecondaryByUri = new Map<string, Promise<CachedSecondaryInstance>>()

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

function toStringSet(raw: unknown): Set<string> {
  if (!Array.isArray(raw)) return new Set<string>()
  return new Set<string>(raw.filter((item): item is string => typeof item === 'string' && item.length > 0))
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

    const secondDbUri = typeof doc?.secondDbUri === 'string' ? doc.secondDbUri.trim() : ''
    const currentDbUri = typeof doc?.currentDbUri === 'string' ? doc.currentDbUri.trim() : ''

    settingsCache = {
      enabled: Boolean(doc?.enabled),
      allowEdit: Boolean(doc?.allowEdit),
      secondDbUri,
      selectAllReports: Boolean(doc?.selectAllReports),
      selectedReports: toStringSet(doc?.selectedReports),
      selectAllCollections: Boolean(doc?.selectAllCollections),
      selectedCollections: toStringSet(doc?.selectedCollections),
      currentDbEnabled: doc?.currentDbEnabled === undefined ? true : Boolean(doc?.currentDbEnabled),
      currentDbAllowEdit: Boolean(doc?.currentDbAllowEdit),
      currentDbUri,
      currentDbSelectAllReports:
        doc?.currentDbSelectAllReports === undefined ? true : Boolean(doc?.currentDbSelectAllReports),
      currentDbSelectedReports: toStringSet(doc?.currentDbSelectedReports),
      currentDbSelectAllCollections:
        doc?.currentDbSelectAllCollections === undefined
          ? true
          : Boolean(doc?.currentDbSelectAllCollections),
      currentDbSelectedCollections: toStringSet(doc?.currentDbSelectedCollections),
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
      currentDbEnabled: true,
      currentDbAllowEdit: false,
      currentDbUri: '',
      currentDbSelectAllReports: true,
      currentDbSelectedReports: new Set<string>(),
      currentDbSelectAllCollections: true,
      currentDbSelectedCollections: new Set<string>(),
      fetchedAt: now,
    }
  }

  return settingsCache
}

type HeaderReadable =
  | { headers?: Headers | { get?: (name: string) => string | null } }
  | Headers
  | null
  | undefined

function readHeaderValue(source: HeaderReadable, name: string): string | null {
  try {
    if (!source) return null
    const hdrs = ('headers' in source ? source.headers : source) as
      | { get?: (key: string) => string | null }
      | null
      | undefined
    if (!hdrs || typeof hdrs.get !== 'function') return null
    const val = hdrs.get(name)
    return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null
  } catch {
    return null
  }
}

export function isDb2TabRequest(source?: HeaderReadable): boolean {
  const modeHeader = readHeaderValue(source, 'x-bf-db-mode')
  if (modeHeader === 'db2') return true

  const nextUrl = readHeaderValue(source, 'next-url') || readHeaderValue(source, 'x-invoke-path')
  if (nextUrl && (nextUrl === '/db2' || nextUrl.startsWith('/db2/'))) return true

  const referer = readHeaderValue(source, 'referer')
  if (referer) {
    try {
      const refPath = new URL(referer).pathname
      if (refPath === '/db2' || refPath.startsWith('/db2/')) {
        return true
      }
    } catch {
      if (referer.includes('/db2/')) return true
    }
  }

  return false
}

export function resolveEffectiveRoutingConfig(
  settings: CachedSettings,
  isDb2Tab = false,
): EffectiveDbRoutingConfig {
  if (isDb2Tab) {
    return {
      enabled: settings.currentDbEnabled,
      allowEdit: settings.currentDbAllowEdit,
      uri: settings.currentDbUri || settings.secondDbUri,
      selectAllReports: settings.currentDbSelectAllReports,
      selectedReports: settings.currentDbSelectedReports,
      selectAllCollections: settings.currentDbSelectAllCollections,
      selectedCollections: settings.currentDbSelectedCollections,
    }
  }

  return {
    enabled: settings.enabled,
    allowEdit: settings.allowEdit,
    uri: settings.secondDbUri,
    selectAllReports: settings.selectAllReports,
    selectedReports: settings.selectedReports,
    selectAllCollections: settings.selectAllCollections,
    selectedCollections: settings.selectedCollections,
  }
}

export function isReportRoutedToSecondDb(
  settings: CachedSettings,
  reportKey: string,
  isDb2Tab = false,
): boolean {
  const cfg = resolveEffectiveRoutingConfig(settings, isDb2Tab)
  if (!cfg.enabled || !cfg.uri) return false
  return cfg.selectAllReports || cfg.selectedReports.has('all') || cfg.selectedReports.has(reportKey)
}

export function isCollectionRoutedToSecondDb(
  settings: CachedSettings,
  collectionSlug: string,
  headerReportSource?: string | null,
  isDb2Tab = false,
): boolean {
  const cfg = resolveEffectiveRoutingConfig(settings, isDb2Tab)
  if (!cfg.enabled || !cfg.uri) return false
  if (EXCLUDED_COLLECTION_SLUGS.has(collectionSlug)) return false

  if (
    cfg.selectAllCollections ||
    cfg.selectedCollections.has('all') ||
    cfg.selectedCollections.has(collectionSlug)
  ) {
    return true
  }

  if (headerReportSource && isReportRoutedToSecondDb(settings, headerReportSource, isDb2Tab)) {
    return true
  }

  const mappedReports = COLLECTION_TO_REPORT_MAP[collectionSlug]
  if (mappedReports) {
    for (const reportKey of mappedReports) {
      if (isReportRoutedToSecondDb(settings, reportKey, isDb2Tab)) {
        return true
      }
    }
  }

  return false
}

function createReadOnlyError(operation: string, isDb2Tab = false): Error {
  const sectionName = isDb2Tab
    ? 'Current DB (DB 2 Tab)'
    : 'Report Database Settings'
  return new Error(
    `Second DB is in Read-Only mode; "${operation}" is not allowed. Enable "Allow Read & Edit" in ${sectionName} to edit.`,
  )
}

async function buildSecondaryInstance(
  primaryPayload: Payload,
  secondDbUri: string,
  isDb2Tab = false,
): Promise<CachedSecondaryInstance> {
  if (!isValidMongoUri(secondDbUri)) {
    throw new Error('Invalid MongoDB URI. Must start with mongodb:// or mongodb+srv://')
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
    throw createReadOnlyError('create', isDb2Tab)
  }
  ;(readOnlyPayload as any).update = async () => {
    throw createReadOnlyError('update', isDb2Tab)
  }
  ;(readOnlyPayload as any).delete = async () => {
    throw createReadOnlyError('delete', isDb2Tab)
  }
  ;(readOnlyPayload as any).updateGlobal = async () => {
    throw createReadOnlyError('updateGlobal', isDb2Tab)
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

  const existing = secondaryCacheByUri.get(normalizedUri)
  if (existing && existing.connection.readyState === 1) {
    return allowEdit ? existing.basePayload : existing.readOnlyPayload
  }

  const pending = pendingSecondaryByUri.get(normalizedUri)
  if (pending) {
    const instance = await pending
    return allowEdit ? instance.basePayload : instance.readOnlyPayload
  }

  const connectPromise = (async () => {
    const instance = await buildSecondaryInstance(primaryPayload, normalizedUri)
    if (existing && existing.connection !== instance.connection) {
      existing.connection.close().catch(() => {})
    }
    secondaryCacheByUri.set(normalizedUri, instance)
    return instance
  })()

  pendingSecondaryByUri.set(normalizedUri, connectPromise)
  try {
    const instance = await connectPromise
    return allowEdit ? instance.basePayload : instance.readOnlyPayload
  } finally {
    if (pendingSecondaryByUri.get(normalizedUri) === connectPromise) {
      pendingSecondaryByUri.delete(normalizedUri)
    }
  }
}

function getHeaderReportSource(req: PayloadRequest): string | null {
  return readHeaderValue(req, 'x-report-source')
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

  const isDb2Tab = isDb2TabRequest(req)
  const settings = await getReportDatabaseSettings(req.payload)
  const cfg = resolveEffectiveRoutingConfig(settings, isDb2Tab)
  if (!cfg.enabled || !cfg.uri) {
    return req
  }

  const headerSource = getHeaderReportSource(req)
  const keys = Array.isArray(reportKey) ? reportKey : [reportKey]
  const shouldUseSecondDb = headerSource
    ? isReportRoutedToSecondDb(settings, headerSource, isDb2Tab) ||
      (headerSource === 'bill-summary' &&
        isReportRoutedToSecondDb(settings, 'accounts-bills', isDb2Tab))
    : keys.some((key) => isReportRoutedToSecondDb(settings, key, isDb2Tab))

  if (!shouldUseSecondDb) {
    return req
  }

  const secondaryPayload = await getSecondaryPayload(req.payload, cfg.uri, cfg.allowEdit)
  return createSecondaryRequest(req, secondaryPayload)
}

export function withReportSecondDb(
  reportKey: ReportDataSourceKey | ReportDataSourceKey[],
  handler: PayloadHandler,
  options?: { requireEdit?: boolean },
): PayloadHandler {
  return async (req: PayloadRequest): Promise<Response> => {
    const isDb2Tab = isDb2TabRequest(req)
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
      const cfg = resolveEffectiveRoutingConfig(settings, isDb2Tab)
      if (!cfg.allowEdit) {
        const msg = createReadOnlyError('edit', isDb2Tab).message
        return Response.json({ error: msg, message: msg }, { status: 403 })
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

    const isDb2Tab = isDb2TabRequest(req)
    const settings = await getReportDatabaseSettings(req.payload)
    const cfg = resolveEffectiveRoutingConfig(settings, isDb2Tab)
    const headerReportSource = getHeaderReportSource(req)

    if (!isCollectionRoutedToSecondDb(settings, collectionSlug, headerReportSource, isDb2Tab)) {
      return args
    }

    if (!cfg.allowEdit && ['create', 'update', 'delete'].includes(operation)) {
      throw new APIError(createReadOnlyError(operation, isDb2Tab).message, 403)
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

    const secondaryPayload = await getSecondaryPayload(req.payload, cfg.uri, cfg.allowEdit)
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
    return { success: false, error: 'Please enter a MongoDB connection string.' }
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
      'raw-material-billings',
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
