import type { PayloadHandler } from 'payload'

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

const extractRelIds = (val: unknown): string[] => {
  if (!Array.isArray(val)) {
    const single = extractRelId(val)
    return single ? [single] : []
  }
  return Array.from(
    new Set(val.map(extractRelId).filter((id): id is string => Boolean(id))),
  )
}

export const getChefProductsAndMenuHandler: PayloadHandler = async (
  req,
): Promise<Response> => {
  if (!req.user) {
    return Response.json(
      { success: false, message: 'Unauthorized' },
      { status: 401 },
    )
  }

  try {
    const user = req.user as any
    const role = String(user.role || '').toLowerCase()
    const isAdminOrManager = [
      'superadmin',
      'admin',
      'company',
      'manager',
      'branch',
    ].includes(role)

    const url = new URL(req.url || 'http://localhost', 'http://localhost')
    const filterScope = (url.searchParams.get('scope') || 'all').toLowerCase()

    // Collect chef-assigned Kitchen & Stock category IDs
    const kitchenCategoryIds = extractRelIds(user.kitchenCategories)
    const stockCategoryIds = extractRelIds(user.stockCategories)
    const allAssignedCategoryIds = Array.from(
      new Set([...kitchenCategoryIds, ...stockCategoryIds]),
    )

    let targetCategoryIds = allAssignedCategoryIds
    if (filterScope === 'kitchen') {
      targetCategoryIds = kitchenCategoryIds
    } else if (filterScope === 'stock') {
      targetCategoryIds = stockCategoryIds
    }

    // Fetch categories so Flutter has full names + kitchen/stock classification
    const categoriesRes = await req.payload.find({
      collection: 'categories',
      where:
        !isAdminOrManager && allAssignedCategoryIds.length > 0
          ? { id: { in: allAssignedCategoryIds } }
          : undefined,
      limit: 500,
      depth: 0,
      overrideAccess: true,
    })

    // Fetch products scoped to chef's categories (or all if admin/manager)
    const productsWhere: Record<string, any> | undefined =
      !isAdminOrManager
        ? targetCategoryIds.length > 0
          ? { category: { in: targetCategoryIds } }
          : { id: { equals: '__no_assigned_categories__' } }
        : targetCategoryIds.length > 0
          ? { category: { in: targetCategoryIds } }
          : undefined

    const productsRes = await req.payload.find({
      collection: 'products',
      where: productsWhere,
      limit: 1000,
      depth: 1,
      sort: 'name',
      overrideAccess: true,
    })

    const productIds = productsRes.docs.map((doc: any) => String(doc.id))
    let recipesDocs: any[] = []

    if (productIds.length > 0) {
      const recipesRes = await req.payload.find({
        collection: 'recipes' as any,
        where: { product: { in: productIds } },
        limit: 1000,
        depth: 1,
        sort: '-updatedAt',
        overrideAccess: true,
      })
      recipesDocs = recipesRes.docs as any[]
    }

    const recipeByProductId = new Map<string, any>()
    for (const r of recipesDocs) {
      const pid = extractRelId(r.product)
      if (!pid) continue
      const existing = recipeByProductId.get(pid)
      // Prefer approved standard recipe if present, otherwise most recently updated
      if (!existing || (existing.status !== 'approved' && r.status === 'approved')) {
        recipeByProductId.set(pid, r)
      }
    }

    let myAddedCount = 0
    let pendingCount = 0

    const enrichedProducts = productsRes.docs.map((prod: any) => {
      const pid = String(prod.id)
      const latestRecipe = recipeByProductId.get(pid) || null
      const createdById = extractRelId(prod.createdBy)
      const recipeSubmittedById = extractRelId(latestRecipe?.submittedBy)
      const isMyAdded =
        createdById === String(user.id) || recipeSubmittedById === String(user.id)
      const recipeStatus = latestRecipe?.status || prod.recipeStatus || 'none'

      if (isMyAdded) myAddedCount += 1
      if (recipeStatus === 'pending') pendingCount += 1

      return {
        ...prod,
        recipe: latestRecipe,
        recipeStatus,
        isMyAdded,
      }
    })

    return Response.json({
      success: true,
      kitchenCategoryIds,
      stockCategoryIds,
      categories: categoriesRes.docs,
      products: enrichedProducts,
      counts: {
        all: enrichedProducts.length,
        myAdded: myAddedCount,
        pending: pendingCount,
      },
    })
  } catch (error: any) {
    return Response.json(
      {
        success: false,
        message: error?.message || 'Failed to load chef products and recipes',
      },
      { status: 500 },
    )
  }
}

export const reviewRecipeHandler: PayloadHandler = async (
  req,
): Promise<Response> => {
  if (!req.user) {
    return Response.json(
      { success: false, message: 'Unauthorized' },
      { status: 401 },
    )
  }

  const role = String((req.user as any).role || '').toLowerCase()
  if (!['superadmin', 'admin', 'company', 'manager'].includes(role)) {
    return Response.json(
      {
        success: false,
        message: 'Only Office / Admin / Manager can approve or send back recipes.',
      },
      { status: 403 },
    )
  }

  try {
    const recipeId = (req as any).routeParams?.id
    if (!recipeId) {
      return Response.json(
        { success: false, message: 'Missing recipe id' },
        { status: 400 },
      )
    }

    let body: any = {}
    try {
      body = (await req.json?.()) || {}
    } catch (_e) {}

    const action = String(body.action || '').toLowerCase()
    if (!['approve', 'send_back'].includes(action)) {
      return Response.json(
        { success: false, message: 'Invalid action. Use approve or send_back.' },
        { status: 400 },
      )
    }

    const existing = (await req.payload.findByID({
      collection: 'recipes' as any,
      id: recipeId,
      depth: 0,
      overrideAccess: true,
    })) as any

    if (!existing) {
      return Response.json(
        { success: false, message: 'Recipe not found' },
        { status: 404 },
      )
    }

    const nextCosting = { ...(existing.costing || {}) }
    if (body.otherCost !== undefined) {
      nextCosting.otherCost = Number(body.otherCost) || 0
    }
    if (body.sellingPrice !== undefined) {
      nextCosting.sellingPrice = Number(body.sellingPrice) || 0
    }

    const updated = await req.payload.update({
      collection: 'recipes' as any,
      id: recipeId,
      data: {
        status: action === 'approve' ? 'approved' : 'send_back',
        recipeType: action === 'approve' ? 'standard' : 'trial',
        officeRemarks:
          typeof body.officeRemarks === 'string'
            ? body.officeRemarks.trim()
            : existing.officeRemarks,
        costing: nextCosting,
      } as any,
      req,
      overrideAccess: true,
    })

    return Response.json({
      success: true,
      recipe: updated,
    })
  } catch (error: any) {
    return Response.json(
      {
        success: false,
        message: error?.message || 'Failed to review recipe',
      },
      { status: 500 },
    )
  }
}
