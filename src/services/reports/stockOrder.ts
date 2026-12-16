import type { PayloadRequest } from 'payload'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'
import { resolveReportBranchScope } from '../../endpoints/reportScope'

dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.tz.setDefault('Asia/Kolkata')

export type StockOrderReportStat = {
  branchName: string
  stockOrders: number
  liveOrders: number
  totalOrders: number
}

export type StockOrderReportInvoice = {
  invoice: string
  isLive: boolean
  createdAt: string
  deliveryDate?: string
  branchId?: string
  branchName?: string
  discountPercentage?: number
}

export type StockOrderReportDetail = {
  productName: string
  categoryName: string
  departmentName: string
  price: number
  discountedPrice?: number
  discountPercentage?: number
  gstRate?: number
  hsnCode?: string
  unit?: string
  invoiceNumber: string
  ordQty: number
  ordTime: string
  sntQty: number
  sntTime: string
  conQty: number
  conTime: string
  picQty: number
  picTime: string
  recQty: number
  recTime: string
  difQty: number
  branchId?: string
  branchName: string
  branchDisplay: string
  ordUpdatedByName?: string
  sntUpdatedByName?: string
  conUpdatedByName?: string
  picUpdatedByName?: string
  recUpdatedByName?: string
  orderId?: string
  itemId?: string
  itemIndex?: number
  verificationJson?: string | null
}

export type StockOrderChefSummary = {
  chefName: string
  sendingAmount: number
}

export type StockOrderReportResult = {
  startDate: string
  endDate: string
  stats: StockOrderReportStat[]
  totals: {
    stockOrders: number
    liveOrders: number
    totalOrders: number
  }
  details: StockOrderReportDetail[]
  invoiceNumbers: StockOrderReportInvoice[]
  chefSummary: StockOrderChefSummary[]
}

export type StockOrderReportArgs = {
  startDate?: string | null
  endDate?: string | null
  branch?: string | null
  kitchen?: string | null
  department?: string | null
  category?: string | null
  product?: string | null
  chef?: string | null
  status?: string | null
  orderType?: string | null
  invoice?: string | null
}

