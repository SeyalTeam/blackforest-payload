import { describe, expect, it } from 'vitest'
import { Db2DashboardGlobal } from '../../src/globals/Db2Dashboard'
import {
  ReportDatabaseSettings,
  syncReportDatabaseCollectionOptions,
} from '../../src/globals/ReportDatabaseSettings'
import {
  createCollectionSecondDbHook,
  isCollectionRoutedToSecondDb,
  isDb2TabRequest,
  isReportRoutedToSecondDb,
  maskMongoUri,
  REPORT_SELECT_OPTIONS,
  resolveEffectiveRoutingConfig,
  type CachedSettings,
} from '../../src/utilities/reportSecondDb'

const baseSettings = (overrides: Partial<CachedSettings> = {}): CachedSettings => ({
  enabled: true,
  allowEdit: false,
  secondDbUri: 'mongodb+srv://admin:secret123@cluster0.mongodb.net/second_db',
  selectAllReports: false,
  selectedReports: new Set<string>(),
  selectAllCollections: false,
  selectedCollections: new Set<string>(),
  currentDbEnabled: true,
  currentDbAllowEdit: false,
  currentDbUri: 'mongodb+srv://admin:secret456@cluster1.mongodb.net/db2_live',
  currentDbSelectAllReports: true,
  currentDbSelectedReports: new Set<string>(),
  currentDbSelectAllCollections: true,
  currentDbSelectedCollections: new Set<string>(),
  fetchedAt: Date.now(),
  ...overrides,
})

