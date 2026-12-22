import type { PayloadRequest } from 'payload'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'
import { resolveReportBranchScope } from '../../endpoints/reportScope'

dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.tz.setDefault('Asia/Kolkata')

export type StockOrderInvoiceQtyBasis =
  | 'sending'
  | 'confirmed'
  | 'picked'
  | 'received'
  | 'ordered'

export type StockOrderInvoiceGstMode = 'inclusive' | 'exclusive'

export type StockOrderInvoiceArgs = {
  invoice?: string | null
  branch?: string | null
  startDate?: string | null
  endDate?: string | null
  kitchen?: string | null
  department?: string | null
  category?: string | null
  product?: string | null
  chef?: string | null
  orderType?: string | null
  qtyBasis?: string | null
  gstMode?: string | null
}

export type StockOrderInvoiceLineItem = {
  productId: string
  productName: string
  categoryName: string
  departmentName: string
  hsnCode: string
  unit: string
  qty: number
  mrpUnitPrice: number
  discountPercentage: number
  discountedUnitPrice: number
  mrpLineTotal: number
  discountAmount: number
  gstRate: number
  taxableAmount: number
  gstAmount: number
  cgstAmount: number
  sgstAmount: number
  lineTotal: number
  chefNames: string[]
}

export type StockOrderInvoiceGstSummaryRow = {
  gstRate: number
  taxableAmount: number
  cgstAmount: number
  sgstAmount: number
  gstAmount: number
}

export type StockOrderInvoiceData = {
  invoiceNumber: string
  isConsolidated: boolean
  orderCount: number
  includedOrderNumbers: string[]
  orderDate: string
  deliveryDate: string
  approvedDate: string
  qtyBasis: StockOrderInvoiceQtyBasis
  gstMode: StockOrderInvoiceGstMode
  branchDefaultGstMode: StockOrderInvoiceGstMode
  discountPercentage: number
  chefNames: string[]
  seller: {
    name: string
    address: string
    gstin: string
    phone?: string
    email?: string
    fssaiNumber?: string
    bankName?: string
    accountNumber?: string
    ifscCode?: string
    upiId?: string
  }
  buyer: {
    branchId: string
    name: string
    address: string
    phone: string
    email: string
    gstin: string
  }
  items: StockOrderInvoiceLineItem[]
  gstSummary: StockOrderInvoiceGstSummaryRow[]
  totals: {
    totalLines: number
    totalQty: number
    totalMrpAmount: number
    totalDiscountAmount: number
    totalTaxableAmount: number
    totalCgstAmount: number
    totalSgstAmount: number
    totalGstAmount: number
    totalBeforeRoundOff: number
    roundOffAmount: number
    grandTotal: number
  }
}

const roundMoney = (value: number): number => Number(value.toFixed(2))
const toFinite = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return 0
}
const clampPercent = (value: unknown): number => Math.min(100, Math.max(0, toFinite(value)))
const toPaise = (value: number): number => Math.max(0, Math.round(toFinite(value) * 100))
const fromPaise = (paise: number): number => roundMoney(Math.max(0, paise) / 100)

const extractId = (raw: unknown): string => {
  if (!raw) return ''
  if (typeof raw === 'string') return raw.trim()
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw)
  if (typeof raw === 'object' && raw !== null) {
    const obj = raw as Record<string, unknown>
    if (obj.id != null) return extractId(obj.id)
    if (obj._id != null) return extractId(obj._id)
    if (obj.value != null) return extractId(obj.value)
    if (typeof (obj as { toHexString?: () => string }).toHexString === 'function') {
      return (obj as { toHexString: () => string }).toHexString()
    }
  }
  return ''
}

const normalizeQtyBasis = (raw?: string | null): StockOrderInvoiceQtyBasis => {
  switch (raw) {
    case 'confirmed':
    case 'picked':
    case 'received':
    case 'ordered':
      return raw
    default:
      return 'confirmed'
  }
}

const getItemQtyForBasis = (item: any, basis: StockOrderInvoiceQtyBasis): number => {
  switch (basis) {
    case 'confirmed':
      return toFinite(item?.confirmedQty)
    case 'picked':
      return toFinite(item?.pickedQty)
    case 'received':
      return toFinite(item?.receivedQty)
    case 'ordered':
      return toFinite(item?.requiredQty)
    case 'sending':
    default:
      return toFinite(item?.sendingQty)
  }
}

