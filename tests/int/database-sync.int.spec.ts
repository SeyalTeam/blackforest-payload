import { describe, expect, it } from 'vitest'
import { mergeDocumentForUpsert } from '../../src/utilities/databaseSync'

describe('Smart Upsert Database Sync Merge', () => {
  it('syncs Paid from Source DB into Pending Target DB for dealer-billings & raw-material-billings', () => {
    const source = {
      _id: 'bill-1',
      status: 'paid',
      total: 1000,
      paidAmount: 1000,
      payments: [{ amount: 1000, date: '2026-12-18T10:00:00Z' }],
      updatedAt: '2026-12-18T10:00:00Z',
    }
    const target = {
      _id: 'bill-1',
      status: 'pending',
      total: 1000,
      paidAmount: 0,
      payments: [],
      updatedAt: '2026-12-18T08:00:00Z',
    }

    const mergedDealer = mergeDocumentForUpsert('dealer-billings', source, target)
    expect(mergedDealer?.status).toBe('paid')
    expect(mergedDealer?.paidAmount).toBe(1000)
    expect(mergedDealer?.payments).toHaveLength(1)

    const mergedRaw = mergeDocumentForUpsert('raw-material-billings', source, target)
    expect(mergedRaw?.status).toBe('paid')
    expect(mergedRaw?.paidAmount).toBe(1000)
  })

  it('preserves Paid in Target DB when Source DB is still Non-Paid/Pending', () => {
    const source = {
      _id: 'bill-2',
      status: 'pending',
      total: 2500,
      paidAmount: 0,
      payments: [],
      updatedAt: '2026-12-18T11:00:00Z',
    }
    const target = {
      _id: 'bill-2',
      status: 'paid',
      total: 2500,
      paidAmount: 2500,
      payments: [{ amount: 2500, date: '2026-12-18T09:00:00Z' }],
      verification: {
        overallStatus: 'verified',
        accountant: { status: 'verified' },
        manager: { status: 'verified' },
        watcher: { status: 'verified' },
      },
      updatedAt: '2026-12-18T09:00:00Z',
    }

    const mergedDealer = mergeDocumentForUpsert('dealer-billings', source, target)
    expect(mergedDealer?.status).toBe('paid')
    expect(mergedDealer?.paidAmount).toBe(2500)
    expect(mergedDealer?.payments).toHaveLength(1)
    expect(mergedDealer?.verification?.overallStatus).toBe('verified')

    const mergedRaw = mergeDocumentForUpsert('raw-material-billings', source, target)
    expect(mergedRaw?.status).toBe('paid')
    expect(mergedRaw?.paidAmount).toBe(2500)
  })

  it('updates stale ordered/completed billings to settled from Source DB while preserving verification', () => {
    const source = {
      _id: 'b-100',
      invoiceNumber: 'ETP-20261218-004',
      status: 'settled',
      totalAmount: 515,
      paymentMethod: 'cash',
      updatedAt: '2026-12-18T05:42:57.366Z',
    }
    const target = {
      _id: 'b-100',
      invoiceNumber: 'ETP-20261218-004',
      status: 'ordered',
      totalAmount: 515,
      paymentMethod: 'cash',
      verificationStatus: 'verified',
      updatedAt: '2026-12-18T04:56:43.351Z',
    }

    const merged = mergeDocumentForUpsert('billings', source, target)
    expect(merged?.status).toBe('settled')
    expect(merged?.verificationStatus).toBe('verified')
  })

  it('does not downgrade a newer settled billing in Target DB back to ordered', () => {
    const source = {
      _id: 'b-101',
      status: 'ordered',
      updatedAt: '2026-12-18T04:00:00Z',
    }
    const target = {
      _id: 'b-101',
      status: 'settled',
      updatedAt: '2026-12-18T06:00:00Z',
    }

    expect(mergeDocumentForUpsert('billings', source, target)).toBeNull()
  })

  it('updates stock-orders item statuses when Source DB is newer and preserves newer Target DB orders', () => {
    const sourceNewer = {
      _id: 'so-1',
      items: [{ id: 'i1', status: 'picked' }],
      updatedAt: '2026-12-19T05:00:00Z',
    }
    const targetOlder = {
      _id: 'so-1',
      items: [{ id: 'i1', status: 'ordered' }],
      updatedAt: '2026-12-18T16:00:00Z',
    }
    const merged = mergeDocumentForUpsert('stock-orders', sourceNewer, targetOlder)
    expect(merged?.items?.[0]?.status).toBe('picked')

    const sourceOlder = {
      _id: 'so-2',
      items: [{ id: 'i1', status: 'ordered' }],
      updatedAt: '2026-12-18T10:00:00Z',
    }
    const targetNewer = {
      _id: 'so-2',
      items: [{ id: 'i1', status: 'received' }],
      updatedAt: '2026-12-18T15:00:00Z',
    }
    expect(mergeDocumentForUpsert('stock-orders', sourceOlder, targetNewer)).toBeNull()
  })
})
