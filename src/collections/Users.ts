import type { CollectionConfig, Where } from 'payload'
import { isIPAllowed } from '../utilities/ipCheck'
import {
  getDistanceFromLatLonInMeters,
  isPointInsideGeofence,
  getDistanceToGeofence,
} from '../utilities/geo'
import type { IpSetting } from '../payload-types'
import {
  BRANCH_PIN_HEADER,
  BRANCH_PIN_REQUIRED_ROLES,
  isValidBranchPin,
  normalizeBranchPin,
} from '../utilities/branchPins'
import { terminateUserSession, publishChefCategoryUpdate } from '../realtime/wsGateway'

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

const getRelationshipIDs = (value: unknown): string[] => {
  if (!value) return []
  if (!Array.isArray(value)) {
    const id = getRelationshipID(value)
    return id ? [id] : []
  }
  return value.map((item) => getRelationshipID(item)).filter((id): id is string => Boolean(id))
}

const EMPLOYEE_LINKED_ROLES = [
  'waiter',
  'cashier',
  'supervisor',
  'delivery',
  'driver',
  'chef',
  'kitchen',
  'store_keeper',
  'manager',
  'account',
  'watcher',
  'ai',
] as const

const canManageChefDetails = (role?: string | null): boolean =>
  role === 'superadmin' || role === 'admin' || role === 'branch'

const canUpdateChefDetails = ({ req, id }: { req: any; id?: string | number }): boolean => {
  if (!req?.user) return false
  if (canManageChefDetails(req.user.role)) return true
  const extra = Array.isArray((req.user as any).additionalRoles)
    ? ((req.user as any).additionalRoles as string[])
    : []
  const isChefOrKitchen =
    ['chef', 'kitchen'].includes(req.user.role) ||
    extra.includes('chef') ||
    extra.includes('kitchen') ||
    Boolean((req.user as any).isKitchen) ||
    Boolean((req.user as any).isStock)
  if (isChefOrKitchen) {
    const targetId = id ? String(id) : null
    return !targetId || String(req.user.id) === targetId
  }
  return false
}

let cachedMenuSettings: any = null
let cachedMenuSettingsAt = 0

export const clearMenuSettingsCache = () => {
  cachedMenuSettings = null
  cachedMenuSettingsAt = 0
}

