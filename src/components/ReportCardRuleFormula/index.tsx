'use client'

import React, { useMemo } from 'react'
import { useField } from '@payloadcms/ui'
import './index.scss'

type CategoryKey =
  | 'kot_time'
  | 'call_speed'
  | 'attendance'
  | 'tasks'
  | 'billing'
  | 'billing_table'
  | 'billing_counter'
  | 'waiter_stock_order'
  | 'waiter_stock_receive'
  | 'waiter_phone_capture'
  | 'waiter_regular_customers'
  | 'waiter_cleaning'
  | 'chef_kitchen_volume'
  | 'chef_kitchen_qty'
  | 'chef_new_products'
  | 'chef_stock_fulfillment'
  | 'chef_stock_volume'
  | 'chef_stock_qty'
  | 'chef_stock_time'
  | 'chef_raw_material_usage'
  | 'chef_recipe_variance'
  | 'return_orders'
  | 'hygiene'
  | 'reviews'
  | 'general'

interface CategoryConfig {
  key: CategoryKey
  icon: string
  title: string
  description: string
  formulaDisplay: string
  formulaExplanation: string
  metricLabel: string
  tiers: Array<{
    threshold: string
    score: number
    rating: string
    color: string
    note: string
  }>
  roleNotes?: Array<{
    role: string
    badge: string
    slaTarget: string
    criteria: string
  }>
  example: (maxMarks: number) => {
    scenario: string
    calculation: string
    finalMarks: number
  }
}

