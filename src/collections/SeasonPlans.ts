import type { CollectionConfig } from 'payload'

const SeasonPlans: CollectionConfig = {
  slug: 'season-plans',
  labels: {
    singular: 'Target',
    plural: 'Targets',
  },
  admin: {
    useAsTitle: 'title',
    description: 'Saved working notebooks for seasonal production targets and pinned filters.',
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    create: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => req.user?.role === 'superadmin' || Boolean(req.user),
  },
  hooks: {
    beforeChange: [
      ({ data, req, operation }) => {
        if (operation === 'create' && req.user && !data.createdBy) {
          data.createdBy = req.user.id
        }
        return data
      },
    ],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      defaultValue: 'Default Season Plan',
    },
    {
      name: 'isDefault',
      type: 'checkbox',
      defaultValue: true,
    },
    {
      type: 'row',
      fields: [
        {
          name: 'lastSeasonDbSource',
          type: 'text',
          defaultValue: 'none',
        },
        {
          name: 'thisYearDbSource',
          type: 'text',
          defaultValue: 'none',
        },
      ],
    },
    {
      name: 'pinnedBranches',
      type: 'relationship',
      relationTo: 'branches',
      hasMany: true,
    },
    {
      name: 'pinnedDepartments',
      type: 'relationship',
      relationTo: 'departments',
      hasMany: true,
    },
    {
      name: 'pinnedCategories',
      type: 'relationship',
      relationTo: 'categories',
      hasMany: true,
    },
    {
      name: 'pinnedProducts',
      type: 'relationship',
      relationTo: 'products',
      hasMany: true,
    },
    {
      type: 'row',
      fields: [
        {
          name: 'referenceStartDate',
          type: 'date',
          label: 'Last Season Start Date',
        },
        {
          name: 'referenceEndDate',
          type: 'date',
          label: 'Last Season End Date',
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'targetStartDate',
          type: 'date',
          label: 'Future Target Start Date',
        },
        {
          name: 'targetEndDate',
          type: 'date',
          label: 'Future Target End Date',
        },
      ],
    },
    {
      name: 'targets',
      type: 'array',
      fields: [
        {
          name: 'branch',
          type: 'text',
          required: false,
        },
        {
          name: 'product',
          type: 'text',
          required: true,
        },
        {
          name: 'targetQty',
          type: 'number',
          min: 0,
          defaultValue: 0,
        },
        {
          name: 'targetProductionQty',
          type: 'number',
          min: 0,
          defaultValue: 0,
        },
        {
          name: 'targetSalesQty',
          type: 'number',
          min: 0,
          defaultValue: 0,
        },
        {
          name: 'targetDate',
          type: 'date',
        },
        {
          name: 'notes',
          type: 'text',
        },
      ],
    },
    {
      name: 'createdBy',
      type: 'relationship',
      relationTo: 'users',
      admin: { readOnly: true },
    },
  ],
}

export default SeasonPlans
