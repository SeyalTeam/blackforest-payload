// src/collections/StockOrders.ts
import { CollectionConfig } from 'payload'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'

dayjs.extend(utc)
dayjs.extend(timezone)

const createVerificationField = () => ({
  name: 'verification',
  type: 'group' as const,
  label: 'Three-Step Verification',
  fields: [
    {
      name: 'overallStatus',
      type: 'select' as const,
      label: 'Overall Verification Status',
      defaultValue: 'pending',
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'Partially Verified', value: 'partially_verified' },
        { label: 'Fully Verified', value: 'verified' },
        { label: 'Rejected', value: 'rejected' },
      ],
      admin: {
        readOnly: true,
      },
    },
    {
      name: 'accountant',
      type: 'group' as const,
      label: 'Accountant / Office Admin Verification (Step 1)',
      fields: [
        {
          name: 'status',
          type: 'select' as const,
          defaultValue: 'pending',
          options: [
            { label: 'Pending', value: 'pending' },
            { label: 'Verified', value: 'verified' },
            { label: 'Rejected', value: 'rejected' },
            { label: 'Skipped', value: 'skipped' },
          ],
        },
        {
          name: 'notes',
          type: 'textarea' as const,
          label: 'Accountant Notes',
        },
        {
          name: 'verifiedBy',
          type: 'relationship' as const,
          relationTo: 'users' as const,
          admin: { readOnly: true },
        },
        {
          name: 'verifiedByName',
          type: 'text' as const,
          admin: { readOnly: true },
        },
        {
          name: 'verifiedByRole',
          type: 'text' as const,
          admin: { readOnly: true },
        },
        {
          name: 'verifiedAt',
          type: 'date' as const,
          admin: { readOnly: true },
        },
      ],
    },
    {
      name: 'watcher',
      type: 'group' as const,
      label: 'Watcher Verification (Step 2)',
      fields: [
        {
          name: 'status',
          type: 'select' as const,
          defaultValue: 'pending',
          options: [
            { label: 'Pending', value: 'pending' },
            { label: 'Verified', value: 'verified' },
            { label: 'Rejected', value: 'rejected' },
            { label: 'Skipped', value: 'skipped' },
          ],
        },
        {
          name: 'notes',
          type: 'textarea' as const,
          label: 'Watcher Notes',
        },
        {
          name: 'verifiedBy',
          type: 'relationship' as const,
          relationTo: 'users' as const,
          admin: { readOnly: true },
        },
        {
          name: 'verifiedByName',
          type: 'text' as const,
          admin: { readOnly: true },
        },
        {
          name: 'verifiedByRole',
          type: 'text' as const,
          admin: { readOnly: true },
        },
        {
          name: 'verifiedAt',
          type: 'date' as const,
          admin: { readOnly: true },
        },
      ],
    },
    {
      name: 'manager',
      type: 'group' as const,
      label: 'Manager Verification (Step 3)',
      fields: [
        {
          name: 'status',
          type: 'select' as const,
          defaultValue: 'pending',
          options: [
            { label: 'Pending', value: 'pending' },
            { label: 'Verified', value: 'verified' },
            { label: 'Rejected', value: 'rejected' },
            { label: 'Skipped', value: 'skipped' },
          ],
        },
        {
          name: 'notes',
          type: 'textarea' as const,
          label: 'Manager Notes',
        },
        {
          name: 'verifiedBy',
          type: 'relationship' as const,
          relationTo: 'users' as const,
          admin: { readOnly: true },
        },
        {
          name: 'verifiedByName',
          type: 'text' as const,
          admin: { readOnly: true },
        },
        {
          name: 'verifiedByRole',
          type: 'text' as const,
          admin: { readOnly: true },
        },
        {
          name: 'verifiedAt',
          type: 'date' as const,
          admin: { readOnly: true },
        },
      ],
    },
  ],
})

