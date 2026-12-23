import type { GlobalConfig } from 'payload'

export const StockOrderInvoiceReportGlobal: GlobalConfig = {
  slug: 'stock-order-invoice-report',
  label: 'Stock Order Invoice Report',
  access: {
    read: () => true,
  },
  admin: {
    group: 'Report',
    components: {
      views: {
        edit: {
          root: {
            Component: '/components/StockOrderInvoiceReport/index.tsx#default',
          },
        },
      },
    },
  },
  fields: [],
}
