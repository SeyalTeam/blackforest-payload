import { GlobalConfig } from 'payload'

export const DriverRouteReportGlobal: GlobalConfig = {
  slug: 'driver-route-report',
  label: 'Driver Route',
  access: {
    read: () => true,
  },
  admin: {
    group: 'Report',
    components: {
      views: {
        edit: {
          root: {
            Component: '/components/DriverRouteReport/index.tsx#default',
          },
        },
      },
    },
  },
  fields: [],
}

export default DriverRouteReportGlobal