const getRelationshipID = (value: unknown): string | null => {
  if (!value) return null
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'object' && value !== null) {
    if ('id' in value && (value as { id?: unknown }).id != null) {
      const id = (value as { id?: unknown }).id
      if (typeof id === 'string' || typeof id === 'number') return String(id).trim()
      if (typeof id === 'object') {
        const nestedId = getRelationshipID(id)
        if (nestedId) return nestedId
      }
    }
    if ('_id' in value && (value as { _id?: unknown })._id != null) {
      const id = (value as { _id?: unknown })._id
      if (typeof id === 'string' || typeof id === 'number') return String(id).trim()
      if (id && typeof (id as any).toString === 'function') {
        const str = (id as any).toString()
        if (str && str !== '[object Object]') return str
      }
    }
    if ('value' in value && (value as { value?: unknown }).value != null) {
      const resolved = getRelationshipID((value as { value?: unknown }).value)
      if (resolved) return resolved
    }
    if (typeof (value as any).toHexString === 'function') {
      return (value as any).toHexString()
    }
    if (typeof (value as any).toString === 'function') {
      const str = (value as any).toString()
      if (str && str !== '[object Object]') return str
    }
  }
  return null
}

const userHasAnyRole = (user: unknown, allowedRoles: readonly string[]): boolean => {
  if (!user || typeof user !== 'object') return false
  const u = user as { role?: unknown; additionalRoles?: unknown }
  const roles = new Set<string>()
  if (typeof u.role === 'string' && u.role.trim()) {
    roles.add(u.role.trim().toLowerCase())
  }
  if (Array.isArray(u.additionalRoles)) {
    for (const r of u.additionalRoles) {
      if (typeof r === 'string' && r.trim()) {
        roles.add(r.trim().toLowerCase())
      }
    }
  }
  return allowedRoles.some((role) => roles.has(role))
}