export const getStockOrderReportData = async (
  req: PayloadRequest,
  args: StockOrderReportArgs = {},
): Promise<StockOrderReportResult> => {
  const { payload } = req

  const startDateStr = args.startDate
  const endDateStr = args.endDate
  const branchFilter = args.branch
  const kitchenFilter = typeof args.kitchen === 'string' ? args.kitchen.trim() : ''
  const departmentFilter = args.department
  const categoryFilter = args.category
  const productFilter = args.product
  const chefFilterRaw = typeof args.chef === 'string' ? args.chef.trim() : ''
  const chefFilterIds =
    chefFilterRaw && chefFilterRaw !== 'all'
      ? chefFilterRaw
          .split(',')
          .map((id) => id.trim())
          .filter((id) => id.length > 0 && id !== 'all')
      : []
  const statusFilter = args.status
  const orderTypeFilter = args.orderType
  const hasExplicitBranchFilter = !!(branchFilter && branchFilter !== 'all')

  const start = startDateStr
    ? dayjs.tz(startDateStr, 'Asia/Kolkata').startOf('day')
    : dayjs().tz('Asia/Kolkata').startOf('day')
  const end = endDateStr
    ? dayjs.tz(endDateStr, 'Asia/Kolkata').endOf('day')
    : dayjs().tz('Asia/Kolkata').endOf('day')

  const { branchIds } = await resolveReportBranchScope(req, branchFilter || undefined)

  let kitchenCategoryIDSet: Set<string> | null = null
  if (kitchenFilter && kitchenFilter !== 'all') {
    const kitchen = await req.payload.findByID({
      collection: 'kitchens',
      id: kitchenFilter,
      depth: 0,
    })

    const kitchenCategoryIDs = Array.isArray(kitchen?.categories)
      ? kitchen.categories
          .map((category) => {
            if (typeof category === 'string') return category
            if (category && typeof category === 'object' && 'id' in category) {
              return String((category as { id?: unknown }).id || '')
            }
            return ''
          })
          .filter((id): id is string => id.length > 0)
      : []

    kitchenCategoryIDSet = new Set(kitchenCategoryIDs)
  }

  // Pre-fetch all branches and build map to avoid depth: 1 on stock-orders
  const branchRes = await req.payload.find({
    collection: 'branches',
    limit: 1000,
    pagination: false,
    depth: 0,
  })
  const branchLookupMap = new Map<string, any>()
  branchRes.docs.forEach((b: any) => {
    branchLookupMap.set(String(b.id), b)
  })

  // Pre-fetch all departments & categories to avoid depth: 2 on products
  const deptRes = await req.payload.find({
    collection: 'departments',
    limit: 1000,
    pagination: false,
    depth: 0,
  })
  const deptMap = new Map<string, string>()
  deptRes.docs.forEach((d: any) => {
    deptMap.set(String(d.id), d.name || '')
  })

  const catRes = await req.payload.find({
    collection: 'categories',
    limit: 1000,
    pagination: false,
    depth: 0,
  })
  const catMap = new Map<string, any>()
  catRes.docs.forEach((c: any) => {
    const deptId = typeof c.department === 'object' ? c.department?.id : c.department
    catMap.set(String(c.id), {
      name: c.name || '',
      departmentId: deptId,
      departmentName: deptId ? deptMap.get(String(deptId)) || 'No Department' : 'No Department',
    })
  })

  // 1. Fetch Stock Orders
  const where: any = {
    deliveryDate: {
      greater_than_equal: start.toISOString(),
      less_than_equal: end.toISOString(),
    },
  }

  if (branchIds) {
    where.branch = { in: branchIds }
  }

  const { docs: orders } = await req.payload.find({
    collection: 'stock-orders',
    where,
    depth: 0,
    limit: 5000,
    pagination: false,
    sort: '-updatedAt',
  })

  // 2. Fetch Products for Lookup
  const productIds = new Set<string>()
  orders.forEach((o) => {
    if (o.items && Array.isArray(o.items)) {
      o.items.forEach((i: any) => {
        const pid = typeof i.product === 'object' ? i.product?.id : i.product
        if (pid) productIds.add(pid)
      })
    }
  })

  const productsQuery: any = {
    limit: 5000,
    pagination: false,
    depth: 0, 
    collection: 'products',
    where: {
      id: { in: Array.from(productIds) },
    },
  }

  if (productFilter && productFilter !== 'all') {
    productsQuery.where = { id: { equals: productFilter } }
  }

  const { docs: products } = await req.payload.find(productsQuery)

  const productMap = new Map<string, any>()
  products.forEach((p: any) => {
    const catId = typeof p.category === 'object' ? p.category?.id : p.category
    const catData = catId ? catMap.get(String(catId)) : null

    productMap.set(p.id, {
      name: p.name,
      price: p.defaultPriceDetails?.price || 0,
      gstRate: Number(p.defaultPriceDetails?.gst || 0) || 0,
      hsnCode: typeof p.hsnCode === 'string' ? p.hsnCode : '',
      unit: typeof p.defaultPriceDetails?.unit === 'string' ? p.defaultPriceDetails.unit : 'pcs',
      branchOverrides: Array.isArray(p.branchOverrides) ? p.branchOverrides : [],
      categoryId: catId,
      categoryName: catData?.name || 'Uncategorized',
      departmentId: catData?.departmentId,
      departmentName: catData?.departmentName || 'No Department',
    })
  })

  const extractUserId = (rawUser: unknown): string => {
    if (typeof rawUser === 'string') return rawUser
    if (rawUser && typeof rawUser === 'object' && 'id' in rawUser) {
      return String((rawUser as { id?: unknown }).id || '')
    }
    return ''
  }

  const updaterUserIds = new Set<string>()
  orders.forEach((order) => {
    const creatorId = extractUserId(order?.createdBy)
    if (creatorId) updaterUserIds.add(creatorId)

    if (!Array.isArray(order.items)) return
    order.items.forEach((item: any) => {
      const sendingUpdaterId = extractUserId(item?.sendingUpdatedBy)
      const confirmedUpdaterId = extractUserId(item?.confirmedUpdatedBy)
      const pickedUpdaterId = extractUserId(item?.pickedUpdatedBy)

      if (sendingUpdaterId) updaterUserIds.add(sendingUpdaterId)
      if (confirmedUpdaterId) updaterUserIds.add(confirmedUpdaterId)
      if (pickedUpdaterId) updaterUserIds.add(pickedUpdaterId)
    })
  })

  const userNameMap = new Map<string, string>()
  if (updaterUserIds.size > 0) {
    const { docs: users } = await payload.find({
      collection: 'users',
      where: {
        id: { in: Array.from(updaterUserIds) },
      },
      limit: 5000,
      pagination: false,
      depth: 0,
    })
    users.forEach((user: any) => {
      if (!user?.id) return
      userNameMap.set(user.id, typeof user.name === 'string' ? user.name : '')
    })
  }

  const resolveUserName = (rawUser: unknown): string => {
    if (rawUser && typeof rawUser === 'object') {
      const maybeName = (rawUser as { name?: unknown }).name
      if (typeof maybeName === 'string' && maybeName.trim()) return maybeName.trim()
    }

    const userId = extractUserId(rawUser)
    if (!userId) return ''
    return (userNameMap.get(userId) || '').trim()
  }

  const shouldUseIncomingStage = (
    currentTime?: string | null,
    incomingTime?: string | null,
    currentName?: string | null,
    incomingName?: string | null,
  ) => {
    if (!incomingTime) return false
    if (!currentTime) return true
    if (dayjs(incomingTime).isAfter(dayjs(currentTime))) return true
    if (dayjs(incomingTime).isSame(dayjs(currentTime)) && !currentName && !!incomingName) return true
    return false
  }

  // 3. Aggregate Data
  const branchMap = new Map<
    string,
    {
      branchName: string
      stockOrders: number
      liveOrders: number
      totalOrders: number
    }
  >()

  const detailsMap = new Map<string, any>()
  const invoiceNumbersMap = new Map<
    string,
    {
      isLive: boolean
      createdAt: string
      deliveryDate?: string
      branchId?: string
      branchName?: string
      discountPercentage?: number
    }
  >()
  const chefSummaryMap = new Map<string, number>()

  orders.forEach((order) => {
    const branchId = typeof order.branch === 'object' ? order.branch?.id : order.branch
    const branchDoc = branchId ? branchLookupMap.get(String(branchId)) : null
    const branchName = typeof order.branch === 'object' ? order.branch?.name : (branchDoc?.name || 'Unknown')
    const branchDiscountPct = Math.min(
      100,
      Math.max(0, Number(branchDoc?.factoryDiscountPercentage || 0) || 0),
    )

    const created = dayjs(order.createdAt).tz('Asia/Kolkata').format('YYYY-MM-DD')
    const delivery = dayjs(order.deliveryDate).tz('Asia/Kolkata').format('YYYY-MM-DD')
    const isLive = delivery === created

    if (orderTypeFilter && orderTypeFilter !== 'all') {
      if (orderTypeFilter === 'stock' && isLive) return
      if (orderTypeFilter === 'live' && !isLive) return
    }

    if (order.invoiceNumber) {
      invoiceNumbersMap.set(order.invoiceNumber, {
        isLive,
        createdAt: order.createdAt,
        deliveryDate: order.deliveryDate,
        branchId: branchId ? String(branchId) : undefined,
        branchName: branchName || 'Unknown',
        discountPercentage: branchDiscountPct,
      })
    }

    if (branchId) {
      if (!branchMap.has(branchId)) {
        branchMap.set(branchId, {
          branchName: branchName || 'Unknown',
          stockOrders: 0,
          liveOrders: 0,
          totalOrders: 0,
        })
      }
      const stat = branchMap.get(branchId)!
      if (isLive) stat.liveOrders++
      else stat.stockOrders++
      stat.totalOrders++
    }

    if (order.items && Array.isArray(order.items)) {
      order.items.forEach((item: any, itemIdx: number) => {
        const prodId = typeof item.product === 'object' ? item.product?.id : item.product
        const productData = productMap.get(prodId)

        if (!productData) return
        if (kitchenCategoryIDSet && !kitchenCategoryIDSet.has(productData.categoryId || '')) return
        if (categoryFilter && categoryFilter !== 'all' && productData.categoryId !== categoryFilter) return
        if (departmentFilter && departmentFilter !== 'all' && productData.departmentId !== departmentFilter) return
        const sendingUpdaterId = extractUserId(item?.sendingUpdatedBy)
        if (chefFilterIds.length > 0 && !chefFilterIds.includes(sendingUpdaterId)) return
        if (statusFilter && statusFilter !== 'all' && item.status !== statusFilter) return

        const ordUpdaterName = resolveUserName(order.createdBy)
        const sntUpdaterName = resolveUserName(item?.sendingUpdatedBy)
        const conUpdaterName = resolveUserName(item?.confirmedUpdatedBy)
        const picUpdaterName = resolveUserName(item?.pickedUpdatedBy)

        const sendingAmount =
          typeof item.sendingAmount === 'number'
            ? item.sendingAmount
            : (item.sendingQty || 0) * (productData.price || 0)
        if (sendingAmount > 0) {
          const fullChefName = sntUpdaterName
          const firstChefName = fullChefName ? fullChefName.split(/\s+/)[0] : 'Unknown'
          chefSummaryMap.set(firstChefName, (chefSummaryMap.get(firstChefName) || 0) + sendingAmount)
        }

        const branchCode = branchName ? branchName.substring(0, 3).toUpperCase() : ''
        const invoiceKey = order.invoiceNumber || 'NO_INVOICE'
        const uniqueKey = `${prodId}__${invoiceKey}`

        if (detailsMap.has(uniqueKey)) {
          const existing = detailsMap.get(uniqueKey)
          existing.ordQty += item.requiredQty || 0
          existing.sntQty += item.sendingQty || 0
          existing.conQty += item.confirmedQty || 0
          existing.picQty += item.pickedQty || 0
          existing.recQty += item.receivedQty || 0
          existing.difQty += item.differenceQty || 0

          if (
            shouldUseIncomingStage(
              existing.ordTime,
              item.requiredDate,
              existing.ordUpdatedByName,
              ordUpdaterName,
            )
          ) {
            existing.ordTime = item.requiredDate
            existing.ordUpdatedByName = ordUpdaterName
          }
          if (
            shouldUseIncomingStage(
              existing.sntTime,
              item.sendingDate,
              existing.sntUpdatedByName,
              sntUpdaterName,
            )
          ) {
            existing.sntTime = item.sendingDate
            existing.sntUpdatedByName = sntUpdaterName
          }
          if (
            shouldUseIncomingStage(
              existing.conTime,
              item.confirmedDate,
              existing.conUpdatedByName,
              conUpdaterName,
            )
          ) {
            existing.conTime = item.confirmedDate
            existing.conUpdatedByName = conUpdaterName
          }
          if (
            shouldUseIncomingStage(
              existing.picTime,
              item.pickedDate,
              existing.picUpdatedByName,
              picUpdaterName,
            )
          ) {
            existing.picTime = item.pickedDate
            existing.picUpdatedByName = picUpdaterName
          }
          if (shouldUseIncomingStage(existing.recTime, item.receivedDate, existing.recUpdatedByName, '')) {
            existing.recTime = item.receivedDate
            existing.recUpdatedByName = ''
          }

          if (branchCode) {
            const currentQty = existing.branchStats.get(branchCode) || 0
            existing.branchStats.set(branchCode, currentQty + (item.requiredQty || 0))
          }
        } else {
          const initialBranchStats = new Map<string, number>()
          if (branchCode) {
            initialBranchStats.set(branchCode, item.requiredQty || 0)
          }

          const overrideGst = branchId && Array.isArray(productData.branchOverrides)
            ? productData.branchOverrides.find((ov: any) => {
                const ovBranchId = typeof ov?.branch === 'object' ? ov.branch?.id : ov?.branch
                return String(ovBranchId || '') === String(branchId)
              })?.gst
            : undefined
          const resolvedGstRate =
            overrideGst != null && overrideGst !== '' && Number(overrideGst) > 0
              ? Number(overrideGst)
              : productData.gstRate || 0
          const discountedPrice = Number(
            ((productData.price || 0) * (1 - branchDiscountPct / 100)).toFixed(2),
          )

          detailsMap.set(uniqueKey, {
            productName: productData.name,
            categoryName: productData.categoryName,
            departmentName: productData.departmentName,
            price: productData.price,
            discountedPrice,
            discountPercentage: branchDiscountPct,
            gstRate: resolvedGstRate,
            hsnCode: productData.hsnCode,
            unit: productData.unit,
            invoiceNumber: order.invoiceNumber,
            ordQty: item.requiredQty || 0,
            ordTime: item.requiredDate,
            sntQty: item.sendingQty || 0,
            sntTime: item.sendingDate,
            conQty: item.confirmedQty || 0,
            conTime: item.confirmedDate,
            picQty: item.pickedQty || 0,
            picTime: item.pickedDate,
            recQty: item.receivedQty || 0,
            recTime: item.receivedDate,
            difQty: item.differenceQty || 0,
            branchId: branchId ? String(branchId) : undefined,
            branchName: branchName,
            branchStats: initialBranchStats,
            ordUpdatedByName: ordUpdaterName,
            sntUpdatedByName: sntUpdaterName,
            conUpdatedByName: conUpdaterName,
            picUpdatedByName: picUpdaterName,
            recUpdatedByName: '',
            orderId: order.id ? String(order.id) : undefined,
            itemId: item?.id ? String(item.id) : item?._id ? String(item._id) : undefined,
            itemIndex: itemIdx,
            verificationJson: item?.verification ? JSON.stringify(item.verification) : null,
          })
        }
      })
    }
  })

  const details = Array.from(detailsMap.values())
    .map((item) => ({
      ...item,
      branchDisplay: Array.from(item.branchStats)
        .map((entry: any) => {
          const [code, qty] = entry
          return `${code} - ${qty}`
        })
        .join(','),
    }))
    .sort((a, b) => {
      const deptCompare = (a.departmentName || '').localeCompare(b.departmentName || '')
      if (deptCompare !== 0) return deptCompare
      const catCompare = (a.categoryName || '').localeCompare(b.categoryName || '')
      if (catCompare !== 0) return catCompare
      return a.productName.localeCompare(b.productName)
    })

  if (!hasExplicitBranchFilter) {
    const { docs: allBranches } = await req.payload.find({
      collection: 'branches',
      where: {
        status: { not_equals: 'inactive' },
        ...(branchIds ? { id: { in: branchIds } } : {}),
      },
      limit: 1000,
      pagination: false,
    })
    allBranches.forEach((b) => {
      if (!branchMap.has(b.id)) {
        branchMap.set(b.id, {
          branchName: b.name || 'Unknown',
          stockOrders: 0,
          liveOrders: 0,
          totalOrders: 0,
        })
      }
    })
  }

  const stats = Array.from(branchMap.values()).sort((a, b) =>
    a.branchName.localeCompare(b.branchName),
  )

  const totals = stats.reduce(
    (acc, curr) => ({
      stockOrders: acc.stockOrders + curr.stockOrders,
      liveOrders: acc.liveOrders + curr.liveOrders,
      totalOrders: acc.totalOrders + curr.totalOrders,
    }),
    { stockOrders: 0, liveOrders: 0, totalOrders: 0 },
  )

  return {
    startDate: start.format('YYYY-MM-DD'),
    endDate: end.format('YYYY-MM-DD'),
    stats,
    totals,
    details,
    invoiceNumbers: Array.from(invoiceNumbersMap.entries())
      .map(([invoice, { isLive, createdAt, deliveryDate, branchId, branchName, discountPercentage }]) => ({
        invoice,
        isLive,
        createdAt,
        deliveryDate,
        branchId,
        branchName,
        discountPercentage,
      }))
      .sort((a, b) => {
        const t1 = new Date(a.createdAt || 0).getTime()
        const t2 = new Date(b.createdAt || 0).getTime()
        return t1 - t2
      }),
    chefSummary: Array.from(chefSummaryMap.entries())
      .map(([chefName, sendingAmount]) => ({
        chefName,
        sendingAmount,
      }))
      .sort((a, b) => a.chefName.localeCompare(b.chefName)),
  }
}
