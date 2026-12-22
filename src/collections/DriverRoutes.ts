import type { CollectionConfig } from 'payload'

export const DriverRoutes: CollectionConfig = {
  slug: 'driver-routes',
  admin: {
    useAsTitle: 'dateString',
    group: 'Work',
    defaultColumns: ['user', 'employee', 'dateString', 'isLive', 'pointCount', 'lastUpdatedAt'],
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    create: () => false,
    update: ({ req }) => Boolean(req.user),
    delete: ({ req: { user } }) => user?.role === 'superadmin' || user?.role === 'admin',
  },
  fields: [
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
    },
    {
      name: 'employee',
      type: 'relationship',
      relationTo: 'employees',
      required: false,
      index: true,
    },
    {
      name: 'dateString',
      type: 'text',
      required: true,
      index: true,
    },
    {
      name: 'isLive',
      type: 'checkbox',
      defaultValue: true,
    },
    {
      type: 'row',
      fields: [
        { name: 'lastLatitude', type: 'number', required: false },
        { name: 'lastLongitude', type: 'number', required: false },
        { name: 'lastAccuracy', type: 'number', required: false },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'lastSpeed', type: 'number', required: false },
        { name: 'lastHeading', type: 'number', required: false },
        { name: 'pointCount', type: 'number', defaultValue: 0 },
      ],
    },
    {
      name: 'lastUpdatedAt',
      type: 'date',
      required: false,
    },
    {
      name: 'points',
      type: 'json',
      defaultValue: [],
    },
  ],
  timestamps: true,
}

export default DriverRoutes