const StockOrders: CollectionConfig = {
  slug: 'stock-orders',
  // @ts-ignore
  defaultDepth: 0,
  maxDepth: 1,
  admin: {
    useAsTitle: 'invoiceNumber',
    defaultColumns: ['invoiceNumber', 'branch', 'deliveryDate', 'status', 'createdAt'],
  },
  access: {
    read: () => true,
    create: ({ req: { user } }) =>
      userHasAnyRole(user, [
        'superadmin',
        'admin',
        'branch',
        'waiter',
        'cashier',
        'supervisor',
        'manager',
        'company',
      ]),
    update: ({ req: { user } }) =>
      userHasAnyRole(user, [
        'superadmin',
        'admin',
        'supervisor',
        'driver',
        'branch',
        'factory',
        'chef',
        'cashier',
        'waiter',
        'manager',
        'company',
      ]),
    delete: ({ req: { user } }) => userHasAnyRole(user, ['superadmin']),
  },
  hooks: {
    beforeChange: [
      async ({ data, req, operation, originalDoc }) => {
        if (!data.cashierId && req.user) {
          const emp = (req.user as any)?.employee
          const empId = getRelationshipID(emp) || req.user.id
          data.cashierId = empId ? String(empId) : String(req.user.id)
        }
        if (!data.cashierName && req.user) {
          const emp = (req.user as any)?.employee
          const empName = typeof emp === 'object' && emp !== null ? emp.name : null
          data.cashierName = empName || req.user.name || (req.user as any).username || ''
        }
        if (!data.createdBy && req.user) {
          data.createdBy = req.user.id
        }
        if (operation === 'create') {
          if (!req.user) throw new Error('Unauthorized')

          // Auto-populate branch if missing
          let branchId =
            getRelationshipID(data.branch) ||
            getRelationshipID((req.user as any)?.lastLoginBranch) ||
            getRelationshipID(req.user?.branch)

          if (!branchId) {
            throw new Error('Branch is required')
          }
          data.branch = branchId

          // Auto-generate invoice number
          const date = dayjs().tz('Asia/Kolkata')
          const dateStr = date.format('YYMMDD')

          let branchDoc = null
          try {
            branchDoc = await req.payload.findByID({
              collection: 'branches',
              id: branchId,
              depth: 0,
            })
          } catch (err) {
            console.error('[StockOrders hook] Error finding branch:', err)
          }

          const abbr = ((branchDoc?.name || 'BRN') as string).substring(0, 3).toUpperCase()

          // Robust company resolution: branch -> user -> data -> fallback to any company
          let resolvedCompanyId =
            getRelationshipID(data.company) ||
            getRelationshipID(branchDoc?.company) ||
            getRelationshipID(req.user?.company)

          if (!resolvedCompanyId) {
            try {
              const compRes = await req.payload.find({
                collection: 'companies',
                limit: 1,
                depth: 0,
                overrideAccess: true,
              })
              if (compRes.docs?.[0]?.id) {
                resolvedCompanyId = String(compRes.docs[0].id)
              }
            } catch (_) {}
          }

          if (resolvedCompanyId) {
            data.company = resolvedCompanyId
          }

          const prefix = `${abbr}-STC-${dateStr}-`
          let seq = 1
          try {
            const { totalDocs: existingCount } = await req.payload.count({
              collection: 'stock-orders',
              where: {
                invoiceNumber: {
                  greater_than_equal: `${prefix}01`,
                  less_than_equal: `${prefix}99`,
                },
              },
            })
            seq = existingCount + 1
          } catch (_) {}

          for (let attempt = 0; attempt < 25; attempt++) {
            const candidate = `${prefix}${(seq + attempt).toString().padStart(2, '0')}`
            const exists = await req.payload.find({
              collection: 'stock-orders',
              where: { invoiceNumber: { equals: candidate } },
              limit: 1,
              depth: 0,
              overrideAccess: true,
            })
            if (!exists?.docs?.length) {
              data.invoiceNumber = candidate
              break
            }
          }
          if (!data.invoiceNumber) {
            data.invoiceNumber = `${prefix}${seq.toString().padStart(2, '0')}-${Date.now().toString().slice(-4)}`
          }

          // Status forced to 'ordered' at end of hook
        }

        // Fetch branch workflow settings
        let branchWorkflow = { skipSupervisor: false, skipDriver: false }
        try {
          let branchToFetch =
            getRelationshipID(data.branch) ||
            getRelationshipID(originalDoc?.branch) ||
            getRelationshipID((req.user as any)?.lastLoginBranch) ||
            getRelationshipID(req.user?.branch)

          if (branchToFetch) {
            const branch = await req.payload.findByID({
              collection: 'branches',
              id: branchToFetch,
              depth: 0,
            })
            if (branch?.stockOrderWorkflow) {
              branchWorkflow = {
                skipSupervisor: !!branch.stockOrderWorkflow.skipSupervisor,
                skipDriver: !!branch.stockOrderWorkflow.skipDriver,
              }
            }
          }
        } catch (error) {
          console.error('[StockOrders hook] Error fetching branch workflow:', error)
        }

        // Process items: calculate amounts, set dates, calculate difference
        if (data.items && data.items.length > 0) {
          const now = new Date().toISOString()

          // 1. Collect all product IDs in a single pass
          const productIdsToFetch: string[] = []
          for (const item of data.items) {
            const pId = getRelationshipID(item.product)
            if (pId) {
              item.product = pId
              productIdsToFetch.push(pId)
            }
          }
          const uniqueProductIds = Array.from(new Set(productIdsToFetch))

          // 2. Batch fetch all products in 1 single DB query at depth 0
          const productMap = new Map<string, any>()
          if (uniqueProductIds.length > 0) {
            try {
              const productsRes = await req.payload.find({
                collection: 'products',
                where: {
                  id: { in: uniqueProductIds },
                },
                limit: uniqueProductIds.length,
                depth: 0,
                overrideAccess: true,
              })
              for (const prod of productsRes.docs) {
                productMap.set(String(prod.id), prod)
              }
            } catch (err) {
              console.warn('[StockOrders Hook] Error batch fetching products:', err)
            }
          }

          // 3. Map original items for fast, accurate lookup
          const originalItemsMap = new Map<string, any>()
          if (originalDoc?.items && Array.isArray(originalDoc.items)) {
            for (const origIt of originalDoc.items) {
              const origPid = getRelationshipID(origIt.product)
              if (origPid) originalItemsMap.set(origPid, origIt)
              if (origIt.id) originalItemsMap.set(String(origIt.id), origIt)
            }
          }

          // 3b. Map locked quantities from generated factory invoices so confirmedQty cannot be reduced below billed qty
          const lockedQtyByProduct = new Map<string, number>()
          if (operation === 'update' && originalDoc?.id) {
            try {
              const orderIdStr = String(originalDoc.id)
              const lockedDocs = await req.payload.find({
                collection: 'stock-order-invoices',
                where: { stockOrders: { equals: orderIdStr } },
                limit: 200,
                depth: 0,
                overrideAccess: true,
              })
              for (const invDoc of lockedDocs?.docs || []) {
                if (!Array.isArray((invDoc as any).lockedItems)) continue
                for (const li of (invDoc as any).lockedItems) {
                  if (String(li.stockOrderId || '') === orderIdStr) {
                    const pidKey = String(li.productId || '')
                    lockedQtyByProduct.set(
                      pidKey,
                      (lockedQtyByProduct.get(pidKey) ?? 0) + Number(li.qty || 0),
                    )
                  }
                }
              }
            } catch (_) {}
          }

          for (let i = 0; i < data.items.length; i++) {
            const item = data.items[i]
            if (!item.product) continue

            const productId = item.product
            const product = productMap.get(productId)
            let price = 0

            if (product) {
              item.name = product.name || (item as any)?.name || 'Product'
              price = product?.defaultPriceDetails?.price || (item as any)?.price || 0
            }

            const originalItem =
              (item.id ? originalItemsMap.get(String(item.id)) : null) ||
              originalItemsMap.get(productId) ||
              originalDoc?.items?.[i]

            if (!price) {
              item.name = (item as any)?.name || originalItem?.name || product?.name || 'Product'
              const originalQty =
                originalItem?.requiredQty ||
                originalItem?.inStock ||
                (item as any)?.requiredQty ||
                (item as any)?.inStock ||
                0
              const originalAmount = originalItem?.requiredAmount || originalItem?.inStockAmount || 0
              if (originalQty > 0) {
                price = originalAmount / originalQty
              } else {
                price = (item as any)?.price || 0
              }
            }

            // Calculate amounts
            item.inStockAmount = (item.inStock || 0) * price
            item.requiredAmount = (item.requiredQty || 0) * price
            item.sendingAmount = (item.sendingQty || 0) * price
            item.confirmedAmount = (item.confirmedQty || 0) * price
            item.pickedAmount = (item.pickedQty || 0) * price
            item.receivedAmount = (item.receivedQty || 0) * price

            // Difference (Required - Received)
            item.differenceQty = (item.requiredQty || 0) - (item.receivedQty || 0)
            item.differenceAmount = item.differenceQty * price

            // Set timestamps and handle skipped steps
            if (operation === 'create') {
              if (item.requiredQty > 0) {
                item.requiredDate = now
                if (req.user) item.requiredUpdatedBy = req.user.id
              }
              if (item.sendingQty > 0) item.sendingDate = now
              if (item.confirmedQty > 0) item.confirmedDate = now
              if (item.pickedQty > 0) item.pickedDate = now
              if (item.receivedQty > 0) {
                item.receivedDate = now
                if (req.user) item.receivedUpdatedBy = req.user.id
              }

              // FORCE status to ordered
              item.status = 'ordered'
            } else if (operation === 'update') {
              if (item.requiredQty !== originalItem?.requiredQty && item.requiredQty > 0) {
                item.requiredDate = now
                if (req.user) item.requiredUpdatedBy = req.user.id
              }

              // Logic for automation based on Chef's update (sendingQty)
              if (item.sendingQty !== originalItem?.sendingQty && item.sendingQty > 0) {
                item.sendingDate = now
                if (req.user) item.sendingUpdatedBy = req.user.id
                item.status = 'sending'

                // Auto-skip Supervisor (Confirmation)
                if (branchWorkflow.skipSupervisor) {
                  item.confirmedQty = item.sendingQty
                  item.confirmedDate = now
                  if (req.user) item.confirmedUpdatedBy = req.user.id
                  item.status = 'confirmed'
                }

                // Auto-skip Driver (Picking)
                if (
                  branchWorkflow.skipDriver &&
                  (branchWorkflow.skipSupervisor || item.confirmedQty > 0)
                ) {
                  item.pickedQty = item.confirmedQty || item.sendingQty
                  item.pickedDate = now
                  if (req.user) item.pickedUpdatedBy = req.user.id
                  item.status = 'picked'
                }
              } else {
                // Manual updates to other fields if not skipped
                if (item.confirmedQty !== originalItem?.confirmedQty) {
                  const pidKey = String(getRelationshipID(productId) || productId)
                  const minLocked = lockedQtyByProduct.get(pidKey) ?? 0
                  if (minLocked > 0 && Number(item.confirmedQty ?? 0) < minLocked) {
                    throw new Error(
                      `Cannot reduce confirmed quantity for "${item.name || pidKey}" below ${minLocked} because ${minLocked} units are already locked in generated factory invoices.`,
                    )
                  }
                  if (item.confirmedQty > 0) {
                    item.confirmedDate = now
                    if (req.user) item.confirmedUpdatedBy = req.user.id
                    item.status = 'confirmed'

                    // If supervisor is NOT skipped but driver IS skipped, auto-pick on confirmation
                    if (branchWorkflow.skipDriver) {
                      item.pickedQty = item.confirmedQty
                      item.pickedDate = now
                      if (req.user) item.pickedUpdatedBy = req.user.id
                      item.status = 'picked'
                    }
                  }
                }
                if (item.pickedQty !== originalItem?.pickedQty) {
                  if (item.pickedQty > 0) {
                    item.pickedDate = now
                    if (req.user) item.pickedUpdatedBy = req.user.id
                    item.status = 'picked'
                  }
                }
                if (item.receivedQty !== originalItem?.receivedQty && item.receivedQty > 0) {
                  item.receivedDate = now
                  if (req.user) item.receivedUpdatedBy = req.user.id
                  item.status = 'received'
                }
              }
            }
          }
        }

        // FORCE status to ordered on create, ignoring input
        if (operation === 'create') {
          data.status = 'ordered'
        }

        return data
      },
    ],
  },
  fields: [
    {
      name: 'invoiceNumber',
      type: 'text',
      unique: true,
      required: true,
      admin: { readOnly: true },
    },
    {
      name: 'deliveryDate',
      type: 'date',
      required: true,
      index: true,
      admin: { date: { pickerAppearance: 'dayAndTime' } },
    },
    {
      name: 'items',
      type: 'array',
      required: true,
      minRows: 1,
      fields: [
        { name: 'product', type: 'relationship', relationTo: 'products', required: true },
        { name: 'name', type: 'text', required: true, admin: { readOnly: true } },

        // In Stock
        {
          type: 'row',
          fields: [
            { name: 'inStock', type: 'number', required: true, min: 0, admin: { step: 1 } },
            { name: 'inStockAmount', type: 'number', admin: { readOnly: true } },
          ],
        },

        // Required
        {
          type: 'row',
          fields: [
            {
              name: 'requiredQty',
              label: 'Required Qty',
              type: 'number',
              required: true,
              min: 0,
              admin: { step: 1 },
            },
            { name: 'requiredAmount', type: 'number', admin: { readOnly: true } },
          ],
        },
        {
          name: 'requiredDate',
          label: 'Required Date',
          type: 'date',
          admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          name: 'requiredUpdatedBy',
          label: 'Updated By',
          type: 'relationship',
          relationTo: 'users',
          admin: { readOnly: true },
        },

        // Sending
        {
          type: 'row',
          fields: [
            {
              name: 'sendingQty',
              label: 'Sending Qty',
              type: 'number',
              min: 0,
              admin: { step: 1 },
            },
            { name: 'sendingAmount', type: 'number', admin: { readOnly: true } },
          ],
        },
        {
          name: 'sendingDate',
          label: 'Sending Date',
          type: 'date',
          admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          name: 'sendingUpdatedBy',
          label: 'Updated By',
          type: 'relationship',
          relationTo: 'users',
          admin: { readOnly: true },
        },

        // Confirmed (NEW)
        {
          type: 'row',
          fields: [
            {
              name: 'confirmedQty',
              label: 'Confirmed Qty',
              type: 'number',
              min: 0,
              admin: { step: 1 },
            },
            { name: 'confirmedAmount', type: 'number', admin: { readOnly: true } },
          ],
        },
        {
          name: 'confirmedDate',
          label: 'Confirmed Date',
          type: 'date',
          admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          name: 'confirmedUpdatedBy',
          label: 'Updated By',
          type: 'relationship',
          relationTo: 'users',
          admin: { readOnly: true },
        },

        // Picked
        {
          type: 'row',
          fields: [
            { name: 'pickedQty', label: 'Picked Qty', type: 'number', min: 0, admin: { step: 1 } },
            { name: 'pickedAmount', type: 'number', admin: { readOnly: true } },
          ],
        },
        {
          name: 'pickedDate',
          label: 'Picked Date',
          type: 'date',
          admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          name: 'pickedUpdatedBy',
          label: 'Updated By',
          type: 'relationship',
          relationTo: 'users',
          admin: { readOnly: true },
        },

        // Received
        {
          type: 'row',
          fields: [
            {
              name: 'receivedQty',
              label: 'Received Qty',
              type: 'number',
              min: 0,
              admin: { step: 1 },
            },
            { name: 'receivedAmount', type: 'number', admin: { readOnly: true } },
          ],
        },
        {
          name: 'receivedDate',
          label: 'Received Date',
          type: 'date',
          admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          name: 'receivedUpdatedBy',
          label: 'Updated By',
          type: 'relationship',
          relationTo: 'users',
          admin: { readOnly: true },
        },

        // Difference
        {
          type: 'row',
          fields: [
            {
              name: 'differenceQty',
              label: 'Difference Qty',
              type: 'number',
              admin: { readOnly: true },
            },
            { name: 'differenceAmount', type: 'number', admin: { readOnly: true } },
          ],
        },

        {
          name: 'status',
          type: 'select',
          defaultValue: 'ordered',
          options: [
            { label: 'Ordered', value: 'ordered' },
            { label: 'Sending', value: 'sending' },
            { label: 'Confirmed', value: 'confirmed' },
            { label: 'picked', value: 'picked' },
            { label: 'Received', value: 'received' },
          ],
        },
        createVerificationField(),
      ],
    },

    // REMOVED ALL total* fields — you said you calculate them in your script
    { name: 'branch', type: 'relationship', relationTo: 'branches', required: true, index: true },
    {
      name: 'createdBy',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      defaultValue: ({ user }) => user?.id,
      admin: { readOnly: true },
    },
    {
      name: 'company',
      type: 'relationship',
      relationTo: 'companies',
      required: true,
      admin: { readOnly: true },
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'ordered',
      index: true,
      options: [
        { label: 'Ordered', value: 'ordered' },
        { label: 'Sending', value: 'sending' },
        { label: 'Confirmed', value: 'confirmed' },
        { label: 'picked', value: 'picked' },
        { label: 'Received', value: 'received' },
      ],
    },
    { name: 'notes', type: 'textarea' },
    {
      name: 'cashierId',
      type: 'text',
      index: true,
      admin: { description: 'ID of the cashier who created/submitted the stock order.' },
    },
    {
      name: 'cashierName',
      type: 'text',
      index: true,
      admin: { description: 'Name of the cashier who created/submitted the stock order.' },
    },
    createVerificationField(),
  ],
  timestamps: true,
}

export default StockOrders
