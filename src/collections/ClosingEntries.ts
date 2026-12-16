import { CollectionConfig, Where } from 'payload'

const ClosingEntries: CollectionConfig = {
  slug: 'closing-entries',
  admin: {
    useAsTitle: 'closingNumber',
    defaultColumns: ['closingNumber', 'branch', 'date', 'createdBy', 'totalSales', 'net'],
    description:
      'Daily closing entries for branches. Auto-calculates totals, returns, stock receipts, and net.',
  },

  access: {
    read: () => true,
    create: () => true,
    update: () => true,
    delete: () => true,
  },

  fields: [
    // Closing number
    {
      name: 'closingNumber',
      type: 'text',
      unique: true,
      required: true,
      admin: { readOnly: true },
    },

    // Date saved as start-of-day UTC
    {
      name: 'date',
      type: 'date',
      required: true,
      admin: {
        date: { pickerAppearance: 'dayOnly', displayFormat: 'yyyy-MM-dd' },
      },
      defaultValue: () => new Date().toISOString(),
    },

    // Creator tracking
    {
      name: 'createdBy',
      label: 'Created By User',
      type: 'relationship',
      relationTo: 'users',
      required: false,
      admin: {
        readOnly: true,
      },
    },

    // Sales
    {
      name: 'systemSales',
      type: 'number',
      admin: { readOnly: true },
      min: 0,
    },
    {
      name: 'totalBills',
      type: 'number',
      min: 0,
      defaultValue: 0,
      admin: {
        description: 'Auto-calculated from Billings (can be overridden)',
      },
    },
    { name: 'manualSales', type: 'number', required: true, min: 0 },
    { name: 'onlineSales', type: 'number', required: true, min: 0 },

    // Expenses
    { name: 'expenses', type: 'number', required: true, min: 0 },

    // Returns
    {
      name: 'returnTotal',
      type: 'number',
      required: true,
      admin: { readOnly: true },
      min: 0,
    },

    // Stock Orders (NEW)
    {
      name: 'stockOrders',
      type: 'number',
      admin: { readOnly: true },
      defaultValue: 0,
    },

    // Payments
    { name: 'creditCard', type: 'number', required: true, min: 0 },
    { name: 'upi', type: 'number', required: true, min: 0 },

    // Cash auto-calculated
    {
      name: 'cash',
      type: 'number',
      required: true,
      admin: { readOnly: true },
    },

    // Denominations
    {
      name: 'denominations',
      type: 'group',
      fields: [
        { name: 'count2000', type: 'number', min: 0, defaultValue: 0 },
        { name: 'count500', type: 'number', min: 0, defaultValue: 0 },
        { name: 'count200', type: 'number', min: 0, defaultValue: 0 },
        { name: 'count100', type: 'number', min: 0, defaultValue: 0 },
        { name: 'count50', type: 'number', min: 0, defaultValue: 0 },
        { name: 'count20', type: 'number', min: 0, defaultValue: 0 },
        { name: 'count10', type: 'number', min: 0, defaultValue: 0 },
        { name: 'count5', type: 'number', min: 0, defaultValue: 0 },
      ],
    },

    // Totals
    { name: 'totalSales', type: 'number', admin: { readOnly: true } },
    { name: 'totalPayments', type: 'number', admin: { readOnly: true } },
    { name: 'net', type: 'number', admin: { readOnly: true } },

    // Branch relation
    {
      name: 'branch',
      type: 'relationship',
      relationTo: 'branches',
      required: true,
    },
    {
      name: 'notes',
      type: 'textarea',
      admin: {
        description: 'Notes from the accounts team about this closing',
      },
    },
    {
      name: 'verification',
      type: 'group',
      label: 'Three-Step Verification',
      fields: [
        {
          name: 'overallStatus',
          type: 'select',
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
          type: 'group',
          label: 'Accountant / Office Admin Verification (Step 1)',
          fields: [
            {
              name: 'status',
              type: 'select',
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
              type: 'textarea',
              label: 'Accountant Notes',
            },
            {
              name: 'verifiedBy',
              type: 'relationship',
              relationTo: 'users',
              admin: { readOnly: true },
            },
            {
              name: 'verifiedByName',
              type: 'text',
              admin: { readOnly: true },
            },
            {
              name: 'verifiedByRole',
              type: 'text',
              admin: { readOnly: true },
            },
            {
              name: 'verifiedAt',
              type: 'date',
              admin: { readOnly: true },
            },
          ],
        },
        {
          name: 'watcher',
          type: 'group',
          label: 'Watcher Verification (Step 2)',
          fields: [
            {
              name: 'status',
              type: 'select',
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
              type: 'textarea',
              label: 'Watcher Notes',
            },
            {
              name: 'verifiedBy',
              type: 'relationship',
              relationTo: 'users',
              admin: { readOnly: true },
            },
            {
              name: 'verifiedByName',
              type: 'text',
              admin: { readOnly: true },
            },
            {
              name: 'verifiedByRole',
              type: 'text',
              admin: { readOnly: true },
            },
            {
              name: 'verifiedAt',
              type: 'date',
              admin: { readOnly: true },
            },
          ],
        },
        {
          name: 'manager',
          type: 'group',
          label: 'Manager Verification (Step 3)',
          fields: [
            {
              name: 'status',
              type: 'select',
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
              type: 'textarea',
              label: 'Manager Notes',
            },
            {
              name: 'verifiedBy',
              type: 'relationship',
              relationTo: 'users',
              admin: { readOnly: true },
            },
            {
              name: 'verifiedByName',
              type: 'text',
              admin: { readOnly: true },
            },
            {
              name: 'verifiedByRole',
              type: 'text',
              admin: { readOnly: true },
            },
            {
              name: 'verifiedAt',
              type: 'date',
              admin: { readOnly: true },
            },
          ],
        },
      ],
    },
  ],

  hooks: {
    afterChange: [
      async ({ operation, doc, req }) => {
        // Reset branch isClosingEntryEnabled when a new entry is submitted
        if (operation === 'create' && doc.branch) {
          try {
            const branchId = typeof doc.branch === 'object' && doc.branch !== null ? (doc.branch.id || doc.branch._id) : doc.branch;
            if (branchId) {
              await req.payload.update({
                collection: 'branches',
                id: branchId,
                data: {
                  isClosingEntryEnabled: false,
                } as any,
                overrideAccess: true,
              });
            }
          } catch (e) {
            console.error('Failed to reset branch isClosingEntryEnabled on closing entry creation:', e);
          }
        }
      },
    ],
    beforeChange: [
      async ({ req, operation, data, originalDoc }) => {
        const { user } = req
        const doc = operation === 'update' ? { ...originalDoc, ...data } : data

        // AUTO ASSIGN CREATED BY USER
        if (operation === 'create' && !data.createdBy) {
          if (user) {
            data.createdBy = user.id
          } else if (data.branch) {
            const branchIdStr = typeof data.branch === 'object' && data.branch !== null
              ? (data.branch.id || data.branch._id || data.branch)
              : data.branch;
            try {
              const branchUser = await req.payload.find({
                collection: 'users',
                where: {
                  and: [
                    { role: { equals: 'branch' } },
                    { branch: { equals: branchIdStr } },
                  ],
                } as Where,
                limit: 1,
                overrideAccess: true,
                depth: 0,
              })
              if (branchUser.docs.length > 0) {
                data.createdBy = branchUser.docs[0].id
              }
            } catch (err) {
              req.payload.logger.error('Failed to auto-resolve createdBy user from branch:', err)
            }
          }
        }

        // AUTO ASSIGN BRANCH FOR BRANCH USERS
        if (operation === 'create' && user?.role === 'branch' && user?.branch) {
          data.branch = typeof user.branch === 'object' ? user.branch.id : user.branch
        }

        // ------------------------------------------
        // 1️⃣ NORMALIZE DATE TO START OF DAY (IST)
        // ------------------------------------------
        if (data.date) {
          const d = new Date(data.date)
          data.date = new Date(
            Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0),
          ).toISOString()
          doc.date = data.date
        }

        const entryDate = new Date(doc.date)
        
        // Adjust to IST (UTC+5:30) for logical day boundaries
        const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000
        const startOfDay = new Date(entryDate.getTime() - IST_OFFSET_MS).toISOString()
        const endOfDay = new Date(entryDate.getTime() - IST_OFFSET_MS + 24 * 60 * 60 * 1000 - 1).toISOString()

        // ------------------------------------------
        // 2️⃣ GENERATE CLOSING NUMBER PER BRANCH
        // ------------------------------------------
        if (operation === 'create' && data.branch) {
          try {
            const branchDoc = await req.payload.findByID({
              collection: 'branches',
              id: data.branch,
            })

            let prefix = 'BRN'

            if (data.branch === '690e326cea6f468d6fe462e6') {
              prefix = 'TH1'
            } else if (branchDoc?.name) {
              prefix = branchDoc.name
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, '')
                .slice(0, 3)
            }

            const dd = entryDate.getUTCDate().toString().padStart(2, '0')
            const mm = (entryDate.getUTCMonth() + 1).toString().padStart(2, '0')
            const yy = entryDate.getUTCFullYear().toString().slice(-2)
            const dateStr = `${dd}${mm}${yy}`

            let seq = 0

            for (let attempt = 0; attempt < 20; attempt++) {
              const { totalDocs } = await req.payload.count({
                collection: 'closing-entries',
                where: {
                  and: [
                    { branch: { equals: data.branch } },
                    { date: { greater_than_equal: startOfDay } },
                    { date: { less_than: endOfDay } },
                  ],
                } as Where,
              })

              seq = totalDocs + 1 + attempt
              const padded = seq.toString().padStart(2, '0')
              const candidate = `${prefix}-CLO-${dateStr}-${padded}`

              const exists = await req.payload.find({
                collection: 'closing-entries',
                where: { closingNumber: { equals: candidate } },
                limit: 1,
              })

              if (!exists.docs.length) {
                data.closingNumber = candidate
                break
              }
            }

            if (!data.closingNumber) {
              data.closingNumber = `${prefix}-CLO-${dateStr}-${seq}-${Date.now()}`
            }
          } catch (err) {
            req.payload.logger.error('Closing number generation failed:', err)
          }
        }

        // ------------------------------------------
        // HELPER: GET LAST CLOSING TIME TODAY
        // ------------------------------------------
        let lastClosingTime = startOfDay
        try {
          const lastClosingWhere: any = {
            and: [
              { branch: { equals: doc.branch } },
              { date: { greater_than_equal: startOfDay } },
              { date: { less_than: endOfDay } },
            ],
          }
          if (operation === 'update' && originalDoc?.createdAt) {
            lastClosingWhere.and.push({
              createdAt: { less_than: new Date(originalDoc.createdAt).toISOString() }
            })
          }

          const lastClosing = await req.payload.find({
            collection: 'closing-entries',
            where: lastClosingWhere,
            sort: '-createdAt',
            limit: 1,
          })

          if (lastClosing.docs.length > 0) {
            lastClosingTime = new Date(lastClosing.docs[0].createdAt).toISOString()
          }
        } catch {
          /* safe fallback */
        }

        // ------------------------------------------
        // 3️⃣ CALCULATE RETURN ORDERS (INCREMENTAL)
        // ------------------------------------------
        try {
          const returnOrders = await req.payload.find({
            collection: 'return-orders',
            where: {
              and: [
                { branch: { equals: data.branch } },
                { createdAt: { greater_than: lastClosingTime } },
                { createdAt: { less_than: endOfDay } },
                { status: { equals: 'returned' } },
              ],
            } as Where,
          })

          data.returnTotal = returnOrders.docs.reduce(
            (sum, order) => sum + (order.totalAmount || 0),
            0,
          )
          doc.returnTotal = data.returnTotal
        } catch (err) {
          req.payload.logger.error('Error calculating returnTotal:', err)
          data.returnTotal = 0
          doc.returnTotal = 0
        }

        // ------------------------------------------
        // 4️⃣ CALCULATE STOCK ORDERS (INCREMENTAL)
        // Using each item's sendingDate & sendingAmount
        // ------------------------------------------
        try {
          const stockOrders = await req.payload.find({
            collection: 'stock-orders',
            where: {
              and: [
                { branch: { equals: data.branch } },
                { createdAt: { greater_than_equal: startOfDay } },
                { createdAt: { less_than: endOfDay } },
              ],
            } as Where,
            limit: 500,
          })

          let sendingTotal = 0

          for (const so of stockOrders.docs) {
            if (!Array.isArray(so.items)) continue

            for (const item of so.items) {
              if (!item?.sendingDate) continue

              const sDate = new Date(item.sendingDate).toISOString()
              const sAmount = item.sendingAmount || 0

              if (sDate > lastClosingTime && sDate <= endOfDay) {
                sendingTotal += sAmount
              }
            }
          }

          data.stockOrders = sendingTotal
          doc.stockOrders = data.stockOrders
        } catch (err) {
          req.payload.logger.error('Error calculating stockOrders:', err)
          data.stockOrders = 0
          doc.stockOrders = 0
        }

        // ------------------------------------------
        // 4.5️⃣ FETCH BILLS AND AUTO-CALCULATE SYSTEM SALES & TOTAL BILLS
        // ------------------------------------------
        try {
          const windowEnd = operation === 'update' ? new Date(originalDoc.createdAt).toISOString() : new Date().toISOString()
          const bills = await req.payload.find({
            collection: 'billings',
            where: {
              and: [
                { branch: { equals: doc.branch } },
                { createdAt: { greater_than_equal: startOfDay } },
                { createdAt: { less_than_equal: windowEnd } },
                { status: { equals: 'settled' } },
              ],
            } as Where,
            limit: 2000,
            depth: 0,
          })

          const completedBills = bills.docs.filter((b: any) => {
            if (b.status !== 'settled') return false
            const billTimeRaw = b.settledAt || b.createdAt
            if (!billTimeRaw) return false
            const billTime = new Date(billTimeRaw).toISOString()
            return billTime > lastClosingTime && billTime <= windowEnd
          })

          data.totalBills = completedBills.length
          data.systemSales = completedBills.reduce(
            (sum, b: any) => sum + (b.totalAmount || 0),
            0,
          )
          doc.totalBills = data.totalBills
          doc.systemSales = data.systemSales
        } catch (err) {
          req.payload.logger.error('Error calculating systemSales & totalBills:', err)
          data.totalBills = 0
          data.systemSales = 0
          doc.totalBills = 0
          doc.systemSales = 0
        }

        // ------------------------------------------
        // 4.6️⃣ AUTO-CALCULATE INCREMENTAL EXPENSES ON CREATE (OR EXPLICIT RECALC)
        // ------------------------------------------
        if ((operation === 'create' || req.context?.recalculateExpenses) && doc.branch) {
          try {
            const windowEnd =
              operation === 'update' && originalDoc?.createdAt
                ? new Date(originalDoc.createdAt).toISOString()
                : new Date().toISOString()
            const branchIdStr =
              typeof doc.branch === 'object' && doc.branch !== null
                ? doc.branch.id || doc.branch._id || doc.branch
                : doc.branch

            const expensesRes = await req.payload.find({
              collection: 'expenses',
              where: {
                and: [
                  { branch: { equals: branchIdStr } },
                  { createdAt: { greater_than: lastClosingTime } },
                  { createdAt: { less_than_equal: windowEnd } },
                ],
              } as Where,
              limit: 1000,
              pagination: false,
              depth: 0,
              overrideAccess: true,
            })

            const incrementalExpenses = expensesRes.docs.reduce(
              (sum, exp: any) => sum + (Number(exp?.total) || 0),
              0,
            )
            data.expenses = incrementalExpenses
            doc.expenses = incrementalExpenses
          } catch (err) {
            req.payload.logger.error('Error calculating incremental expenses:', err)
          }
        }

        // ------------------------------------------
        // 5️⃣ CASH FROM DENOMINATIONS
        // ------------------------------------------
        const d = doc.denominations || {}
        data.cash =
          (d.count2000 || 0) * 2000 +
          (d.count500 || 0) * 500 +
          (d.count200 || 0) * 200 +
          (d.count100 || 0) * 100 +
          (d.count50 || 0) * 50 +
          (d.count20 || 0) * 20 +
          (d.count10 || 0) * 10 +
          (d.count5 || 0) * 5
        doc.cash = data.cash

        // ------------------------------------------
        // 6️⃣ TOTALS
        // ------------------------------------------
        data.totalSales =
          (doc.systemSales || 0) + (doc.manualSales || 0) + (doc.onlineSales || 0)

        data.totalPayments = (doc.creditCard || 0) + (doc.upi || 0) + (data.cash !== undefined ? data.cash : doc.cash || 0)

        // Net = Sales – Expenses – Returns – StockOrders
        data.net =
          (data.totalSales || 0) -
          (doc.expenses || 0) -
          (doc.returnTotal || 0) -
          (doc.stockOrders || 0)

        // ------------------------------------------
        // 7️⃣ VERIFICATION STATUS CALCULATION
        // ------------------------------------------
        if (data.verification) {
          const acc = data.verification.accountant?.status || 'pending'
          const wat = data.verification.watcher?.status || 'pending'
          const mgr = data.verification.manager?.status || 'pending'

          if (acc === 'rejected' || wat === 'rejected' || mgr === 'rejected') {
            data.verification.overallStatus = 'rejected'
          } else if (
            (acc === 'verified' || acc === 'skipped') &&
            (wat === 'verified' || wat === 'skipped') &&
            (mgr === 'verified' || mgr === 'skipped')
          ) {
            data.verification.overallStatus = 'verified'
          } else if (acc !== 'pending' || wat !== 'pending' || mgr !== 'pending') {
            data.verification.overallStatus = 'partially_verified'
          } else {
            data.verification.overallStatus = 'pending'
          }
        }

        return data
      },
    ],
  },

  versions: false,
}

export default ClosingEntries
