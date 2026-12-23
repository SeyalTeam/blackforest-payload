import type { PayloadHandler } from 'payload'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'
import mongoose from 'mongoose'
import { MongoClient } from 'mongodb'

dayjs.extend(utc)
dayjs.extend(timezone)

const clientCache = new Map<string, MongoClient>()

async function getMongoDb(uri: string) {
  let client = clientCache.get(uri)
  if (!client) {
    client = new MongoClient(uri, { connectTimeoutMS: 8000, serverSelectionTimeoutMS: 8000 })
    await client.connect()
    clientCache.set(uri, client)
  }
  try {
    const withoutProtocol = uri.replace(/^mongodb(\+srv)?:\/\//, '')
    const pathAndQuery = withoutProtocol.split('/')[1]
    if (pathAndQuery) {
      const dbName = pathAndQuery.split('?')[0]?.trim()
      if (dbName) return client.db(dbName)
    }
  } catch {}
  return client.db()
}

const isValidMongoUri = (uri: string) =>
  uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://')

const getRelId = (val: unknown): string | null => {
  if (!val) return null
  if (typeof val === 'string' || typeof val === 'number') {
    const s = String(val).trim()
    return s || null
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, any>
    if (typeof obj.toHexString === 'function') return obj.toHexString()
    if (obj._id) return getRelId(obj._id)
    if (obj.id) return getRelId(obj.id)
    if (obj.value) return getRelId(obj.value)
  }
  return null
}

const extractIds = (val: unknown): string[] => {
  if (!Array.isArray(val)) return []
  const out: string[] = []
  for (const entry of val) {
    const id = getRelId(entry)
    if (id) out.push(id)
  }
  return out
}

const toObjectIds = (ids: Set<string>) => {
  const out: any[] = []
  for (const id of ids) {
    if (mongoose.Types.ObjectId.isValid(id)) {
      out.push(new mongoose.Types.ObjectId(id))
    }
    out.push(id)
  }
  return out
}

export const getChefTargetsHandler: PayloadHandler = async (req): Promise<Response> => {
  if (!req.user) {
    return Response.json({ message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const url = req.url ? new URL(req.url) : null
    const mode = (url?.searchParams.get('mode') || 'all').trim().toLowerCase()
    const paramCatIdsRaw = url?.searchParams.get('categoryIds') || ''
    const paramCatIds = paramCatIdsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    const userId = String(req.user.id || (req.user as any)._id || '')

    // 1. Resolve chef's assigned categories strictly from users document (fallback to query params only if userDoc fails)
    const assignedCatIds = new Set<string>(paramCatIds)
    try {
      const userDoc = await req.payload.findByID({
        collection: 'users',
        id: userId,
        depth: 0,
        overrideAccess: true,
      })
      if (userDoc) {
        const stockCats = extractIds((userDoc as any).stockCategories)
        const kitchenCats = extractIds((userDoc as any).kitchenCategories)
        assignedCatIds.clear()
        if (mode === 'stock') {
          stockCats.forEach((id) => assignedCatIds.add(id))
        } else if (mode === 'kitchen') {
          kitchenCats.forEach((id) => assignedCatIds.add(id))
        } else {
          stockCats.forEach((id) => assignedCatIds.add(id))
          kitchenCats.forEach((id) => assignedCatIds.add(id))
        }
      }
    } catch (_uErr) {}

    // Load active SeasonPlans + catalog metadata in parallel
    const collections = (req.payload.db as any).collections || {}
    const CategoryModel = collections['categories']
    const ProductModel = collections['products']

    const [plansRes, categoriesDocs, productsDocs] = await Promise.all([
      req.payload.find({
        collection: 'season-plans',
        limit: 50,
        depth: 0,
        sort: '-updatedAt',
        overrideAccess: true,
      }),
      CategoryModel.find({}, { name: 1, department: 1 }).lean(),
      ProductModel.find({}, { name: 1, category: 1 }).lean(),
    ])

    const plans = (plansRes.docs || []) as any[]
    const defaultPlansWithTargets = plans.filter(
      (p) => p.isDefault && Array.isArray(p.targets) && p.targets.length > 0,
    )
    const plansWithTargets =
      defaultPlansWithTargets.length > 0
        ? defaultPlansWithTargets
        : plans.filter((p) => Array.isArray(p.targets) && p.targets.length > 0)

    const fallbackPlan =
      plansWithTargets[0] || plans.find((p) => p.isDefault) || plans[0] || null

    if (!fallbackPlan || assignedCatIds.size === 0) {
      return Response.json({
        success: true,
        planId: fallbackPlan ? String(fallbackPlan.id) : null,
        planTitle: fallbackPlan?.title || 'Target',
        targetStartDate: fallbackPlan?.targetStartDate
          ? String(fallbackPlan.targetStartDate).slice(0, 10)
          : null,
        targetEndDate: fallbackPlan?.targetEndDate
          ? String(fallbackPlan.targetEndDate).slice(0, 10)
          : null,
        assignedCategoryCount: assignedCatIds.size,
        totalTargetQty: 0,
        totalProducedQty: 0,
        totalOverallProducedQty: 0,
        categories: [],
        items: [],
      })
    }

    const catMap = new Map<string, any>()
    for (const c of categoriesDocs) {
      catMap.set(String(c._id || c.id), c)
    }

    const prodMap = new Map<string, any>()
    for (const p of productsDocs) {
      prodMap.set(String(p._id || p.id), p)
    }

    // Filter strictly to products that have target > 0 AND belong to chef's assigned categories (+ plan pinned filters)
    const targetEntryByProd = new Map<
      string,
      {
        productId: string
        productName: string
        categoryId: string
        categoryName: string
        targetQty: number
        targetDate: string | null
        notes: string
      }
    >()

    let activePlan: any = fallbackPlan
    for (const plan of plansWithTargets) {
      const pinnedDeptIds = new Set(extractIds(plan.pinnedDepartments))
      const pinnedCatIds = new Set(extractIds(plan.pinnedCategories))
      const pinnedProdIds = new Set(extractIds(plan.pinnedProducts))

      const overallTargetByProd = new Map<
        string,
        { qty: number; targetDate: string | null; notes: string }
      >()
      const branchSumTargetByProd = new Map<
        string,
        { qty: number; targetDate: string | null; notes: string }
      >()

      for (const t of Array.isArray(plan.targets) ? plan.targets : []) {
        const pid = getRelId(t.product)
        if (!pid) continue

        const prodTarget = Number(t.targetProductionQty) || 0
        const legacyTarget = Number(t.targetQty) || 0
        const salesTarget = Number(t.targetSalesQty) || 0
        const resolvedQty =
          prodTarget > 0 ? prodTarget : legacyTarget > 0 ? legacyTarget : salesTarget
        if (resolvedQty <= 0) continue

        const branchId = getRelId(t.branch)
        const tDate = t.targetDate ? String(t.targetDate).slice(0, 10) : null
        const notes = typeof t.notes === 'string' ? t.notes.trim() : ''

        if (!branchId) {
          overallTargetByProd.set(pid, {
            qty: resolvedQty,
            targetDate: tDate,
            notes,
          })
        } else {
          const existing = branchSumTargetByProd.get(pid)
          branchSumTargetByProd.set(pid, {
            qty: (existing?.qty || 0) + resolvedQty,
            targetDate: existing?.targetDate || tDate,
            notes: existing?.notes || notes,
          })
        }
      }

      const candidateProdIds = new Set<string>([
        ...overallTargetByProd.keys(),
        ...branchSumTargetByProd.keys(),
      ])

      let matchedInThisPlan = false
      for (const pid of candidateProdIds) {
        if (targetEntryByProd.has(pid)) continue
        const tInfo = overallTargetByProd.get(pid) || branchSumTargetByProd.get(pid)
        if (!tInfo || tInfo.qty <= 0) continue

        const pDoc = prodMap.get(pid)
        if (!pDoc) continue

        const catId = getRelId(pDoc.category)
        if (!catId || !assignedCatIds.has(catId)) continue

        const catDoc = catMap.get(catId)
        const deptId = catDoc ? getRelId(catDoc.department) : null

        if (pinnedDeptIds.size > 0 && (!deptId || !pinnedDeptIds.has(deptId))) continue
        if (pinnedCatIds.size > 0 && !pinnedCatIds.has(catId)) continue
        if (pinnedProdIds.size > 0 && !pinnedProdIds.has(pid)) continue

        matchedInThisPlan = true
        targetEntryByProd.set(pid, {
          productId: pid,
          productName: pDoc.name || pid,
          categoryId: catId,
          categoryName: catDoc?.name || '-',
          targetQty: Math.round(tInfo.qty * 100) / 100,
          targetDate: tInfo.targetDate,
          notes: tInfo.notes,
        })
      }

      if (matchedInThisPlan && activePlan === fallbackPlan) {
        activePlan = plan
      }
    }

    if (targetEntryByProd.size === 0) {
      return Response.json({
        success: true,
        planId: String(activePlan.id),
        planTitle: activePlan.title || 'Target',
        targetStartDate: activePlan.targetStartDate
          ? String(activePlan.targetStartDate).slice(0, 10)
          : null,
        targetEndDate: activePlan.targetEndDate
          ? String(activePlan.targetEndDate).slice(0, 10)
          : null,
        assignedCategoryCount: assignedCatIds.size,
        totalTargetQty: 0,
        totalProducedQty: 0,
        totalOverallProducedQty: 0,
        categories: [],
        items: [],
      })
    }

    // 3. Resolve date window from plan targetStartDate / targetEndDate
    const nowIst = dayjs().tz('Asia/Kolkata')
    const startYmd = activePlan.targetStartDate
      ? String(activePlan.targetStartDate).slice(0, 10)
      : `${nowIst.year()}-01-01`
    const endYmd = activePlan.targetEndDate
      ? String(activePlan.targetEndDate).slice(0, 10)
      : nowIst.format('YYYY-MM-DD')

    const startDt = dayjs.tz(`${startYmd} 00:00:00`, 'Asia/Kolkata').toDate()
    const endDt = dayjs.tz(`${endYmd} 23:59:59.999`, 'Asia/Kolkata').toDate()

    const targetProdObjIds = toObjectIds(new Set(targetEntryByProd.keys()))
    const thisYearUri =
      typeof activePlan.thisYearDbSource === 'string' &&
      isValidMongoUri(activePlan.thisYearDbSource.trim())
        ? activePlan.thisYearDbSource.trim()
        : ''

    const myProducedByProd = new Map<string, number>()
    const overallProducedByProd = new Map<string, number>()

    const accumulateFromDb = async (dbHandle: {
      findStockOrders: () => Promise<any[]>
      findBillings: () => Promise<any[]>
    }) => {
      const [orders, bills] = await Promise.all([
        mode === 'kitchen' ? Promise.resolve([]) : dbHandle.findStockOrders(),
        mode === 'stock' ? Promise.resolve([]) : dbHandle.findBillings(),
      ])

      for (const order of orders) {
        for (const item of order.items || []) {
          const pid = getRelId(item.product)
          if (!pid || !targetEntryByProd.has(pid)) continue

          const qty = Number(item.sendingQty) || 0
          if (qty <= 0) continue

          overallProducedByProd.set(pid, (overallProducedByProd.get(pid) || 0) + qty)

          const sentBy = getRelId(item.sendingUpdatedBy)
          const confBy = getRelId(item.confirmedUpdatedBy)
          if (sentBy === userId || (!sentBy && confBy === userId)) {
            myProducedByProd.set(pid, (myProducedByProd.get(pid) || 0) + qty)
          }
        }
      }

      for (const bill of bills) {
        for (const item of bill.items || []) {
          if (item.status === 'cancelled') continue
          const pid = getRelId(item.product)
          if (!pid || !targetEntryByProd.has(pid)) continue

          const qty = Number(item.quantity) || 0
          if (qty <= 0) continue

          overallProducedByProd.set(pid, (overallProducedByProd.get(pid) || 0) + qty)

          const prepBy = getRelId(item.preparedBy)
          if (prepBy === userId) {
            myProducedByProd.set(pid, (myProducedByProd.get(pid) || 0) + qty)
          }
        }
      }
    }

    if (thisYearUri) {
      const extDb = await getMongoDb(thisYearUri)
      await accumulateFromDb({
        findStockOrders: () =>
          extDb
            .collection('stock-orders')
            .find(
              {
                deliveryDate: { $gte: startDt, $lte: endDt },
                'items.product': { $in: targetProdObjIds },
              },
              { projection: { items: 1 } },
            )
            .toArray(),
        findBillings: () =>
          extDb
            .collection('billings')
            .find(
              {
                createdAt: { $gte: startDt, $lte: endDt },
                status: { $ne: 'cancelled' },
                'items.product': { $in: targetProdObjIds },
              },
              { projection: { items: 1 } },
            )
            .toArray(),
      })
    } else {
      const StockOrderModel = collections['stock-orders']
      const BillingModel = collections['billings']
      await accumulateFromDb({
        findStockOrders: () =>
          StockOrderModel.find(
            {
              deliveryDate: { $gte: startDt, $lte: endDt },
              'items.product': { $in: targetProdObjIds },
            },
            { items: 1 },
          ).lean(),
        findBillings: () =>
          BillingModel.find(
            {
              createdAt: { $gte: startDt, $lte: endDt },
              status: { $ne: 'cancelled' },
              'items.product': { $in: targetProdObjIds },
            },
            { items: 1 },
          ).lean(),
      })
    }

    const categoriesSeen = new Map<string, string>()
    const items = Array.from(targetEntryByProd.values())
      .map((entry) => {
        categoriesSeen.set(entry.categoryId, entry.categoryName)
        const produced = Math.round((myProducedByProd.get(entry.productId) || 0) * 100) / 100
        const overallProduced =
          Math.round((overallProducedByProd.get(entry.productId) || 0) * 100) / 100
        const remaining = Math.max(0, Math.round((entry.targetQty - produced) * 100) / 100)
        const progressPercent =
          entry.targetQty > 0
            ? Math.min(100, Math.round((produced / entry.targetQty) * 1000) / 10)
            : 0

        return {
          ...entry,
          producedQty: produced,
          overallProducedQty: overallProduced,
          remainingQty: remaining,
          progressPercent,
        }
      })
      .sort((a, b) => {
        const cCmp = a.categoryName.localeCompare(b.categoryName)
        if (cCmp !== 0) return cCmp
        return b.targetQty - a.targetQty
      })

    const totalTargetQty = Math.round(
      items.reduce((s, x) => s + x.targetQty, 0) * 100,
    ) / 100
    const totalProducedQty = Math.round(
      items.reduce((s, x) => s + x.producedQty, 0) * 100,
    ) / 100
    const totalOverallProducedQty = Math.round(
      items.reduce((s, x) => s + x.overallProducedQty, 0) * 100,
    ) / 100

    return Response.json({
      success: true,
      planId: String(activePlan.id),
      planTitle: activePlan.title || 'Target',
      targetStartDate: startYmd,
      targetEndDate: endYmd,
      assignedCategoryCount: assignedCatIds.size,
      totalTargetQty,
      totalProducedQty,
      totalOverallProducedQty,
      categories: Array.from(categoriesSeen.entries()).map(([id, name]) => ({ id, name })),
      items,
    })
  } catch (err) {
    req.payload.logger.error({ msg: 'Error fetching chef targets', err })
    return Response.json({ success: false, message: 'Failed to load chef targets' }, { status: 500 })
  }
}
