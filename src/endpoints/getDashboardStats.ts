import { PayloadHandler, PayloadRequest } from 'payload'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'
import { Product } from '../payload-types'
import { resolveReportBranchScope, toBranchQueryFilter, toIndexedIdList } from './reportScope'

dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.tz.setDefault('Asia/Kolkata')

export const getDashboardStatsHandler: PayloadHandler = async (
  req: PayloadRequest,
): Promise<Response> => {
  const { payload } = req

  // 0. Parse Query Parameters
  const { startDate, endDate, branch, source, department, category, product } = req.query as {
    startDate?: string
    endDate?: string
    branch?: string
    source?: string
    department?: string
    category?: string
    product?: string
  }

  const normalizedSource =
    source === 'stock-order' || source === 'other-products' ? source : 'all'

  try {
    const { branchIds, errorResponse } = await resolveReportBranchScope(req, branch || null)
    if (errorResponse) return errorResponse
    if (Array.isArray(branchIds) && branchIds.length === 0) {
      return Response.json([])
    }

    // 1. Define Range (Asia/Kolkata day boundaries)
    const start = startDate
      ? dayjs(startDate).tz('Asia/Kolkata').startOf('day')
      : dayjs().tz('Asia/Kolkata').startOf('day')
    const end = endDate
      ? dayjs(endDate).tz('Asia/Kolkata').endOf('day')
      : dayjs().tz('Asia/Kolkata').endOf('day')

    const startISO = start.toDate()
    const endISO = end.toDate()

    // 2. Fetch Products with Filters (Department resolves via Categories)
    const productQuery: any = {
      collection: 'products',
      limit: 0,
      pagination: false,
      depth: 0,
      sort: 'name',
      where: {},
    }

    if (department && department !== 'all') {
      const { docs: deptCategories } = await payload.find({
        collection: 'categories',
        where: { department: { equals: department } },
        limit: 1000,
        pagination: false,
        depth: 0,
      })
      const deptCategoryIds = deptCategories.map((c) => String(c.id)).filter(Boolean)
      if (deptCategoryIds.length === 0) {
        return Response.json([])
      }
      if (category && category !== 'all') {
        if (!deptCategoryIds.includes(String(category))) {
          return Response.json([])
        }
        productQuery.where.category = { equals: category }
      } else {
        productQuery.where.category = { in: deptCategoryIds }
      }
    } else if (category && category !== 'all') {
      productQuery.where.category = { equals: category }
    }

    if (product && product !== 'all') {
      productQuery.where.id = { equals: product }
    }

    const { docs: products } = await payload.find(productQuery)

    // Optimization: If no products found, return empty early
    if (products.length === 0) return Response.json([])

    // 3. Helper for Aggregation Matches
    const commonMatch: any = { status: { $ne: 'cancelled' } }
    if (branchIds && branchIds.length > 0) {
      Object.assign(commonMatch, toBranchQueryFilter(branchIds, 'branch'))
    }

    const hasProductFilter = Boolean(
      (department && department !== 'all') ||
        (category && category !== 'all') ||
        (product && product !== 'all'),
    )
    const targetProductIds = hasProductFilter
      ? products.map((p) => String(p.id)).filter(Boolean)
      : []
    const indexedTargetProductIds = toIndexedIdList(targetProductIds)

    const buildProductMatchStage = (fieldPath: string) =>
      hasProductFilter && indexedTargetProductIds.length > 0 && targetProductIds.length < 2000
        ? [
            {
              $match: {
                [fieldPath]: {
                  $in: indexedTargetProductIds,
                },
              },
            },
          ]
        : []

    const itemProductMatchStage = buildProductMatchStage('items.product')
    const dealerProductMatchStage = buildProductMatchStage('productsList.product')

    // Pre-fetch branch reset dates so carried-forward opening stock respects inventory resets
    const branchQuery: any = {
      collection: 'branches',
      limit: 1000,
      pagination: false,
      depth: 0,
    }
    if (branchIds && branchIds.length > 0) {
      branchQuery.where = { id: { in: branchIds } }
    }
    const { docs: scopedBranches } = await payload.find(branchQuery)

    const branchResetMap = new Map<
      string,
      { inventoryResetTs: number; productResets: Map<string, number> }
    >()
    for (const b of scopedBranches as any[]) {
      const bId = String(b.id)
      const invResetTs = b.inventoryResetDate ? new Date(b.inventoryResetDate).getTime() : 0
      const productResets = new Map<string, number>()
      if (Array.isArray(b.productResets)) {
        for (const pr of b.productResets) {
          const prProdId = typeof pr?.product === 'object' ? String(pr.product?.id || '') : String(pr?.product || '')
          const prTs = pr?.resetDate ? new Date(pr.resetDate).getTime() : 0
          if (prProdId && Number.isFinite(prTs) && prTs > 0) {
            productResets.set(prProdId, prTs)
          }
        }
      }
      branchResetMap.set(bId, {
        inventoryResetTs: Number.isFinite(invResetTs) ? invResetTs : 0,
        productResets,
      })
    }

    const otherProductResetMap = new Map<string, Map<string, number>>()
    for (const pDoc of products as any[]) {
      const pid = String(pDoc.id)
      if (Array.isArray(pDoc.otherProductsResetDates) && pDoc.otherProductsResetDates.length > 0) {
        const bMap = new Map<string, number>()
        for (const r of pDoc.otherProductsResetDates) {
          const rBranchId = typeof r?.branch === 'object' ? String(r.branch?.id || '') : String(r?.branch || '')
          const rTs = r?.resetDate ? new Date(r.resetDate).getTime() : 0
          if (rBranchId && Number.isFinite(rTs) && rTs > 0) {
            bMap.set(rBranchId, rTs)
          }
        }
        if (bMap.size > 0) {
          otherProductResetMap.set(pid, bMap)
        }
      }
    }

    // --- A. Stock Orders Received (range + prior days for carry-forward) ---
    const stockOrderRecPipeline = [
      { $match: { ...commonMatch } },
      { $unwind: '$items' },
      {
        $match: {
          'items.receivedQty': { $gt: 0 },
        },
      },
      {
        $addFields: {
          effectiveRecDate: { $ifNull: ['$items.receivedDate', '$deliveryDate'] },
        },
      },
      {
        $match: {
          effectiveRecDate: { $lte: endISO },
        },
      },
      ...itemProductMatchStage,
      {
        $facet: {
          range: [
            { $match: { effectiveRecDate: { $gte: startISO, $lte: endISO } } },
            {
              $group: {
                _id: {
                  product: '$items.product',
                  branch: '$branch',
                  day: {
                    $dateToString: {
                      format: '%Y-%m-%d',
                      date: '$effectiveRecDate',
                      timezone: 'Asia/Kolkata',
                    },
                  },
                },
                total: { $sum: '$items.receivedQty' },
                maxDate: { $max: '$effectiveRecDate' },
              },
            },
          ],
          prior: [
            { $match: { effectiveRecDate: { $lt: startISO } } },
            {
              $group: {
                _id: {
                  product: '$items.product',
                  branch: '$branch',
                  day: {
                    $dateToString: {
                      format: '%Y-%m-%d',
                      date: '$effectiveRecDate',
                      timezone: 'Asia/Kolkata',
                    },
                  },
                },
                total: { $sum: '$items.receivedQty' },
                maxDate: { $max: '$effectiveRecDate' },
              },
            },
          ],
        },
      },
    ]

    // --- B. Other Products (Dealer Billings) Received (range + prior days) ---
    const dealerBillingRecPipeline = [
      {
        $match: {
          ...commonMatch,
          date: { $lte: endISO },
        },
      },
      { $unwind: '$productsList' },
      {
        $match: {
          'productsList.quantity': { $gt: 0 },
        },
      },
      ...dealerProductMatchStage,
      {
        $facet: {
          range: [
            { $match: { date: { $gte: startISO, $lte: endISO } } },
            {
              $group: {
                _id: {
                  product: '$productsList.product',
                  branch: '$branch',
                  day: {
                    $dateToString: {
                      format: '%Y-%m-%d',
                      date: '$date',
                      timezone: 'Asia/Kolkata',
                    },
                  },
                },
                total: { $sum: '$productsList.quantity' },
                maxDate: { $max: '$date' },
              },
            },
          ],
          prior: [
            { $match: { date: { $lt: startISO } } },
            {
              $group: {
                _id: {
                  product: '$productsList.product',
                  branch: '$branch',
                  day: {
                    $dateToString: {
                      format: '%Y-%m-%d',
                      date: '$date',
                      timezone: 'Asia/Kolkata',
                    },
                  },
                },
                total: { $sum: '$productsList.quantity' },
                maxDate: { $max: '$date' },
              },
            },
          ],
        },
      },
    ]

    // --- C. Billing Quantity (range + prior days) ---
    const billPipeline = [
      {
        $match: {
          ...commonMatch,
          createdAt: { $lte: endISO },
        },
      },
      { $unwind: '$items' },
      {
        $match: {
          'items.status': { $ne: 'cancelled' },
          'items.quantity': { $gt: 0 },
        },
      },
      ...itemProductMatchStage,
      {
        $facet: {
          range: [
            { $match: { createdAt: { $gte: startISO, $lte: endISO } } },
            {
              $group: {
                _id: {
                  product: '$items.product',
                  branch: '$branch',
                  day: {
                    $dateToString: {
                      format: '%Y-%m-%d',
                      date: '$createdAt',
                      timezone: 'Asia/Kolkata',
                    },
                  },
                },
                total: { $sum: '$items.quantity' },
                amount: {
                  $sum: {
                    $ifNull: [
                      '$items.subtotal',
                      { $multiply: ['$items.quantity', { $ifNull: ['$items.unitPrice', 0] }] },
                    ],
                  },
                },
                maxDate: { $max: '$createdAt' },
              },
            },
          ],
          prior: [
            { $match: { createdAt: { $lt: startISO } } },
            {
              $group: {
                _id: {
                  product: '$items.product',
                  branch: '$branch',
                  day: {
                    $dateToString: {
                      format: '%Y-%m-%d',
                      date: '$createdAt',
                      timezone: 'Asia/Kolkata',
                    },
                  },
                },
                total: { $sum: '$items.quantity' },
                maxDate: { $max: '$createdAt' },
              },
            },
          ],
        },
      },
    ]

    const StockOrderModel = payload.db.collections['stock-orders']
    const DealerBillingModel = payload.db.collections['dealer-billings']
    const BillingModel = payload.db.collections['billings']
    const InstockEntryModel = payload.db.collections['instock-entries']

    const instockMatch: any = {
      date: { $gte: startISO, $lte: endISO },
    }
    if (branchIds && branchIds.length > 0) {
      Object.assign(instockMatch, toBranchQueryFilter(branchIds, 'branch'))
    }

    const instockApprovedPipeline = [
      { $match: instockMatch },
      { $unwind: '$items' },
      {
        $match: {
          'items.instock': { $gt: 0 },
          $or: [
            { 'items.status': 'approved' },
            {
              $and: [
                {
                  $or: [
                    { 'items.status': { $exists: false } },
                    { 'items.status': null },
                    { 'items.status': '' },
                  ],
                },
                { status: 'approved' },
              ],
            },
          ],
        },
      },
      ...itemProductMatchStage,
      {
        $project: {
          _id: 0,
          product: '$items.product',
          branch: '$branch',
          qty: '$items.instock',
          ts: { $ifNull: ['$date', '$createdAt'] },
        },
      },
    ]

    const emptyFacet = [{ range: [], prior: [] }]

    // Execute Aggregations (skip unused received source when filtered)
    const [stockOrderFacetRes, dealerBillingFacetRes, billFacetRes, instockAggRes] =
      await Promise.all([
        normalizedSource !== 'other-products' && StockOrderModel
          ? StockOrderModel.aggregate(stockOrderRecPipeline)
          : Promise.resolve(emptyFacet),
        normalizedSource !== 'stock-order' && DealerBillingModel
          ? DealerBillingModel.aggregate(dealerBillingRecPipeline)
          : Promise.resolve(emptyFacet),
        BillingModel ? BillingModel.aggregate(billPipeline) : Promise.resolve(emptyFacet),
        InstockEntryModel ? InstockEntryModel.aggregate(instockApprovedPipeline) : Promise.resolve([]),
      ])

    type StockEvent = { ts: number; kind: 'instock' | 'bill'; qty: number }
    const instockApprovedMap = new Map<string, number>()
    const instockEventsMap = new Map<string, Map<string, StockEvent[]>>()

    for (const row of instockAggRes || []) {
      const pid = row?.product != null ? String(row.product) : ''
      const bid = row?.branch != null ? String(row.branch) : ''
      const qty = Number(row?.qty) || 0
      const ts = row?.ts ? new Date(row.ts).getTime() : 0
      if (!pid || qty <= 0) continue

      instockApprovedMap.set(pid, (instockApprovedMap.get(pid) || 0) + qty)

      if (!bid) continue
      let byBranch = instockEventsMap.get(pid)
      if (!byBranch) {
        byBranch = new Map()
        instockEventsMap.set(pid, byBranch)
      }
      let list = byBranch.get(bid)
      if (!list) {
        list = []
        byBranch.set(bid, list)
      }
      list.push({ ts: Number.isFinite(ts) ? ts : 0, kind: 'instock', qty })
    }

    const realStockMap = new Map<string, number>()
    const instockProductIds = Array.from(instockEventsMap.keys())
    if (instockProductIds.length > 0 && BillingModel) {
      const indexedInstockProductIds = toIndexedIdList(instockProductIds)
      const postCountBills = await BillingModel.aggregate([
        {
          $match: {
            ...commonMatch,
            createdAt: { $gte: startISO, $lte: endISO },
          },
        },
        { $unwind: '$items' },
        {
          $match: {
            'items.status': { $ne: 'cancelled' },
            'items.quantity': { $gt: 0 },
            'items.product': { $in: indexedInstockProductIds },
          },
        },
        {
          $project: {
            _id: 0,
            product: '$items.product',
            branch: '$branch',
            qty: '$items.quantity',
            ts: '$createdAt',
          },
        },
      ])

      for (const billRow of postCountBills || []) {
        const pid = billRow?.product != null ? String(billRow.product) : ''
        const bid = billRow?.branch != null ? String(billRow.branch) : ''
        const qty = Number(billRow?.qty) || 0
        const ts = billRow?.ts ? new Date(billRow.ts).getTime() : 0
        if (!pid || !bid || qty <= 0) continue

        const branchEvents = instockEventsMap.get(pid)?.get(bid)
        if (!branchEvents) continue
        branchEvents.push({ ts: Number.isFinite(ts) ? ts : 0, kind: 'bill', qty })
      }
    }

    for (const [pid, byBranch] of instockEventsMap.entries()) {
      let totalReal = 0
      for (const events of byBranch.values()) {
        events.sort((a, b) => {
          if (a.ts !== b.ts) return a.ts - b.ts
          return a.kind === b.kind ? 0 : a.kind === 'instock' ? -1 : 1
        })

        let branchRunning = 0
        let hasInstock = false
        for (const ev of events) {
          if (ev.kind === 'instock') {
            branchRunning = Math.max(0, branchRunning + ev.qty)
            hasInstock = true
          } else if (hasInstock) {
            branchRunning = Math.max(0, branchRunning - ev.qty)
          }
        }
        totalReal += branchRunning
      }
      realStockMap.set(pid, totalReal)
    }

    const stockOrderFacet = stockOrderFacetRes?.[0] || { range: [], prior: [] }
    const dealerBillingFacet = dealerBillingFacetRes?.[0] || { range: [], prior: [] }
    const billFacet = billFacetRes?.[0] || { range: [], prior: [] }

    // Build per-(product, branch) daily flow maps for both prior days and selected range
    type DailyFlow = { rec: number; bill: number }
    const priorBranchDailyMap = new Map<string, Map<string, Map<string, DailyFlow>>>()
    const rangeBranchDailyMap = new Map<string, Map<string, Map<string, DailyFlow>>>()
    const stockOrderRecMap = new Map<string, number>()
    const dealerBillingRecMap = new Map<string, number>()
    const rangeBillMap = new Map<string, number>()
    const rangeBillAmountMap = new Map<string, number>()
    const priorProductActivitySet = new Set<string>()

    const getStandardResetTs = (branchId: string, productId: string): number => {
      const bReset = branchResetMap.get(branchId)
      if (!bReset) return 0
      return Math.max(bReset.inventoryResetTs, bReset.productResets.get(productId) || 0)
    }

    const getOtherResetTs = (branchId: string, productId: string): number => {
      return otherProductResetMap.get(productId)?.get(branchId) || 0
    }

    const recordDailyFlow = (
      items: any[],
      targetMap: Map<string, Map<string, Map<string, DailyFlow>>>,
      rangeSumMap: Map<string, number> | null,
      kind: 'rec' | 'bill',
      resetGetter: (branchId: string, productId: string) => number,
      markPriorActivity: boolean,
      rangeAmountSumMap: Map<string, number> | null = null,
    ) => {
      for (const row of items) {
        const pid = row?._id?.product != null ? String(row._id.product) : ''
        const bid = row?._id?.branch != null ? String(row._id.branch) : ''
        const day = typeof row?._id?.day === 'string' ? row._id.day : ''
        if (!pid || !bid || !day) continue

        const maxDateTs = row?.maxDate ? new Date(row.maxDate).getTime() : 0
        const resetTs = resetGetter(bid, pid)
        if (resetTs > 0 && maxDateTs <= resetTs) continue

        const qty = Number(row.total) || 0
        if (qty <= 0) continue

        if (markPriorActivity && kind === 'rec') {
          priorProductActivitySet.add(pid)
        }

        if (rangeSumMap) {
          rangeSumMap.set(pid, (rangeSumMap.get(pid) || 0) + qty)
        }
        if (rangeAmountSumMap) {
          const amt = Number(row.amount) || 0
          if (amt > 0) {
            rangeAmountSumMap.set(pid, (rangeAmountSumMap.get(pid) || 0) + amt)
          }
        }

        let byBranch = targetMap.get(pid)
        if (!byBranch) {
          byBranch = new Map()
          targetMap.set(pid, byBranch)
        }
        let byDay = byBranch.get(bid)
        if (!byDay) {
          byDay = new Map()
          byBranch.set(bid, byDay)
        }
        const existing = byDay.get(day) || { rec: 0, bill: 0 }
        if (kind === 'rec') existing.rec += qty
        else existing.bill += qty
        byDay.set(day, existing)
      }
    }

    recordDailyFlow(
      stockOrderFacet.prior || [],
      priorBranchDailyMap,
      null,
      'rec',
      getStandardResetTs,
      true,
    )
    recordDailyFlow(
      dealerBillingFacet.prior || [],
      priorBranchDailyMap,
      null,
      'rec',
      getOtherResetTs,
      true,
    )
    recordDailyFlow(billFacet.prior || [], priorBranchDailyMap, null, 'bill', getStandardResetTs, false)

    recordDailyFlow(
      stockOrderFacet.range || [],
      rangeBranchDailyMap,
      stockOrderRecMap,
      'rec',
      getStandardResetTs,
      false,
    )
    recordDailyFlow(
      dealerBillingFacet.range || [],
      rangeBranchDailyMap,
      dealerBillingRecMap,
      'rec',
      getOtherResetTs,
      false,
    )
    recordDailyFlow(
      billFacet.range || [],
      rangeBranchDailyMap,
      rangeBillMap,
      'bill',
      getStandardResetTs,
      false,
      rangeBillAmountMap,
    )

    // Compute per-product end-of-range Current Stock and Black Stock across all branches
    const endCisMap = new Map<string, number>()
    const endBlackStockMap = new Map<string, number>()
    const allFlowProductIds = new Set<string>([
      ...priorBranchDailyMap.keys(),
      ...rangeBranchDailyMap.keys(),
    ])

    for (const pid of allFlowProductIds) {
      const priorByBranch = priorBranchDailyMap.get(pid)
      const rangeByBranch = rangeBranchDailyMap.get(pid)
      const branchSet = new Set<string>([
        ...(priorByBranch ? Array.from(priorByBranch.keys()) : []),
        ...(rangeByBranch ? Array.from(rangeByBranch.keys()) : []),
      ])

      let totalCis = 0
      let totalBlack = 0

      for (const bid of branchSet) {
        let branchRunning = 0
        const priorDays = priorByBranch?.get(bid)
        if (priorDays) {
          for (const day of Array.from(priorDays.keys()).sort()) {
            const flow = priorDays.get(day)!
            branchRunning = Math.max(0, branchRunning + flow.rec - flow.bill)
          }
        }

        const rangeDays = rangeByBranch?.get(bid)
        if (rangeDays) {
          for (const day of Array.from(rangeDays.keys()).sort()) {
            const flow = rangeDays.get(day)!
            const raw = branchRunning + flow.rec - flow.bill
            if (raw < 0) {
              totalBlack += Math.abs(raw)
              branchRunning = 0
            } else {
              branchRunning = raw
            }
          }
        }

        totalCis += branchRunning
      }

      if (totalCis > 0) endCisMap.set(pid, totalCis)
      if (totalBlack > 0) endBlackStockMap.set(pid, totalBlack)
    }

    const filteredProducts = products.filter((pDoc) => {
      const p = pDoc as Product

      if (normalizedSource === 'stock-order') {
        return p.isStock === true
      }

      if (normalizedSource === 'other-products') {
        return p.isStock !== true
      }

      return true
    })

    const resolveSellingPrice = (p: Product): number => {
      if (branch && branch !== 'all' && Array.isArray(p.branchOverrides)) {
        const override = p.branchOverrides.find((ov: any) => {
          const ovBranch = ov?.branch
          const ovBranchId =
            typeof ovBranch === 'object' && ovBranch !== null
              ? String(ovBranch.id ?? ovBranch._id ?? '')
              : String(ovBranch ?? '')
          return ovBranchId === String(branch)
        })
        const overridePrice = override?.price != null ? Number(override.price) : NaN
        if (Number.isFinite(overridePrice) && overridePrice >= 0) {
          return overridePrice
        }
      }
      const rawDefaultPrice = p.defaultPriceDetails?.price
      const defaultPrice = rawDefaultPrice != null ? Number(rawDefaultPrice) : NaN
      return Number.isFinite(defaultPrice) && defaultPrice >= 0 ? defaultPrice : 0
    }

    // --- Combine Data ---
    const productStats = filteredProducts.map((pDoc) => {
      const p = pDoc as Product
      const pid = String(p.id)

      const rec =
        normalizedSource === 'stock-order'
          ? stockOrderRecMap.get(pid) || 0
          : normalizedSource === 'other-products'
            ? dealerBillingRecMap.get(pid) || 0
            : (stockOrderRecMap.get(pid) || 0) + (dealerBillingRecMap.get(pid) || 0)
      const bill = rangeBillMap.get(pid) || 0
      const cis = endCisMap.get(pid) || 0
      const customStock = instockApprovedMap.get(pid) || 0
      const realStock = realStockMap.get(pid) || 0
      const blackStock = endBlackStockMap.get(pid) || 0
      // Negative/unreceived deficits belong strictly in Black Stock, not Mis Count/Amount
      const mismatchCount = 0
      const sellingPrice = resolveSellingPrice(p)
      const recAmount = rec * sellingPrice
      const cisAmount = cis * sellingPrice
      const customAmount = customStock * sellingPrice
      const realAmount = realStock * sellingPrice
      const rawBillAmount = rangeBillAmountMap.get(pid) || 0
      const billAmount = rawBillAmount > 0 ? rawBillAmount : bill * sellingPrice
      const mismatchAmount = 0
      const blackAmount = blackStock * sellingPrice

      return {
        name: p.name,
        rec: Number(rec.toFixed(2)),
        recAmount: Number(recAmount.toFixed(2)),
        cis: Number(cis.toFixed(2)),
        cisAmount: Number(cisAmount.toFixed(2)),
        customStock: Number(customStock.toFixed(2)),
        customAmount: Number(customAmount.toFixed(2)),
        realStock: Number(realStock.toFixed(2)),
        realAmount: Number(realAmount.toFixed(2)),
        bill: Number(bill.toFixed(2)),
        billAmount: Number(billAmount.toFixed(2)),
        mismatchCount: Number(mismatchCount.toFixed(2)),
        mismatchAmount: Number(mismatchAmount.toFixed(2)),
        blackStock: Number(blackStock.toFixed(2)),
        blackAmount: Number(blackAmount.toFixed(2)),
      }
    })

    return Response.json(productStats)
  } catch (error) {
    payload.logger.error(error)
    return Response.json({ error: String(error) }, { status: 500 })
  }
}
