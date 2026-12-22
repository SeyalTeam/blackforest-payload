import type { GlobalConfig } from 'payload'

export const FactorySettings: GlobalConfig = {
  slug: 'factory-settings',
  label: 'Factory Settings',
  admin: {
    group: 'Settings',
  },
  access: {
    read: () => true,
    update: ({ req }) => {
      if (!req.user) return false
      return ['superadmin', 'admin', 'company', 'factory', 'manager'].includes(req.user.role)
    },
  },
  fields: [
    {
      name: 'company',
      type: 'relationship',
      relationTo: 'companies',
      label: 'Company',
      required: false,
    },
    {
      name: 'name',
      type: 'text',
      label: 'Factory Name',
      required: false,
    },
    {
      name: 'address',
      type: 'text',
      label: 'Factory Address',
      required: false,
    },
    {
      name: 'status',
      type: 'select',
      label: 'Status',
      options: [
        { label: 'Active', value: 'active' },
        { label: 'Inactive', value: 'inactive' },
        { label: 'Others', value: 'others' },
      ],
      defaultValue: 'active',
      required: false,
    },
    {
      name: 'gst',
      type: 'text',
      label: 'GSTIN',
      required: false,
    },
    {
      name: 'gstMode',
      type: 'select',
      label: 'GST Mode',
      defaultValue: 'inclusive',
      options: [
        { label: 'Inclusive (GST included in price)', value: 'inclusive' },
        { label: 'Exclusive (GST added on top of price)', value: 'exclusive' },
      ],
      required: false,
      admin: {
        description: 'Default GST calculation mode for factory stock invoices.',
      },
    },
    {
      name: 'fssaiNumber',
      type: 'text',
      label: 'FSSAI License Number',
      required: false,
    },
    {
      name: 'phone',
      type: 'text',
      label: 'Phone',
      required: false,
    },
    {
      name: 'email',
      type: 'email',
      label: 'Email',
      required: false,
    },
    {
      name: 'bankName',
      label: 'Bank Name',
      type: 'text',
      required: false,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'accountNumber',
      label: 'Account Number',
      type: 'text',
      required: false,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'ifscCode',
      label: 'IFSC Code',
      type: 'text',
      required: false,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'micrCode',
      label: 'MICR Code',
      type: 'text',
      required: false,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'factoryDetails',
      label: 'Factory Details',
      type: 'textarea',
      required: false,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'upiId',
      label: 'UPI ID',
      type: 'text',
      required: false,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'qrUpload',
      label: 'QR Upload',
      type: 'upload',
      relationTo: 'media',
      required: false,
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'ipAddress',
      type: 'text',
      label: 'Factory IP Address (from ISP)',
      admin: {
        description: 'Public IP for factory network identification.',
      },
    },
    {
      name: 'printerIp',
      type: 'text',
      label: 'Printer IP Address',
      admin: {
        description: 'IP address of the network printer at the factory.',
      },
    },
    {
      name: 'invoicePrefix',
      type: 'text',
      label: 'Factory Invoice Prefix',
      defaultValue: 'BLC',
      admin: {
        description: 'Bill-book prefix for factory invoices (e.g., BLC -> BLC-000001).',
      },
    },
    {
      name: 'invoiceDigits',
      type: 'number',
      label: 'Invoice Sequence Digits',
      defaultValue: 6,
      min: 4,
      max: 10,
      admin: {
        description: 'Minimum zero-padded digits for the running invoice number (e.g., 6 -> 000001).',
      },
    },
    {
      name: 'nextInvoiceSeq',
      type: 'number',
      label: 'Next Invoice Number (Bill Book)',
      defaultValue: 1,
      min: 1,
      admin: {
        description: 'Running continuous factory bill-book counter (increments automatically on each generated invoice).',
      },
    },
  ],
}
