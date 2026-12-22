import type { CollectionConfig } from 'payload'

export const StockOrderInvoices: CollectionConfig = {
  slug: 'stock-order-invoices',
  labels: {
    singular: 'Stock Order Invoice',
    plural: 'Stock Order Invoices',
  },
  admin: {
    useAsTitle: 'invoiceNumber',
    group: 'Reports',
    defaultColumns: ['invoiceNumber', 'branch', 'qtyBasis', 'generatedAt', 'createdAt'],
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    create: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user && ['superadmin', 'admin', 'company'].includes(req.user.role)),
    delete: ({ req }) => Boolean(req.user && ['superadmin', 'admin'].includes(req.user.role)),
  },
  fields: [
    {
      name: 'invoiceNumber',
      type: 'text',
      unique: true,
      required: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'sequenceNumber',
      type: 'number',
      required: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'branch',
      type: 'relationship',
      relationTo: 'branches',
      required: true,
      index: true,
    },
    {
      name: 'stockOrders',
      type: 'relationship',
      relationTo: 'stock-orders',
      hasMany: true,
      index: true,
    },
    {
      name: 'includedOrderNumbers',
      type: 'json',
    },
    {
      name: 'qtyBasis',
      type: 'select',
      required: true,
      defaultValue: 'confirmed',
      options: [
        { label: 'Supervisor Confirmed', value: 'confirmed' },
        { label: 'Chef Approved / Sent', value: 'sending' },
        { label: 'Driver Picked', value: 'picked' },
        { label: 'Branch Received', value: 'received' },
        { label: 'Branch Ordered', value: 'ordered' },
      ],
    },
    {
      name: 'gstMode',
      type: 'select',
      required: true,
      defaultValue: 'inclusive',
      options: [
        { label: 'Inclusive', value: 'inclusive' },
        { label: 'Exclusive', value: 'exclusive' },
      ],
    },
    {
      name: 'orderDate',
      type: 'text',
    },
    {
      name: 'deliveryDate',
      type: 'text',
    },
    {
      name: 'approvedDate',
      type: 'text',
    },
    {
      name: 'generatedAt',
      type: 'date',
      required: true,
    },
    {
      name: 'generatedBy',
      type: 'relationship',
      relationTo: 'users',
    },
    {
      name: 'lockedItems',
      type: 'array',
      fields: [
        {
          name: 'stockOrderId',
          type: 'text',
          required: true,
          index: true,
        },
        {
          name: 'orderNumber',
          type: 'text',
        },
        {
          name: 'productId',
          type: 'text',
          required: true,
          index: true,
        },
        {
          name: 'productName',
          type: 'text',
        },
        {
          name: 'qty',
          type: 'number',
          required: true,
          min: 0,
        },
        {
          name: 'discountedUnitPrice',
          type: 'number',
        },
        {
          name: 'lineTotal',
          type: 'number',
        },
      ],
    },
    {
      name: 'invoiceSnapshot',
      type: 'json',
      required: true,
    },
  ],
}

export default StockOrderInvoices
