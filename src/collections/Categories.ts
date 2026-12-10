import { CollectionConfig, PayloadRequest, Where } from 'payload' // Added Where import for type safety in filterOptions
import { invalidateMenuCache } from '../utilities/menuCache'

// Assuming Company is exported from Companies.ts; if not, define a simple interface
// interface Company {
//   id: string
//   // Add other fields if needed for typing
// }

const Categories: CollectionConfig = {
  slug: 'categories',
  admin: {
    useAsTitle: 'name',
    group: 'Inventory',
    defaultColumns: ['name', 'company', 'isBilling', 'isCake', 'isStock', 'isKitchen'],
  },
  access: {
    read: () => true,
    create: ({ req }: { req: PayloadRequest }) =>
      req.user?.role === 'superadmin' ||
      req.user?.role === 'company' ||
      req.user?.role === 'branch',
    update: ({ req }: { req: PayloadRequest }) =>
      req.user?.role === 'superadmin' || req.user?.role === 'company',
    delete: ({ req }: { req: PayloadRequest }) => req.user?.role === 'superadmin',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'image',
      type: 'upload',
      relationTo: 'media',
      required: false,
    },
    {
      type: 'row',
      fields: [
        {
          name: 'isBilling',
          type: 'checkbox',
          defaultValue: false,
          admin: {
            width: '10%',
          },
        },
        {
          name: 'isCake',
          type: 'checkbox',
          defaultValue: false,
          admin: {
            width: '10%',
          },
        },
        {
          name: 'isStock',
          type: 'checkbox',
          defaultValue: false,
          admin: {
            width: '10%',
          },
        },
        {
          name: 'isKitchen',
          label: 'Is Kitchen',
          type: 'checkbox',
          defaultValue: false,
          admin: {
            width: '20%',
          },
        },
      ],
    },
    {
      name: 'company',
      type: 'relationship',
      relationTo: 'companies',
      hasMany: true,
      filterOptions: async ({ req }: { req: PayloadRequest }): Promise<Where | boolean> => {
        // Consistent typing
        const user = req.user
        if (user?.role === 'superadmin' || user?.role === 'admin' || user?.role === 'account' || user?.role === 'watcher') return true // Allow all (true = no filter)
        if (user?.role === 'company') {
          // Type guard for company
          const company = user.company
          const companyId =
            typeof company === 'object' && company !== null
              ? company.id
              : (company as string | undefined)
          if (!companyId) return false
          return { id: { equals: companyId } } as Where // Explicit cast for TS safety
        }
        if (user?.role === 'branch') {
          const branchId = typeof user.branch === 'string' ? user.branch : user.branch?.id
          if (!branchId) return false

          const branch = await req.payload.findByID({
            collection: 'branches',
            id: branchId,
            depth: 0,
          })

          const companyId =
            typeof branch.company === 'object' && branch.company !== null
              ? branch.company.id
              : (branch.company as string | undefined)
          if (!companyId) return false

          return { id: { equals: companyId } } as Where
        }
        return false // Deny for others
      },
    },
    {
      name: 'department',
      type: 'relationship',
      relationTo: 'departments',
      required: false,
      admin: {
        condition: (data) =>
          Array.isArray(data?.company) ? data.company.length > 0 : Boolean(data?.company),
      },
      filterOptions: ({ data }): false | Where => {
        // Sync version; no Promise needed here as it's not async
        if (!data?.company) return false
        const companyList = Array.isArray(data.company) ? data.company : [data.company]
        if (companyList.length === 0) return false
        return { company: { in: companyList } }
      },
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, req: _req, operation }) => {
        if (operation === 'create') {
          if (!data.company || data.company.length === 0) {
            throw new Error('At least one company must be selected.')
          }
        }
        if (operation === 'update') {
          if (data.company !== undefined && (!data.company || data.company.length === 0)) {
            throw new Error('At least one company must be selected.')
          }
        }
        return data
      },
    ],
    afterChange: [
      () => {
        invalidateMenuCache()
      },
    ],
    afterDelete: [
      () => {
        invalidateMenuCache()
      },
    ],
  },
  timestamps: true,
}

export default Categories
