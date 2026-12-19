import { Payload } from 'payload'

const MENU_CACHE_VERSION_KEY = '__bfMenuCacheVersion'

const globalCacheState = globalThis as typeof globalThis & {
  [MENU_CACHE_VERSION_KEY]?: number
}

let cachedMenu: {
  products: Record<string, any>[]
  categories: Record<string, any>[]
} | null = null

export const getMenuCacheVersion = (): number => {
  if (typeof globalCacheState[MENU_CACHE_VERSION_KEY] !== 'number') {
    globalCacheState[MENU_CACHE_VERSION_KEY] = 1
  }
  return globalCacheState[MENU_CACHE_VERSION_KEY]
}

export const getCachedMenu = async (payload: Payload) => {
  if (cachedMenu) {
    return cachedMenu
  }

  console.log('[Cache] Cache miss! Fetching populated products & categories from MongoDB...')

  // Fetch categories with depth: 1 to resolve image relationships
  const { docs: categories } = await payload.find({
    collection: 'categories',
    pagination: false,
    depth: 1,
    limit: 500,
    overrideAccess: true,
  })

  // Fetch products with depth: 1 to resolve category and image relationships efficiently
  const { docs: products } = await payload.find({
    collection: 'products',
    pagination: false,
    depth: 1,
    limit: 5000,
    overrideAccess: true,
  })

  cachedMenu = {
    products,
    categories,
  }

  return cachedMenu
}

export const invalidateMenuCache = () => {
  console.log('[Cache] Invalidation hook triggered! Clearing menu cache.')
  cachedMenu = null
  globalCacheState[MENU_CACHE_VERSION_KEY] = getMenuCacheVersion() + 1
}