const getProductGstRate = (product: any, branchId: string): number => {
  if (!product) return 0
  let gstRate = clampPercent(product?.defaultPriceDetails?.gst)
  if (branchId && Array.isArray(product?.branchOverrides)) {
    const override = product.branchOverrides.find(
      (ov: any) => extractId(ov?.branch) === branchId,
    )
    if (override?.gst != null && override.gst !== '' && toFinite(override.gst) > 0) {
      gstRate = clampPercent(override.gst)
    }
  }
  return gstRate
}

export const getStockOrderInvoiceData = async (
  req: PayloadRequest,
  args: StockOrderInvoiceArgs = {},
): Promise<StockOrderInvoiceData> => {
  const { payload } = req
  const invoiceFilter = typeof args.invoice === 'string' ? args.invoice.trim() : ''
  const branchParam = typeof args.branch === 'string' ? args.branch.trim() : ''
  const kitchenFilter = typeof args.kitchen === 'string' ? args.kitchen.trim() : ''
  const departmentFilter = typeof args.department === 'string' ? args.department.trim() : ''
  const categoryFilter = typeof args.category === 'string' ? args.category.trim() : ''
  const productFilter = typeof args.product === 'string' ? args.product.trim() : ''
  const orderTypeFilter = typeof args.orderType === 'string' ? args.orderType.trim() : ''
  const chefFilterRaw = typeof args.chef === 'string' ? args.chef.trim() : ''
  const chefFilterIds =
    chefFilterRaw && chefFilterRaw !== 'all'
      ? chefFilterRaw
          .split(',')
          .map((id) => id.trim())
          .filter((id) => id.length > 0 && id !== 'all')
      : []

  const qtyBasis = normalizeQtyBasis(args.qtyBasis)

  const { branchIds } = await resolveReportBranchScope(
    req,
    branchParam && branchParam !== 'all' ? branchParam : undefined,
  )

  const where: any = {}
  if (invoiceFilter) {
    where.invoiceNumber = { equals: invoiceFilter }
    if (branchIds) {
      where.branch = { in: branchIds }
    }
  } else {
    const start = args.startDate
      ? dayjs.tz(args.startDate, 'Asia/Kolkata').startOf('day')
      : dayjs().tz('Asia/Kolkata').startOf('day')
    const end = args.endDate
      ? dayjs.tz(args.endDate, 'Asia/Kolkata').endOf('day')
      : dayjs().tz('Asia/Kolkata').endOf('day')

    where.deliveryDate = {
      greater_than_equal: start.toISOString(),
      less_than_equal: end.toISOString(),
    }

    if (branchIds && branchIds.length > 0) {
      where.branch = { in: branchIds }
    } else if (branchParam && branchParam !== 'all') {
      where.branch = { equals: branchParam }
    }
  }

  const { docs: rawOrders } = await payload.find({
    collection: 'stock-orders',
    where,
    depth: 0,
    limit: 2000,
    pagination: false,
    sort: 'createdAt',
  })

  const filteredOrders = rawOrders.filter((order: any) => {
    if (!orderTypeFilter || orderTypeFilter === 'all') return true
    const created = dayjs(order.createdAt).tz('Asia/Kolkata').format('YYYY-MM-DD')
    const delivery = dayjs(order.deliveryDate).tz('Asia/Kolkata').format('YYYY-MM-DD')
    const isLive = delivery === created
    if (orderTypeFilter === 'stock' && isLive) return false
    if (orderTypeFilter === 'live' && !isLive) return false
    return true
  })

  if (filteredOrders.length === 0) {
    throw new Error(
      invoiceFilter
        ? `Stock order invoice "${invoiceFilter}" not found.`
        : 'No stock orders found for the selected branch and date range.',
    )
  }

  const distinctBranchIds = Array.from(
    new Set(filteredOrders.map((o: any) => extractId(o.branch)).filter(Boolean)),
  )

  if (!invoiceFilter && distinctBranchIds.length > 1 && (!branchParam || branchParam === 'all')) {
    throw new Error(
      'Multiple branches found. Please select a specific branch or stock order invoice.',
    )
  }

  const targetBranchId = distinctBranchIds[0] || branchParam
  if (!targetBranchId) {
    throw new Error('Unable to determine target branch for this stock order invoice.')
  }

  const [branchDoc, factorySettings]: [any, any] = await Promise.all([
    payload
      .findByID({
        collection: 'branches',
        id: targetBranchId,
        depth: 1,
        overrideAccess: true,
      })
      .catch(() => null),
    typeof (payload as any).findGlobal === 'function'
      ? (payload as any)
          .findGlobal({
            slug: 'factory-settings',
            depth: 1,
            overrideAccess: true,
          })
          .catch(() => null)
      : Promise.resolve(null),
  ])

  let factoryCompanyDoc: any =
    typeof factorySettings?.company === 'object' && factorySettings?.company !== null
      ? factorySettings.company
      : null

  if (!factoryCompanyDoc) {
    const factoryCompanyId = extractId(factorySettings?.company)
    if (factoryCompanyId) {
      factoryCompanyDoc = await payload
        .findByID({
          collection: 'companies',
          id: factoryCompanyId,
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => null)
    }
  }

  const orderCompanyId = extractId(filteredOrders[0]?.company)
  let companyDoc: any =
    typeof branchDoc?.company === 'object' && branchDoc?.company !== null
      ? branchDoc.company
      : null

  if (!companyDoc) {
    const companyId = extractId(branchDoc?.company) || orderCompanyId
    if (companyId) {
      companyDoc = await payload
        .findByID({
          collection: 'companies',
          id: companyId,
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => null)
    }
  }

  let kitchenCategoryIDSet: Set<string> | null = null
  if (kitchenFilter && kitchenFilter !== 'all') {
    const kitchen = await payload
      .findByID({
        collection: 'kitchens',
        id: kitchenFilter,
        depth: 0,
      })
      .catch(() => null)
    if (kitchen && Array.isArray(kitchen.categories)) {
      kitchenCategoryIDSet = new Set(
        kitchen.categories.map((c: unknown) => extractId(c)).filter(Boolean),
      )
    }
  }

  const [deptRes, catRes] = await Promise.all([
    payload.find({ collection: 'departments', limit: 1000, pagination: false, depth: 0 }),
    payload.find({ collection: 'categories', limit: 1000, pagination: false, depth: 0 }),
  ])

  const deptMap = new Map<string, string>()
  deptRes.docs.forEach((d: any) => {
    deptMap.set(String(d.id), d.name || '')
  })

  const catMap = new Map<string, { name: string; departmentId: string; departmentName: string }>()
  catRes.docs.forEach((c: any) => {
    const deptId = extractId(c.department)
    catMap.set(String(c.id), {
      name: c.name || '',
      departmentId: deptId,
      departmentName: deptId ? deptMap.get(deptId) || 'No Department' : 'No Department',
    })
  })

  const productIds = new Set<string>()
  const userIds = new Set<string>()
  filteredOrders.forEach((order: any) => {
    const creatorId = extractId(order.createdBy)
    if (creatorId) userIds.add(creatorId)
    if (!Array.isArray(order.items)) return
    order.items.forEach((item: any) => {
      const pid = extractId(item.product)
      if (pid) productIds.add(pid)
      const sUid = extractId(item.sendingUpdatedBy)
      const cUid = extractId(item.confirmedUpdatedBy)
      const pUid = extractId(item.pickedUpdatedBy)
      if (sUid) userIds.add(sUid)
      if (cUid) userIds.add(cUid)
      if (pUid) userIds.add(pUid)
    })
  })

  const [productsRes, usersRes] = await Promise.all([
    productIds.size > 0
      ? payload.find({
          collection: 'products',
          where: { id: { in: Array.from(productIds) } },
          limit: productIds.size,
          pagination: false,
          depth: 0,
        })
      : Promise.resolve({ docs: [] as any[] }),
    userIds.size > 0
      ? payload.find({
          collection: 'users',
          where: { id: { in: Array.from(userIds) } },
          limit: userIds.size,
          pagination: false,
          depth: 0,
        })
      : Promise.resolve({ docs: [] as any[] }),
  ])

  const productMap = new Map<string, any>()
  productsRes.docs.forEach((p: any) => {
    productMap.set(String(p.id), p)
  })

  const userMap = new Map<string, string>()
  usersRes.docs.forEach((u: any) => {
    userMap.set(String(u.id), typeof u.name === 'string' && u.name.trim() ? u.name.trim() : u.email || '')
  })

  const discountPercentage = clampPercent(branchDoc?.factoryDiscountPercentage ?? 0)
  const branchDefaultGstMode: StockOrderInvoiceGstMode =
    factorySettings?.gstMode === 'exclusive' || branchDoc?.gstMode === 'exclusive'
      ? 'exclusive'
      : 'inclusive'
  const effectiveGstMode: StockOrderInvoiceGstMode =
    args.gstMode === 'inclusive' || args.gstMode === 'exclusive'
      ? args.gstMode
      : branchDefaultGstMode

  const aggregatedLines = new Map<
    string,
    {
      productId: string
      productName: string
      categoryName: string
      departmentName: string
      hsnCode: string
      unit: string
      qty: number
      mrpUnitPrice: number
      gstRate: number
      chefNames: Set<string>
    }
  >()

  const allChefNames = new Set<string>()
  const includedOrderNumbers: string[] = []
  let earliestOrderDate = ''
  let latestDeliveryDate = ''
  let latestApprovedDate = ''

  for (const order of filteredOrders as any[]) {
    if (extractId(order.branch) !== targetBranchId) continue
    if (order.invoiceNumber) includedOrderNumbers.push(String(order.invoiceNumber))
    if (order.createdAt && (!earliestOrderDate || order.createdAt < earliestOrderDate)) {
      earliestOrderDate = order.createdAt
    }
    if (order.deliveryDate && (!latestDeliveryDate || order.deliveryDate > latestDeliveryDate)) {
      latestDeliveryDate = order.deliveryDate
    }

    if (!Array.isArray(order.items)) continue

    for (const item of order.items) {
      const pid = extractId(item.product)
      if (!pid) continue
      if (productFilter && productFilter !== 'all' && pid !== productFilter) continue

      const product = productMap.get(pid)
      const catId = extractId(product?.category)
      const catData = catId ? catMap.get(catId) : null

      if (kitchenCategoryIDSet && !kitchenCategoryIDSet.has(catId)) continue
      if (categoryFilter && categoryFilter !== 'all' && catId !== categoryFilter) continue
      if (
        departmentFilter &&
        departmentFilter !== 'all' &&
        catData?.departmentId !== departmentFilter
      ) {
        continue
      }

      const sendingUserId = extractId(item.sendingUpdatedBy)
      if (chefFilterIds.length > 0 && !chefFilterIds.includes(sendingUserId)) continue

      const qty = getItemQtyForBasis(item, qtyBasis)
      if (qty <= 0) continue

      const stageDate =
        qtyBasis === 'confirmed'
          ? item.confirmedDate || item.sendingDate
          : qtyBasis === 'picked'
            ? item.pickedDate || item.confirmedDate
            : qtyBasis === 'received'
              ? item.receivedDate || item.pickedDate
              : item.sendingDate
      if (stageDate && (!latestApprovedDate || stageDate > latestApprovedDate)) {
        latestApprovedDate = stageDate
      }

      const stageUserId =
        qtyBasis === 'confirmed'
          ? extractId(item.confirmedUpdatedBy) || sendingUserId
          : qtyBasis === 'picked'
            ? extractId(item.pickedUpdatedBy) || extractId(item.confirmedUpdatedBy)
            : sendingUserId
      const chefName = stageUserId ? userMap.get(stageUserId) || '' : ''
      if (chefName) allChefNames.add(chefName)

      let mrpUnitPrice = toFinite(product?.defaultPriceDetails?.price)
      if (mrpUnitPrice <= 0) {
        const reqQty = toFinite(item.requiredQty)
        const reqAmt = toFinite(item.requiredAmount)
        if (reqQty > 0 && reqAmt > 0) {
          mrpUnitPrice = roundMoney(reqAmt / reqQty)
        }
      }

      const gstRate = getProductGstRate(product, targetBranchId)
      const hsnCode = typeof product?.hsnCode === 'string' ? product.hsnCode.trim() : ''
      const unit =
        typeof product?.defaultPriceDetails?.unit === 'string'
          ? product.defaultPriceDetails.unit
          : 'pcs'

      const existing = aggregatedLines.get(pid)
      if (existing) {
        existing.qty += qty
        if (chefName) existing.chefNames.add(chefName)
      } else {
        const chefs = new Set<string>()
        if (chefName) chefs.add(chefName)
        aggregatedLines.set(pid, {
          productId: pid,
          productName: product?.name || item.name || 'Product',
          categoryName: catData?.name || 'Uncategorized',
          departmentName: catData?.departmentName || 'No Department',
          hsnCode,
          unit,
          qty,
          mrpUnitPrice,
          gstRate,
          chefNames: chefs,
        })
      }
    }
  }

  let totalQty = 0
  let totalMrpInPaise = 0
  let totalDiscountInPaise = 0
  let totalTaxableInPaise = 0
  let totalCgstInPaise = 0
  let totalSgstInPaise = 0
  let totalGstInPaise = 0
  let totalLineInPaise = 0

  const gstSlabMap = new Map<
    number,
    { taxableInPaise: number; cgstInPaise: number; sgstInPaise: number; gstInPaise: number }
  >()

  const items: StockOrderInvoiceLineItem[] = Array.from(aggregatedLines.values())
    .sort((a, b) => {
      const deptCmp = a.departmentName.localeCompare(b.departmentName)
      if (deptCmp !== 0) return deptCmp
      const catCmp = a.categoryName.localeCompare(b.categoryName)
      if (catCmp !== 0) return catCmp
      return a.productName.localeCompare(b.productName)
    })
    .map((line) => {
      const discountedUnitPrice = roundMoney(line.mrpUnitPrice * (1 - discountPercentage / 100))
      const mrpLineInPaise = toPaise(line.mrpUnitPrice * line.qty)
      const discountedLineInPaise = toPaise(discountedUnitPrice * line.qty)
      const discountLineInPaise = Math.max(0, mrpLineInPaise - discountedLineInPaise)

      let taxableInPaise = 0
      let gstInPaise = 0
      let lineTotalInPaise = 0

      if (effectiveGstMode === 'exclusive') {
        taxableInPaise = discountedLineInPaise
        gstInPaise =
          line.gstRate > 0 ? Math.max(0, Math.round((taxableInPaise * line.gstRate) / 100)) : 0
        lineTotalInPaise = taxableInPaise + gstInPaise
      } else {
        lineTotalInPaise = discountedLineInPaise
        taxableInPaise =
          line.gstRate > 0
            ? Math.min(
                lineTotalInPaise,
                Math.max(0, Math.round((lineTotalInPaise * 100) / (100 + line.gstRate))),
              )
            : lineTotalInPaise
        gstInPaise = lineTotalInPaise - taxableInPaise
      }

      const cgstInPaise = Math.floor(gstInPaise / 2)
      const sgstInPaise = gstInPaise - cgstInPaise

      totalQty += line.qty
      totalMrpInPaise += mrpLineInPaise
      totalDiscountInPaise += discountLineInPaise
      totalTaxableInPaise += taxableInPaise
      totalCgstInPaise += cgstInPaise
      totalSgstInPaise += sgstInPaise
      totalGstInPaise += gstInPaise
      totalLineInPaise += lineTotalInPaise

      const slab = gstSlabMap.get(line.gstRate) || {
        taxableInPaise: 0,
        cgstInPaise: 0,
        sgstInPaise: 0,
        gstInPaise: 0,
      }
      slab.taxableInPaise += taxableInPaise
      slab.cgstInPaise += cgstInPaise
      slab.sgstInPaise += sgstInPaise
      slab.gstInPaise += gstInPaise
      gstSlabMap.set(line.gstRate, slab)

      return {
        productId: line.productId,
        productName: line.productName,
        categoryName: line.categoryName,
        departmentName: line.departmentName,
        hsnCode: line.hsnCode,
        unit: line.unit,
        qty: roundMoney(line.qty),
        mrpUnitPrice: roundMoney(line.mrpUnitPrice),
        discountPercentage,
        discountedUnitPrice,
        mrpLineTotal: fromPaise(mrpLineInPaise),
        discountAmount: fromPaise(discountLineInPaise),
        gstRate: line.gstRate,
        taxableAmount: fromPaise(taxableInPaise),
        gstAmount: fromPaise(gstInPaise),
        cgstAmount: fromPaise(cgstInPaise),
        sgstAmount: fromPaise(sgstInPaise),
        lineTotal: fromPaise(lineTotalInPaise),
        chefNames: Array.from(line.chefNames).sort(),
      }
    })

  const gstSummary: StockOrderInvoiceGstSummaryRow[] = Array.from(gstSlabMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([gstRate, slab]) => ({
      gstRate,
      taxableAmount: fromPaise(slab.taxableInPaise),
      cgstAmount: fromPaise(slab.cgstInPaise),
      sgstAmount: fromPaise(slab.sgstInPaise),
      gstAmount: fromPaise(slab.gstInPaise),
    }))

  const totalBeforeRoundOff = fromPaise(totalLineInPaise)
  const grandTotal = Math.round(totalBeforeRoundOff)
  const roundOffAmount = roundMoney(grandTotal - totalBeforeRoundOff)

  const branchAbbr = ((branchDoc?.name || 'BRN') as string).substring(0, 3).toUpperCase()
  const dateTag = dayjs(latestDeliveryDate || earliestOrderDate || undefined)
    .tz('Asia/Kolkata')
    .format('YYMMDD')
  const isConsolidated = !invoiceFilter
  const resolvedInvoiceNumber = invoiceFilter
    ? invoiceFilter
    : includedOrderNumbers.length === 1
      ? includedOrderNumbers[0]
      : `FAC-${branchAbbr}-${dateTag}`

  return {
    invoiceNumber: resolvedInvoiceNumber,
    isConsolidated,
    orderCount: includedOrderNumbers.length,
    includedOrderNumbers,
    orderDate: earliestOrderDate,
    deliveryDate: latestDeliveryDate,
    approvedDate: latestApprovedDate,
    qtyBasis,
    gstMode: effectiveGstMode,
    branchDefaultGstMode,
    discountPercentage,
    chefNames: Array.from(allChefNames).sort(),
    seller: {
      name:
        (typeof factorySettings?.name === 'string' && factorySettings.name.trim()) ||
        (typeof factoryCompanyDoc?.name === 'string' && factoryCompanyDoc.name.trim()) ||
        'THE BLACK FOREST',
      address:
        (typeof factorySettings?.address === 'string' && factorySettings.address.trim()) ||
        (typeof factoryCompanyDoc?.hqAddress === 'string' && factoryCompanyDoc.hqAddress.trim()) ||
        '',
      gstin:
        (typeof factorySettings?.gst === 'string' && factorySettings.gst.trim()) ||
        (typeof factoryCompanyDoc?.gst === 'string' && factoryCompanyDoc.gst.trim()) ||
        '',
      phone: typeof factorySettings?.phone === 'string' ? factorySettings.phone.trim() : '',
      email: typeof factorySettings?.email === 'string' ? factorySettings.email.trim() : '',
      fssaiNumber:
        typeof factorySettings?.fssaiNumber === 'string' ? factorySettings.fssaiNumber.trim() : '',
      bankName: typeof factorySettings?.bankName === 'string' ? factorySettings.bankName.trim() : '',
      accountNumber:
        typeof factorySettings?.accountNumber === 'string'
          ? factorySettings.accountNumber.trim()
          : '',
      ifscCode: typeof factorySettings?.ifscCode === 'string' ? factorySettings.ifscCode.trim() : '',
      upiId: typeof factorySettings?.upiId === 'string' ? factorySettings.upiId.trim() : '',
    },
    buyer: {
      branchId: targetBranchId,
      name: branchDoc?.name || 'Branch',
      address: branchDoc?.address || '',
      phone: branchDoc?.phone || '',
      email: branchDoc?.email || '',
      gstin: branchDoc?.gst || '',
    },
    items,
    gstSummary,
    totals: {
      totalLines: items.length,
      totalQty: roundMoney(totalQty),
      totalMrpAmount: fromPaise(totalMrpInPaise),
      totalDiscountAmount: fromPaise(totalDiscountInPaise),
      totalTaxableAmount: fromPaise(totalTaxableInPaise),
      totalCgstAmount: fromPaise(totalCgstInPaise),
      totalSgstAmount: fromPaise(totalSgstInPaise),
      totalGstAmount: fromPaise(totalGstInPaise),
      totalBeforeRoundOff,
      roundOffAmount,
      grandTotal,
    },
  }
}
