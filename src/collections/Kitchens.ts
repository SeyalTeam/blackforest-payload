import { CollectionConfig, Where } from 'payload'
import { publishChefCategoryUpdate } from '../realtime/wsGateway'

const getRelId = (value: unknown): string | null => {
  if (!value) return null
  if (typeof value === 'string') return value.trim() || null
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'object' && value !== null) {
    const obj = value as { id?: unknown; _id?: unknown; value?: unknown }
    if (obj.id !== undefined && obj.id !== null) return getRelId(obj.id)
    if (obj._id !== undefined && obj._id !== null) {
      return typeof (obj._id as { toString?: () => string }).toString === 'function'
        ? (obj._id as { toString: () => string }).toString()
        : getRelId(obj._id)
    }
    if (obj.value !== undefined && obj.value !== null) return getRelId(obj.value)
  }
  return null
}

const getRelIds = (value: unknown): string[] => {
  if (!value) return []
  const list = Array.isArray(value) ? value : [value]
  return Array.from(new Set(list.map(getRelId).filter((id): id is string => Boolean(id))))
}

const syncKitchenCategoriesToChefs = async (
  payload: any,
  kitchenDoc: any,
  options: { deleted?: boolean } = {},
) => {
  const kitchenId = getRelId(kitchenDoc?.id ?? kitchenDoc?._id)
  if (!payload || !kitchenId) return

  const deletedKitchenCatIds = new Set(getRelIds(kitchenDoc?.categories))
  const allKitchensRes = await payload.find({
    collection: 'kitchens',
    depth: 0,
    limit: 1000,
    pagination: false,
    overrideAccess: true,
  })
  const kitchenCatMap = new Map<string, Set<string>>()
  for (const k of allKitchensRes.docs || []) {
    const kId = getRelId(k.id)
    if (!kId) continue
    if (options.deleted && kId === kitchenId) continue
    kitchenCatMap.set(kId, new Set(getRelIds(k.categories)))
  }

  const getAllowedCatsForKitchens = (kitchenIds: string[]): Set<string> => {
    const allowed = new Set<string>()
    for (const kId of kitchenIds) {
      kitchenCatMap.get(kId)?.forEach((cId) => allowed.add(cId))
    }
    return allowed
  }

  // 1. Prune removed kitchen/categories on linked users
  const affectedUsers = await payload.find({
    collection: 'users',
    where: {
      kitchen: {
        equals: kitchenId,
      },
    },
    depth: 0,
    limit: 500,
    pagination: false,
    overrideAccess: true,
  })

  for (const user of affectedUsers.docs || []) {
    const curKitchens = getRelIds(user.kitchen)
    const nextKitchens = options.deleted
      ? curKitchens.filter((id) => id !== kitchenId)
      : curKitchens
    const curCats = getRelIds(user.categories)
    const allowedCats = getAllowedCatsForKitchens(nextKitchens)

    const nextCats =
      allowedCats.size > 0
        ? curCats.filter((id) => allowedCats.has(id))
        : options.deleted
          ? curCats.filter((id) => !deletedKitchenCatIds.has(id))
          : curCats

    const kitchensChanged =
      nextKitchens.length !== curKitchens.length ||
      nextKitchens.some((id, idx) => id !== curKitchens[idx])
    const catsChanged =
      nextCats.length !== curCats.length || nextCats.some((id, idx) => id !== curCats[idx])

    if (!kitchensChanged && !catsChanged) continue

    await payload.update({
      collection: 'users',
      id: user.id,
      data: {
        ...(kitchensChanged ? { kitchen: nextKitchens } : {}),
        ...(catsChanged ? { categories: nextCats } : {}),
      },
      context: {
        fromKitchenSync: true,
        skipChefCategorySync: true,
      },
      overrideAccess: true,
    })

    if (catsChanged) {
      try {
        publishChefCategoryUpdate({
          targetUserId: String(user.id),
          action: 'removed',
          kitchenCategoryIds: nextCats,
          stockCategoryIds: getRelIds(user.stockCategories),
        })
      } catch (_) {}
    }
  }

  // 2. Prune removed kitchen/categories in ChefSettings global so Admin stays valid
  try {
    const chefSettings = await payload.findGlobal({
      slug: 'chef-settings',
      depth: 0,
      overrideAccess: true,
    })
    const assignments = Array.isArray((chefSettings as any)?.chefAssignments)
      ? (chefSettings as any).chefAssignments
      : []
    if (assignments.length === 0) return

    let settingsChanged = false
    const updatedAssignments = assignments.map((entry: any) => {
      const curKitchens = getRelIds(entry.kitchen)
      if (!curKitchens.includes(kitchenId)) return entry

      const nextKitchens = options.deleted
        ? curKitchens.filter((id) => id !== kitchenId)
        : curKitchens
      const curCats = getRelIds(entry.kitchenCategories)
      const allowedCats = getAllowedCatsForKitchens(nextKitchens)

      const nextCats =
        allowedCats.size > 0
          ? curCats.filter((id) => allowedCats.has(id))
          : options.deleted
            ? curCats.filter((id) => !deletedKitchenCatIds.has(id))
            : curCats

      const kChanged = nextKitchens.length !== curKitchens.length
      const cChanged = nextCats.length !== curCats.length
      if (!kChanged && !cChanged) return entry

      settingsChanged = true
      return {
        ...entry,
        kitchen: nextKitchens,
        kitchenCategories: nextCats,
      }
    })

    if (settingsChanged) {
      await payload.updateGlobal({
        slug: 'chef-settings',
        data: {
          chefAssignments: updatedAssignments,
        },
        context: {
          fromChefUserSync: true,
        },
        overrideAccess: true,
      })
    }
  } catch (err) {
    console.error('[Kitchens sync] Error updating chef-settings:', err)
  }
}