const CATEGORY_CONFIGS: Record<CategoryKey, CategoryConfig> = {
  kot_time: {
    key: 'kot_time',
    icon: '⏱️',
    title: 'KOT Timing (Prep / Deliver / Confirm)',
    description:
      'Evaluates turn-around times at each stage of the Kitchen Order Ticket (KOT) workflow against role targets.',
    formulaDisplay:
      'Score = (On-Time KOT Items / Total KOT Items) × 100\nMarks = (Score / 100) × Max Marks',
    formulaExplanation:
      'Each KOT item timestamp is compared against its role-specific target threshold. Strict exact percentage is evaluated against tier thresholds without rounding up (e.g. 94.8% strictly qualifies for the 90.0%–94.99% bracket with 90 marks).',
    metricLabel: 'On-Time Delivery / Prep Rate (%)',
    tiers: [
      {
        threshold: '≥ 95.0% On-Time',
        score: 100,
        rating: '🌟 Exceptional Speed',
        color: '#10b981',
        note: 'Super fast prep & delivery (Strict ≥ 95%)',
      },
      {
        threshold: '90.0% – 94.99% On-Time',
        score: 90,
        rating: '🟢 High Discipline',
        color: '#22c55e',
        note: 'Solid performance within target',
      },
      {
        threshold: '80.0% – 89.99% On-Time',
        score: 75,
        rating: '🟡 Average Speed',
        color: '#eab308',
        note: 'Moderate delays during rush hours',
      },
      {
        threshold: '70.0% – 79.99% On-Time',
        score: 60,
        rating: '🟠 Needs Speed Improvement',
        color: '#f97316',
        note: 'Frequent target delays',
      },
      {
        threshold: '< 70.0% On-Time',
        score: 40,
        rating: '🔴 Critical KOT Delay',
        color: '#ef4444',
        note: 'Unacceptable delay in kitchen or service',
      },
    ],
    roleNotes: [
      {
        role: 'Chef / Kitchen',
        badge: '👨‍🍳 Kitchen Team',
        slaTarget: 'Individual item prep time (or 15 min default)',
        criteria:
          'Measured from when order is Confirmed to when Chef marks it Prepared (item.preparedAt - item.confirmedAt).',
      },
      {
        role: 'Supervisor / Manager',
        badge: '👔 Supervisor',
        slaTarget: 'KotTimeGlobal.supervisorTime (Default 2 mins / 120s)',
        criteria:
          'Measured from Customer Order to Supervisor Confirmation (item.confirmedAt - item.orderedAt).',
      },
      {
        role: 'Waiter',
        badge: '🏃 Waiter',
        slaTarget: 'KotTimeGlobal.waiterTime (Default 5 mins / 300s)',
        criteria:
          'Measured from Chef Prepared to Waiter Delivery at table (item.deliveredAt - item.preparedAt).',
      },
    ],
    example: (maxMarks: number) => {
      const score = 90
      const marks = Math.round((score / 100) * maxMarks)
      return {
        scenario: 'Chef prepares 100 dishes. 92 dishes completed within prep time (92% on-time rate).',
        calculation: `On-Time Rate = 92% → Falls in 90%–94% bracket → Score = 90\nMarks = (${score} / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  call_speed: {
    key: 'call_speed',
    icon: '🚨',
    title: 'Table Call Speed (< 30s Target)',
    description:
      'Evaluates waiter reaction time from when a customer presses the Call Waiter button on their table to acknowledgement.',
    formulaDisplay:
      'Average Score = round( ∑ Call Points / Total Calls )\nMarks = (Average Score / 100) × Max Marks',
    formulaExplanation:
      'Every single table call is graded into a tiered point bracket based on response elapsed seconds. Unattended/pending calls get 0 points.',
    metricLabel: 'Call Response Speed Tiers',
    tiers: [
      {
        threshold: '≤ 30 seconds',
        score: 100,
        rating: '🟢 Instant Response',
        color: '#10b981',
        note: 'Full 100 pts per call (On Target)',
      },
      {
        threshold: '31 – 60 seconds',
        score: 80,
        rating: '🔵 Quick Response',
        color: '#3b82f6',
        note: '80 pts per call',
      },
      {
        threshold: '61 – 120 seconds',
        score: 60,
        rating: '🟡 Acceptable Speed',
        color: '#eab308',
        note: '60 pts per call',
      },
      {
        threshold: '121 – 180 seconds',
        score: 40,
        rating: '🟠 Slow Response',
        color: '#f97316',
        note: '40 pts per call',
      },
      {
        threshold: '> 180s or Unattended',
        score: 20,
        rating: '🔴 Critical Delay / Missed',
        color: '#ef4444',
        note: '20 pts if > 180s, 0 pts if Missed/Pending',
      },
    ],
    roleNotes: [
      {
        role: 'Waiter',
        badge: '🏃 Waiter & Floor Staff',
        slaTarget: '< 30 seconds instant arrival',
        criteria:
          'Elapsed time = call.updatedAt (acknowledged) - call.callTimestamp (triggered by diner).',
      },
    ],
    example: (maxMarks: number) => {
      const totalCalls = 20
      const totalPoints = 16 * 100 + 3 * 80 + 1 * 60 // 16 under 30s, 3 under 60s, 1 under 120s = 1900 pts
      const avgScore = Math.round(totalPoints / totalCalls) // 95
      const marks = Math.round((avgScore / 100) * maxMarks)
      return {
        scenario: `20 table calls in month: 16 under 30s (100pts), 3 under 60s (80pts), 1 under 120s (60pts).`,
        calculation: `Total Points = (16 × 100) + (3 × 80) + (1 × 60) = 1,900 pts\nAverage Score = 1,900 / 20 = 95\nMarks = (95 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  attendance: {
    key: 'attendance',
    icon: '⏰',
    title: 'Attendance',
    description:
      'Evaluates manual punch-in punctuality (vs loginTime), progressive hourly shift completion (20% punch-in base + 80% earned per shift hour), break handling, mandatory manual punch-out, and logoutTime completion.',
    formulaDisplay:
      'Punctuality Base = 100 / 90 / 75 / 60 (Auto Punch-In: -15)\nActive Today = Punctuality Base × (0.20 + 0.80 × Completed Hours / Total Shift Hours)\nCompleted Day = Punctuality Base - Missed Manual Punch-Out (25) - Early Exit (15)\nMarks = (∑ Day Scores / Present Days / 100) × Max Marks',
    formulaExplanation:
      'Full 100 marks are not awarded right at punch-in: 20% unlocks on punch-in and the remaining 80% accumulates hourly as shift time progresses until scheduled logoutTime. Intermediate auto punch-outs followed by re-punch are break time (no deduction). Leaving without manual final punch-out (-25 pts) or leaving >15m before logoutTime (-15 pts) reduces completed day marks.',
    metricLabel: 'Punch-In Punctuality Tiers',
    tiers: [
      {
        threshold: 'On-Time (≤ 0 min late)',
        score: 100,
        rating: '🟢 Punctual & Ready',
        color: '#10b981',
        note: '100 pts per day',
      },
      {
        threshold: '1 – 15 mins late',
        score: 90,
        rating: '🔵 Minor Delay',
        color: '#3b82f6',
        note: '90 pts per day (small deduction)',
      },
      {
        threshold: '16 – 30 mins late',
        score: 75,
        rating: '🟡 Moderate Late',
        color: '#eab308',
        note: '75 pts per day',
      },
      {
        threshold: '> 30 mins late',
        score: 60,
        rating: '🔴 Severe Late',
        color: '#ef4444',
        note: '60 pts per day',
      },
    ],
    roleNotes: [
      {
        role: 'All Roles',
        badge: '👥 All Employees',
        slaTarget: 'Scheduled Login Time (e.g. 09:00 AM)',
        criteria:
          'Evaluates first punch-in session vs scheduledLoginTime. Attendance Rate = Present Days / Total Expected Working Days.',
      },
    ],
    example: (maxMarks: number) => {
      const presentDays = 25
      const totalPoints = 22 * 100 + 2 * 90 + 1 * 75 // 22 on-time, 2 late <=15m, 1 late 20m = 2455 pts
      const avgScore = Math.round(totalPoints / presentDays) // 98
      const marks = Math.round((avgScore / 100) * maxMarks)
      return {
        scenario: `25 shifts worked: 22 strictly on-time (100pts), 2 late by 10 mins (90pts), 1 late by 25 mins (75pts).`,
        calculation: `Total Points = (22 × 100) + (2 × 90) + (1 × 75) = 2,455 pts\nPunctuality Score = 2,455 / 25 = 98.2 → 98\nMarks = (98 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  tasks: {
    key: 'tasks',
    icon: '📋',
    title: 'My Tasks',
    description:
      'Evaluates execution of daily opening, station readiness, food safety, and shift closing checklists.',
    formulaDisplay:
      'Task Completion Rate = (Completed Tasks / Total Assigned Tasks) × 100\nMarks = (Bracket Score / 100) × Max Marks',
    formulaExplanation:
      'Counts checklist tasks completed vs assigned in task-completions collection. Strict exact completion percentage is evaluated against tier thresholds without rounding up (e.g. 94.6% strictly falls in the 90.0%–94.99% bracket with 90 marks).',
    metricLabel: 'Checklist Completion Rate (%)',
    tiers: [
      {
        threshold: '≥ 95.0% Completion',
        score: 100,
        rating: '🟢 Exemplary Station Readiness',
        color: '#10b981',
        note: 'Near perfect checklist discipline (Strict ≥ 95%)',
      },
      {
        threshold: '90.0% – 94.99% Completion',
        score: 90,
        rating: '🔵 High Checklist Discipline',
        color: '#3b82f6',
        note: 'Minor non-critical tasks missed',
      },
      {
        threshold: '80.0% – 89.99% Completion',
        score: 75,
        rating: '🟡 Average Compliance',
        color: '#eab308',
        note: 'Occasional missed cleaning or prep items',
      },
      {
        threshold: '70.0% – 79.99% Completion',
        score: 60,
        rating: '🟠 Needs Supervision',
        color: '#f97316',
        note: 'Frequent incomplete tasks',
      },
      {
        threshold: '< 70.0% Completion',
        score: 40,
        rating: '🔴 Critical Task Gaps',
        color: '#ef4444',
        note: 'High operational failure risk',
      },
    ],
    roleNotes: [
      {
        role: 'All Roles',
        badge: '📋 Floor & Station Staff',
        slaTarget: '100% daily checklist completion',
        criteria:
          'Evaluates tasks where completed === true or status in ["yes", "no_complaint"].',
      },
    ],
    example: (maxMarks: number) => {
      const assigned = 150
      const completed = 144
      const rate = Math.round((completed / assigned) * 100) // 96%
      const score = 100
      const marks = Math.round((score / 100) * maxMarks)
      return {
        scenario: `150 checklist tasks assigned across 25 working days. Employee completed 144 tasks.`,
        calculation: `Completion Rate = (144 / 150) × 100 = 96.0% → Falls in ≥ 95% bracket → Score = 100\nMarks = (100 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  billing: {
    key: 'billing',
    icon: '🍽️',
    title: 'Table Service & Billing Accuracy',
    description:
      'Evaluates order punching accuracy, cancelled bills, and cancelled individual products to prevent wastage and revenue leakage.',
    formulaDisplay:
      'Product Accuracy % = (Served Products / Total Products Ordered) × 100\nMarks = (Product Accuracy % / 100) × Max Marks',
    formulaExplanation:
      'Direct exact percentage calculation. Marks directly show the exact percentage of items served without cancellation. E.g. 99.59% accuracy awards exactly 99.59 marks (out of 100), and 97.62% awards 97.62 marks.',
    metricLabel: 'Served Product Accuracy (%)',
    tiers: [
      {
        threshold: '98.0% – 100.0% Accuracy',
        score: 100,
        rating: '🟢 Flawless Order Accuracy',
        color: '#10b981',
        note: 'Near zero cancellations (e.g. 99.59% gives 99.59 marks)',
      },
      {
        threshold: '95.0% – 97.99% Accuracy',
        score: 95,
        rating: '🔵 High Billing Precision',
        color: '#3b82f6',
        note: 'High accuracy (e.g. 97.62% gives 97.62 marks)',
      },
      {
        threshold: '90.0% – 94.99% Accuracy',
        score: 90,
        rating: '🟡 Average Adjustments',
        color: '#eab308',
        note: 'Acceptable order handling',
      },
      {
        threshold: '80.0% – 89.99% Accuracy',
        score: 80,
        rating: '🟠 Frequent Item Voids',
        color: '#f97316',
        note: 'Noticeable voids / wastage risk',
      },
      {
        threshold: '< 80.0% Accuracy',
        score: 60,
        rating: '🔴 High Cancellation Rate',
        color: '#ef4444',
        note: 'Severe order mispunching or cancelled tables',
      },
    ],
    roleNotes: [
      {
        role: 'Waiter & Cashier',
        badge: '🍽️ Service & Billing',
        slaTarget: '100% served item accuracy',
        criteria:
          'Total Products = sum(item.quantity). Cancelled Products = items from cancelled bills + cancelled items from active bills. Served = Total - Cancelled. Marks = Exact Accuracy %.',
      },
    ],
    example: (maxMarks: number) => {
      const totalOrdered = 3186.75
      const served = 3173.75
      const exactAccuracy = Number(((served / totalOrdered) * 100).toFixed(2)) // 99.59%
      const marks = Number(((exactAccuracy / 100) * maxMarks).toFixed(2))
      return {
        scenario: `3,186.75 items ordered. 13 cancelled across 2 voided bills and single voids. Total served = 3,173.75 items.`,
        calculation: `Exact Accuracy = (3,173.75 / 3,186.75) × 100 = 99.59%\nMarks = (${exactAccuracy} / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  billing_table: {
    key: 'billing_table',
    icon: '🍽️',
    title: 'Table Order Billing & Revenue',
    description:
      'Evaluates payment revenue collected from dine-in table orders (bills with tableNumber) compared to Branch, Company, and Overall sales benchmarks.',
    formulaDisplay:
      'Branch Benchmark = Branch Total Table Billing / Active Floor Staff\nAchievement % = (Employee Table Billing / Branch Benchmark) × 100\nMarks = min(Max Marks, (Achievement % / 100) × Max Marks)',
    formulaExplanation:
      'Evaluates all active paid/settled dine-in table bills punched or served by the employee. Performance is benchmarked against the branch average per active staff (or fixed target quota if set). Exact unrounded score is awarded.',
    metricLabel: 'Table Sales Achievement vs Benchmark (%)',
    tiers: [
      {
        threshold: '≥ 105.0% of Benchmark',
        score: 100,
        rating: '🌟 Star Contributor',
        color: '#10b981',
        note: 'Superb table sales (+5% or more above branch peer average)',
      },
      {
        threshold: '95.0% – 104.99% of Benchmark',
        score: 95,
        rating: '🟢 Target Met',
        color: '#22c55e',
        note: 'Balanced branch contribution meeting expected quota',
      },
      {
        threshold: '80.0% – 94.99% of Benchmark',
        score: 85,
        rating: '🟡 Fair Contribution',
        color: '#eab308',
        note: 'Slightly below branch average sales per staff',
      },
      {
        threshold: '65.0% – 79.99% of Benchmark',
        score: 70,
        rating: '🟠 Under Benchmark Alert',
        color: '#f97316',
        note: 'Noticeable shortfall in table revenue generation',
      },
      {
        threshold: '< 65.0% of Benchmark',
        score: 50,
        rating: '🔴 Critical Shortfall Alert',
        color: '#ef4444',
        note: 'Severe sales lag requiring floor assignment review',
      },
    ],
    roleNotes: [
      {
        role: 'Waiter / Floor Staff',
        badge: '🍽️ Dine-in Service',
        slaTarget: '100% of Branch Average per Staff',
        criteria:
          'Evaluates bills where tableDetails.tableNumber is present and non-empty. Excludes cancelled bills.',
      },
    ],
    example: (maxMarks: number) => {
      const branchTotal = 480000
      const activeStaff = 4
      const benchmark = branchTotal / activeStaff // 120,000
      const empSales = 134500
      const achievementRate = Number(((empSales / benchmark) * 100).toFixed(2)) // 112.08%
      const exactScore = Math.min(100, achievementRate)
      const marks = Number(((exactScore / 100) * maxMarks).toFixed(2))
      return {
        scenario: `Branch Table Sales = ₹4,80,000 across 4 waiters (Benchmark = ₹1,20,000). Waiter generated ₹1,34,500 across 185 tables.`,
        calculation: `Branch Benchmark = ₹4,80,000 / 4 = ₹1,20,000\nAchievement % = (₹1,34,500 / ₹1,20,000) × 100 = 112.08% → Capped at 100%\nMarks = (100 / 100) × ${maxMarks} = ${marks} Marks (🌟 Star Contributor)`,
        finalMarks: marks,
      }
    },
  },
  billing_counter: {
    key: 'billing_counter',
    icon: '🛍️',
    title: 'Counter Bill (Non-Table KOT) Revenue',
    description:
      'Evaluates payment revenue collected from takeaway, parcel, and counter walk-in orders (bills without tableNumber with KOT) against Branch, Company, and Overall benchmarks.',
    formulaDisplay:
      'Branch Benchmark = Branch Total Counter Billing / Active Counter Staff\nAchievement % = (Employee Counter Billing / Branch Benchmark) × 100\nMarks = min(Max Marks, (Achievement % / 100) × Max Marks)',
    formulaExplanation:
      'Evaluates all active paid/settled counter orders (takeaway/parcel bills with kotNumber and no table assigned). Performance is benchmarked against the branch counter average per staff. Exact unrounded score is awarded.',
    metricLabel: 'Counter Sales Achievement vs Benchmark (%)',
    tiers: [
      {
        threshold: '≥ 105.0% of Benchmark',
        score: 100,
        rating: '🌟 Star Contributor',
        color: '#10b981',
        note: 'Outstanding counter sales speed and order upselling',
      },
      {
        threshold: '95.0% – 104.99% of Benchmark',
        score: 95,
        rating: '🟢 Target Met',
        color: '#22c55e',
        note: 'Solid counter billing throughput meeting branch target',
      },
      {
        threshold: '80.0% – 94.99% of Benchmark',
        score: 85,
        rating: '🟡 Fair Contribution',
        color: '#eab308',
        note: 'Moderate counter bill volume',
      },
      {
        threshold: '65.0% – 79.99% of Benchmark',
        score: 70,
        rating: '🟠 Below Counter Target',
        color: '#f97316',
        note: 'Low order volume or slow counter billing processing',
      },
      {
        threshold: '< 65.0% of Benchmark',
        score: 50,
        rating: '🔴 Critical Counter Shortfall',
        color: '#ef4444',
        note: 'Substantial shortfall in counter billing collection',
      },
    ],
    roleNotes: [
      {
        role: 'Cashier / Counter Staff',
        badge: '🛍️ Counter & Takeaway',
        slaTarget: '100% of Branch Counter Average',
        criteria:
          'Evaluates bills where tableDetails.tableNumber is empty and kotNumber is present. Excludes cancelled bills.',
      },
    ],
    example: (maxMarks: number) => {
      const branchTotal = 320000
      const activeStaff = 2
      const benchmark = branchTotal / activeStaff // 160,000
      const empSales = 142800
      const achievementRate = Number(((empSales / benchmark) * 100).toFixed(2)) // 89.25%
      const marks = Number(((achievementRate / 100) * maxMarks).toFixed(2))
      return {
        scenario: `Branch Counter Sales = ₹3,20,000 across 2 cashiers (Benchmark = ₹1,60,000). Cashier generated ₹1,42,800 across 210 counter bills.`,
        calculation: `Branch Benchmark = ₹3,20,000 / 2 = ₹1,60,000\nAchievement % = (₹1,42,800 / ₹1,60,000) × 100 = 89.25%\nMarks = (89.25 / 100) × ${maxMarks} = ${marks} Marks (⚠️ Below Branch Average -10.75%)`,
        finalMarks: marks,
      }
    },
  },
  chef_kitchen_volume: {
    key: 'chef_kitchen_volume',
    icon: '🍳',
    title: 'Kitchen Order Production Value (₹)',
    description:
      'Evaluates the total sales value (₹) of customer food items prepared by the chef against branch kitchen value benchmarks.',
    formulaDisplay:
      'Kitchen Value Benchmark = Total Branch Kitchen Output (₹) / Active Kitchen Chefs\nAchievement % = (Chef Prepared Value ₹ / Benchmark ₹) × 100\nMarks = min(Max Marks, (Achievement % / 100) × Max Marks)',
    formulaExplanation:
      'Aggregates all bill items marked prepared by the chef (excluding cancelled items). Performance is evaluated against the branch average kitchen output per chef (or admin monthly target). Exact unrounded score is awarded.',
    metricLabel: 'Kitchen Production Rate vs Benchmark (%)',
    tiers: [
      {
        threshold: '≥ 105.0% of Benchmark',
        score: 100,
        rating: '🌟 Star Kitchen Producer',
        color: '#10b981',
        note: 'Exceptional kitchen output and dish preparation efficiency',
      },
      {
        threshold: '95.0% – 104.99% of Benchmark',
        score: 95,
        rating: '🟢 Production Target Met',
        color: '#22c55e',
        note: 'Steady culinary output matching kitchen requirements',
      },
      {
        threshold: '80.0% – 94.99% of Benchmark',
        score: 85,
        rating: '🟡 Moderate Output',
        color: '#eab308',
        note: 'Acceptable dish volume with scope for higher throughput',
      },
      {
        threshold: '65.0% – 79.99% of Benchmark',
        score: 70,
        rating: '🟠 Below Kitchen Benchmark',
        color: '#f97316',
        note: 'Low dish preparation volume during peak service hours',
      },
      {
        threshold: '< 65.0% of Benchmark',
        score: 50,
        rating: '🔴 Critical Kitchen Shortfall',
        color: '#ef4444',
        note: 'Substantial shortfall in kitchen food preparation',
      },
    ],
    roleNotes: [
      {
        role: 'Kitchen Chef / Line Cook',
        badge: '👨‍🍳 Kitchen Team',
        slaTarget: '100% of Branch Kitchen Average',
        criteria:
          'Calculates line totals of all KOT items where item.preparedBy matches the chef. Excludes cancelled items.',
      },
    ],
    example: (maxMarks: number) => {
      const branchKitchenTotal = 400000
      const activeChefs = 4
      const benchmark = branchKitchenTotal / activeChefs // 100,000
      const chefPreparedValue = 96500
      const achievementRate = Number(((chefPreparedValue / benchmark) * 100).toFixed(2)) // 96.5%
      const marks = Number(((achievementRate / 100) * maxMarks).toFixed(2))
      return {
        scenario: `Branch Kitchen produced ₹4,00,000 in food across 4 active chefs (Benchmark = ₹1,00,000). Chef prepared ₹96,500 across 185 dishes.`,
        calculation: `Benchmark = ₹4,00,000 / 4 = ₹1,00,000\nAchievement % = (₹96,500 / ₹1,00,000) × 100 = 96.5%\nMarks = (96.5 / 100) × ${maxMarks} = ${marks} Marks (🟢 Production Target Met)`,
        finalMarks: marks,
      }
    },
  },
  chef_kitchen_qty: {
    key: 'chef_kitchen_qty',
    icon: '🍽️',
    title: 'Kitchen Order Production Volume (Qty)',
    description:
      'Evaluates the total dish/unit quantity prepared by the Kitchen Chef against the branch average dish volume per active chef (or configured monthly volume target).',
    formulaDisplay:
      'Volume Benchmark = Branch Total Dishes Prepared / Active Kitchen Chefs\nAchievement % = (Chef Prepared Qty / Volume Benchmark) × 100\nMarks = min(Max Marks, (Achievement % / 100) × Max Marks)',
    formulaExplanation:
      'Sums item quantities across all non-cancelled KOT items where preparedBy matches the chef, and compares against branch average dish volume.',
    metricLabel: 'Kitchen Dish Volume vs Benchmark (%)',
    tiers: [
      { threshold: '≥ 105.0% of Benchmark', score: 100, rating: '🌟 High Volume Producer', color: '#10b981', note: 'Top dish quantity throughput' },
      { threshold: '95.0% – 104.99% of Benchmark', score: 95, rating: '🟢 Volume Target Met', color: '#22c55e', note: 'Meets expected dish volume' },
      { threshold: '80.0% – 94.99% of Benchmark', score: 85, rating: '🟡 Moderate Volume', color: '#eab308', note: 'Slightly below branch dish average' },
      { threshold: '< 80.0% of Benchmark', score: 65, rating: '🔴 Low Dish Volume', color: '#ef4444', note: 'Below expected preparation count' },
    ],
    roleNotes: [
      {
        role: 'Kitchen Chef',
        badge: '🍽️ Dish Volume',
        slaTarget: '100% of Branch Dish Volume Average',
        criteria: 'Counts total units (item.quantity) prepared by the chef in billings.',
      },
    ],
    example: (maxMarks: number) => {
      const benchmark = 500
      const actual = 480
      const rate = Number(((actual / benchmark) * 100).toFixed(2))
      const marks = Number(((rate / 100) * maxMarks).toFixed(2))
      return {
        scenario: `Branch kitchen average is 500 dishes per chef. Chef prepared 480 dishes.`,
        calculation: `Achievement % = (480 / 500) × 100 = 96.0%\nMarks = (96.0 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  chef_stock_fulfillment: {
    key: 'chef_stock_fulfillment',
    icon: '📦',
    title: 'Stock Order Fulfillment & Accuracy',
    description:
      'Evaluates stock order fulfillment accuracy by comparing dispatched quantities against branch required quantities (avoiding shortages or stock discrepancies).',
    formulaDisplay:
      'Fulfillment Rate = (Dispatched Qty [sendingQty] / Ordered Qty [requiredQty]) × 100\nMarks = (Score / 100) × Max Marks',
    formulaExplanation:
      'Evaluates all stock order items dispatched by the chef. Penalizes shortages or missing items against branch store requirements. Strict unrounded percentage scoring.',
    metricLabel: 'Stock Fulfillment Accuracy (%)',
    tiers: [
      {
        threshold: '≥ 98.0% Fulfilled',
        score: 100,
        rating: '🌟 Perfect Stock Fulfillment',
        color: '#10b981',
        note: 'Zero stock shortages; branch requests 100% fulfilled',
      },
      {
        threshold: '95.0% – 97.99% Fulfilled',
        score: 90,
        rating: '🟢 High Accuracy',
        color: '#22c55e',
        note: 'Solid stock preparation with minimal discrepancy',
      },
      {
        threshold: '85.0% – 94.99% Fulfilled',
        score: 75,
        rating: '🟡 Minor Stock Shortage',
        color: '#eab308',
        note: 'Moderate variance between requested and dispatched quantities',
      },
      {
        threshold: '75.0% – 84.99% Fulfilled',
        score: 60,
        rating: '🟠 Frequent Shortage',
        color: '#f97316',
        note: 'Recurring supply shortages impacting branch inventory',
      },
      {
        threshold: '< 75.0% Fulfilled',
        score: 40,
        rating: '🔴 Critical Stock Discrepancy',
        color: '#ef4444',
        note: 'Severe dispatch shortages causing store stockouts',
      },
    ],
    roleNotes: [
      {
        role: 'Stock Order Chef / Central Kitchen',
        badge: '📦 Production Team',
        slaTarget: '≥ 98.0% Dispatched vs Required',
        criteria:
          'Evaluates items in stock-orders where item.sendingUpdatedBy matches the chef. Tracks sendingQty vs requiredQty.',
      },
    ],
    example: (maxMarks: number) => {
      const reqQty = 500
      const sntQty = 485
      const fulfillmentRate = Number(((sntQty / reqQty) * 100).toFixed(2)) // 97.0%
      const score = 90
      const marks = Number(((score / 100) * maxMarks).toFixed(2))
      return {
        scenario: `Branches requested 500 units of bakery/pastry products. Chef prepared and dispatched 485 units (15 shortage).`,
        calculation: `Fulfillment % = (485 / 500) × 100 = 97.0% → Falls in 95.0%–97.99% tier → Score = 90\nMarks = (${score} / 100) × ${maxMarks} = ${marks} Marks (🟢 High Accuracy)`,
        finalMarks: marks,
      }
    },
  },
  chef_stock_volume: {
    key: 'chef_stock_volume',
    icon: '💰',
    title: 'Stock Order Production Value (₹)',
    description:
      'Evaluates total stock production value (₹) prepared and dispatched by the chef for branch stock replenishment against production value quotas.',
    formulaDisplay:
      'Stock Benchmark = Total Stock Dispatched / Active Stock Chefs\nAchievement % = (Chef Stock Dispatched Value / Stock Benchmark) × 100\nMarks = min(Max Marks, (Achievement % / 100) × Max Marks)',
    formulaExplanation:
      'Aggregates sendingAmount (sendingQty × price) of all stock order items dispatched by the chef. Evaluated against branch or central production benchmark with exact unrounded scoring.',
    metricLabel: 'Stock Production Rate vs Benchmark (%)',
    tiers: [
      {
        threshold: '≥ 105.0% of Benchmark',
        score: 100,
        rating: '🌟 Star Stock Producer',
        color: '#10b981',
        note: 'Outstanding stock production output across batches',
      },
      {
        threshold: '95.0% – 104.99% of Benchmark',
        score: 95,
        rating: '🟢 Production Target Met',
        color: '#22c55e',
        note: 'Solid stock replenishment fulfilling company demands',
      },
      {
        threshold: '80.0% – 94.99% of Benchmark',
        score: 85,
        rating: '🟡 Moderate Stock Output',
        color: '#eab308',
        note: 'Acceptable production volume with room for efficiency gains',
      },
      {
        threshold: '65.0% – 79.99% of Benchmark',
        score: 70,
        rating: '🟠 Below Production Benchmark',
        color: '#f97316',
        note: 'Below expected production volume for scheduled shifts',
      },
      {
        threshold: '< 65.0% of Benchmark',
        score: 50,
        rating: '🔴 Critical Production Shortfall',
        color: '#ef4444',
        note: 'Substantial production lag causing stock delivery delays',
      },
    ],
    roleNotes: [
      {
        role: 'Stock Order Chef / Bakery Staff',
        badge: '🥖 Central Bakery',
        slaTarget: '100% of Production Benchmark',
        criteria:
          'Calculates total sendingAmount (sendingQty × price) from stock-orders where item.sendingUpdatedBy matches the chef.',
      },
    ],
    example: (maxMarks: number) => {
      const benchmark = 250000
      const chefProduced = 242000
      const achievementRate = Number(((chefProduced / benchmark) * 100).toFixed(2)) // 96.8%
      const marks = Number(((achievementRate / 100) * maxMarks).toFixed(2))
      return {
        scenario: `Production quota = ₹2,50,000 for the period. Chef prepared and dispatched ₹2,42,000 in bulk stock orders.`,
        calculation: `Achievement % = (₹2,42,000 / ₹2,50,000) × 100 = 96.8%\nMarks = (96.8 / 100) × ${maxMarks} = ${marks} Marks (🟢 Production Target Met)`,
        finalMarks: marks,
      }
    },
  },
  chef_stock_qty: {
    key: 'chef_stock_qty',
    icon: '📦',
    title: 'Stock Order Production Volume (Units)',
    description:
      'Evaluates total stock order unit quantity (sendingQty) dispatched by the Stock Chef against the branch average units per Stock Chef (or configured monthly volume target).',
    formulaDisplay:
      'Volume Benchmark = Branch Total Stock Units Dispatched / Active Stock Chefs\nAchievement % = (Chef Units Dispatched / Volume Benchmark) × 100\nMarks = min(Max Marks, (Achievement % / 100) × Max Marks)',
    formulaExplanation:
      'Sums sendingQty across all stock-orders items handled by the chef and compares against branch average unit volume.',
    metricLabel: 'Stock Dispatched Units vs Benchmark (%)',
    tiers: [
      { threshold: '≥ 105.0% of Benchmark', score: 100, rating: '🌟 High Unit Output', color: '#10b981', note: 'Top unit dispatch throughput' },
      { threshold: '95.0% – 104.99% of Benchmark', score: 95, rating: '🟢 Volume Target Met', color: '#22c55e', note: 'Meets expected unit volume' },
      { threshold: '80.0% – 94.99% of Benchmark', score: 85, rating: '🟡 Moderate Unit Output', color: '#eab308', note: 'Slightly below branch unit average' },
      { threshold: '< 80.0% of Benchmark', score: 65, rating: '🔴 Low Unit Output', color: '#ef4444', note: 'Significant unit dispatch shortfall' },
    ],
    roleNotes: [
      {
        role: 'Stock Chef',
        badge: '📦 Unit Volume',
        slaTarget: '100% of Branch Stock Unit Average',
        criteria: 'Counts total sendingQty from stock-orders dispatched by the chef.',
      },
    ],
    example: (maxMarks: number) => {
      const benchmark = 1000
      const actual = 950
      const rate = Number(((actual / benchmark) * 100).toFixed(2))
      const marks = Number(((rate / 100) * maxMarks).toFixed(2))
      return {
        scenario: `Branch stock unit benchmark = 1,000 units. Chef dispatched 950 units.`,
        calculation: `Achievement % = (950 / 1000) × 100 = 95.0%\nMarks = (95.0 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  chef_new_products: {
    key: 'chef_new_products',
    icon: '🆕',
    title: 'New Product Introduction & Reach',
    description:
      'Evaluates new products introduced by the chef (Products.createdBy / approved Recipes.submittedBy) and their sales reach in billings.',
    formulaDisplay:
      'Base Intro = 20 (if ≥ 1 product introduced)\nReach Score = min(80, (Introduced Product Sales / Reach Target) × 80)\nMarks = ((Base Intro + Reach Score) / 100) × Max Marks',
    formulaExplanation:
      'Tracks products created under the chef user ID (or approved recipes) and measures actual customer sales generated by those items during the evaluation period.',
    metricLabel: 'New Product Reach Score',
    tiers: [
      {
        threshold: '≥ 90% Score',
        score: 100,
        rating: '🌟 Hit Product Creator',
        color: '#10b981',
        note: 'Introduced products with strong customer sales reach',
      },
      {
        threshold: '70% – 89% Score',
        score: 80,
        rating: '🟢 Good Reach',
        color: '#22c55e',
        note: 'New products actively ordered by customers',
      },
      {
        threshold: '20% – 69% Score',
        score: 50,
        rating: '🟡 Early Launch',
        color: '#eab308',
        note: 'Products introduced, building sales traction',
      },
      {
        threshold: '0 Products Introduced',
        score: 0,
        rating: '⚪ No New Products',
        color: '#ef4444',
        note: 'No products created under chef name yet',
      },
    ],
    roleNotes: [
      {
        role: 'Kitchen Chef',
        badge: '👨‍🍳 Menu Innovation',
        slaTarget: '≥ 1 new product + ₹10,000/mo reach',
        criteria:
          'Matches Products.createdBy and approved Recipes.submittedBy, then sums sales from billings.',
      },
    ],
    example: (maxMarks: number) => {
      const target = 10000
      const sales = 8500
      const score = Number((20 + (sales / target) * 80).toFixed(2))
      const marks = Number(((score / 100) * maxMarks).toFixed(2))
      return {
        scenario: `Chef introduced 2 new items in Tracker app; they generated ₹8,500 in sales against ₹10,000 reach target.`,
        calculation: `Score = 20 + (₹8,500 / ₹10,000) × 80 = ${score}\nMarks = (${score} / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  chef_stock_time: {
    key: 'chef_stock_time',
    icon: '⏰',
    title: 'Stock Order Production / Confirm Time',
    description:
      'Evaluates whether Stock Chef prepared and confirmed stock orders before each product’s configured daily cutoff time (falling back to the rule cutoff, default 10:00 AM IST).',
    formulaDisplay:
      'On-Time Rate = (Stock Items Confirmed/Sent ≤ Cutoff Time / Total Stock Items) × 100\nMarks = (On-Time Rate / 100) × Max Marks',
    formulaExplanation:
      'Compares each stock order item confirmedDate / sendingDate against the product’s stockCutoffTime (or the rule’s stockCutoffTime fallback, e.g. 10:00 AM IST) on its deliveryDate.',
    metricLabel: 'On-Time Stock Dispatch Rate (%)',
    tiers: [
      {
        threshold: '≥ 95.0% On-Time',
        score: 100,
        rating: '🌟 Punctual Stock Dispatch',
        color: '#10b981',
        note: 'Prepared & confirmed before cutoff time',
      },
      {
        threshold: '85.0% – 94.99% On-Time',
        score: 85,
        rating: '🟢 Good Dispatch Speed',
        color: '#22c55e',
        note: 'Most orders confirmed before cutoff',
      },
      {
        threshold: '70.0% – 84.99% On-Time',
        score: 70,
        rating: '🟡 Occasional Cutoff Delay',
        color: '#eab308',
        note: 'Some orders confirmed after cutoff',
      },
      {
        threshold: '< 70.0% On-Time',
        score: 45,
        rating: '🔴 Frequent Late Dispatch',
        color: '#ef4444',
        note: 'Repeatedly missed morning stock cutoff',
      },
    ],
    roleNotes: [
      {
        role: 'Stock Chef',
        badge: '📦 Central Kitchen / Stock',
        slaTarget: 'Before 10:00 AM IST (configurable)',
        criteria:
          'Evaluates stock-orders items updated by the chef (confirmedDate / sendingDate vs deliveryDate cutoff).',
      },
    ],
    example: (maxMarks: number) => {
      const score = 92
      const marks = Number(((score / 100) * maxMarks).toFixed(2))
      return {
        scenario: `25 stock items dispatched; 23 were confirmed before 10:00 AM IST (92% on-time).`,
        calculation: `On-Time Rate = (23 / 25) × 100 = 92%\nMarks = (92 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  chef_raw_material_usage: {
    key: 'chef_raw_material_usage',
    icon: '🥣',
    title: 'Raw Material Usage (Request vs Issued)',
    description:
      'Evaluates raw material request discipline and Store Keeper fulfillment accuracy in Production Requests (requested count vs approved/issued count).',
    formulaDisplay:
      'Request Accuracy % = (min(Requested Qty, Issued Qty) / max(Requested Qty, Issued Qty)) × 100\nMarks = (Accuracy % / 100) × Max Marks',
    formulaExplanation:
      'Tracks ProductionRequests submitted by the chef and compares requested quantities (requestCount) against quantities actually issued by the Store Keeper (sendingCount).',
    metricLabel: 'Raw Material Request-to-Issue Accuracy (%)',
    tiers: [
      { threshold: '≥ 95.0% Match', score: 100, rating: '🌟 Accurate Usage Planning', color: '#10b981', note: 'Requests match Store Keeper issued quantities' },
      { threshold: '85.0% – 94.99% Match', score: 90, rating: '🟢 Good Request Discipline', color: '#22c55e', note: 'Minor variance in requested vs issued qty' },
      { threshold: '70.0% – 84.99% Match', score: 75, rating: '🟡 Moderate Variance', color: '#eab308', note: 'Frequent adjustments needed by Store Keeper' },
      { threshold: '< 70.0% Match', score: 50, rating: '🔴 Over/Under Requesting', color: '#ef4444', note: 'Large gap between requested and issued stock' },
    ],
    roleNotes: [
      {
        role: 'Kitchen & Stock Chef',
        badge: '🥣 Store Request Control',
        slaTarget: '100% Request-to-Issue Accuracy',
        criteria: 'Compares ProductionRequests.requestCount vs sendingCount approved by Store Keeper.',
      },
    ],
    example: (maxMarks: number) => {
      const requested = 100
      const issued = 96
      const score = 96
      const marks = Number(((score / 100) * maxMarks).toFixed(2))
      return {
        scenario: `Chef requested ${requested} units of raw material; Store Keeper approved & issued ${issued} units.`,
        calculation: `Accuracy % = (96 / 100) × 100 = 96%\nMarks = (96 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  chef_recipe_variance: {
    key: 'chef_recipe_variance',
    icon: '📐',
    title: 'Recipe Variance (Actual vs Scaled Recipe)',
    description:
      'Scales standard Recipe ingredient quantities to actual Stock Order / Kitchen production volume and penalizes excess consumption/waste.',
    formulaDisplay:
      'Expected Qty = ∑ (Recipe Ingredient Qty × (Produced Qty / Recipe Yield Qty))\nActual Consumed Qty = ∑ ProductionRequests (sendingCount or requestCount)\nIf Actual ≤ Expected → Score = 100\nIf Actual > Expected → Score = max(0, 100 - ((Actual - Expected) / Expected) × 100)',
    formulaExplanation:
      'Example: Recipe defines ingredients for 100 Puffs, and today’s Stock Order requires 10 Puffs (scale 0.10). Expected ingredients = 10% of recipe baseline. Using ≤ expected yields 100 marks; exceeding expected deducts marks proportionally.',
    metricLabel: 'Recipe Variance Efficiency',
    tiers: [
      {
        threshold: 'Actual ≤ 100% of Scaled Recipe',
        score: 100,
        rating: '🌟 Optimal / Zero Waste',
        color: '#10b981',
        note: 'Zero excess usage; within or below scaled recipe requirement',
      },
      {
        threshold: '100.1% – 110% of Scaled Recipe',
        score: 90,
        rating: '🟢 Minor Variance (≤10% excess)',
        color: '#22c55e',
        note: 'Slight excess over recipe baseline',
      },
      {
        threshold: '110.1% – 125% of Scaled Recipe',
        score: 75,
        rating: '🟡 Moderate Over-Usage',
        color: '#eab308',
        note: '10%–25% excess raw material consumption',
      },
      {
        threshold: '125.1% – 140% of Scaled Recipe',
        score: 60,
        rating: '🟠 High Wastage Alert',
        color: '#f97316',
        note: '25%–40% excess over recipe baseline',
      },
      {
        threshold: '> 140% of Scaled Recipe',
        score: 40,
        rating: '🔴 Critical Wastage',
        color: '#ef4444',
        note: 'Severe raw material over-consumption',
      },
    ],
    roleNotes: [
      {
        role: 'Kitchen & Stock Chef',
        badge: '📐 Recipe Baseline Control',
        slaTarget: 'Actual Consumed ≤ Scaled Recipe Requirement',
        criteria:
          'Scales Recipes.ingredients by (StockOrders/Billings produced qty ÷ Recipes.yieldQuantity) and compares against ProductionRequests.',
      },
    ],
    example: (maxMarks: number) => {
      const expected = 10
      const actual = 12
      const excessPct = ((actual - expected) / expected) * 100
      const score = 100 - excessPct
      const marks = Number(((score / 100) * maxMarks).toFixed(2))
      return {
        scenario: `Recipe needs 100 kg for 100 puffs; today's Stock Order is 10 puffs → scaled requirement = 10 kg. Chef used 12 kg (+2 kg excess).`,
        calculation: `Excess % = ((12 - 10) / 10) × 100 = 20%\nScore = 100 - 20 = 80\nMarks = (80 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  return_orders: {
    key: 'return_orders',
    icon: '↩️',
    title: 'Return Order Value Deduction',
    description:
      'Deducts negative marks (0 down to -100) from total marks based on the monetary value (₹) of branch return orders relative to supplied, prepared, or ordered stock value.',
    formulaDisplay:
      'Return Rate % = (Attributed Return Value ₹ / Supplied or Ordered Value ₹) × 100\nScore = 0 (when 0 returns) or -min(100, max(1, Return Rate % + Rejected × 5))',
    formulaExplanation:
      'Starts at 0 (no bonus +100 and excluded from total max marks denominator). Whenever returns occur, deducts -1 down to -100 for both Kitchen/Stock Chefs (by supplied/prepared items) and Waiters/Branch Staff (who placed the stock order in the Waiter App or submitted returns).',
    metricLabel: 'Negative Deduction (0 to -100)',
    tiers: [
      {
        threshold: '0% Returns (₹0)',
        score: 0,
        rating: '✅ No Returns (0 Deduction)',
        color: '#10b981',
        note: 'No return penalty deducted from total score',
      },
      {
        threshold: '0.01% – 2.0% Return Value',
        score: -2,
        rating: '🟢 Minimal Return Deduction (-1 to -2)',
        color: '#22c55e',
        note: 'Very low return loss against supplied value',
      },
      {
        threshold: '2.01% – 5.0% Return Value',
        score: -5,
        rating: '🔵 Minor Return Deduction (-2 to -5)',
        color: '#3b82f6',
        note: 'Minor spoilage or unsold return deduction',
      },
      {
        threshold: '5.01% – 10.0% Return Value',
        score: -10,
        rating: '🟡 Moderate Return Deduction (-5 to -10)',
        color: '#eab308',
        note: 'Noticeable branch return value deduction',
      },
      {
        threshold: '> 10.0% Return Value',
        score: -25,
        rating: '🔴 High Return Value Deduction (-10 to -100)',
        color: '#ef4444',
        note: 'Heavy return value loss relative to supplied/ordered stock',
      },
    ],
    roleNotes: [
      {
        role: 'Chefs & Waiters (Stock Order Placers)',
        badge: '↩️ Return Value Deduction',
        slaTarget: '0 Deduction (0 Returns)',
        criteria:
          'Attributes return-orders item subtotals to Chefs (by supplied/prepared branch products) and to Waiters (by stock-orders placed in Waiter App / direct returns).',
      },
    ],
    example: (_maxMarks: number) => {
      const supplied = 50000
      const returned = 2500
      const returnRate = Number(((returned / supplied) * 100).toFixed(2)) // 5%
      const deduction = -Math.min(100, Math.max(1, returnRate)) // -5
      return {
        scenario: `Supplied/ordered stock worth ₹50,000 resulted in ₹2,500 returned (5% return rate).`,
        calculation: `Return Rate % = (₹2,500 / ₹50,000) × 100 = 5.0%\nDeduction = -5 pts (reduces total marks directly; 0 returns = 0 pts)`,
        finalMarks: deduction,
      }
    },
  },
  hygiene: {
    key: 'hygiene',
    icon: '⭐',
    title: 'Grooming, Hygiene & Cleanliness',
    description:
      'Evaluates personal grooming (uniform, nails, hairnet/cap) and workstation sanitization audits.',
    formulaDisplay:
      'Hygiene Compliance = (Passed Audits / Total Audits) × 100\nMarks = (Compliance Score / 100) × Max Marks',
    formulaExplanation:
      'Supervisors conduct daily/weekly grooming inspections. High audit pass rates ensure pristine brand hygiene standards.',
    metricLabel: 'Hygiene Audit Pass Rate (%)',
    tiers: [
      {
        threshold: '≥ 95% Passed',
        score: 100,
        rating: '🟢 Pristine Hygiene & Grooming',
        color: '#10b981',
        note: 'Full compliance with dress & cleanliness code',
      },
      {
        threshold: '85% – 94% Passed',
        score: 85,
        rating: '🔵 Good Hygiene',
        color: '#3b82f6',
        note: 'Minor uniform or grooming remarks',
      },
      {
        threshold: '75% – 84% Passed',
        score: 70,
        rating: '🟡 Fair Hygiene',
        color: '#eab308',
        note: 'Multiple grooming warnings',
      },
      {
        threshold: '< 75% Passed',
        score: 50,
        rating: '🔴 Hygiene Alert',
        color: '#ef4444',
        note: 'Repeated non-compliance with hygiene SOPs',
      },
    ],
    roleNotes: [
      {
        role: 'All Roles',
        badge: '⭐ Kitchen & Service',
        slaTarget: '100% audit pass',
        criteria: 'Supervisory hygiene inspection checklist records.',
      },
    ],
    example: (maxMarks: number) => {
      const score = 100
      const marks = Math.round((score / 100) * maxMarks)
      return {
        scenario: `20 hygiene spot-checks conducted this month. 19 audits passed with 100% grooming compliance (95% pass rate).`,
        calculation: `Compliance = (19 / 20) × 100 = 95% → Falls in ≥ 95% bracket → Score = 100\nMarks = (100 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  reviews: {
    key: 'reviews',
    icon: '💬',
    title: 'Customer Product Reviews',
    description:
      'Evaluates customer review sentiment assigned to Chef (food preparation) or Waiter (table/billing service) from the Reviews collection.',
    formulaDisplay:
      'Score = max(0, min(100, (Positive Reviews × 10) − (Negative Reviews × 15)))\nMarks = (Score / 100) × Max Marks',
    formulaExplanation:
      'Starts at 0 when 0 classified reviews exist, increases by +10 per Positive review (up to 100), and deducts −15 per Negative review. Dashboard Admin/Accounts team chooses whether each review applies to Chef, Waiter, Both, or Auto (Reviews.bill → billings.items.preparedBy for Chef / bill.createdBy & cashierId for Waiter).',
    metricLabel: 'Customer Review Points (0–100)',
    tiers: [
      {
        threshold: '4.8 – 5.0 Stars',
        score: 100,
        rating: '🌟 Guest Delight',
        color: '#10b981',
        note: 'Exceptional hospitality & compliments',
      },
      {
        threshold: '4.3 – 4.7 Stars',
        score: 90,
        rating: '🟢 Highly Recommended',
        color: '#22c55e',
        note: 'Very satisfied diners',
      },
      {
        threshold: '3.8 – 4.2 Stars',
        score: 75,
        rating: '🟡 Satisfactory',
        color: '#eab308',
        note: 'Standard service experience',
      },
      {
        threshold: '< 3.8 Stars',
        score: 50,
        rating: '🔴 Needs Customer Care Training',
        color: '#ef4444',
        note: 'Negative feedback or complaints received',
      },
    ],
    roleNotes: [
      {
        role: 'Waiter, Chef & Manager',
        badge: '💬 Food & Service Reviews',
        slaTarget: '≥ 90% Positive',
        criteria: 'Linked via bill (Waiter createdBy / Chef preparedBy) with optional Admin/Supervisor responsibility override.',
      },
    ],
    example: (maxMarks: number) => {
      const avgStars = 4.6
      const score = Math.round((avgStars / 5.0) * 100) // 92
      const marks = Math.round((score / 100) * maxMarks)
      return {
        scenario: `Employee received 45 customer ratings with an average score of 4.6 out of 5 stars.`,
        calculation: `Score Index = (4.6 / 5.0) × 100 = 92\nMarks = (92 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  waiter_stock_order: {
    key: 'waiter_stock_order',
    icon: '📝',
    title: 'Stock Order Ordering (Branch Requisition)',
    description:
      'Evaluates Waiter/Floor staff consistency and volume in submitting branch stock order requisitions.',
    formulaDisplay:
      'Benchmark = Branch Total Ordered Qty / Active Staff (or Monthly Volume Target)\nScore = min(100, (Employee Ordered Qty / Benchmark) × 100)',
    formulaExplanation:
      'Counts stock-order items initiated by the waiter (createdBy / cashierId / requiredUpdatedBy) against branch average or configured target.',
    metricLabel: 'Stock Ordering Completion (%)',
    tiers: [
      { threshold: '≥ 95%', score: 100, rating: '🌟 Proactive Stock Ordering', color: '#10b981', note: 'Consistent branch requisitions' },
      { threshold: '80% – 94.9%', score: 85, rating: '🟢 Good Ordering Discipline', color: '#22c55e', note: 'Meets regular branch stock needs' },
      { threshold: '60% – 79.9%', score: 70, rating: '🟡 Moderate Ordering', color: '#eab308', note: 'Lower stock request volume' },
      { threshold: '< 60%', score: 45, rating: '🔴 Low Stock Ordering', color: '#ef4444', note: 'Insufficient branch stock ordering' },
    ],
    example: (maxMarks: number) => {
      const score = 95
      const marks = Math.round((score / 100) * maxMarks)
      return {
        scenario: 'Branch average is 200 ordered stock units per staff. Waiter ordered 190 units across 12 orders.',
        calculation: `Achievement = (190 / 200) × 100 = 95%\nMarks = (95 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  waiter_stock_receive: {
    key: 'waiter_stock_receive',
    icon: '📥',
    title: 'Stock Order Receiving Accuracy',
    description:
      'Evaluates whether the Waiter receives and verifies incoming branch stock accurately against dispatched/picked quantities.',
    formulaDisplay:
      'Accuracy % = max(0, 100 - (∑ |ExpectedQty - ReceivedQty| / ExpectedTotalQty) × 100)\nMarks = (Accuracy % / 100) × Max Marks',
    formulaExplanation:
      'Compares stock-orders.items.receivedQty entered by receivedUpdatedBy against pickedQty/sendingQty.',
    metricLabel: 'Stock Receiving Accuracy (%)',
    tiers: [
      { threshold: '≥ 98% Accurate', score: 100, rating: '🌟 Exact Receiving Match', color: '#10b981', note: 'All received quantities match dispatched stock' },
      { threshold: '90% – 97.9%', score: 90, rating: '🟢 High Receiving Accuracy', color: '#22c55e', note: 'Minor variance on received stock' },
      { threshold: '75% – 89.9%', score: 75, rating: '🟡 Moderate Discrepancy', color: '#eab308', note: 'Noticeable short/excess receiving entries' },
      { threshold: '< 75%', score: 50, rating: '🔴 High Receiving Gap', color: '#ef4444', note: 'Frequent mismatch or unreceived stock' },
    ],
    example: (maxMarks: number) => {
      const score = 96
      const marks = Math.round((score / 100) * maxMarks)
      return {
        scenario: 'Waiter received 240 units out of 250 dispatched units with 10 units discrepancy.',
        calculation: `Discrepancy = 10 / 250 = 4% → Accuracy = 96%\nMarks = (96 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  waiter_phone_capture: {
    key: 'waiter_phone_capture',
    icon: '📱',
    title: 'Customer Phone Number Capture',
    description:
      'Measures the percentage of valid bills punched by the Waiter where a customer mobile number is captured.',
    formulaDisplay:
      'Capture Rate % = (Bills With Valid Phone / Total Billed Orders) × 100\nMarks = (Capture Rate % / 100) × Max Marks',
    formulaExplanation:
      'Checks billings.customerDetails.phoneNumber (≥10 digits) on all non-cancelled bills created by the waiter.',
    metricLabel: 'Phone Capture Rate (%)',
    tiers: [
      { threshold: '≥ 90% Captured', score: 100, rating: '🌟 Top CRM Collector', color: '#10b981', note: 'Almost every customer phone recorded' },
      { threshold: '75% – 89.9%', score: 85, rating: '🟢 Strong Capture Rate', color: '#22c55e', note: 'Good phone capture discipline' },
      { threshold: '50% – 74.9%', score: 65, rating: '🟡 Moderate Capture Rate', color: '#eab308', note: 'Needs improvement on counter/table bills' },
      { threshold: '< 50%', score: 40, rating: '🔴 Low CRM Capture', color: '#ef4444', note: 'Majority of bills missing customer phone' },
    ],
    example: (maxMarks: number) => {
      const score = 88
      const marks = Math.round((score / 100) * maxMarks)
      return {
        scenario: 'Waiter completed 100 bills; 88 bills recorded customer phone numbers.',
        calculation: `Capture Rate = (88 / 100) × 100 = 88%\nMarks = (88 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  waiter_regular_customers: {
    key: 'waiter_regular_customers',
    icon: '🤝',
    title: 'Regular Customer Count & Growth',
    description:
      'Tracks repeat customers (≥2 visits or returning from prior period) served by the Waiter and period-over-period growth.',
    formulaDisplay:
      'Score = min(100, (Regular Customers / Target Benchmark) × 100 + Growth Bonus)',
    formulaExplanation:
      'Identifies unique customer phone numbers served by the waiter that visited ≥2 times in the period or returned from the prior 30 days, and compares count against target/branch peer average.',
    metricLabel: 'Regular Customer Achievement (%)',
    tiers: [
      { threshold: '≥ 100% + Growing', score: 100, rating: '🌟 Loyal Guest Builder', color: '#10b981', note: 'High & growing repeat customer base' },
      { threshold: '80% – 99.9%', score: 85, rating: '🟢 Strong Repeat Base', color: '#22c55e', note: 'Consistent returning guests' },
      { threshold: '55% – 79.9%', score: 65, rating: '🟡 Developing Regulars', color: '#eab308', note: 'Moderate repeat customer count' },
      { threshold: '< 55%', score: 45, rating: '🔴 Low Repeat Visits', color: '#ef4444', note: 'Few returning guests tracked' },
    ],
    example: (maxMarks: number) => {
      const score = 90
      const marks = Math.round((score / 100) * maxMarks)
      return {
        scenario: 'Target is 15 regular customers this month. Waiter served 13 regulars (up from 10 last month → +5% growth bonus).',
        calculation: `Base = (13 / 15) × 100 = 86.7% + Growth Bonus → Score = 90\nMarks = (90 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  waiter_cleaning: {
    key: 'waiter_cleaning',
    icon: '🧹',
    title: 'Counter & Table Cleaning Audit',
    description:
      'Evaluates table & counter cleaning photo audits (task-photo-audits) and cleaning checklist task completion.',
    formulaDisplay:
      'Score = (Verified×100 + Submitted×90 + Flagged×40 + CleaningTasksRate) / TotalChecks',
    formulaExplanation:
      'Combines photo audit results (verified/submitted/flagged) and cleaning-related daily tasks completed by the waiter.',
    metricLabel: 'Cleaning Compliance (%)',
    tiers: [
      { threshold: '≥ 95% Clean', score: 100, rating: '🌟 Spotless Counter & Tables', color: '#10b981', note: 'All cleaning audits verified/passed' },
      { threshold: '80% – 94.9%', score: 85, rating: '🟢 Clean Workstation', color: '#22c55e', note: 'Consistent counter/table upkeep' },
      { threshold: '60% – 79.9%', score: 70, rating: '🟡 Minor Cleaning Gaps', color: '#eab308', note: 'Some audits pending or flagged' },
      { threshold: '< 60%', score: 45, rating: '🔴 Hygiene Attention Needed', color: '#ef4444', note: 'Flagged or missed cleaning checks' },
    ],
    example: (maxMarks: number) => {
      const score = 95
      const marks = Math.round((score / 100) * maxMarks)
      return {
        scenario: 'Waiter submitted 10 counter/table cleaning photo audits: 9 verified, 1 submitted.',
        calculation: `Score = (9×100 + 1×90) / 10 = 99% (rounded compliance)\nMarks = (95 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
  general: {
    key: 'general',
    icon: 'ℹ️',
    title: 'General Guidelines & Policy Adherence',
    description:
      'Evaluates overall policy compliance, SOP execution, teamwork, and managerial discretion.',
    formulaDisplay:
      'Compliance Score = (Fulfilled Guidelines / Total Evaluated Points) × 100\nMarks = (Compliance Score / 100) × Max Marks',
    formulaExplanation:
      'General performance score based on workplace code of conduct and standard guidelines.',
    metricLabel: 'General Compliance Score',
    tiers: [
      {
        threshold: '90% – 100%',
        score: 100,
        rating: '🟢 Star Employee',
        color: '#10b981',
        note: 'Zero policy infractions',
      },
      {
        threshold: '80% – 89%',
        score: 85,
        rating: '🔵 Meets All Standards',
        color: '#3b82f6',
        note: 'Good adherence to SOP',
      },
      {
        threshold: '70% – 79%',
        score: 70,
        rating: '🟡 Acceptable',
        color: '#eab308',
        note: 'Minor guidance required',
      },
      {
        threshold: '< 70%',
        score: 50,
        rating: '🔴 Policy Review Needed',
        color: '#ef4444',
        note: 'Disciplinary review needed',
      },
    ],
    roleNotes: [
      {
        role: 'All Roles',
        badge: 'ℹ️ Organization Wide',
        slaTarget: '100% Policy Adherence',
        criteria: 'Manager appraisal and workplace guidelines assessment.',
      },
    ],
    example: (maxMarks: number) => {
      const score = 90
      const marks = Math.round((score / 100) * maxMarks)
      return {
        scenario: `Employee meets 90% of organizational SOP targets and peer guidelines.`,
        calculation: `Score = 90\nMarks = (90 / 100) × ${maxMarks} = ${marks} Marks`,
        finalMarks: marks,
      }
    },
  },
}

export const ReportCardRuleFormula: React.FC = () => {
  const { value: categoryValue } = useField<string | null>({ path: 'category' })
  const { value: rolesValue } = useField<string[] | string | null>({ path: 'roles' })
  const { value: maxMarksValue } = useField<number | string | null>({ path: 'maxMarks' })

  const categoryKey = (categoryValue || 'kot_time') as CategoryKey
  const config = CATEGORY_CONFIGS[categoryKey] || CATEGORY_CONFIGS.general

  const maxMarks = useMemo(() => {
    const parsed = Number(maxMarksValue)
    return !isNaN(parsed) && parsed > 0 ? parsed : 100
  }, [maxMarksValue])

  const selectedRoles: string[] = useMemo(() => {
    if (Array.isArray(rolesValue)) return rolesValue
    if (typeof rolesValue === 'string' && rolesValue.trim()) return [rolesValue]
    return ['all']
  }, [rolesValue])

  const exampleData = useMemo(() => {
    return config.example(maxMarks)
  }, [config, maxMarks])

  return (
    <div className="report-card-rule-formula-container">
      {/* Header Banner */}
      <div className="formula-header-card">
        <div className="formula-header-left">
          <div className="category-icon-bubble">{config.icon}</div>
          <div className="category-titles">
            <div className="formula-eyebrow">
              CALCULATION FORMULA &amp; SCORING RULES
            </div>
            <h3 className="category-main-title">{config.title}</h3>
            <p className="category-description-text">{config.description}</p>
          </div>
        </div>

        <div className="formula-header-badges">
          <div className="summary-stat-badge">
            <span className="stat-label">Max Marks</span>
            <span className="stat-value">{maxMarks} Marks</span>
          </div>
          <div className="summary-stat-badge secondary">
            <span className="stat-label">Applicable Roles</span>
            <span className="stat-value roles-list">
              {selectedRoles.join(', ')}
            </span>
          </div>
        </div>
      </div>

      {/* Mathematical Formula Box */}
      <div className="formula-math-card">
        <div className="math-card-header">
          <span className="math-icon">📐</span>
          <span className="math-title">Exact Mathematical Formula</span>
        </div>
        <pre className="math-code-box">{config.formulaDisplay}</pre>
        <p className="math-explanation-text">
          <strong>How it works: </strong>
          {config.formulaExplanation}
        </p>
      </div>

      {/* Role Nuances (if any) */}
      {config.roleNotes && config.roleNotes.length > 0 && (
        <div className="formula-roles-section">
          <div className="section-subtitle">
            <span>🎯</span> Role-Specific Benchmarks &amp; Triggers:
          </div>
          <div className="role-notes-grid">
            {config.roleNotes.map((rn, idx) => (
              <div key={idx} className="role-note-card">
                <div className="role-note-badge-row">
                  <span className="role-badge">{rn.badge}</span>
                  <span className="role-target-chip">Target: {rn.slaTarget}</span>
                </div>
                <div className="role-criteria-text">{rn.criteria}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scoring Tiers & Marks Table */}
      <div className="formula-table-section">
        <div className="section-subtitle">
          <span>📊</span> Scoring Thresholds &amp; Scaled Marks:
        </div>
        <div className="table-responsive-wrapper">
          <table className="formula-tiers-table">
            <thead>
              <tr>
                <th>{config.metricLabel}</th>
                <th>Standard Score (0–100)</th>
                <th>Calculated Marks (Out of {maxMarks})</th>
                <th>Rating Label &amp; Grade</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {config.tiers.map((tier, idx) => {
                const scaledMarks = Math.round((tier.score / 100) * maxMarks)
                return (
                  <tr key={idx}>
                    <td className="threshold-cell">
                      <span
                        className="threshold-dot"
                        style={{ backgroundColor: tier.color }}
                      />
                      <strong>{tier.threshold}</strong>
                    </td>
                    <td className="score-cell">
                      <span className="score-pill">{tier.score} / 100</span>
                    </td>
                    <td className="marks-cell">
                      <span className="marks-highlight">
                        {scaledMarks} / {maxMarks} Marks
                      </span>
                    </td>
                    <td className="rating-cell">
                      <span
                        className="rating-badge"
                        style={{
                          borderColor: tier.color,
                          color: tier.color,
                          backgroundColor: `${tier.color}15`,
                        }}
                      >
                        {tier.rating}
                      </span>
                    </td>
                    <td className="notes-cell">{tier.note}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Worked Example */}
      <div className="formula-example-card">
        <div className="example-header">
          <span className="example-icon">💡</span>
          <span className="example-title">
            Live Calculation Example (using {maxMarks} Max Marks)
          </span>
        </div>
        <div className="example-body">
          <div className="example-scenario">
            <strong>Scenario: </strong>
            {exampleData.scenario}
          </div>
          <pre className="example-math">{exampleData.calculation}</pre>
          <div className="example-result">
            👉 Result Awarded to Employee:{' '}
            <span className="final-marks-pill">
              {exampleData.finalMarks} / {maxMarks} Marks
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ReportCardRuleFormula
