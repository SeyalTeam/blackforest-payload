import 'dotenv/config'
import configPromise from '../payload.config'
import { getPayload } from 'payload'

const WAITER_RULES_SEED = [
  {
    title: '🚨 Waiter Call Response Speed (< 30s)',
    enabled: true,
    roles: ['waiter'],
    role: 'waiter',
    category: 'call_speed',
    maxMarks: 100,
  },
  {
    title: '⏰ Shift Attendance & Punctuality',
    enabled: true,
    roles: ['all'],
    role: 'all', // Universal rule for ALL roles
    category: 'attendance',
    maxMarks: 100,
  },
  {
    title: '📋 Daily Tasks & Routine Checklist',
    enabled: true,
    roles: ['all'],
    role: 'all', // Universal rule for ALL roles
    category: 'tasks',
    maxMarks: 100,
  },
  {
    title: '🍽️ Table Service & Billing Accuracy',
    enabled: true,
    roles: ['waiter'],
    role: 'waiter',
    category: 'billing',
    maxMarks: 100,
  },
  {
    title: '⏱️ KOT Timing (Prep / Deliver / Confirm)',
    enabled: true,
    roles: ['chef', 'supervisor', 'waiter'],
    role: 'chef',
    category: 'kot_time',
    maxMarks: 100,
  },
  {
    title: '🍽️ Table Order Billing & Revenue',
    enabled: true,
    roles: ['waiter'],
    role: 'waiter',
    category: 'billing_table',
    maxMarks: 100,
  },
  {
    title: '🛍️ Counter Bill (Non-Table KOT) Revenue',
    enabled: true,
    roles: ['cashier', 'waiter'],
    role: 'cashier',
    category: 'billing_counter',
    maxMarks: 100,
  },
  {
    title: '🍳 Kitchen Order Production Value (₹)',
    enabled: true,
    roles: ['chef', 'kitchen'],
    role: 'chef',
    category: 'chef_kitchen_volume',
    maxMarks: 100,
  },
  {
    title: '🍽️ Kitchen Order Production Volume (Qty)',
    enabled: true,
    roles: ['chef', 'kitchen'],
    role: 'chef',
    category: 'chef_kitchen_qty',
    maxMarks: 100,
  },
  {
    title: '📦 Stock Order Fulfillment & Accuracy',
    enabled: true,
    roles: ['chef', 'kitchen', 'store_keeper'],
    role: 'chef',
    category: 'chef_stock_fulfillment',
    maxMarks: 100,
  },
  {
    title: '💰 Stock Order Production Value (₹)',
    enabled: true,
    roles: ['chef', 'kitchen', 'store_keeper'],
    role: 'chef',
    category: 'chef_stock_volume',
    maxMarks: 100,
  },
  {
    title: '📦 Stock Order Production Volume (Units)',
    enabled: true,
    roles: ['chef', 'kitchen', 'store_keeper'],
    role: 'chef',
    category: 'chef_stock_qty',
    maxMarks: 100,
  },
  {
    title: '💬 Customer Product Reviews (Positive/Negative)',
    enabled: true,
    roles: ['chef', 'kitchen', 'waiter'],
    role: 'chef',
    category: 'reviews',
    maxMarks: 100,
  },
  {
    title: '🆕 New Product Introduction & Reach',
    enabled: true,
    roles: ['chef', 'kitchen'],
    role: 'chef',
    category: 'chef_new_products',
    maxMarks: 100,
    monthlySalesTarget: 10000,
  },
  {
    title: '⏰ Stock Order Confirm Time (≤ 10:00)',
    enabled: true,
    roles: ['chef', 'kitchen', 'store_keeper'],
    role: 'chef',
    category: 'chef_stock_time',
    maxMarks: 100,
    stockCutoffTime: '10:00',
  },
  {
    title: '🥣 Raw Material Usage (Request vs Issued)',
    enabled: true,
    roles: ['chef', 'kitchen'],
    role: 'chef',
    category: 'chef_raw_material_usage',
    maxMarks: 100,
  },
  {
    title: '📐 Recipe Variance (Actual vs Scaled Recipe)',
    enabled: true,
    roles: ['chef', 'kitchen'],
    role: 'chef',
    category: 'chef_recipe_variance',
    maxMarks: 100,
  },
  {
    title: '↩️ Return Order Value Deduction',
    enabled: true,
    roles: ['chef', 'kitchen', 'store_keeper', 'manager', 'supervisor', 'cashier', 'waiter'],
    role: 'chef',
    category: 'return_orders',
    maxMarks: 100,
  },
  {
    title: '📝 Stock Order Ordering (Branch Requisition)',
    enabled: true,
    roles: ['waiter'],
    role: 'waiter',
    category: 'waiter_stock_order',
    maxMarks: 100,
  },
  {
    title: '📥 Stock Order Receiving Accuracy',
    enabled: true,
    roles: ['waiter'],
    role: 'waiter',
    category: 'waiter_stock_receive',
    maxMarks: 100,
  },
  {
    title: '📱 Customer Phone Number Capture',
    enabled: true,
    roles: ['waiter'],
    role: 'waiter',
    category: 'waiter_phone_capture',
    maxMarks: 100,
  },
  {
    title: '🤝 Regular Customer Count & Growth',
    enabled: true,
    roles: ['waiter'],
    role: 'waiter',
    category: 'waiter_regular_customers',
    maxMarks: 100,
  },
  {
    title: '🧹 Counter & Table Cleaning Audit',
    enabled: true,
    roles: ['waiter'],
    role: 'waiter',
    category: 'waiter_cleaning',
    maxMarks: 100,
  },
]

export const seedWaiterReportCardRules = async () => {
  const payload = await getPayload({ config: configPromise })

  console.log('Seeding Report Card Rules (Universal + Role-Specific)...')

  for (const rule of WAITER_RULES_SEED) {
    const existing = await payload.find({
      collection: 'report-card-rules' as any,
      where: {
        or: [
          { title: { equals: rule.title } },
          { category: { equals: rule.category } },
        ],
      },
    })

    if (existing.docs.length > 0) {
      const doc = existing.docs[0]
      await payload.update({
        collection: 'report-card-rules' as any,
        id: doc.id,
        data: {
          title: rule.title,
          roles: rule.roles,
          role: rule.role,
          category: rule.category,
          maxMarks: rule.maxMarks,
          enabled: true,
        },
      })
      console.log(`[UPDATED] ${rule.title} (Roles: ${rule.roles.join(', ')})`)
    } else {
      await payload.create({
        collection: 'report-card-rules' as any,
        data: rule,
      })
      console.log(`[CREATED] ${rule.title} (Roles: ${rule.roles.join(', ')})`)
    }
  }

  console.log('Finished seeding Report Card Rules!')
}

// If run directly via node/tsx
if (process.argv[1]?.includes('seed-waiter-report-card-rules')) {
  seedWaiterReportCardRules()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Error seeding rules:', err)
      process.exit(1)
    })
}