describe('Report Database Settings & Second DB / DB 2 Tab Routing', () => {
  it('includes All Reports, Message Chat, and previously missing report options', () => {
    const values = REPORT_SELECT_OPTIONS.map((o) => o.value)
    expect(values).toContain('all')
    expect(values).toContain('messages-chat')
    expect(values).toContain('all-report')
    expect(values).toContain('gst-report')
    expect(values).toContain('chef-report')
    expect(values).toContain('bill-summary')
    expect(values).toContain('bank-statement-upload')
    expect(values).toContain('report-graph')
    expect(values).toContain('work-tasks')
    expect(values).toContain('work-gps')
    expect(values).toContain('cctv-reports')
  })

  it('routes individual reports, "all" option, and selectAllReports flag in Tab 1', () => {
    expect(
      isReportRoutedToSecondDb(
        baseSettings({ selectedReports: new Set(['messages-chat']) }),
        'messages-chat',
      ),
    ).toBe(true)
    expect(
      isReportRoutedToSecondDb(
        baseSettings({ selectedReports: new Set(['messages-chat']) }),
        'expense',
      ),
    ).toBe(false)
    expect(
      isReportRoutedToSecondDb(baseSettings({ selectAllReports: true }), 'expense'),
    ).toBe(true)
    expect(
      isReportRoutedToSecondDb(
        baseSettings({ selectedReports: new Set(['all']) }),
        'gst-report',
      ),
    ).toBe(true)
    expect(
      isReportRoutedToSecondDb(baseSettings({ enabled: false, selectAllReports: true }), 'expense'),
    ).toBe(false)
  })

  it('isolates DB 2 Tab routing (Current DB) from Tab 1 Second DB settings', () => {
    const settings = baseSettings({
      enabled: false,
      allowEdit: false,
      currentDbEnabled: true,
      currentDbAllowEdit: true,
      currentDbSelectAllReports: true,
      currentDbSelectAllCollections: true,
    })

    // Tab 1 stays on Primary DB when Second DB routing is disabled
    expect(isReportRoutedToSecondDb(settings, 'branch-billing', false)).toBe(false)
    expect(isCollectionRoutedToSecondDb(settings, 'billings', null, false)).toBe(false)

    // Tab 2 (/db2/admin) routes to Current DB with its own edit mode & URI
    expect(isReportRoutedToSecondDb(settings, 'branch-billing', true)).toBe(true)
    expect(isCollectionRoutedToSecondDb(settings, 'billings', null, true)).toBe(true)
    const cfgTab2 = resolveEffectiveRoutingConfig(settings, true)
    expect(cfgTab2.uri).toContain('db2_live')
    expect(cfgTab2.allowEdit).toBe(true)

    // Falls back to secondDbUri if currentDbUri is left empty
    const fallbackCfg = resolveEffectiveRoutingConfig(
      baseSettings({ currentDbUri: '' }),
      true,
    )
    expect(fallbackCfg.uri).toContain('second_db')
  })

  it('detects DB 2 Tab requests via header or /db2 referer only', () => {
    expect(isDb2TabRequest(new Headers({ 'x-bf-db-mode': 'db2' }))).toBe(true)
    expect(
      isDb2TabRequest(new Headers({ referer: 'https://admin.theblackforestcakes.com/db2/admin/collections/billings' })),
    ).toBe(true)
    expect(
      isDb2TabRequest(new Headers({ referer: 'https://admin.theblackforestcakes.com/admin/collections/billings' })),
    ).toBe(false)
    expect(isDb2TabRequest(new Headers())).toBe(false)
  })

  it('routes individual collections, all collections, and Message Chat collections', () => {
    expect(
      isCollectionRoutedToSecondDb(
        baseSettings({ selectedCollections: new Set(['billings']) }),
        'billings',
      ),
    ).toBe(true)
    expect(
      isCollectionRoutedToSecondDb(
        baseSettings({ selectedCollections: new Set(['billings']) }),
        'expenses',
      ),
    ).toBe(false)
    expect(
      isCollectionRoutedToSecondDb(baseSettings({ selectAllCollections: true }), 'expenses'),
    ).toBe(true)
    expect(
      isCollectionRoutedToSecondDb(
        baseSettings({ selectedCollections: new Set(['all']) }),
        'products',
      ),
    ).toBe(true)
    expect(
      isCollectionRoutedToSecondDb(
        baseSettings({ selectAllCollections: true }),
        'idempotency-keys',
      ),
    ).toBe(false)

    // Message Chat selection routes message collections automatically
    expect(
      isCollectionRoutedToSecondDb(
        baseSettings({ selectedReports: new Set(['messages-chat']) }),
        'messages',
      ),
    ).toBe(true)
    expect(
      isCollectionRoutedToSecondDb(
        baseSettings({ selectedReports: new Set(['messages-chat']) }),
        'message-threads',
      ),
    ).toBe(true)
  })

  it('syncs all collections with "all" option into both Second DB and Current DB fields', () => {
    syncReportDatabaseCollectionOptions([
      { slug: 'billings', labels: { plural: 'Billings' } },
      { slug: 'messages', labels: { plural: 'Messages' } },
      { slug: 'idempotency-keys', labels: { plural: 'Idempotency Keys' } },
    ])

    const findField = (fields: any[], name: string): any => {
      for (const f of fields) {
        if (f && 'name' in f && f.name === name) return f
        if (f && Array.isArray(f.fields)) {
          const nested = findField(f.fields, name)
          if (nested) return nested
        }
      }
      return undefined
    }

    for (const fieldName of ['selectedCollections', 'currentDbSelectedCollections']) {
      const field = findField(ReportDatabaseSettings.fields as any[], fieldName)
      expect(field?.options?.[0]).toEqual({ label: 'All Collections (Select All)', value: 'all' })
      expect(field?.options?.some((o: any) => o.value === 'billings')).toBe(true)
      expect(field?.options?.some((o: any) => o.value === 'messages')).toBe(true)
      expect(field?.options?.some((o: any) => o.value === 'idempotency-keys')).toBe(false)
    }
  })

  it('registers DB 2 menu item in Settings group', () => {
    expect(Db2DashboardGlobal.slug).toBe('db2-dashboard')
    expect(Db2DashboardGlobal.label).toBe('DB 2')
    expect(Db2DashboardGlobal.admin?.group).toBe('Settings')
  })

  it('masks MongoDB password while preserving URL structure', () => {
    expect(maskMongoUri('mongodb+srv://admin:secret123@cluster0.mongodb.net/second_db')).toBe(
      'mongodb+srv://admin:****@cluster0.mongodb.net/second_db',
    )
    expect(maskMongoUri('mongodb://localhost:27017/second_db')).toBe(
      'mongodb://localhost:27017/second_db',
    )
  })

  it('keeps unauthenticated users read lookups on primary DB', async () => {
    const hook = createCollectionSecondDbHook('users')
    const args = { req: { payload: {}, user: null, context: {} } }
    const result = await hook({
      args: args as any,
      collection: { slug: 'users' } as any,
      context: {} as any,
      operation: 'read',
      req: args.req as any,
    })
    expect(result).toBe(args)
  })
})
