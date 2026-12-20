import { GlobalConfig } from 'payload'

export const SeasonReportGlobal: GlobalConfig = {
  slug: 'season-report',
  label: 'Target',
  access: {
    read: () => true,
  },
  admin: {
    group: 'Report',
    components: {
      views: {
        edit: {
          root: {
            Component: '/components/SeasonReport/index.tsx#default',
          },
        },
      },
    },
  },
  fields: [],
}
