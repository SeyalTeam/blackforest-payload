import { describe, expect, it } from 'vitest'
import {
  ReportDatabaseSettings,
  syncReportDatabaseCollectionOptions,
} from '../../src/globals/ReportDatabaseSettings'
import {
  createCollectionSecondDbHook,
  isCollectionRoutedToSecondDb,
  isReportRoutedToSecondDb,
  maskMongoUri,
  REPORT_SELECT_OPTIONS,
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
  fetchedAt: Date.now(),
  ...overrides,
})

describe('Report Database Settings & Second DB Routing', () => {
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

  it('routes individual reports, "all" option, and selectAllReports flag', () => {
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

  it('syncs all collections with "all" option into ReportDatabaseSettings', () => {
    syncReportDatabaseCollectionOptions([
      { slug: 'billings', labels: { plural: 'Billings' } },
      { slug: 'messages', labels: { plural: 'Messages' } },
      { slug: 'idempotency-keys', labels: { plural: 'Idempotency Keys' } },
    ])

    const field = ReportDatabaseSettings.fields.find(
      (f) => 'name' in f && f.name === 'selectedCollections',
    ) as { options?: Array<{ label: string; value: string }> } | undefined

    expect(field?.options?.[0]).toEqual({ label: 'All Collections (Select All)', value: 'all' })
    expect(field?.options?.some((o) => o.value === 'billings')).toBe(true)
    expect(field?.options?.some((o) => o.value === 'messages')).toBe(true)
    expect(field?.options?.some((o) => o.value === 'idempotency-keys')).toBe(false)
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
