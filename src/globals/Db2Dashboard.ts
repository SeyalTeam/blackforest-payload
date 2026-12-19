import type { GlobalConfig } from 'payload'

export const Db2DashboardGlobal: GlobalConfig = {
  slug: 'db2-dashboard',
  label: 'DB 2',
  admin: {
    group: 'Settings',
    description: 'Opens the Payload dashboard connected to DB 2 in a new browser tab.',
    components: {
      views: {
        edit: {
          root: {
            Component: '/components/Db2DashboardRedirect/index.tsx#default',
          },
        },
      },
    },
  },
  access: {
    read: () => true,
  },
  fields: [],
}
