import type { CollectionConfig } from 'payload'

export const ReportCardRules: CollectionConfig = {
  slug: 'report-card-rules',
  labels: {
    singular: 'Report Card Rule',
    plural: 'Report Card Rules',
  },
  admin: {
    group: 'Settings',
    useAsTitle: 'title',
    defaultColumns: ['title', 'roles', 'category', 'maxMarks', 'enabled', 'updatedAt'],
  },
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (!data) return data
        if (Array.isArray(data.roles) && data.roles.length > 0) {
          data.role = data.roles[0]
        } else if (data.role && (!data.roles || data.roles.length === 0)) {
          data.roles = [data.role]
        }
        return data
      },
    ],
  },
  access: {
    read: () => true,
    create: ({ req: { user } }) =>
      Boolean(user && ['superadmin', 'admin'].includes(user.role)),
    update: ({ req: { user } }) =>
      Boolean(user && ['superadmin', 'admin'].includes(user.role)),
    delete: ({ req: { user } }) =>
      Boolean(user && ['superadmin', 'admin'].includes(user.role)),
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      label: 'Rule Name',
      admin: {
        description: 'Descriptive title for this performance rule (e.g. "KOT Timing Target").',
      },
    },
    {
      name: 'enabled',
      type: 'checkbox',
      label: 'Rule Active (Switch Toggle On / Off)',
      defaultValue: true,
      admin: {
        description: 'Switch toggle ON to activate this rule in progress card calculations. Toggle OFF to disable.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'roles',
          type: 'select',
          hasMany: true,
          required: true,
          defaultValue: ['all'],
          label: 'Applicable Roles (Multi-Select)',
          admin: {
            width: '50%',
            description: 'Select one or more job roles this rule applies to.',
          },
          options: [
            { label: 'All Roles (General)', value: 'all' },
            { label: 'Waiter', value: 'waiter' },
            { label: 'Cashier', value: 'cashier' },
            { label: 'Chef', value: 'chef' },
            { label: 'Kitchen Staff', value: 'kitchen' },
            { label: 'Store Keeper', value: 'store_keeper' },
            { label: 'Branch Manager', value: 'manager' },
            { label: 'Supervisor', value: 'supervisor' },
            { label: 'Driver', value: 'driver' },
            { label: 'Delivery Staff', value: 'delivery' },
            { label: 'Watcher (CCTV)', value: 'watcher' },
            { label: 'Accountant', value: 'account' },
          ],
        },
        {
          name: 'role',
          type: 'select',
          admin: {
            hidden: true,
          },
          options: [
            { label: 'All Roles (General)', value: 'all' },
            { label: 'Waiter', value: 'waiter' },
            { label: 'Cashier', value: 'cashier' },
            { label: 'Chef', value: 'chef' },
            { label: 'Kitchen Staff', value: 'kitchen' },
            { label: 'Store Keeper', value: 'store_keeper' },
            { label: 'Branch Manager', value: 'manager' },
            { label: 'Supervisor', value: 'supervisor' },
            { label: 'Driver', value: 'driver' },
            { label: 'Delivery Staff', value: 'delivery' },
            { label: 'Watcher (CCTV)', value: 'watcher' },
            { label: 'Accountant', value: 'account' },
          ],
        },
        {
          name: 'category',
          type: 'select',
          required: true,
          defaultValue: 'call_speed',
          admin: {
            width: '50%',
            description: 'The functional pillar for evaluation.',
          },
          options: [
            { label: '⏱️ KOT Timing (Prep / Deliver / Confirm)', value: 'kot_time' },
            { label: '🚨 Table Call Speed', value: 'call_speed' },
            { label: '⏰ Attendance & Punctuality', value: 'attendance' },
            { label: '📋 Daily Task Checklist', value: 'tasks' },
            { label: '🍽️ Table Service & Billing Accuracy', value: 'billing' },
            { label: '🍽️ Table Order Billing & Revenue', value: 'billing_table' },
            { label: '🛍️ Counter / Non-Table KOT Billing', value: 'billing_counter' },
            { label: '📝 Stock Order Ordering (Sending Requests)', value: 'waiter_stock_order' },
            { label: '📥 Stock Order Receiving Accuracy', value: 'waiter_stock_receive' },
            { label: '📱 Customer Phone Number Capture', value: 'waiter_phone_capture' },
            { label: '🤝 Regular Customer Count & Growth', value: 'waiter_regular_customers' },
            { label: '🧹 Counter & Table Cleaning Audit', value: 'waiter_cleaning' },
            { label: '🍳 Kitchen Order Production Value (₹)', value: 'chef_kitchen_volume' },
            { label: '🍽️ Kitchen Order Production Volume (Qty)', value: 'chef_kitchen_qty' },
            { label: '🆕 New Product Introduction & Reach', value: 'chef_new_products' },
            { label: '📦 Stock Order Fulfillment & Accuracy', value: 'chef_stock_fulfillment' },
            { label: '💰 Stock Order Production Value (₹)', value: 'chef_stock_volume' },
            { label: '📦 Stock Order Production Volume (Units)', value: 'chef_stock_qty' },
            { label: '⏰ Stock Order Production / Confirm Time', value: 'chef_stock_time' },
            { label: '🥣 Raw Material Usage (Request vs Issued)', value: 'chef_raw_material_usage' },
            { label: '📐 Recipe Variance (Actual vs Scaled Recipe)', value: 'chef_recipe_variance' },
            { label: '↩️ Return Order Value Deduction', value: 'return_orders' },
            { label: '⭐ Grooming, Hygiene & Cleanliness', value: 'hygiene' },
            { label: '💬 Customer Feedback & Reviews', value: 'reviews' },
            { label: 'ℹ️ General Guidelines & Policy', value: 'general' },
          ],
        },
      ],
    },
    {
      name: 'chefScope',
      type: 'select',
      label: 'Chef Assignment Scope (Optional)',
      defaultValue: 'both',
      admin: {
        description:
          'When applying custom or general rules to Chefs, choose whether it evaluates Kitchen Chefs, Stock Chefs, or Both.',
        condition: (data) =>
          Array.isArray(data?.roles) &&
          (data.roles.includes('chef') || data.roles.includes('kitchen')),
      },
      options: [
        { label: 'All Chefs (Kitchen & Stock)', value: 'both' },
        { label: 'Kitchen Chefs Only', value: 'kitchen' },
        { label: 'Stock Chefs Only', value: 'stock' },
      ],
    },
    {
      name: 'monthlySalesTarget',
      type: 'number',
      label: 'Monthly Sales Target (₹) (Optional)',
      min: 0,
      admin: {
        description:
          'Optional fixed ₹ sales quota for this rule. If left empty, benchmark defaults to Branch Average Sales per staff.',
        condition: (data) =>
          [
            'billing_table',
            'billing_counter',
            'chef_kitchen_volume',
            'chef_stock_volume',
            'chef_new_products',
          ].includes(data?.category),
      },
    },
    {
      name: 'monthlyVolumeTarget',
      type: 'number',
      label: 'Monthly Production Volume Target (Qty / Units) (Optional)',
      min: 0,
      admin: {
        description:
          'Optional fixed monthly dish/unit quantity target. If left empty, benchmark defaults to Branch Average Quantity per active chef.',
        condition: (data) =>
          [
            'chef_kitchen_qty',
            'chef_stock_qty',
            'waiter_stock_order',
            'waiter_regular_customers',
          ].includes(data?.category),
      },
    },
    {
      name: 'stockCutoffTime',
      type: 'text',
      label: 'Stock Order Cutoff Time (HH:mm IST)',
      defaultValue: '10:00',
      admin: {
        description:
          'Daily cutoff time (24h HH:mm IST, e.g. 10:00) by which Stock Chef must prepare & confirm stock orders.',
        condition: (data) => data?.category === 'chef_stock_time',
      },
    },
    {
      name: 'maxMarks',
      type: 'number',
      label: 'Max Marks (Out of 100)',
      defaultValue: 100,
      min: 0,
      max: 100,
      required: true,
      admin: {
        description:
          'Maximum achievable score for this metric (e.g. 100). The formula below scales dynamically to this value.',
      },
    },
    {
      name: 'formulaDetails',
      type: 'ui',
      admin: {
        components: {
          Field: '/components/ReportCardRuleFormula/index.tsx#default',
        },
      },
    },
  ],
  timestamps: true,
}

export default ReportCardRules