const Kitchens: CollectionConfig = {
  slug: 'kitchens',
  admin: {
    useAsTitle: 'name',
    group: 'Organization',
  },
  hooks: {
    afterChange: [
      async ({ doc, req }) => {
        if (!req?.payload || req.context?.fromKitchenSync) return doc
        try {
          await syncKitchenCategoriesToChefs(req.payload, doc)
        } catch (err) {
          console.error('[Kitchens afterChange] Error syncing chef categories:', err)
        }
        return doc
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        if (!req?.payload || req.context?.fromKitchenSync) return doc
        try {
          await syncKitchenCategoriesToChefs(req.payload, doc, { deleted: true })
        } catch (err) {
          console.error('[Kitchens afterDelete] Error syncing chef categories:', err)
        }
        return doc
      },
    ],
  },
  access: {
    create: ({ req: { user } }) => {
      if (!user) return false
      if (user.role === 'superadmin') return true
      if (user.role === 'company') return true
      return false
    },
    read: () => true,
    update: ({ req: { user } }) => {
      if (!user) return false
      if (user.role === 'superadmin') return true
      if (user.role === 'company') return true
      if (user.role === 'admin') return true
      return false
    },
    delete: ({ req: { user } }) => user?.role === 'superadmin',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
      label: 'Kitchen Name',
    },
    {
      name: 'department',
      type: 'relationship',
      relationTo: 'departments',
      hasMany: true,
      required: true,
      label: 'Departments',
    },
    {
      name: 'branches',
      type: 'relationship',
      relationTo: 'branches',
      hasMany: true,
      required: true,
      label: 'Branches',
    },
    {
      name: 'categories',
      type: 'relationship',
      relationTo: 'categories',
      hasMany: true,
      required: true,
      label: 'Categories',
      filterOptions: ({ data, siblingData }): Where | boolean => {
        const rawDepartments = data?.department ?? (siblingData as any)?.department
        const selectedDepartmentIds = (Array.isArray(rawDepartments)
          ? rawDepartments
          : rawDepartments
            ? [rawDepartments]
            : []
        )
          .map((department) =>
            typeof department === 'object' && department !== null ? department.id : department,
          )
          .filter(Boolean)

        const rawCategories = data?.categories ?? (siblingData as any)?.categories
        const selectedCategoryIds = (Array.isArray(rawCategories)
          ? rawCategories
          : rawCategories
            ? [rawCategories]
            : []
        )
          .map((category) =>
            typeof category === 'object' && category !== null ? category.id : category,
          )
          .filter(Boolean)

        const conditions: Where[] = []

        if (selectedDepartmentIds.length > 0) {
          conditions.push({
            department: {
              in: selectedDepartmentIds,
            },
          })
        }

        // Always keep currently selected categories valid so updates (e.g. adding branches) don't fail
        if (selectedCategoryIds.length > 0) {
          conditions.push({
            id: {
              in: selectedCategoryIds,
            },
          })
        }

        if (conditions.length > 1) {
          return {
            or: conditions,
          }
        }

        if (conditions.length === 1) {
          return conditions[0]
        }

        return false
      },
    },
  ],
  timestamps: true,
}

export default Kitchens
