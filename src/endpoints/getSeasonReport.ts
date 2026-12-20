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
    client = new MongoClient(uri, { connectTimeoutMS: 10000, serverSelectionTimeoutMS: 10000 })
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
  if (typeof val === 'string' || typeof val === 'number') return String(val).trim()
  if (typeof val === 'object') {
    const obj = val as Record<string, any>
    if (typeof obj.toHexString === 'function') return obj.toHexString()
    if (obj._id) return getRelId(obj._id)
    if (obj.id) return getRelId(obj.id)
    if (obj.value) return getRelId(obj.value)
  }
  return null
}

const parseIdList = (raw: string | null | undefined): Set<string> | null => {
  if (!raw || raw === 'all') return null
  const ids = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return ids.length > 0 ? new Set(ids) : null
}

const toObjectIds = (ids: Set<string> | null) => {
  if (!ids) return null
  const out: any[] = []
  for (const id of ids) {
    if (mongoose.Types.ObjectId.isValid(id)) {
      out.push(new mongoose.Types.ObjectId(id))
    }
    out.push(id)
  }
  return out
}

export const getSeasonReportHandler: PayloadHandler = async (req): Promise<Response> => {
  if (!req.user) {
    return Response.json({ message: 'Unauthorized' }, { status: 401 })
  }
  if (!req.url) {
    return Response.json({ message: 'Invalid URL' }, { status: 400 })
  }

  let body: Record<string, any> = {}
  if (req.method === 'POST') {
    if ((req as any).data && typeof (req as any).data === 'object') {
      body = (req as any).data
    } else if (typeof (req as any).json === 'function') {
      try {
        body = (await (req as any).json()) || {}
      } catch {}
    }
  }

  const url = new URL(req.url)
  const getParam = (k: string) =>
    body[k] !== undefined && body[k] !== null ? String(body[k]) : url.searchParams.get(k)

  const startParam =
    getParam('startDate') ||
    dayjs().tz('Asia/Kolkata').subtract(1, 'year').format('YYYY-MM-DD')
  const endParam = getParam('endDate') || startParam
  const tyStartParam =
    getParam('thisYearStartDate') ||
    dayjs(startParam).add(1, 'year').format('YYYY-MM-DD')
  const tyEndParam =
    getParam('thisYearEndDate') ||
    dayjs(endParam).add(1, 'year').format('YYYY-MM-DD')

  const lastSeasonDbUri = (getParam('lastSeasonDbUri') || '').trim()
  const thisYearDbUri = (getParam('thisYearDbUri') || '').trim()

  const branchFilter = parseIdList(getParam('branch'))
  const deptFilter = parseIdList(getParam('department'))
  const catFilter = parseIdList(getParam('category'))
  const prodFilter = parseIdList(getParam('product'))

  const emptyTotals = {
    requiredQty: 0,
    preparedQty: 0,
    preparedAmount: 0,
    confirmedQty: 0,
    pickedQty: 0,
    receivedQty: 0,
    soldQty: 0,
    soldAmount: 0,
    thisYearPreparedQty: 0,
    thisYearPreparedAmount: 0,
    thisYearReceivedQty: 0,
    thisYearSoldQty: 0,
    thisYearSoldAmount: 0,
  }

  if (!isValidMongoUri(lastSeasonDbUri) && !isValidMongoUri(thisYearDbUri)) {
    return Response.json({
      startDate: startParam,
      endDate: endParam,
      thisYearStartDate: tyStartParam,
      thisYearEndDate: tyEndParam,
      lastSeasonDbName: 'Not Set',
      thisYearDbName: 'Not Set',
      overallTotals: emptyTotals,
      overallRows: [],
      branches: [],
    })
  }

  const lsStart = dayjs.tz(`${startParam} 00:00:00`, 'Asia/Kolkata').toDate()
  const lsEnd = dayjs.tz(`${endParam} 23:59:59.999`, 'Asia/Kolkata').toDate()
  const tyStart = dayjs.tz(`${tyStartParam} 00:00:00`, 'Asia/Kolkata').toDate()
  const tyEnd = dayjs.tz(`${tyEndParam} 23:59:59.999`, 'Asia/Kolkata').toDate()

  try {
    const collections = (req.payload.db as any).collections || {}
    const CategoryModel = collections['categories']
    const ProductModel = collections['products']
    const BranchModel = collections['branches']

    const [categoriesDocs, productsDocs, branchesDocs] = await Promise.all([
      CategoryModel.find({}, { name: 1, department: 1 }).lean(),
      ProductModel.find({}, { name: 1, category: 1 }).lean(),
      BranchModel.find({}, { name: 1 }).lean(),
    ])

    const fetchPeriodData = async (uri: string, s: Date, e: Date) => {
      if (!isValidMongoUri(uri)) {
        return { dbName: 'Not Set', orders: [] as any[], bills: [] as any[] }
      }
      const branchObjIds = toObjectIds(branchFilter)
      const stockQ: any = { deliveryDate: { $gte: s, $lte: e } }
      const billQ: any = { createdAt: { $gte: s, $lte: e }, status: { $ne: 'cancelled' } }
      if (branchObjIds) {
        stockQ.branch = { $in: branchObjIds }
        billQ.branch = { $in: branchObjIds }
      }

      const db = await getMongoDb(uri)
      const [orders, bills] = await Promise.all([
        db.collection('stock-orders').find(stockQ, { projection: { branch: 1, items: 1 } }).toArray(),
        db.collection('billings').find(billQ, { projection: { branch: 1, items: 1 } }).toArray(),
      ])
      return { dbName: db.databaseName, orders, bills }
    }

    const [lsRes, tyRes] = await Promise.all([
      fetchPeriodData(lastSeasonDbUri, lsStart, lsEnd),
      fetchPeriodData(thisYearDbUri, tyStart, tyEnd),
    ])

    if (
      lsRes.orders.length === 0 &&
      lsRes.bills.length === 0 &&
      tyRes.orders.length === 0 &&
      tyRes.bills.length === 0
    ) {
      return Response.json({
        startDate: startParam,
        endDate: endParam,
        thisYearStartDate: tyStartParam,
        thisYearEndDate: tyEndParam,
        lastSeasonDbName: lsRes.dbName,
        thisYearDbName: tyRes.dbName,
        overallTotals: emptyTotals,
        overallRows: [],
        branches: [],
      })
    }

    const categoryMap = new Map<string, any>()
    for (const c of categoriesDocs) categoryMap.set(String(c._id || c.id), c)

    const branchMap = new Map<string, string>()
    for (const b of branchesDocs) {
      branchMap.set(String(b._id || b.id), b.name || String(b._id || b.id))
    }

    const productMap = new Map<string, any>()
    const allowedProductIds = new Set<string>()
    for (const p of productsDocs) {
      const pid = String(p._id || p.id)
      productMap.set(pid, p)

      const catId = getRelId(p.category)
      const catDoc = catId ? categoryMap.get(catId) : null
      const deptId = catDoc ? getRelId(catDoc.department) : null

      if (deptFilter && (!deptId || !deptFilter.has(deptId))) continue
      if (catFilter && (!catId || !catFilter.has(catId))) continue
      if (prodFilter && !prodFilter.has(pid)) continue

      allowedProductIds.add(pid)
    }

    type Row = {
      productId: string
      productName: string
      categoryName: string
      requiredQty: number
      preparedQty: number
      preparedAmount: number
      confirmedQty: number
      pickedQty: number
      receivedQty: number
      soldQty: number
      soldAmount: number
      thisYearPreparedQty: number
      thisYearPreparedAmount: number
      thisYearReceivedQty: number
      thisYearSoldQty: number
      thisYearSoldAmount: number
    }

    const overallMap = new Map<string, Row>()
    const branchStats = new Map<string, Map<string, Row>>()

    const ensureRow = (map: Map<string, Row>, pid: string, fallbackName?: string): Row => {
      if (!map.has(pid)) {
        const p = productMap.get(pid)
        const catId = p ? getRelId(p.category) : null
        const catDoc = catId ? categoryMap.get(catId) : null
        map.set(pid, {
          productId: pid,
          productName: p?.name || fallbackName || pid,
          categoryName: catDoc?.name || '-',
          requiredQty: 0,
          preparedQty: 0,
          preparedAmount: 0,
          confirmedQty: 0,
          pickedQty: 0,
          receivedQty: 0,
          soldQty: 0,
          soldAmount: 0,
          thisYearPreparedQty: 0,
          thisYearPreparedAmount: 0,
          thisYearReceivedQty: 0,
          thisYearSoldQty: 0,
          thisYearSoldAmount: 0,
        })
      }
      return map.get(pid)!
    }

    if (catFilter || prodFilter || deptFilter) {
      for (const pid of allowedProductIds) {
        ensureRow(overallMap, pid)
      }
      if (branchFilter) {
        for (const bid of branchFilter) {
          if (!branchStats.has(bid)) branchStats.set(bid, new Map())
          const bMap = branchStats.get(bid)!
          for (const pid of allowedProductIds) {
            ensureRow(bMap, pid)
          }
        }
      }
    }

    const ingestOrders = (docs: any[], isThisYear: boolean) => {
      for (const order of docs) {
        const bid = getRelId(order.branch) || 'unknown'
        if (branchFilter && !branchFilter.has(bid)) continue
        if (!branchStats.has(bid)) branchStats.set(bid, new Map())
        const bMap = branchStats.get(bid)!

        for (const item of order.items || []) {
          const pid = getRelId(item.product)
          if (!pid || !allowedProductIds.has(pid)) continue

          for (const m of [bMap, overallMap]) {
            const row = ensureRow(m, pid, item.name)
            if (isThisYear) {
              row.thisYearPreparedQty += Number(item.sendingQty) || 0
              row.thisYearPreparedAmount += Number(item.sendingAmount) || 0
              row.thisYearReceivedQty += Number(item.receivedQty) || 0
            } else {
              row.requiredQty += Number(item.requiredQty) || 0
              row.preparedQty += Number(item.sendingQty) || 0
              row.preparedAmount += Number(item.sendingAmount) || 0
              row.confirmedQty += Number(item.confirmedQty) || 0
              row.pickedQty += Number(item.pickedQty) || 0
              row.receivedQty += Number(item.receivedQty) || 0
            }
          }
        }
      }
    }

    const ingestBills = (docs: any[], isThisYear: boolean) => {
      for (const bill of docs) {
        const bid = getRelId(bill.branch) || 'unknown'
        if (branchFilter && !branchFilter.has(bid)) continue
        if (!branchStats.has(bid)) branchStats.set(bid, new Map())
        const bMap = branchStats.get(bid)!

        for (const item of bill.items || []) {
          if (item.status === 'cancelled') continue
          const pid = getRelId(item.product)
          if (!pid || !allowedProductIds.has(pid)) continue

          const qty = Number(item.quantity) || 0
          const amt = Number(item.subtotal) || (Number(item.unitPrice) || 0) * qty
          for (const m of [bMap, overallMap]) {
            const row = ensureRow(m, pid, item.name)
            if (isThisYear) {
              row.thisYearSoldQty = Math.round((row.thisYearSoldQty + qty) * 100) / 100
              row.thisYearSoldAmount = Math.round((row.thisYearSoldAmount + amt) * 100) / 100
            } else {
              row.soldQty = Math.round((row.soldQty + qty) * 100) / 100
              row.soldAmount = Math.round((row.soldAmount + amt) * 100) / 100
            }
          }
        }
      }
    }

    ingestOrders(lsRes.orders, false)
    ingestBills(lsRes.bills, false)
    ingestOrders(tyRes.orders, true)
    ingestBills(tyRes.bills, true)

    const sumTotals = (rows: Row[]) =>
      rows.reduce(
        (acc, r) => ({
          requiredQty: acc.requiredQty + r.requiredQty,
          preparedQty: Math.round((acc.preparedQty + r.preparedQty) * 100) / 100,
          preparedAmount: Math.round((acc.preparedAmount + r.preparedAmount) * 100) / 100,
          confirmedQty: Math.round((acc.confirmedQty + r.confirmedQty) * 100) / 100,
          pickedQty: Math.round((acc.pickedQty + r.pickedQty) * 100) / 100,
          receivedQty: acc.receivedQty + r.receivedQty,
          soldQty: Math.round((acc.soldQty + r.soldQty) * 100) / 100,
          soldAmount: Math.round((acc.soldAmount + r.soldAmount) * 100) / 100,
          thisYearPreparedQty: Math.round((acc.thisYearPreparedQty + r.thisYearPreparedQty) * 100) / 100,
          thisYearPreparedAmount: Math.round((acc.thisYearPreparedAmount + r.thisYearPreparedAmount) * 100) / 100,
          thisYearReceivedQty: acc.thisYearReceivedQty + r.thisYearReceivedQty,
          thisYearSoldQty: Math.round((acc.thisYearSoldQty + r.thisYearSoldQty) * 100) / 100,
          thisYearSoldAmount: Math.round((acc.thisYearSoldAmount + r.thisYearSoldAmount) * 100) / 100,
        }),
        { ...emptyTotals },
      )

    const overallRows = Array.from(overallMap.values()).sort(
      (a, b) => b.soldQty + b.thisYearSoldQty - (a.soldQty + a.thisYearSoldQty),
    )

    const branches = Array.from(branchStats.entries())
      .map(([bid, pMap]) => {
        const rows = Array.from(pMap.values()).sort(
          (a, b) => b.soldQty + b.thisYearSoldQty - (a.soldQty + a.thisYearSoldQty),
        )
        return {
          branchId: bid,
          branchName: branchMap.get(bid) || bid,
          totals: sumTotals(rows),
          rows,
        }
      })
      .filter((b) => b.rows.length > 0)
      .sort((a, b) => a.branchName.localeCompare(b.branchName))

    return Response.json({
      startDate: startParam,
      endDate: endParam,
      thisYearStartDate: tyStartParam,
      thisYearEndDate: tyEndParam,
      lastSeasonDbName: lsRes.dbName,
      thisYearDbName: tyRes.dbName,
      overallTotals: sumTotals(overallRows),
      overallRows,
      branches,
    })
  } catch (error) {
    req.payload.logger.error(error)
    return Response.json({ message: 'Error generating season report' }, { status: 500 })
  }
}