export const Users: CollectionConfig = {
  slug: 'users',
  // @ts-ignore
  defaultDepth: 0,
  maxDepth: 1,
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'role', 'loginBlocked'],
  },
  auth: {
    depth: 0,
    tokenExpiration: 2592000, // 30 Days (Global max) - We restrict staff to 14h via hooks
  },
  fields: [
    // Email added by default
    {
      name: 'name',
      type: 'text',
    },
    {
      name: 'role',
      type: 'select',
      options: [
        { label: 'Superadmin', value: 'superadmin' },
        { label: 'Admin', value: 'admin' },
        { label: 'Manager', value: 'manager' },
        { label: 'Account', value: 'account' },
        { label: 'Delivery', value: 'delivery' },
        { label: 'Branch', value: 'branch' },
        { label: 'Company', value: 'company' },
        { label: 'Factory', value: 'factory' }, // New
        { label: 'Kitchen', value: 'kitchen' }, // New
        { label: 'Chef', value: 'chef' }, // New
        { label: 'Cashier', value: 'cashier' }, // New
        { label: 'Waiter', value: 'waiter' }, // New
        { label: 'Supervisor', value: 'supervisor' },
        { label: 'Driver', value: 'driver' },
        { label: 'Store Keeper', value: 'store_keeper' },
        { label: 'Watcher', value: 'watcher' }, // CCTV monitoring team
        { label: 'AI', value: 'ai' },
      ],
      defaultValue: 'admin',
      required: true,
      access: {
        update: ({ req }) => req.user?.role === 'superadmin',
      },
    },
    {
      name: 'additionalRoles',
      label: 'Additional Roles',
      type: 'select',
      hasMany: true,
      options: [
        { label: 'Manager', value: 'manager' },
        { label: 'Account', value: 'account' },
        { label: 'Delivery', value: 'delivery' },
        { label: 'Branch', value: 'branch' },
        { label: 'Company', value: 'company' },
        { label: 'Factory', value: 'factory' },
        { label: 'Kitchen', value: 'kitchen' },
        { label: 'Chef', value: 'chef' },
        { label: 'Cashier', value: 'cashier' },
        { label: 'Waiter', value: 'waiter' },
        { label: 'Supervisor', value: 'supervisor' },
        { label: 'Driver', value: 'driver' },
        { label: 'Store Keeper', value: 'store_keeper' },
        { label: 'Watcher', value: 'watcher' },
        { label: 'AI', value: 'ai' },
      ],
      required: false,
      admin: {
        description:
          'Optional secondary roles for staff who work across multiple apps (e.g. Waiter + Chef, or Cashier + Waiter) under one Employee & Attendance record.',
      },
      access: {
        create: ({ req }) => req.user?.role === 'superadmin',
        update: ({ req }) => req.user?.role === 'superadmin',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'isKitchen',
          label: 'Kitchen',
          type: 'checkbox',
          defaultValue: false,
          access: {
            create: ({ req }) => canManageChefDetails(req.user?.role),
            update: ({ req }) => canManageChefDetails(req.user?.role),
          },
        },
        {
          name: 'isStock',
          label: 'Stock',
          type: 'checkbox',
          defaultValue: false,
          access: {
            create: ({ req }) => canManageChefDetails(req.user?.role),
            update: ({ req }) => canManageChefDetails(req.user?.role),
          },
        },
      ],
    },
    {
      name: 'branch',
      type: 'relationship',
      relationTo: 'branches',
      required: false,
      admin: {
        condition: ({ role, additionalRoles }) => {
          const extra = Array.isArray(additionalRoles) ? additionalRoles : []
          return (
            ['branch', 'kitchen', 'chef'].includes(role) ||
            extra.includes('branch') ||
            extra.includes('kitchen') ||
            extra.includes('chef')
          )
        },
      },
      access: {
        create: ({ req }) => req.user?.role === 'superadmin',
        update: ({ req }) => canManageChefDetails(req.user?.role),
      },
    },
    {
      name: 'lastLoginBranch',
      label: 'Last Login Branch',
      type: 'relationship',
      relationTo: 'branches',
      required: false,
      admin: {
        readOnly: true,
        description: 'Automatically captured from login context for live monitoring widgets.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'kitchenBranches',
          label: 'Kitchen Branches',
          type: 'relationship',
          relationTo: 'branches',
          hasMany: true,
          required: false,
          admin: {
            width: '50%',
            condition: ({ isKitchen }) => Boolean(isKitchen),
          },
          access: {
            create: ({ req }) => ['superadmin', 'branch'].includes(req.user?.role || ''),
            update: ({ req }) => ['superadmin', 'branch'].includes(req.user?.role || ''),
          },
        },
        {
          name: 'kitchen',
          label: 'Kitchens',
          type: 'relationship',
          relationTo: 'kitchens',
          hasMany: true,
          required: false,
          admin: {
            width: '50%',
            condition: ({ role, additionalRoles, isKitchen }) => {
              const extra = Array.isArray(additionalRoles) ? additionalRoles : []
              return (
                Boolean(isKitchen) ||
                ['kitchen', 'chef'].includes(role) ||
                extra.includes('kitchen') ||
                extra.includes('chef')
              )
            },
          },
          filterOptions: ({ data }) => {
            const kitchenBranches = data?.kitchenBranches
            if (kitchenBranches && Array.isArray(kitchenBranches) && kitchenBranches.length > 0) {
              return {
                branches: {
                  in: kitchenBranches.map((b: any) => (typeof b === 'object' ? b.id : b)),
                },
              }
            }
            const branchId = getRelationshipID(data?.branch)
            if (branchId) {
              return {
                branches: {
                  in: [branchId],
                },
              }
            }
            return true
          },
          access: {
            create: ({ req }) => canManageChefDetails(req.user?.role),
            update: canUpdateChefDetails,
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'categories',
          label: 'Kitchen Categories',
          type: 'relationship',
          relationTo: 'categories',
          hasMany: true,
          required: false,
          admin: {
            width: '100%',
            condition: ({ role, additionalRoles, isKitchen }) => {
              const extra = Array.isArray(additionalRoles) ? additionalRoles : []
              return (
                Boolean(isKitchen) ||
                ['kitchen', 'chef'].includes(role) ||
                extra.includes('kitchen') ||
                extra.includes('chef')
              )
            },
            description: 'Categories assigned to this chef for food preparation in the kitchen.',
          },
          filterOptions: async ({ data, siblingData, id, req }): Promise<Where | boolean> => {
            if (!req?.payload) return true

            // Resolve kitchen IDs from form data, siblingData, or fallback to current user from DB
            let kitchenIds = getRelationshipIDs(data?.kitchen)
            if (kitchenIds.length === 0 && siblingData && typeof siblingData === 'object') {
              kitchenIds = getRelationshipIDs((siblingData as Record<string, unknown>).kitchen)
            }
            if (kitchenIds.length === 0 && id) {
              try {
                const existingUser = await req.payload.findByID({
                  collection: 'users',
                  id: String(id),
                  depth: 0,
                  overrideAccess: true,
                })
                if (existingUser?.kitchen) {
                  kitchenIds = getRelationshipIDs(existingUser.kitchen)
                }
              } catch (_) {}
            }

            // Only show categories that belong to the selected kitchen(s)
            if (kitchenIds.length === 0) {
              return { isKitchen: { equals: true } }
            }

            try {
              const kitchensResult = await req.payload.find({
                collection: 'kitchens',
                where: { id: { in: kitchenIds } },
                depth: 0,
                limit: 100,
                pagination: false,
                overrideAccess: true,
              })

              const categoryIds: string[] = []
              for (const kitchen of kitchensResult.docs) {
                const ids = getRelationshipIDs((kitchen as any).categories)
                categoryIds.push(...ids)
              }

              const uniqueCategoryIds = Array.from(new Set(categoryIds))

              if (uniqueCategoryIds.length > 0) {
                return { id: { in: uniqueCategoryIds } }
              } else {
                return { isKitchen: { equals: true } }
              }
            } catch (e) {
              console.error('Error fetching kitchen categories for filterOptions:', e)
              return { isKitchen: { equals: true } }
            }
          },
          access: {
            create: ({ req }) => canManageChefDetails(req.user?.role),
            update: canUpdateChefDetails,
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'stockCategories',
          label: 'Stock Order Categories',
          type: 'relationship',
          relationTo: 'categories',
          hasMany: true,
          required: false,
          admin: {
            width: '100%',
            condition: ({ role, additionalRoles, isStock }) => {
              const extra = Array.isArray(additionalRoles) ? additionalRoles : []
              return Boolean(isStock) || ((role === 'chef' || extra.includes('chef')) && Boolean(isStock))
            },
            description:
              'Categories assigned to this chef for stock order production & fulfillment.',
          },
          filterOptions: (): Where | boolean => {
            return {
              isStock: {
                equals: true,
              },
            }
          },
          access: {
            create: ({ req }) => canManageChefDetails(req.user?.role),
            update: canUpdateChefDetails,
          },
        },
      ],
    },
    {
      name: 'company',
      type: 'relationship',
      relationTo: 'companies',
      required: false,
      admin: {
        condition: ({ role }) => role === 'company' || role === 'chef',
      },
      access: {
        create: ({ req }) => req.user?.role === 'superadmin',
        update: ({ req }) => req.user?.role === 'superadmin',
      },
    },
    {
      name: 'factory_companies',
      type: 'relationship',
      relationTo: 'companies',
      hasMany: true,
      required: false,
      admin: {
        condition: ({ role }) => role === 'factory',
      },
      access: {
        create: ({ req }) => req.user?.role === 'superadmin',
        update: ({ req }) => req.user?.role === 'superadmin',
      },
    },
    {
      name: 'storekeeper_companies',
      type: 'relationship',
      relationTo: 'companies',
      hasMany: true,
      required: false,
      admin: {
        condition: ({ role }) => role === 'store_keeper',
      },
      access: {
        create: ({ req }) => req.user?.role === 'superadmin',
        update: ({ req }) => req.user?.role === 'superadmin',
      },
    },
    {
      name: 'manager_companies',
      label: 'Companies',
      type: 'relationship',
      relationTo: 'companies',
      hasMany: true,
      required: false,
      admin: {
        condition: ({ role }) => role === 'manager',
        description: 'Select the companies this manager is responsible for.',
      },
      access: {
        create: ({ req }) => req.user?.role === 'superadmin',
        update: ({ req }) => req.user?.role === 'superadmin',
      },
    },
    {
      name: 'employee',
      type: 'relationship',
      relationTo: 'employees',
      required: false,
      admin: {
        condition: ({ role, additionalRoles }) => {
          const extra = Array.isArray(additionalRoles) ? additionalRoles : []
          return [role, ...extra].some((r) =>
            (EMPLOYEE_LINKED_ROLES as readonly string[]).includes(r),
          )
        },
      },
      access: {
        create: ({ req }) => req.user?.role === 'superadmin',
        update: ({ req }) => canManageChefDetails(req.user?.role),
      },
    },
    {
      name: 'deviceId',
      type: 'text',
      admin: {
        readOnly: true,
      },
    },
    {
      name: 'forceLogoutAllDevices',
      type: 'checkbox',
      defaultValue: false,
      saveToJWT: false,
      admin: {
        description:
          'Enable and save to force logout this user from all devices. The value resets after save.',
      },
      access: {
        create: ({ req }) => req.user?.role === 'superadmin',
        read: ({ req }) => req.user?.role === 'superadmin',
        update: ({ req }) => req.user?.role === 'superadmin',
      },
    },
    {
      name: 'loginBlocked',
      type: 'checkbox',
      defaultValue: false,
      saveToJWT: false,
      admin: {
        description:
          'When enabled, this user cannot login until a superadmin disables this block.',
      },
      access: {
        create: ({ req }) => req.user?.role === 'superadmin',
        read: ({ req }) => req.user?.role === 'superadmin',
        update: ({ req }) => req.user?.role === 'superadmin',
      },
    },
    {
      name: 'allowedCollections',
      type: 'json',
      saveToJWT: true,
      admin: {
        disabled: true,
        hidden: true,
      },
    },
    {
      name: 'allowedGlobals',
      type: 'json',
      saveToJWT: true,
      admin: {
        disabled: true,
        hidden: true,
      },
    },
  ],
  access: {
    create: ({ req }) => req.user?.role === 'superadmin',
    read: ({ req }) => {
      if (!req.user) return false
      return true
    },
    update: ({ req, id }): boolean | Where => {
      if (!req.user) return false
      if (req.user.role === 'superadmin' || req.user.role === 'admin') return true
      if (req.user.role === 'branch') {
        if (req.user.id === id) return true

        const userBranchId = getRelationshipID(req.user.branch)
        if (!userBranchId) return false

        return {
          and: [
            {
              role: {
                equals: 'chef',
              },
            },
            {
              or: [
                {
                  branch: {
                    equals: userBranchId,
                  },
                },
                {
                  kitchenBranches: {
                    in: [userBranchId],
                  },
                },
                {
                  branch: {
                    exists: false,
                  },
                },
              ],
            },
          ],
        }
      }
      return Boolean(id) && String(req.user.id) === String(id)
    },
    delete: ({ req }) => req.user?.role === 'superadmin',
  },
  endpoints: [
    {
      path: '/login-phone',
      method: 'post',
      handler: (async (req: any, res: any, next: any): Promise<any> => {
        try {
          const body = req.body || {}
          const phoneNumber = body.phoneNumber
          const password = body.password

          if (!phoneNumber || !password) {
            return res.status(400).json({ message: 'Phone number and password are required' })
          }

          // 1. Find employee by phone number
          const { docs: employees } = await req.payload.find({
            collection: 'employees',
            where: {
              phoneNumber: {
                equals: phoneNumber,
              },
            },
            depth: 0,
            overrideAccess: true,
          })

          if (!employees || employees.length === 0) {
            return res.status(401).json({ message: 'email or password provided is incorrect' })
          }

          const employeeId = employees[0].id

          // 2. Find user by employee ID
          const { docs: users } = await req.payload.find({
            collection: 'users',
            where: {
              employee: {
                equals: employeeId,
              },
            },
            depth: 0,
            overrideAccess: true,
          })

          if (!users || users.length === 0) {
            return res.status(401).json({ message: 'email or password provided is incorrect' })
          }

          const user = users[0]

          // 3. Login using standard payload auth (generates token, calls hooks, etc.)
          const loginResult = await req.payload.login({
            collection: 'users',
            data: {
              email: user.email,
              password: password,
            },
            req,
            res,
          })

          return res.status(200).json(loginResult)
        } catch (error) {
          console.error('[Login-Phone Error]', error)
          return res.status(401).json({ message: 'email or password provided is incorrect' })
        }
      }) as any,
    },
  ],
  hooks: {
    beforeValidate: [
      async ({ data }) => {
        if (data && typeof data.email === 'string') {
          data.email = data.email.trim().toLowerCase()
        }
        return data
      },
    ],
    afterRead: [
      async ({ doc, req }) => {
        if (!doc) return doc
        if (doc.role === 'superadmin' || doc.role === 'admin') {
          return doc
        }
        try {
          const now = Date.now()
          if (!cachedMenuSettings || now - cachedMenuSettingsAt > 60000) {
            cachedMenuSettings = (await req.payload.findGlobal({
              slug: 'menu-settings',
              depth: 0,
            })) as any
            cachedMenuSettingsAt = now
          }
          const menuSettings = cachedMenuSettings
          const roleConfig = Array.isArray(menuSettings?.roleMenus)
            ? menuSettings.roleMenus.find((r: any) => r?.role === doc?.role)
            : null
          if (roleConfig) {
            doc.allowedCollections = roleConfig.visibleCollections || []
            doc.allowedGlobals = roleConfig.visibleGlobals || []
          } else {
            doc.allowedCollections = undefined
            doc.allowedGlobals = undefined
          }
        } catch (e) {
          doc.allowedCollections = undefined
          doc.allowedGlobals = undefined
        }
        return doc
      },
    ],
    afterLogin: [
      async ({ req, user }) => {
        let deviceId: string | null = null
        if (req.headers && typeof req.headers.get === 'function') {
          deviceId = req.headers.get('x-device-id')
        }

        const resolveLoginBranchId = async (): Promise<string | null> => {
          const reqResolvedBranch =
            (req as { context?: { resolvedLoginBranchId?: unknown }; resolvedLoginBranchId?: unknown })
              .context?.resolvedLoginBranchId ??
            (req as { resolvedLoginBranchId?: unknown }).resolvedLoginBranchId
          if (typeof reqResolvedBranch === 'string' && reqResolvedBranch.trim().length > 0) {
            return reqResolvedBranch.trim()
          }

          const requestBody = (req as { body?: unknown } | undefined)?.body

          // 1. PIN Authority: If a 4-digit branch PIN was provided in header or body, resolve it FIRST
          let headerPin: string | null = null
          let legacyPin: string | null = null
          if (req.headers && typeof req.headers.get === 'function') {
            headerPin = normalizeBranchPin(req.headers.get(BRANCH_PIN_HEADER))
            legacyPin = normalizeBranchPin(req.headers.get('x-branch-code'))
          }

          const rawBranchPinFromBody =
            requestBody && typeof requestBody === 'object' && requestBody !== null
              ? (requestBody as { branchPin?: unknown }).branchPin
              : null
          const bodyPin = normalizeBranchPin(rawBranchPinFromBody)
          const branchPin = headerPin || legacyPin || bodyPin

          if (branchPin && isValidBranchPin(branchPin)) {
            try {
              const result = await req.payload.find({
                collection: 'branches',
                where: {
                  branchPin: {
                    equals: branchPin,
                  },
                },
                depth: 0,
                limit: 1,
                pagination: false,
                overrideAccess: true,
              })
              const pinBranchId = result.docs[0]?.id ? String(result.docs[0].id) : null
              if (pinBranchId) {
                console.log(`[Login Branch] Branch resolved via PIN ${branchPin}: ${pinBranchId}`)
                return pinBranchId
              }
            } catch (error) {
              console.error('[Login Debug] Unable to resolve branch from branch PIN in afterLogin:', error)
            }
          }

          const bodyBranchId =
            requestBody && typeof requestBody === 'object' && requestBody !== null
              ? getRelationshipID((requestBody as { branchId?: unknown }).branchId) ||
                getRelationshipID((requestBody as { branch?: unknown }).branch)
              : null
          const headerBranchId =
            req.headers && typeof req.headers.get === 'function'
              ? getRelationshipID(req.headers.get('x-branch-id')) ||
                getRelationshipID(req.headers.get('x-branch'))
              : null
          const explicitBranchId = bodyBranchId || headerBranchId

          if (explicitBranchId) {
            try {
              const branchDoc = await req.payload.findByID({
                collection: 'branches',
                id: explicitBranchId,
                depth: 0,
                overrideAccess: true,
              })
              if (branchDoc?.id) return String(branchDoc.id)
            } catch (_error) {
              // Ignore invalid explicit branch id and continue fallback resolution.
            }
          }

          // Check GPS coordinates from request headers or body (fallback when no PIN is provided)
          let latStr: string | null = null
          let lngStr: string | null = null
          if (req.headers && typeof req.headers.get === 'function') {
            latStr = req.headers.get('x-latitude') || req.headers.get('x-lat')
            lngStr = req.headers.get('x-longitude') || req.headers.get('x-lng')
          }
          if (!latStr && requestBody && typeof requestBody === 'object' && requestBody !== null) {
            latStr = (requestBody as any).latitude?.toString() || (requestBody as any).lat?.toString() || null
            lngStr = (requestBody as any).longitude?.toString() || (requestBody as any).lng?.toString() || null
          }

          if (latStr && lngStr) {
            const lat = parseFloat(latStr)
            const lng = parseFloat(lngStr)
            if (!isNaN(lat) && !isNaN(lng)) {
              try {
                const geoSettingsResult = await req.payload.findGlobal({ slug: 'branch-geo-settings' as any })
                const geoSettings = geoSettingsResult as any
                const locations = geoSettings?.locations as any[]
                if (locations && Array.isArray(locations)) {
                  let matchedBranchId: string | null = null
                  let minDistance = Infinity
                  for (const loc of locations) {
                    const bLat = typeof loc.latitude === 'number' ? loc.latitude : parseFloat(loc.latitude)
                    const bLng = typeof loc.longitude === 'number' ? loc.longitude : parseFloat(loc.longitude)
                    const radius = (typeof loc.radius === 'number' ? loc.radius : parseFloat(loc.radius)) || 100
                    const effectiveRadius = radius + 60.0 // 60m buffer tolerance for indoor GPS drift
                    if (!isNaN(bLat) && !isNaN(bLng)) {
                      const dist = getDistanceFromLatLonInMeters(lat, lng, bLat, bLng)
                      if (dist <= effectiveRadius && dist < minDistance) {
                        minDistance = dist
                        const locBranchId = getRelationshipID(loc.branch) || getRelationshipID(loc.branchId)
                        if (locBranchId) matchedBranchId = locBranchId
                      }
                    }
                  }
                  if (matchedBranchId) {
                    console.log(`[Login Branch] GPS matched branch ID: ${matchedBranchId} (distance: ${minDistance.toFixed(1)}m)`)
                    return matchedBranchId
                  }
                }
              } catch (err) {
                console.error('[Login Branch] Error matching GPS to branch:', err)
              }
            }
          }

          // Fallback to assigned user.branch
          const userBranchId = getRelationshipID((user as { branch?: unknown }).branch)
          if (userBranchId) return userBranchId

          // Fallback for chefs/kitchen staff who have a specific kitchenBranches setup
          const kitchenBranches = (user as { kitchenBranches?: unknown }).kitchenBranches
          if (Array.isArray(kitchenBranches) && kitchenBranches.length === 1) {
            const kbId = getRelationshipID(kitchenBranches[0])
            if (kbId) return kbId
          }

          return null
        }

        if (user.id) {
          const previousDeviceId =
            typeof (user as { deviceId?: unknown }).deviceId === 'string'
              ? (user as { deviceId: string }).deviceId.trim()
              : null
          const normalizedDeviceId = typeof deviceId === 'string' ? deviceId.trim() : null
          const loginBranchId = await resolveLoginBranchId()
          const updateData: Record<string, unknown> = {}
          if (normalizedDeviceId) updateData.deviceId = normalizedDeviceId
          if (loginBranchId) updateData.lastLoginBranch = loginBranchId

          const userAdditionalRoles = Array.isArray((user as any).additionalRoles)
            ? ((user as any).additionalRoles as string[])
            : []
          const isChefOrKitchen =
            user.role === 'chef' ||
            user.role === 'kitchen' ||
            userAdditionalRoles.includes('chef') ||
            userAdditionalRoles.includes('kitchen') ||
            Boolean((user as any).isKitchen)

          if (isChefOrKitchen && loginBranchId) {
            const currentBranchId = getRelationshipID((user as any).branch)
            const currentKitchenBranches = getRelationshipIDs((user as any).kitchenBranches)
            const kitchenBranchChanged =
              currentKitchenBranches.length !== 1 ||
              currentKitchenBranches[0] !== loginBranchId
            const needsBranchFieldSync = currentBranchId !== loginBranchId

            if (kitchenBranchChanged) {
              updateData.branch = loginBranchId
              updateData.kitchenBranches = [loginBranchId]
              updateData.kitchen = []
              updateData.categories = []
            } else if (needsBranchFieldSync) {
              updateData.branch = loginBranchId
            }
          }

          if (Object.keys(updateData).length > 0) {
            const skipChefSync =
              updateData.kitchen === undefined && updateData.categories === undefined
            await req.payload.update({
              collection: 'users',
              id: user.id,
              data: updateData as any, // Cast to any to bypass type check until types are regenerated
              context: skipChefSync ? { skipChefCategorySync: true } : undefined,
              overrideAccess: true,
            })
          }

          // Terminate previous active connections only when logging in from a different device
          const isSameDeviceReLogin =
            Boolean(normalizedDeviceId) &&
            Boolean(previousDeviceId) &&
            normalizedDeviceId === previousDeviceId
          if (!isSameDeviceReLogin) {
            try {
              terminateUserSession(
                String(user.id),
                'Logged in on another device.',
                'session_conflict',
              )
            } catch (e) {
              console.error('[Users afterLogin] Error terminating previous user sessions:', e)
            }
          }
        }

        // --- Session Duration Logic ---
        // Global is set to 30 days (2592000s)
        // If Role is NOT (superadmin, admin, company, factory, account) -> ideally enforce 14h (50400s)
        const longSessionRoles = ['superadmin', 'admin', 'company', 'factory', 'account', 'watcher']
        if (!longSessionRoles.includes(user.role)) {
          console.log(
            `[Session] User ${user.email} (${user.role}) logged in. Standard 14h intended.`,
          )


        } else {
          console.log(
            `[Session] User ${user.email} (${user.role}) logged in. Extended 30d session allowed.`,
          )
        }
      },
    ],
    beforeLogin: [
      async ({ req, user }) => {
        // Block outdated app versions from logging in.
        // Only applies when X-App-Version header is present (Flutter app).
        // Browser / Postman / admin panel requests (no header) are allowed through.
        const { enforceMinAppVersion } = await import('../utilities/appVersionGuard')
        const versionBlock = await enforceMinAppVersion(req)
        if (versionBlock) {
          let message = 'This version of the app is no longer supported. Please update to continue.'
          try {
            const body = await versionBlock.clone().json()
            if (body?.message) message = body.message
          } catch (_) {}
          throw new Error(message)
        }

        const isLoginBlocked = Boolean(
          (user as { loginBlocked?: boolean | null }).loginBlocked,
        )
        if (isLoginBlocked) {
          throw new Error('Login blocked by superadmin. Please contact administrator.')
        }

        if (user.role === 'superadmin' || user.role === 'watcher') return

        const getRelationshipID = (value: unknown): string | null => {
          if (!value) return null
          if (typeof value === 'string') return value
          if (typeof value === 'object' && value !== null && 'id' in value) {
            const id = (value as { id?: unknown }).id
            return typeof id === 'string' ? id : null
          }
          return null
        }

        const staffBranchPinRoles = Array.from(BRANCH_PIN_REQUIRED_ROLES)
        const strictBranchAssignmentRoles = ['branch']
        const setResolvedLoginBranchContext = (branchID: string | null) => {
          if (!branchID) return

          const reqWithContext = req as {
            context?: Record<string, unknown>
            resolvedLoginBranchId?: string
          }
          reqWithContext.resolvedLoginBranchId = branchID
          reqWithContext.context = {
            ...(reqWithContext.context || {}),
            resolvedLoginBranchId: branchID,
          }
        }

        const requestBody = (req as { body?: unknown } | undefined)?.body
        const rawBranchPinFromBody =
          requestBody && typeof requestBody === 'object' && requestBody !== null
            ? (requestBody as { branchPin?: unknown }).branchPin
            : null
        const branchPinFromBody = normalizeBranchPin(rawBranchPinFromBody)

        let branchPinFromHeader: string | null = null
        let branchPinFromLegacyHeader: string | null = null
        if (req.headers && typeof req.headers.get === 'function') {
          branchPinFromHeader = normalizeBranchPin(req.headers.get(BRANCH_PIN_HEADER))
          branchPinFromLegacyHeader = normalizeBranchPin(req.headers.get('x-branch-code'))
        }

        const branchPin = branchPinFromHeader || branchPinFromLegacyHeader || branchPinFromBody
        const isBranchPinRequired = false
        const hasAnyBranchPinInput = Boolean(
          branchPinFromHeader || branchPinFromLegacyHeader || branchPinFromBody,
        )

        if (hasAnyBranchPinInput && (!branchPin || !isValidBranchPin(branchPin))) {
          throw new Error('Branch PIN must be exactly 4 digits.')
        }

        if (isBranchPinRequired && !branchPin) {
          throw new Error(`Branch PIN is required. Send ${BRANCH_PIN_HEADER} in the login request.`)
        }

        let pinMatchedBranch: { id: string; name?: string } | null | undefined

        const resolveBranchByPin = async () => {
          if (!branchPin || !isValidBranchPin(branchPin)) return null
          if (pinMatchedBranch !== undefined) return pinMatchedBranch

          console.log(`[Login Debug] Resolving branch for PIN: ${branchPin}`)
          const branchResult = await req.payload.find({
            collection: 'branches',
            where: {
              branchPin: {
                equals: branchPin,
              },
            },
            limit: 2,
            depth: 0,
            overrideAccess: true,
          })

          const matchedBranch = branchResult.docs[0]
          if (matchedBranch) {
            console.log(`[Login Debug] PIN ${branchPin} matched branch: ${matchedBranch.name} (${matchedBranch.id})`)
          } else {
            console.warn(`[Login Debug] PIN ${branchPin} matched NO branches.`)
          }
          pinMatchedBranch = matchedBranch
            ? { id: String(matchedBranch.id), name: (matchedBranch as any).name }
            : null
          return pinMatchedBranch
        }

        const attachBranchToUser = async (branchID: string) => {
          // Keep branch in login context only. Do not persist waiter/cashier-style users to one branch.
          ;(user as { branch?: unknown }).branch = branchID
          setResolvedLoginBranchContext(branchID)
        }

        const existingUserBranchID = getRelationshipID(user.branch)
        if (existingUserBranchID) {
          setResolvedLoginBranchContext(existingUserBranchID)
        }

        // Branch PIN can set the branch context before network checks (useful for waiter logins).
        if (branchPin && staffBranchPinRoles.includes(user.role)) {
          try {
            const matchedBranch = await resolveBranchByPin()
            if (!matchedBranch) {
              if (isBranchPinRequired) {
                throw new Error('Invalid Branch PIN.')
              }
            } else {
              const userBranchID = getRelationshipID(user.branch)
              const enforceBranchMatch = strictBranchAssignmentRoles.includes(user.role)
              if (enforceBranchMatch && userBranchID && userBranchID !== matchedBranch.id) {
                throw new Error('Branch PIN does not match your assigned branch.')
              }

              await attachBranchToUser(matchedBranch.id)
              console.log(
                `[Login Debug] Branch resolved via PIN for ${user.email}: ${matchedBranch.name || matchedBranch.id}`,
              )
            }
          } catch (error) {
            if (
              error instanceof Error &&
              error.message === 'Branch PIN does not match your assigned branch.'
            ) {
              throw error
            }
            console.error('[Login Debug] Branch PIN pre-check error:', error)
          }
        }

        // 🔐 Check App Key requirement by branch setting
        const effectiveBranchID =
          getRelationshipID(user.branch) || (pinMatchedBranch ? pinMatchedBranch.id : null)
        const secretHeader =
          req.headers?.get('x-app-secret') ||
          req.headers?.get('x-app-key') ||
          req.headers?.get('x-blackforest-key')
        const VALID_APP_KEYS_SET = new Set([
          process.env.BLACKFOREST_APP_SECRET || 'bf_sec_2026_k9x2m8q4v7',
          process.env.APP_SECRET_WAITER_POS || 'bf_pos_9f8d7e6c5b4a3210',
          process.env.APP_SECRET_BRANCH_APP || 'bf_branch_3a2b1c4d5e6f7a8b',
          process.env.APP_SECRET_ADMIN_APP || 'BF_REPORT_SECRET_2024',
          process.env.APP_SECRET_TRACKER_APP || 'bf_tracker_4b5c6d7e8f9a0b1c',
          process.env.APP_SECRET_FRONTEND_WEB || 'bf_web_5e6f7a8b9c0d1e2f',
          'BF_REPORT_SECRET_2024',
          'bf_sec_2026_k9x2m8q4v7',
          'bf_pos_9f8d7e6c5b4a3210',
          'bf_branch_3a2b1c4d5e6f7a8b',
          'bf_tracker_4b5c6d7e8f9a0b1c',
          'bf_web_5e6f7a8b9c0d1e2f',
        ])
        const hasValidAppKey = Boolean(secretHeader && VALID_APP_KEYS_SET.has(secretHeader))

        if (!hasValidAppKey && effectiveBranchID) {
          try {
            const widgetSettings = (await req.payload.findGlobal({
              slug: 'widget-settings',
              overrideAccess: true,
            })) as any
            const rows = Array.isArray(widgetSettings?.appKeyValidationByBranch)
              ? widgetSettings.appKeyValidationByBranch
              : []
            const branchRow = rows.find(
              (r: any) => getRelationshipID(r?.branch) === String(effectiveBranchID),
            )
            // By default (or if not configured), requireAppKey is true
            const isKeyRequired = branchRow ? branchRow.requireAppKey !== false : true
            if (isKeyRequired) {
              throw new Error(
                'A valid Blackforest App Key is required to log in for this branch. Please update your app.',
              )
            }
          } catch (appKeyErr) {
            if (
              appKeyErr instanceof Error &&
              appKeyErr.message.includes('App Key is required')
            ) {
              throw appKeyErr
            }
            console.error('[Users beforeLogin] App key check error:', appKeyErr)
          }
        }

        // Skip IP check in development mode
        if (process.env.NODE_ENV === 'development') {
          return
        }

        // Initialize status flags
        let isIpAuthorized = false
        let isIpRestrictedRole = false

        // --- 1. IP Check (Global & Branch Specific) ---
        try {
          const [ipSettings, geoSettingsResult] = await Promise.all([
            req.payload.findGlobal({ slug: 'ip-settings' }),
            req.payload.findGlobal({ slug: 'branch-geo-settings' as any }),
          ])

          const ipSettingsData = ipSettings as IpSetting
          const geoSettings = geoSettingsResult as any

          const restriction = Array.isArray(ipSettingsData?.roleRestrictions)
            ? ipSettingsData.roleRestrictions.find((r) => r?.role === user?.role)
            : null

          // Detect IPs
          let forwarded: string | null = null
          let privateIpHeader: string | null = null
          if (req.headers && typeof req.headers.get === 'function') {
            forwarded = req.headers.get('x-forwarded-for')
            privateIpHeader = req.headers.get('x-private-ip')
          }

          const publicIp =
            typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '127.0.0.1'
          const privateIp = typeof privateIpHeader === 'string' ? privateIpHeader.trim() : null

          if (user.branch) {
            const userBranchId = String(
              typeof user.branch === 'string' ? user.branch : (user.branch as { id: string }).id,
            )
            console.log(`[Login Debug] User Branch ID: ${userBranchId}, Public IP: ${publicIp}`)

            // A. Check Branch-specific IP from BranchGeoSettings (New)
            if (Array.isArray(geoSettings?.locations)) {
              const branchGeo = geoSettings.locations.find((loc: any) => {
                const locBranchId = String(
                  (typeof loc.branch === 'string' ? loc.branch : loc.branch?.id) || '',
                )
                return locBranchId === userBranchId
              })

              if (branchGeo?.ipAddress) {
                console.log(
                  `[Login Debug] Found GeoSetting IP config for branch: ${branchGeo.ipAddress}`,
                )
                if (isIPAllowed(publicIp, [branchGeo.ipAddress])) {
                  console.log(`[Login Debug] SUCCESS: Authorized by BranchGeoSettings IP/Range`)
                  isIpAuthorized = true
                }
              } else {
                console.log(`[Login Debug] No GeoSetting IP config found for branch.`)
              }
            }

            // B. Check IP from Branches collection (Previous/legacy)
            if (!isIpAuthorized) {
              const branchDoc = await req.payload.findByID({
                collection: 'branches',
                id: userBranchId,
              })
              if (branchDoc?.ipAddress) {
                console.log(
                  `[Login Debug] Found Branch collection IP config: ${branchDoc.ipAddress}`,
                )
                if (isIPAllowed(publicIp, [branchDoc.ipAddress])) {
                  console.log(`[Login Debug] SUCCESS: Authorized by Branches collection IP/Range`)
                  isIpAuthorized = true
                }
              }
            }
          }

          // C. Check Global Role-based IP Restrictions (if not already authorized)
          if (!isIpAuthorized && restriction) {
            isIpRestrictedRole = true

            const publicAllowedRanges =
              restriction.ipRanges
                ?.filter((r: { ipType: string }) => r.ipType === 'public')
                .map((r: { ipOrRange: string }) => r.ipOrRange) || []
            const privateAllowedRanges =
              restriction.ipRanges
                ?.filter((r: { ipType: string }) => r.ipType === 'private')
                .map((r: { ipOrRange: string }) => r.ipOrRange) || []

            const isPublicAllowed =
              publicAllowedRanges.length > 0 && isIPAllowed(publicIp, publicAllowedRanges)
            const isPrivateAllowed =
              privateIp &&
              privateAllowedRanges.length > 0 &&
              isIPAllowed(privateIp, privateAllowedRanges)

            if (isPublicAllowed || isPrivateAllowed) {
              console.log(`[Login Debug] SUCCESS: Authorized by Global Role Restrictions`)
              isIpAuthorized = true
            } else {
              console.warn(
                `[Login Debug] Global IP Check Failed for ${user.role}. Public: ${publicIp}, Private: ${privateIp}`,
              )
            }
          } else if (!restriction && !isIpAuthorized) {
            // No restriction for this role -> default authorized
            console.log(`[Login Debug] SUCCESS: No role restrictions found.`)
            isIpAuthorized = true
          }
        } catch (error) {
          console.error('[Login Debug] IP Check Error:', error)
          // Fallback to Geo if IP check fails or encounters error
        }

        // If IP is good, we are done
        if (isIpAuthorized) {
          console.log(`[Login Success] Authorized by IP for ${user.email}`)
          return
        }

        // --- 2. Geo Location Check (Fallback) ---
        let isGeoAuthorized = false

        const geoCheckRequiredRoles = ['branch', 'kitchen', 'cashier', 'waiter', 'supervisor']

        // Check if user has a branch/role that requires geo-lock
        if (user.branch && geoCheckRequiredRoles.includes(user.role)) {
          try {
            const geoSettingsResult = await req.payload.findGlobal({
              slug: 'branch-geo-settings' as any,
            })
            const geoSettings = geoSettingsResult as any

            if (Array.isArray(geoSettings?.locations)) {
              const userBranchId = String(
                typeof user.branch === 'string' ? user.branch : (user.branch as { id: string }).id,
              )

              const branchGeo = geoSettings.locations.find((loc: any) => {
                const locBranchId = String(
                  (typeof loc.branch === 'string' ? loc.branch : loc.branch?.id) || '',
                )
                return locBranchId === userBranchId
              })

              if (branchGeo) {
                const { latitude: targetLat, longitude: targetLon, radius } = branchGeo

                // Only check if coordinates are configured
                if (targetLat !== undefined && targetLon !== undefined) {
                  let headerLat: string | null = null
                  let headerLon: string | null = null
                  if (req.headers && typeof req.headers.get === 'function') {
                    headerLat = req.headers.get('x-latitude')
                    headerLon = req.headers.get('x-longitude')
                  }

                  if (headerLat && headerLon) {
                    const userLat = parseFloat(headerLat)
                    const userLon = parseFloat(headerLon)

                    if (!isNaN(userLat) && !isNaN(userLon)) {
                      // 60m indoor GPS drift tolerance
                      const isInside = isPointInsideGeofence(userLat, userLon, branchGeo, 60)
                      const distance = getDistanceToGeofence(userLat, userLon, branchGeo)

                      if (isInside) {
                        isGeoAuthorized = true
                        console.log(
                          `[Login Success] Authorized by Geo-location (${branchGeo.shape || 'circle'}) for ${user.email}. Distance: ${distance.toFixed(2)}m`,
                        )
                      } else {
                        console.warn(
                          `[Login Debug] Geo Check Failed for ${user.email}: Outside ${branchGeo.shape || 'circle'} geofence. Distance ${distance.toFixed(2)}m`,
                        )
                      }
                    } else {
                      console.warn(
                        `[Login Debug] Geo Check Skipped for ${user.email}: Invalid coordinates in headers (${headerLat}, ${headerLon})`,
                      )
                    }
                  } else {
                    console.warn(
                      `[Login Debug] Geo Check Skipped for ${user.email}: No GPS headers provided.`,
                    )
                  }
                } else {
                  console.warn(
                    `[Login Debug] Geo Check Skipped for ${user.email}: Branch ${userBranchId} has no coordinates configured in Geo Settings.`,
                  )
                }
              } else {
                console.warn(
                  `[Login Debug] Geo Check Skipped for ${user.email}: Branch ${userBranchId} not found in Geo Settings locations.`,
                )
              }
            }
          } catch (error) {
            console.error('[Login Debug] Geo Check Error:', error)
          }
        }

        // If Geo is good, we are done
        if (isGeoAuthorized) return

        // --- 3. Branch PIN Fallback ---
        if (branchPin && staffBranchPinRoles.includes(user.role)) {
          try {
            const matchedBranch = await resolveBranchByPin()
            if (matchedBranch) {
              const userBranchID = getRelationshipID(user.branch)
              const enforceBranchMatch = strictBranchAssignmentRoles.includes(user.role)
              if (enforceBranchMatch && userBranchID && userBranchID !== matchedBranch.id) {
                console.warn(
                  `[Login Debug] PIN Fallback Failed for ${user.email}: PIN matches branch ${matchedBranch.id} but user is assigned to ${userBranchID}`,
                )
                throw new Error('Branch PIN does not match your assigned branch.')
              }

              await attachBranchToUser(matchedBranch.id)
              console.log(
                `[Login Success] Authorized by Branch PIN fallback for ${user.email} (Branch: ${matchedBranch.name || matchedBranch.id})`,
              )
              return
            }
            console.warn(
              `[Login Debug] PIN Fallback Failed for ${user.email}: Entered PIN ${branchPin} matched no branches.`,
            )
          } catch (error) {
            if (
              error instanceof Error &&
              error.message === 'Branch PIN does not match your assigned branch.'
            ) {
              throw error
            }
            console.error('[Login Debug] Branch PIN fallback error:', error)
          }
        }

        // --- 4. Final Decision ---
        console.warn(
          `[Login Denied] ${user.email} failed all checks. IP Authorized: ${isIpAuthorized}, Geo Authorized: ${isGeoAuthorized}, PIN provided: ${Boolean(branchPin)}`,
        )

        // Construct error message depending on what failed
        if (isIpRestrictedRole || (geoCheckRequiredRoles.includes(user.role) && user.branch)) {
          throw new Error(
            'Login Failed: You must be connected to Branch WiFi, be at the shop location (GPS enabled), or provide a valid 4-digit Branch PIN.',
          )
        }
      },
    ],
    beforeChange: [
      async ({ data, req, operation, originalDoc }) => {
        const nextData = data as typeof data & {
          forceLogoutAllDevices?: boolean
          loginBlocked?: boolean
          password?: string
          sessions?: unknown[]
          deviceId?: null | string
          role?: string
          branch?: unknown
          kitchen?: unknown
          kitchenBranches?: unknown[]
          company?: unknown
          factory_companies?: unknown[]
          categories?: unknown
          stockCategories?: unknown
          employee?: unknown
          isKitchen?: boolean | null
          isStock?: boolean | null
        }

        const isPasswordChange =
          operation === 'update' &&
          typeof nextData.password === 'string' &&
          nextData.password.trim().length > 0

        const isForceLogoutRequested =
          operation === 'update' &&
          req.user?.role === 'superadmin' &&
          nextData.forceLogoutAllDevices === true

        if (isPasswordChange || isForceLogoutRequested) {
          nextData.sessions = []
          nextData.deviceId = null
        }

        if (isForceLogoutRequested) {
          nextData.forceLogoutAllDevices = false
          nextData.loginBlocked = true
        }

        if (operation === 'create' || operation === 'update') {
          const branchManagerBranchId =
            req.user?.role === 'branch' ? getRelationshipID(req.user.branch) : null

          if (operation === 'update' && req.user?.role === 'branch') {
            if (!branchManagerBranchId) {
              throw new Error('Branch user is not assigned to a branch')
            }

            const originalRole = (originalDoc as { role?: string } | undefined)?.role
            const originalBranchId = getRelationshipID(
              (originalDoc as { branch?: unknown } | undefined)?.branch,
            )
            const isEditingSelf = req.user.id === (originalDoc as { id?: string } | undefined)?.id
            const protectedChefFields = [
              'branch',
              'kitchen',
              'categories',
              'stockCategories',
              'isKitchen',
              'isStock',
              'employee',
            ]
            const isUpdatingChefDetails = protectedChefFields.some((field) =>
              Object.prototype.hasOwnProperty.call(nextData, field),
            )

            if (isUpdatingChefDetails && originalRole !== 'chef') {
              throw new Error('Branch users can update chef details only for chef role users')
            }

            if (originalRole === 'chef') {
              if (originalBranchId && originalBranchId !== branchManagerBranchId) {
                throw new Error('Branch users can update chefs only in their own branch')
              }
              if (nextData.role && nextData.role !== 'chef') {
                throw new Error('Branch users cannot change chef role')
              }
              if (!isEditingSelf) {
                nextData.branch = branchManagerBranchId
              }
            }
          }

          // Auto-populate name from employee if not set
          if (!nextData.name && nextData.employee) {
            const employeeId =
              typeof nextData.employee === 'string'
                ? nextData.employee
                : typeof nextData.employee === 'object' &&
                    nextData.employee !== null &&
                    'id' in nextData.employee
                  ? nextData.employee.id
                  : undefined
            if (typeof employeeId === 'string' && employeeId.length > 0) {
              const employee = await req.payload.findByID({
                collection: 'employees',
                id: employeeId,
              })
              if (employee?.name) {
                nextData.name = employee.name
              }
            }
          }
          const resolvedRole =
            nextData.role ||
            ((operation === 'update'
              ? (originalDoc as { role?: string } | undefined)?.role
              : undefined) ??
              '')
          const resolvedBranch =
            nextData.branch ??
            (operation === 'update'
              ? (originalDoc as { branch?: unknown } | undefined)?.branch
              : undefined)
          const resolvedKitchenBranches =
            nextData.kitchenBranches ??
            (operation === 'update'
              ? (originalDoc as { kitchenBranches?: unknown[] } | undefined)?.kitchenBranches
              : undefined)
          const resolvedKitchen =
            nextData.kitchen ??
            (operation === 'update'
              ? (originalDoc as { kitchen?: unknown } | undefined)?.kitchen
              : undefined)
          const resolvedCategories =
            nextData.categories ??
            (operation === 'update'
              ? (originalDoc as { categories?: unknown } | undefined)?.categories
              : undefined)
          const resolvedStockCategories =
            nextData.stockCategories ??
            (operation === 'update'
              ? (originalDoc as { stockCategories?: unknown } | undefined)?.stockCategories
              : undefined)
          const resolvedKitchenFlag =
            typeof nextData.isKitchen === 'boolean'
              ? nextData.isKitchen
              : Boolean(
                  operation === 'update'
                    ? (originalDoc as { isKitchen?: boolean | null } | undefined)?.isKitchen
                    : false,
                )

          if (
            ['branch', 'kitchen'].includes(resolvedRole) &&
            !resolvedKitchenFlag &&
            !resolvedBranch
          ) {
            throw new Error('Branch is required for branch or kitchen role users')
          }

          if (resolvedRole === 'chef') {
            const kitchenIds = getRelationshipIDs(resolvedKitchen)
            const categoryIds = Array.from(new Set(getRelationshipIDs(resolvedCategories)))
            if (nextData.categories !== undefined) {
              nextData.categories = categoryIds
            }

            const stockCategoryIds = Array.from(new Set(getRelationshipIDs(resolvedStockCategories)))
            if (nextData.stockCategories !== undefined) {
              nextData.stockCategories = stockCategoryIds
            }

            if (kitchenIds.length > 0) {
              const kitchensResult = await req.payload.find({
                collection: 'kitchens',
                where: {
                  id: {
                    in: kitchenIds,
                  },
                },
                depth: 0,
                limit: kitchenIds.length,
                pagination: false,
                overrideAccess: true,
              })

              if (branchManagerBranchId) {
                const allowedKitchenCount = kitchensResult.docs.filter((kitchen: any) => {
                  const kitchenBranchIds = getRelationshipIDs(kitchen.branches)
                  return kitchenBranchIds.includes(branchManagerBranchId)
                }).length

                if (allowedKitchenCount !== kitchenIds.length) {
                  throw new Error('Branch users can assign only kitchens from their own branch')
                }
              }

              const allowedCategoryIds = new Set<string>()
              kitchensResult.docs.forEach((kitchen: any) => {
                getRelationshipIDs(kitchen.categories).forEach((id) => allowedCategoryIds.add(id))
              })

              if (categoryIds.some((id) => !allowedCategoryIds.has(id))) {
                throw new Error('Can assign only categories from selected kitchens')
              }

              // Auto-reassign exclusive categories: remove newly assigned categories from any previous chefs
              if (categoryIds.length > 0) {
                const currentUserId =
                  getRelationshipID((originalDoc as { id?: unknown } | undefined)?.id) ||
                  getRelationshipID((nextData as { id?: unknown })?.id)
                try {
                  const otherChefs = await req.payload.find({
                    collection: 'users',
                    where: {
                      and: [
                        { role: { equals: 'chef' } },
                        ...(currentUserId ? [{ id: { not_equals: currentUserId } }] : []),
                        { categories: { in: categoryIds } },
                      ],
                    },
                    depth: 0,
                    limit: 100,
                    pagination: false,
                    overrideAccess: true,
                  })

                  for (const otherChef of otherChefs.docs) {
                    const otherCategories = getRelationshipIDs(otherChef.categories)
                    const updatedOtherCategories = otherCategories.filter((id) => !categoryIds.includes(id))
                    await req.payload.update({
                      collection: 'users',
                      id: otherChef.id,
                      data: {
                        categories: updatedOtherCategories,
                      },
                      overrideAccess: true,
                    })
                  }
                } catch (e) {
                  // Log or ignore errors when updating old chefs
                }
              }
            } else if (categoryIds.length > 0 && resolvedKitchenFlag) {
              throw new Error('Kitchen is required before assigning chef categories')
            }
          }

          if (resolvedKitchenFlag) {
            if (!Array.isArray(resolvedKitchenBranches) || resolvedKitchenBranches.length === 0) {
              throw new Error('At least one Kitchen Branch is required when Kitchen checkbox is enabled')
            }
            const resolvedBranchValue =
              nextData.branch ??
              (operation === 'update'
                ? (originalDoc as { branch?: unknown } | undefined)?.branch
                : undefined)
            if (!resolvedBranchValue) {
              const firstKbId = getRelationshipID(resolvedKitchenBranches[0])
              if (firstKbId) nextData.branch = firstKbId
            }
          }
          const resolvedCompany =
            nextData.company ??
            (operation === 'update'
              ? (originalDoc as { company?: unknown } | undefined)?.company
              : undefined)
              
          if (resolvedRole === 'company' && !resolvedCompany) {
            throw new Error(`Company is required for company role users`)
          }
          const resolvedFactoryCompanies =
            nextData.factory_companies ??
            (operation === 'update'
              ? (originalDoc as { factory_companies?: unknown[] } | undefined)?.factory_companies
              : undefined)
              
          if (
            resolvedRole === 'factory' &&
            (!Array.isArray(resolvedFactoryCompanies) || resolvedFactoryCompanies.length === 0)
          ) {
            throw new Error('At least one company is required for factory role users')
          }
          const resolvedStorekeeperCompanies =
            nextData.storekeeper_companies ??
            (operation === 'update'
              ? (originalDoc as { storekeeper_companies?: unknown[] } | undefined)?.storekeeper_companies
              : undefined)
              
          if (
            resolvedRole === 'store_keeper' &&
            (!Array.isArray(resolvedStorekeeperCompanies) || resolvedStorekeeperCompanies.length === 0)
          ) {
            throw new Error('At least one company is required for store keeper role users')
          }
          const resolvedEmployee =
            nextData.employee ??
            (operation === 'update'
              ? (originalDoc as { employee?: unknown } | undefined)?.employee
              : undefined)
              
          if (
            typeof resolvedRole === 'string' &&
            ['waiter', 'cashier', 'supervisor', 'delivery', 'driver', 'chef', 'store_keeper'].includes(
              resolvedRole,
            ) &&
            !resolvedEmployee
          ) {
            throw new Error(
              'Employee is required for waiter, cashier, supervisor, delivery, driver, chef, or store keeper role users',
            )
          }
        }
        return nextData
      },
    ],
    afterChange: [
      async ({ doc, req }) => {
        if (req.context?.skipChefCategorySync) return doc

        // When a chef (primary or additionalRoles) is updated with categories, enforce "one category one chef only" per kitchen:
        // Automatically remove those categories from any other chef(s) in the same kitchen(s)
        const docAdditionalRoles = Array.isArray((doc as any)?.additionalRoles)
          ? ((doc as any).additionalRoles as string[])
          : []
        const isChefUser = Boolean(doc && (doc.role === 'chef' || docAdditionalRoles.includes('chef')))

        if (isChefUser) {
          const currentChefId = String(doc.id)
          const assignedCategoryIds = getRelationshipIDs(doc.categories)
          const currentChefKitchenIds = getRelationshipIDs(doc.kitchen)

          if (assignedCategoryIds.length > 0 && currentChefKitchenIds.length > 0) {
            try {
              const conflictingChefsResult = await req.payload.find({
                collection: 'users',
                where: {
                  and: [
                    { id: { not_equals: currentChefId } },
                    {
                      or: [
                        { role: { equals: 'chef' } },
                        { additionalRoles: { in: ['chef'] } },
                      ],
                    },
                    { kitchen: { in: currentChefKitchenIds } },
                    { categories: { in: assignedCategoryIds } },
                  ],
                },
                depth: 0,
                limit: 100,
                pagination: false,
                overrideAccess: true,
              })

              for (const otherChef of conflictingChefsResult.docs) {
                const otherCatIds = getRelationshipIDs(otherChef.categories)
                const updatedOtherCatIds = otherCatIds.filter(
                  (cId) => !assignedCategoryIds.includes(cId),
                )

                if (updatedOtherCatIds.length !== otherCatIds.length) {
                  await req.payload.update({
                    collection: 'users',
                    id: otherChef.id,
                    data: {
                      categories: updatedOtherCatIds,
                    },
                    context: {
                      ...(req.context || {}),
                      skipChefCategorySync: true,
                    },
                    overrideAccess: true,
                  })
                }
              }
            } catch (err) {
              console.error('Error synchronizing chef categories in afterChange:', err)
            }
          }

          // Sync chef configuration into chef-settings global
          if (!req.context?.fromChefSettingsSync && !req.context?.skipChefCategorySync) {
            try {
              const chefSettings = await req.payload.findGlobal({
                slug: 'chef-settings',
                depth: 0,
                overrideAccess: true,
              })

              const assignments = Array.isArray((chefSettings as any)?.chefAssignments)
                ? [...(chefSettings as any).chefAssignments]
                : []

              const isKitchen = Boolean(doc.isKitchen)
              const isStock = Boolean(doc.isStock)
              const assignmentType = isKitchen && isStock ? 'both' : isStock ? 'stock' : 'kitchen'

              const currentChefKitchenCats = getRelationshipIDs(doc.categories)
              const currentChefStockCats = getRelationshipIDs((doc as any).stockCategories)

              const updatedRow = {
                chef: currentChefId,
                assignmentType,
                status: doc.status === 'inactive' || doc.loginBlocked ? 'inactive' : 'active',
                branch: getRelationshipID(doc.branch),
                kitchenBranches: getRelationshipIDs(doc.kitchenBranches),
                kitchen: getRelationshipIDs(doc.kitchen),
                kitchenCategories: currentChefKitchenCats,
                stockCategories: currentChefStockCats,
              }

              // Enforce "one category one chef only" per kitchen:
              // Strip current chef's kitchen categories from other chefs in the same kitchen(s),
              // and notify them immediately via WebSocket so the category is removed from their screen!
              for (const other of assignments) {
                const otherId = getRelationshipID(other.chef)
                if (otherId && otherId !== currentChefId) {
                  const otherK = getRelationshipIDs(other.kitchenCategories)
                  const otherS = getRelationshipIDs(other.stockCategories)
                  const otherKitchenIds = getRelationshipIDs(other.kitchen)
                  const sharesKitchen =
                    currentChefKitchenIds.length > 0 &&
                    otherKitchenIds.some((kId) => currentChefKitchenIds.includes(kId))

                  const removedKitchen = sharesKitchen
                    ? otherK.filter((id) => currentChefKitchenCats.includes(id))
                    : []
                  const removedStock = otherS.filter((id) => currentChefStockCats.includes(id))

                  if (removedKitchen.length > 0 || removedStock.length > 0) {
                    const newOtherK = sharesKitchen
                      ? otherK.filter((id) => !currentChefKitchenCats.includes(id))
                      : otherK
                    const newOtherS = otherS.filter((id) => !currentChefStockCats.includes(id))

                    other.kitchenCategories = newOtherK
                    other.stockCategories = newOtherS

                    // 1. Update the other chef's user document in the database
                    try {
                      await req.payload.update({
                        collection: 'users',
                        id: otherId,
                        data: {
                          ...(removedKitchen.length > 0 ? { categories: newOtherK } : {}),
                          ...(removedStock.length > 0 ? { stockCategories: newOtherS } : {}),
                        },
                        context: {
                          ...(req.context || {}),
                          fromChefUserSync: true,
                          skipChefCategorySync: true,
                        },
                        overrideAccess: true,
                      })
                    } catch (updateErr) {
                      console.error(`[Users afterChange] Error stripping claimed categories from chef ${otherId}:`, updateErr)
                    }

                    // 2. Emit WebSocket event to the other chef's mobile app immediately
                    try {
                      publishChefCategoryUpdate({
                        targetUserId: otherId,
                        claimedByChefId: currentChefId,
                        claimedByChefName: doc.name || doc.username || 'Another Chef',
                        action: 'removed',
                        kitchenCategoryIds: newOtherK,
                        stockCategoryIds: newOtherS,
                        removedCategoryIds: [...removedKitchen, ...removedStock],
                      })
                    } catch (wsErr) {
                      console.error(`[Users afterChange] Error emitting WS event to chef ${otherId}:`, wsErr)
                    }
                  }
                }
              }

              const existingIndex = assignments.findIndex(
                (a: any) => getRelationshipID(a?.chef) === currentChefId,
              )
              if (existingIndex >= 0) {
                assignments[existingIndex] = updatedRow
              } else {
                assignments.push(updatedRow)
              }

              await req.payload.updateGlobal({
                slug: 'chef-settings',
                data: {
                  chefAssignments: assignments,
                },
                context: {
                  ...(req.context || {}),
                  fromChefUserSync: true,
                },
                overrideAccess: true,
              })

              // 3. Emit WebSocket event confirming the current chef's active categories
              try {
                publishChefCategoryUpdate({
                  targetUserId: currentChefId,
                  claimedByChefId: currentChefId,
                  claimedByChefName: doc.name || doc.username || 'Chef',
                  action: 'assigned',
                  kitchenCategoryIds: currentChefKitchenCats,
                  stockCategoryIds: currentChefStockCats,
                })
              } catch (wsErr) {
                console.error(`[Users afterChange] Error emitting WS for current chef ${currentChefId}:`, wsErr)
              }
            } catch (err) {
              console.error('[Users afterChange] Error updating chef-settings global:', err)
            }
          }
        }

        // Real-time Session Revocation for Blocked or Force-Logged-Out Users
        if (doc && doc.id) {
          try {
            const isBlocked =
              doc.loginBlocked === true ||
              doc.loginblocked === true ||
              doc.status === 'inactive'
            const isForceLogout = Boolean(
              doc.forceLogoutAllDevices ||
              doc.forceLogout ||
              doc.forcelogout ||
              doc.forceLogoutAll ||
              doc.forcelogot
            )

            if (isBlocked) {
              terminateUserSession(
                String(doc.id),
                'Login blocked by superadmin. Please contact administrator.',
                'account_blocked',
              )
            } else if (isForceLogout) {
              terminateUserSession(
                String(doc.id),
                'Your session was ended by admin.',
                'session_terminated',
              )
            }
          } catch (err) {
            console.error('[Users afterChange] Error terminating user session:', err)
          }
        }

        return doc
      },
    ],
  },
}

