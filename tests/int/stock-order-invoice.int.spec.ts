import { describe, expect, it, vi } from 'vitest'
import type { PayloadRequest } from 'payload'
import { getReportBranchesHandler } from '@/endpoints/getReportBranches'
import { getStockOrderInvoiceData } from '@/services/reports/stockOrderInvoice'
import { getStockOrderInvoiceHandler } from '@/endpoints/getStockOrderInvoice'

const createMockReq = () => {
  const find = vi.fn(async ({ collection }: { collection: string }) => {
    if (collection === 'stock-orders') {
      return {
        docs: [
          {
            id: 'so1',
            invoiceNumber: 'VVD-STC-261206-01',
            branch: 'branch-vvd',
            company: 'comp-1',
            createdAt: '2026-12-06T03:00:00.000Z',
            deliveryDate: '2026-12-06T08:00:00.000Z',
            items: [
              {
                product: 'prod-cake',
                name: 'Blackforest Cake',
                requiredQty: 10,
                requiredAmount: 1000,
                sendingQty: 8,
                sendingDate: '2026-12-06T05:30:00.000Z',
                sendingUpdatedBy: 'chef-1',
              },
              {
                product: 'prod-unapproved',
                name: 'Unapproved Item',
                requiredQty: 4,
                requiredAmount: 400,
                sendingQty: 0,
              },
            ],
          },
        ],
      }
    }
    if (collection === 'departments') {
      return { docs: [{ id: 'dept-1', name: 'Bakery' }] }
    }
    if (collection === 'categories') {
      return { docs: [{ id: 'cat-1', name: 'Cakes', department: 'dept-1' }] }
    }
    if (collection === 'products') {
      return {
        docs: [
          {
            id: 'prod-cake',
            name: 'Blackforest Cake',
            category: 'cat-1',
            hsnCode: '1905',
            defaultPriceDetails: { price: 100, gst: '5', unit: 'pcs' },
          },
          {
            id: 'prod-unapproved',
            name: 'Unapproved Item',
            category: 'cat-1',
            hsnCode: '1905',
            defaultPriceDetails: { price: 100, gst: '5', unit: 'pcs' },
          },
        ],
      }
    }
    if (collection === 'users') {
      return { docs: [{ id: 'chef-1', name: 'Chef Ravi' }] }
    }
    return { docs: [] }
  })

  const findByID = vi.fn(async ({ collection, id }: { collection: string; id: string }) => {
    if (collection === 'branches' && id === 'branch-vvd') {
      return {
        id: 'branch-vvd',
        name: 'VVD Branch',
        address: 'VVD Road',
        phone: '9999999999',
        email: 'vvd@example.com',
        gst: '33BRANCHGSTIN1Z5',
        gstMode: 'exclusive',
        factoryDiscountPercentage: 25,
        company: {
          id: 'comp-1',
          name: 'Blackforest Factory',
          hqAddress: 'Factory HQ',
          gst: '33FACTORYGSTIN1Z9',
        },
      }
    }
    return null
  })

  const findGlobal = vi.fn(async ({ slug }: { slug: string }) => {
    if (slug === 'factory-settings') {
      return {
        name: 'Blackforest Central Factory',
        address: 'Plot 12, Industrial Estate',
        gst: '33CENTRALFACT1Z8',
        phone: '9876543210',
        email: 'factory@blackforest.com',
        fssaiNumber: '12424001000999',
        bankName: 'HDFC Bank',
        accountNumber: '50200012345678',
        ifscCode: 'HDFC0001234',
        upiId: 'factory@hdfcbank',
      }
    }
    return null
  })

  return {
    user: { id: 'admin-1', role: 'superadmin' },
    query: {},
    payload: {
      find,
      findByID,
      findGlobal,
      logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
    },
  } as unknown as PayloadRequest
}

describe('Branch filtering & Factory Stock Order Invoice', () => {
  it('excludes inactive branches in getReportBranchesHandler', async () => {
    const mockFind = vi.fn().mockResolvedValue({
      docs: [{ id: 'b1', name: 'Active Branch', status: 'active' }],
    })
    const req = {
      query: {},
      user: { id: 'admin-1', role: 'superadmin' },
      payload: { find: mockFind },
    } as unknown as PayloadRequest

    const res = await getReportBranchesHandler(req)
    expect(res.status).toBe(200)
    expect(mockFind).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'branches',
        where: expect.objectContaining({
          status: { not_equals: 'inactive' },
        }),
      }),
    )
  })

  it('computes 25% branch discount and exclusive GST for chef-approved stock order items', async () => {
    const req = createMockReq()
    const invoice = await getStockOrderInvoiceData(req, {
      invoice: 'VVD-STC-261206-01',
    })

    expect(invoice.invoiceNumber).toBe('VVD-STC-261206-01')
    expect(invoice.discountPercentage).toBe(25)
    expect(invoice.chefNames).toEqual(['Chef Ravi'])
    expect(invoice.seller.name).toBe('Blackforest Central Factory')
    expect(invoice.seller.gstin).toBe('33CENTRALFACT1Z8')
    expect(invoice.seller.fssaiNumber).toBe('12424001000999')
    expect(invoice.seller.bankName).toBe('HDFC Bank')
    expect(invoice.items).toHaveLength(1)

    const item = invoice.items[0]
    expect(item.productName).toBe('Blackforest Cake')
    expect(item.qty).toBe(8)
    expect(item.mrpUnitPrice).toBe(100)
    expect(item.discountedUnitPrice).toBe(75)
    expect(item.taxableAmount).toBe(600)
    expect(item.gstRate).toBe(5)
    expect(item.gstAmount).toBe(30)
    expect(item.cgstAmount).toBe(15)
    expect(item.sgstAmount).toBe(15)
    expect(item.lineTotal).toBe(630)

    expect(invoice.totals.totalMrpAmount).toBe(800)
    expect(invoice.totals.totalDiscountAmount).toBe(200)
    expect(invoice.totals.totalTaxableAmount).toBe(600)
    expect(invoice.totals.totalGstAmount).toBe(30)
    expect(invoice.totals.grandTotal).toBe(630)
  })

  it('computes inclusive GST mode accurately when requested', async () => {
    const req = createMockReq()
    const invoice = await getStockOrderInvoiceData(req, {
      invoice: 'VVD-STC-261206-01',
      gstMode: 'inclusive',
    })

    const item = invoice.items[0]
    expect(item.discountedUnitPrice).toBe(75)
    expect(item.lineTotal).toBe(600)
    expect(item.taxableAmount).toBe(571.43)
    expect(item.gstAmount).toBe(28.57)
    expect(item.cgstAmount).toBe(14.28)
    expect(item.sgstAmount).toBe(14.29)
    expect(invoice.totals.grandTotal).toBe(600)
  })

  it('streams a valid PDF from getStockOrderInvoiceHandler when format=pdf', async () => {
    const req = createMockReq()
    ;(req as any).url =
      'http://localhost:3000/api/reports/stock-order/invoice?invoice=VVD-STC-261206-01&format=pdf'

    const res = await getStockOrderInvoiceHandler(req)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('application/pdf')
    const buf = Buffer.from(await res.arrayBuffer())
    expect(buf.subarray(0, 5).toString('utf8')).toBe('%PDF-')
  })
})
