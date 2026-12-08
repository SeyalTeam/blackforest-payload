import type { CollectionConfig } from 'payload'

const extractRelId = (val: unknown): string | null => {
  if (!val) return null
  if (typeof val === 'string') return val.trim() || null
  if (typeof val === 'object' && val !== null) {
    const obj = val as Record<string, unknown>
    const raw = obj.id ?? obj._id ?? obj.value
    if (typeof raw === 'string' || typeof raw === 'number') {
      return String(raw).trim() || null
    }
  }
  return null
}

const toNumber = (val: unknown): number => {
  if (typeof val === 'number' && Number.isFinite(val)) return val
  if (typeof val === 'string') {
    const parsed = Number(val.trim())
    if (Number.isFinite(parsed)) return parsed
  }
  return 0
}

const isApproverRole = (role?: string | null): boolean =>
  ['superadmin', 'admin', 'company', 'manager'].includes((role || '').toLowerCase())

const Recipes: CollectionConfig = {
  slug: 'recipes',
  admin: {
    useAsTitle: 'title',
    group: 'Inventory',
    defaultColumns: ['title', 'product', 'recipeType', 'status', 'updatedAt'],
  },
  access: {
    read: ({ req: { user } }) => Boolean(user),
    create: ({ req: { user } }) =>
      Boolean(
        user &&
          [
            'superadmin',
            'admin',
            'company',
            'branch',
            'chef',
            'kitchen',
            'manager',
          ].includes(user.role),
      ),
    update: ({ req: { user } }) =>
      Boolean(
        user &&
          [
            'superadmin',
            'admin',
            'company',
            'branch',
            'chef',
            'kitchen',
            'manager',
          ].includes(user.role),
      ),
    delete: ({ req: { user } }) =>
      user?.role === 'superadmin' || user?.role === 'admin',
  },
  hooks: {
    beforeChange: [
      async ({ data, req, operation, originalDoc }) => {
        const nextData = { ...(data || {}) } as Record<string, any>
        const productId =
          extractRelId(nextData.product) || extractRelId(originalDoc?.product)

        let productName = ''
        let productCategoryId: string | null = null
        let productSellingPrice = 0

        if (productId) {
          try {
            const productDoc = (await req.payload.findByID({
              collection: 'products',
              id: productId,
              depth: 0,
              overrideAccess: true,
            })) as any
            if (productDoc) {
              productName = String(productDoc.name || '').trim()
              productCategoryId = extractRelId(productDoc.category)
              productSellingPrice = toNumber(productDoc.defaultPriceDetails?.price)
            }
          } catch (_e) {}
        }

        if (!nextData.category && productCategoryId) {
          nextData.category = productCategoryId
        }

        if (!nextData.title && productName) {
          const rType = nextData.recipeType || originalDoc?.recipeType || 'trial'
          nextData.title =
            rType === 'standard'
              ? `${productName} (Standard)`
              : `${productName} (Trial)`
        }

        if (operation === 'create' && req.user) {
          nextData.submittedBy = nextData.submittedBy || req.user.id
        }

        // Non-approver chefs cannot self-approve a recipe into Standard
        const requestedStatus = nextData.status ?? originalDoc?.status ?? 'pending'
        if (!isApproverRole(req.user?.role)) {
          if (requestedStatus === 'approved') {
            nextData.status = 'pending'
          }
          if ((nextData.recipeType ?? originalDoc?.recipeType) === 'standard' && operation === 'create') {
            nextData.recipeType = 'trial'
          }
        } else if (nextData.status === 'approved') {
          nextData.recipeType = 'standard'
          nextData.approvedBy = req.user?.id
          nextData.approvedAt = new Date().toISOString()
        }

        // Normalize steps numbering & ingredient totals & costing metrics
        const rawIngredients = Array.isArray(nextData.ingredients)
          ? nextData.ingredients
          : Array.isArray(originalDoc?.ingredients)
            ? originalDoc.ingredients
            : []

        let ingredientTotalCost = 0
        if (Array.isArray(nextData.ingredients)) {
          nextData.ingredients = nextData.ingredients.map((item: any) => {
            const qty = toNumber(item?.quantity)
            const unitCost = toNumber(item?.unitCost)
            const totalCost =
              toNumber(item?.totalCost) > 0
                ? toNumber(item?.totalCost)
                : Number((qty * unitCost).toFixed(2))
            ingredientTotalCost += totalCost
            return {
              ...item,
              quantity: qty,
              unitCost,
              totalCost,
            }
          })
        } else {
          for (const item of rawIngredients) {
            const qty = toNumber(item?.quantity)
            const unitCost = toNumber(item?.unitCost)
            const totalCost =
              toNumber(item?.totalCost) > 0
                ? toNumber(item?.totalCost)
                : qty * unitCost
            ingredientTotalCost += totalCost
          }
        }

        if (Array.isArray(nextData.steps)) {
          nextData.steps = nextData.steps.map((step: any, index: number) => ({
            ...step,
            stepNumber: toNumber(step?.stepNumber) > 0 ? toNumber(step.stepNumber) : index + 1,
          }))
        }

        const existingCosting = {
          ...(originalDoc?.costing || {}),
          ...(nextData.costing || {}),
        }
        const yieldQty = Math.max(
          1,
          toNumber(nextData.yieldQuantity ?? originalDoc?.yieldQuantity) || 1,
        )
        const resolvedIngredientCost =
          ingredientTotalCost > 0
            ? Number(ingredientTotalCost.toFixed(2))
            : toNumber(existingCosting.ingredientCost)
        const otherCost = toNumber(existingCosting.otherCost)
        const totalBatchCost = resolvedIngredientCost + otherCost
        const totalCostPerUnit = Number((totalBatchCost / yieldQty).toFixed(2))
        const sellingPrice =
          toNumber(existingCosting.sellingPrice) > 0
            ? toNumber(existingCosting.sellingPrice)
            : productSellingPrice
        const grossProfit =
          sellingPrice > 0
            ? Number((sellingPrice - totalCostPerUnit).toFixed(2))
            : 0
        const profitPercent =
          sellingPrice > 0
            ? Number(((grossProfit / sellingPrice) * 100).toFixed(1))
            : 0

        nextData.costing = {
          ingredientCost: resolvedIngredientCost,
          otherCost,
          totalCostPerUnit,
          sellingPrice,
          grossProfit,
          profitPercent,
        }

        return nextData
      },
    ],
    afterChange: [
      async ({ doc, req }) => {
        const productId = extractRelId((doc as any)?.product)
        if (!productId) return doc

        try {
          const status = (doc as any)?.status || 'pending'
          const updateData: Record<string, any> = {
            recipeStatus: status,
          }
          if (status === 'approved') {
            updateData.activeRecipe = doc.id
          }
          await req.payload.update({
            collection: 'products',
            id: productId,
            data: updateData as any,
            overrideAccess: true,
          })
        } catch (_e) {}

        return doc
      },
    ],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: false,
    },
    {
      name: 'product',
      type: 'relationship',
      relationTo: 'products',
      required: true,
      index: true,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'category',
      type: 'relationship',
      relationTo: 'categories',
      required: false,
      index: true,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'recipeType',
      type: 'select',
      required: true,
      defaultValue: 'trial',
      options: [
        { label: 'Standard Recipe (Company Approved)', value: 'standard' },
        { label: 'My / Trial Recipe (Chef Added)', value: 'trial' },
      ],
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      index: true,
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Pending for Approval', value: 'pending' },
        { label: 'Approved (Standard Recipe)', value: 'approved' },
        { label: 'Send Back (Modify Recipe)', value: 'send_back' },
      ],
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'submittedBy',
      type: 'relationship',
      relationTo: 'users',
      required: false,
      admin: {
        position: 'sidebar',
        readOnly: true,
      },
    },
    {
      name: 'approvedBy',
      type: 'relationship',
      relationTo: 'users',
      required: false,
      admin: {
        position: 'sidebar',
        readOnly: true,
      },
    },
    {
      name: 'approvedAt',
      type: 'date',
      required: false,
      admin: {
        position: 'sidebar',
        readOnly: true,
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'yieldQuantity',
          type: 'number',
          label: 'Yield Quantity (e.g. 10 Pcs / 100 Qty)',
          required: true,
          defaultValue: 1,
          min: 0.01,
        },
        {
          name: 'yieldUnit',
          type: 'select',
          label: 'Yield Unit',
          required: true,
          defaultValue: 'pcs',
          options: [
            { label: 'Pieces (pcs)', value: 'pcs' },
            { label: 'Kilograms (kg)', value: 'kg' },
            { label: 'Grams (g)', value: 'g' },
            { label: 'Liters (l)', value: 'l' },
            { label: 'Milliliters (ml)', value: 'ml' },
            { label: 'Packs (pack)', value: 'pack' },
            { label: 'Boxes (box)', value: 'box' },
            { label: 'Plates (plate)', value: 'plate' },
          ],
        },
        {
          name: 'prepTimeMinutes',
          type: 'number',
          label: 'Prep Time (Min)',
          defaultValue: 10,
          min: 0,
        },
        {
          name: 'cookingTimeMinutes',
          type: 'number',
          label: 'Cooking Time (Min)',
          defaultValue: 15,
          min: 0,
        },
      ],
    },
    {
      name: 'ingredients',
      type: 'array',
      label: 'Ingredients',
      fields: [
        {
          name: 'rawMaterial',
          type: 'relationship',
          relationTo: 'raw-materials',
          required: false,
          label: 'Linked Raw Material (Optional)',
        },
        {
          type: 'row',
          fields: [
            {
              name: 'name',
              type: 'text',
              required: true,
              label: 'Ingredient Name',
            },
            {
              name: 'quantity',
              type: 'number',
              required: true,
              min: 0,
              label: 'Quantity',
            },
            {
              name: 'unit',
              type: 'select',
              required: true,
              defaultValue: 'g',
              label: 'Unit',
              options: [
                { label: 'Grams (g)', value: 'g' },
                { label: 'Kilograms (kg)', value: 'kg' },
                { label: 'Milliliters (ml)', value: 'ml' },
                { label: 'Liters (l)', value: 'l' },
                { label: 'Pieces (pcs)', value: 'pcs' },
                { label: 'Packs (pack)', value: 'pack' },
                { label: 'Tablespoon (tbsp)', value: 'tbsp' },
                { label: 'Teaspoon (tsp)', value: 'tsp' },
                { label: 'Cup (cup)', value: 'cup' },
                { label: 'Pinch (pinch)', value: 'pinch' },
                { label: 'Bags (bag)', value: 'bag' },
                { label: 'Tins (tin)', value: 'tin' },
                { label: 'Boxes (box)', value: 'box' },
                { label: 'Bottles (bottle)', value: 'bottle' },
              ],
            },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'unitCost',
              type: 'number',
              defaultValue: 0,
              min: 0,
              label: 'Unit Cost (₹)',
            },
            {
              name: 'totalCost',
              type: 'number',
              defaultValue: 0,
              min: 0,
              label: 'Total Cost (₹)',
            },
            {
              name: 'notes',
              type: 'text',
              label: 'Prep Note',
            },
          ],
        },
      ],
    },
    {
      name: 'steps',
      type: 'array',
      label: 'Process (Step by Step)',
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'stepNumber',
              type: 'number',
              label: 'Step #',
              min: 1,
            },
            {
              name: 'title',
              type: 'text',
              label: 'Step Title',
            },
            {
              name: 'durationMinutes',
              type: 'number',
              label: 'Duration (Min)',
              min: 0,
            },
          ],
        },
        {
          name: 'instruction',
          type: 'textarea',
          required: true,
          label: 'Step Instructions',
        },
      ],
    },
    {
      name: 'sopNotes',
      type: 'textarea',
      label: 'SOP & Quality Guidelines',
    },
    {
      name: 'videos',
      type: 'array',
      label: 'Recipe Video Chapters (Optional)',
      fields: [
        {
          name: 'title',
          type: 'text',
          required: true,
          label: 'Chapter Title',
        },
        {
          name: 'video',
          type: 'upload',
          relationTo: 'recipe-videos' as any,
          required: false,
          label: 'Uploaded Video',
        },
        {
          name: 'videoUrl',
          type: 'text',
          required: false,
          label: 'External Video URL',
        },
        {
          name: 'durationLabel',
          type: 'text',
          required: false,
          label: 'Duration (e.g. 01:40)',
        },
      ],
    },
    {
      name: 'costing',
      type: 'group',
      label: 'Costing & Profit Summary',
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'ingredientCost',
              type: 'number',
              defaultValue: 0,
              label: 'Total Ingredient Cost (₹)',
            },
            {
              name: 'otherCost',
              type: 'number',
              defaultValue: 0,
              label: 'Other Cost (Gas, Power, etc.)',
            },
            {
              name: 'totalCostPerUnit',
              type: 'number',
              defaultValue: 0,
              label: 'Total Cost / Unit (₹)',
            },
          ],
        },
        {
          type: 'row',
          fields: [
            {
              name: 'sellingPrice',
              type: 'number',
              defaultValue: 0,
              label: 'Selling Price (₹)',
            },
            {
              name: 'grossProfit',
              type: 'number',
              defaultValue: 0,
              label: 'Gross Profit / Unit (₹)',
            },
            {
              name: 'profitPercent',
              type: 'number',
              defaultValue: 0,
              label: 'Profit %',
            },
          ],
        },
      ],
    },
    {
      name: 'officeRemarks',
      type: 'textarea',
      label: 'Office Approval / Send-Back Remarks',
    },
  ],
  timestamps: true,
}

export default Recipes
