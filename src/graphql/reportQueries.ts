import type { PayloadRequest } from 'payload'
import { getBranchBillingReportData } from '../services/reports/branchBilling'
import { getCategoryWiseReportData } from '../services/reports/categoryWise'
import { getClosingEntryReportData } from '../services/reports/closingEntry'
import { getExpenseReportData } from '../services/reports/expense'
import { getInventoryReportData } from '../services/reports/inventory'
import { getProductPreparationBillDetailsData } from '../services/reports/productPreparation'
import { getProductWiseReportData } from '../services/reports/productWise'
import { getReturnOrderReportData } from '../services/reports/returnOrder'
import { getWaiterWiseBillingReportData } from '../services/reports/waiterWise'
import { getAttendanceReportData } from '../services/reports/attendance'
import { getStockOrderReportData } from '../services/reports/stockOrder'
import { getTimeWiseReportData } from '../services/reports/timeWise'
import { getReportRequest } from '../utilities/reportSecondDb'

type AttendanceReportFilter = {
  branch?: null | string
  employee?: null | string
  endDate?: null | string
  role?: null | string
  startDate?: null | string
  status?: null | string
}

type AttendanceReportQueryArgs = {
  filter?: AttendanceReportFilter
}
type BranchBillingFilter = {
  branch?: null | string
  endDate?: null | string
  startDate?: null | string
  gstFilter?: null | string
}

type BranchBillingQueryArgs = {
  filter?: BranchBillingFilter
}

type ClosingEntryFilter = {
  branch?: null | string
  endDate?: null | string
  startDate?: null | string
}

type ClosingEntryQueryArgs = {
  filter?: ClosingEntryFilter
}

type InventoryFilter = {
  branch?: null | string
  category?: null | string
  department?: null | string
  product?: null | string
}

type InventoryQueryArgs = {
  filter?: InventoryFilter
}

type CategoryWiseFilter = {
  branch?: null | string
  category?: null | string
  department?: null | string
  endDate?: null | string
  startDate?: null | string
}

type CategoryWiseQueryArgs = {
  filter?: CategoryWiseFilter
}

type ProductWiseFilter = {
  branch?: null | string
  category?: null | string
  chefId?: null | string
  department?: null | string
  endDate?: null | string
  kitchenId?: null | string
  product?: null | string
  startDate?: null | string
}

type ProductWiseQueryArgs = {
  filter?: ProductWiseFilter
}

type ProductPreparationBillDetailsFilter = {
  branch?: null | string
  category?: null | string
  chefId?: null | string
  department?: null | string
  endDate?: null | string
  kitchenId?: null | string
  productId?: null | string
  startDate?: null | string
  stationType?: null | string
  status?: null | string
}

type ProductPreparationBillDetailsQueryArgs = {
  filter?: ProductPreparationBillDetailsFilter
}

type WaiterWiseFilter = {
  branch?: null | string
  endDate?: null | string
  hour?: null | number
  startDate?: null | string
  waiter?: null | string
}

type WaiterWiseQueryArgs = {
  filter?: WaiterWiseFilter
}

type ExpenseFilter = {
  branch?: null | string
  category?: null | string
  endDate?: null | string
  startDate?: null | string
}

type ExpenseQueryArgs = {
  filter?: ExpenseFilter
}

type ReturnOrderFilter = {
  branch?: null | string
  endDate?: null | string
  startDate?: null | string
  status?: null | string
}

type ReturnOrderQueryArgs = {
  filter?: ReturnOrderFilter
}

type StockOrderFilter = {
  startDate?: null | string
  endDate?: null | string
  branch?: null | string
  department?: null | string
  category?: null | string
  product?: null | string
  status?: null | string
  orderType?: null | string
  invoice?: null | string
}

type StockOrderQueryArgs = {
  filter?: StockOrderFilter
}

type TimeWiseReportFilter = {
  branch?: null | string
  endDate?: null | string
  startDate?: null | string
}

type TimeWiseReportQueryArgs = {
  filter?: TimeWiseReportFilter
}

export const reportGraphQLQueries = (graphQL: typeof import('graphql')) => {
  const BranchBillingFilterInputType = new graphQL.GraphQLInputObjectType({
    name: 'BranchBillingReportFilterInput',
    fields: {
      startDate: { type: graphQL.GraphQLString },
      endDate: { type: graphQL.GraphQLString },
      branch: { type: graphQL.GraphQLString },
      trendPeriod: { type: graphQL.GraphQLString },
      trendMetricFilter: { type: graphQL.GraphQLString },
      gstFilter: { type: graphQL.GraphQLString },
    },
  })

  const BranchBillingTotalsType = new graphQL.GraphQLObjectType({
    name: 'BranchBillingReportTotals',
    fields: {
      totalBills: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cash: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      upi: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      card: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      completedCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      completedAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      settledCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      settledAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cancelledCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      cancelledAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      tableOrderCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      tableOrderAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      nonTableOrderCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      nonTableOrderAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      gstInclusiveAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      gstExclusiveAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      gstInclusiveTaxableAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      gstExclusiveTaxableAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      nonGstAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalExpenses: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalReturns: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalClosingSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalStockOrderReceivedAmount: { type: graphQL.GraphQLFloat },
      stockOrderOrderedAmount: { type: graphQL.GraphQLFloat },
      stockOrderChefPreparedAmount: { type: graphQL.GraphQLFloat },
      stockOrderSupervisorConfirmedAmount: { type: graphQL.GraphQLFloat },
      stockOrderDriverPickedAmount: { type: graphQL.GraphQLFloat },
      stockOrderIcingOrderedAmount: { type: graphQL.GraphQLFloat },
      stockOrderBakeryOrderedAmount: { type: graphQL.GraphQLFloat },
      stockOrderIcingChefPreparedAmount: { type: graphQL.GraphQLFloat },
      stockOrderBakeryChefPreparedAmount: { type: graphQL.GraphQLFloat },
      stockOrderIcingSupervisorConfirmedAmount: { type: graphQL.GraphQLFloat },
      stockOrderBakerySupervisorConfirmedAmount: { type: graphQL.GraphQLFloat },
      stockOrderIcingDriverPickedAmount: { type: graphQL.GraphQLFloat },
      stockOrderBakeryDriverPickedAmount: { type: graphQL.GraphQLFloat },
      stockOrderIcingReceivedAmount: { type: graphQL.GraphQLFloat },
      stockOrderBakeryReceivedAmount: { type: graphQL.GraphQLFloat },
      totalSalary: { type: graphQL.GraphQLFloat },
      totalDealerBillingAmount: { type: graphQL.GraphQLFloat },
      monthlySalary: { type: graphQL.GraphQLFloat },
      employeeCount: { type: graphQL.GraphQLInt },
    },
  })

  const BranchBillingStatType = new graphQL.GraphQLObjectType({
    name: 'BranchBillingReportStat',
    fields: {
      sNo: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      branchId: { type: graphQL.GraphQLString },
      branchName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      gstMode: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      totalBills: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cash: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      upi: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      card: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      completedCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      completedAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      settledCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      settledAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cancelledCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      cancelledAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      tableOrderCount: { type: graphQL.GraphQLInt },
      tableOrderAmount: { type: graphQL.GraphQLFloat },
      nonTableOrderCount: { type: graphQL.GraphQLInt },
      nonTableOrderAmount: { type: graphQL.GraphQLFloat },
      gstInclusiveAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      gstExclusiveAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      gstInclusiveTaxableAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      gstExclusiveTaxableAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      nonGstAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const TrendBranchDataType = new graphQL.GraphQLObjectType({
    name: 'TrendBranchData',
    fields: {
      branchId: { type: graphQL.GraphQLString },
      amount: { type: graphQL.GraphQLFloat },
      billCount: { type: graphQL.GraphQLInt },
      tableOrderAmount: { type: graphQL.GraphQLFloat },
      nonTableOrderAmount: { type: graphQL.GraphQLFloat },
    },
  })

  const BranchBillingTrendPointType = new graphQL.GraphQLObjectType({
    name: 'BranchBillingTrendPoint',
    fields: {
      label: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      fullLabel: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalBills: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      totalExpense: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalReturn: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalStockOrder: { type: graphQL.GraphQLFloat },
      totalDealerBilling: { type: graphQL.GraphQLFloat },
      tableOrderAmount: { type: graphQL.GraphQLFloat },
      tableOrderBills: { type: graphQL.GraphQLInt },
      nonTableOrderAmount: { type: graphQL.GraphQLFloat },
      nonTableOrderBills: { type: graphQL.GraphQLInt },
      branchesData: { type: new graphQL.GraphQLList(new graphQL.GraphQLNonNull(TrendBranchDataType)) },
    },
  })

  const BranchBillingHeatmapPointType = new graphQL.GraphQLObjectType({
    name: 'BranchBillingHeatmapPoint',
    fields: {
      day: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      hour: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      amount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      count: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
    },
  })

  const BranchBillingSummaryType = new graphQL.GraphQLObjectType({
    name: 'BranchBillingSummary',
    fields: {
      averageTrendAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      trendPercentage: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      medianAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const ProductGSTStatType = new graphQL.GraphQLObjectType({
    name: 'ProductGSTStat',
    fields: {
      productName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      gstRate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      taxableAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      gstAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const CategoryGSTStatType = new graphQL.GraphQLObjectType({
    name: 'CategoryGSTStat',
    fields: {
      categoryName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      count: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      taxableAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      gstAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const DealerGSTStatType = new graphQL.GraphQLObjectType({
    name: 'DealerGSTStat',
    fields: {
      dealerName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      count: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      taxableAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      gstAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const BranchBillingReportResultType = new graphQL.GraphQLObjectType({
    name: 'BranchBillingReportResult',
    fields: {
      startDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      endDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      stats: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(BranchBillingStatType)),
        ),
      },
      totals: { type: new graphQL.GraphQLNonNull(BranchBillingTotalsType) },
      trendData: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(BranchBillingTrendPointType)),
        ),
      },
      summary: { type: new graphQL.GraphQLNonNull(BranchBillingSummaryType) },
      heatmapData: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(BranchBillingHeatmapPointType)),
        ),
      },
      productGstStats: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ProductGSTStatType)),
        ),
      },
      categoryGstStats: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(CategoryGSTStatType)),
        ),
      },
      dealerGstStats: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(DealerGSTStatType)),
        ),
      },
    },
  })

  const ClosingEntryReportFilterInputType = new graphQL.GraphQLInputObjectType({
    name: 'ClosingEntryReportFilterInput',
    fields: {
      startDate: { type: graphQL.GraphQLString },
      endDate: { type: graphQL.GraphQLString },
      branch: { type: graphQL.GraphQLString },
    },
  })

  const ClosingEntryReportExpenseDetailType = new graphQL.GraphQLObjectType({
    name: 'ClosingEntryReportExpenseDetail',
    fields: {
      category: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      reason: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      amount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      imageUrl: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      date: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
    },
  })

  const ClosingEntryReportDenominationsType = new graphQL.GraphQLObjectType({
    name: 'ClosingEntryReportDenominations',
    fields: {
      count2000: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count500: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count200: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count100: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count50: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count10: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count5: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
    },
  })

  const ClosingEntryReportEntryType = new graphQL.GraphQLObjectType({
    name: 'ClosingEntryReportEntry',
    fields: {
      id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      closingNumber: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      createdAt: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      systemSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalBills: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      manualSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      onlineSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      expenses: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cash: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      upi: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      card: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      systemCash: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      systemUpi: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      systemCard: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      notes: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      verificationJson: {
        type: graphQL.GraphQLString,
        resolve: (entry: any) => (entry.verification ? JSON.stringify(entry.verification) : null),
      },
      denominations: { type: new graphQL.GraphQLNonNull(ClosingEntryReportDenominationsType) },
      expenseDetails: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ClosingEntryReportExpenseDetailType)),
        ),
      },
    },
  })

  const ClosingEntryReportStatType = new graphQL.GraphQLObjectType({
    name: 'ClosingEntryReportStat',
    fields: {
      _id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      branchName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      totalEntries: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      closingNumbers: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(graphQL.GraphQLString)),
        ),
      },
      lastUpdated: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      entries: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ClosingEntryReportEntryType)),
        ),
      },
      sNo: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      expenseDetails: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ClosingEntryReportExpenseDetailType)),
        ),
      },
      systemSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalBills: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      manualSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      onlineSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      expenses: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      returnTotal: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      stockOrders: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      net: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cash: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      upi: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      card: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      systemCash: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      systemUpi: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      systemCard: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      count2000: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count500: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count200: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count100: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count50: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count10: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      count5: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
    },
  })

  const ClosingEntryReportTotalsType = new graphQL.GraphQLObjectType({
    name: 'ClosingEntryReportTotals',
    fields: {
      totalEntries: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      systemSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalBills: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      manualSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      onlineSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      expenses: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      returnTotal: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      stockOrders: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      net: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cash: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      upi: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      card: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      systemCash: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      systemUpi: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      systemCard: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const ClosingEntryReportResultType = new graphQL.GraphQLObjectType({
    name: 'ClosingEntryReportResult',
    fields: {
      startDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      endDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      stats: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ClosingEntryReportStatType)),
        ),
      },
      totals: { type: new graphQL.GraphQLNonNull(ClosingEntryReportTotalsType) },
    },
  })

  const InventoryReportFilterInputType = new graphQL.GraphQLInputObjectType({
    name: 'InventoryReportFilterInput',
    fields: {
      department: { type: graphQL.GraphQLString },
      category: { type: graphQL.GraphQLString },
      product: { type: graphQL.GraphQLString },
      branch: { type: graphQL.GraphQLString },
      page: { type: graphQL.GraphQLInt },
      limit: { type: graphQL.GraphQLInt },
    },
  })

  const InventoryReportBranchType = new graphQL.GraphQLObjectType({
    name: 'InventoryReportBranch',
    fields: {
      id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      name: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      inventory: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      value: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      sold: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      returned: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      received: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      instock: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      initial: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const InventoryReportProductType = new graphQL.GraphQLObjectType({
    name: 'InventoryReportProduct',
    fields: {
      id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      name: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      totalInventory: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalValue: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalSold: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalReturned: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalReceived: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalInstock: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      branches: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(InventoryReportBranchType)),
        ),
      },
    },
  })

  const InventoryReportResultType = new graphQL.GraphQLObjectType({
    name: 'InventoryReportResult',
    fields: {
      timestamp: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      totalProducts: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      products: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(InventoryReportProductType)),
        ),
      },
    },
  })

  const CategoryWiseFilterInputType = new graphQL.GraphQLInputObjectType({
    name: 'CategoryWiseReportFilterInput',
    fields: {
      startDate: { type: graphQL.GraphQLString },
      endDate: { type: graphQL.GraphQLString },
      branch: { type: graphQL.GraphQLString },
      category: { type: graphQL.GraphQLString },
      department: { type: graphQL.GraphQLString },
    },
  })

  const CategoryWiseBranchSaleType = new graphQL.GraphQLObjectType({
    name: 'CategoryWiseBranchSale',
    fields: {
      branchCode: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      amount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      quantity: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const CategoryWiseBranchTotalType = new graphQL.GraphQLObjectType({
    name: 'CategoryWiseBranchTotal',
    fields: {
      branchCode: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      amount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const CategoryWiseReportStatType = new graphQL.GraphQLObjectType({
    name: 'CategoryWiseReportStat',
    fields: {
      sNo: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      categoryName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      totalQuantity: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      branchSales: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(CategoryWiseBranchSaleType)),
        ),
      },
    },
  })

  const CategoryWiseReportTotalsType = new graphQL.GraphQLObjectType({
    name: 'CategoryWiseReportTotals',
    fields: {
      totalQuantity: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      branchTotals: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(CategoryWiseBranchTotalType)),
        ),
      },
    },
  })

  const CategoryWiseReportResultType = new graphQL.GraphQLObjectType({
    name: 'CategoryWiseReportResult',
    fields: {
      startDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      endDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      branchHeaders: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(graphQL.GraphQLString)),
        ),
      },
      stats: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(CategoryWiseReportStatType)),
        ),
      },
      totals: { type: new graphQL.GraphQLNonNull(CategoryWiseReportTotalsType) },
    },
  })

  const ProductWiseFilterInputType = new graphQL.GraphQLInputObjectType({
    name: 'ProductWiseReportFilterInput',
    fields: {
      startDate: { type: graphQL.GraphQLString },
      endDate: { type: graphQL.GraphQLString },
      branch: { type: graphQL.GraphQLString },
      category: { type: graphQL.GraphQLString },
      department: { type: graphQL.GraphQLString },
      product: { type: graphQL.GraphQLString },
      chefId: { type: graphQL.GraphQLString },
      kitchenId: { type: graphQL.GraphQLString },
    },
  })

  const ProductWiseBranchSaleType = new graphQL.GraphQLObjectType({
    name: 'ProductWiseBranchSale',
    fields: {
      branchCode: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      amount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      quantity: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const ProductWiseBranchTotalType = new graphQL.GraphQLObjectType({
    name: 'ProductWiseBranchTotal',
    fields: {
      branchCode: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      amount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const ProductWiseReportStatType = new graphQL.GraphQLObjectType({
    name: 'ProductWiseReportStat',
    fields: {
      sNo: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      productId: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      productName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      price: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      unit: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      preparationTime: { type: graphQL.GraphQLFloat },
      averagePreparationTime: { type: graphQL.GraphQLFloat },
      averagePreparationSampleSize: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      totalQuantity: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      branchSales: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ProductWiseBranchSaleType)),
        ),
      },
    },
  })

  const ProductWiseReportTotalsType = new graphQL.GraphQLObjectType({
    name: 'ProductWiseReportTotals',
    fields: {
      totalQuantity: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      branchTotals: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ProductWiseBranchTotalType)),
        ),
      },
    },
  })

  const ProductWiseReportResultType = new graphQL.GraphQLObjectType({
    name: 'ProductWiseReportResult',
    fields: {
      startDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      endDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      branchHeaders: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(graphQL.GraphQLString)),
        ),
      },
      stats: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ProductWiseReportStatType)),
        ),
      },
      totals: { type: new graphQL.GraphQLNonNull(ProductWiseReportTotalsType) },
    },
  })

  const ProductPreparationBillDetailsReportFilterInputType = new graphQL.GraphQLInputObjectType({
    name: 'ProductPreparationBillDetailsReportFilterInput',
    fields: {
      startDate: { type: graphQL.GraphQLString },
      endDate: { type: graphQL.GraphQLString },
      branch: { type: graphQL.GraphQLString },
      category: { type: graphQL.GraphQLString },
      department: { type: graphQL.GraphQLString },
      productId: { type: graphQL.GraphQLString },
      chefId: { type: graphQL.GraphQLString },
      kitchenId: { type: graphQL.GraphQLString },
      status: { type: graphQL.GraphQLString },
      orderType: { type: graphQL.GraphQLString },
      stationType: { type: graphQL.GraphQLString },
      isLive: { type: graphQL.GraphQLBoolean },
    },
  })

  const ProductPreparationBillDetailsAvailableChefType = new graphQL.GraphQLObjectType({
    name: 'ProductPreparationBillDetailsAvailableChef',
    fields: {
      id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      name: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
    },
  })

  const ProductPreparationBillDetailsItemType = new graphQL.GraphQLObjectType({
    name: 'ProductPreparationBillDetailsItem',
    fields: {
      billingId: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      billNumber: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      billStatus: { type: graphQL.GraphQLString },
      kotNumber: { type: graphQL.GraphQLString },
      tableNumber: { type: graphQL.GraphQLString },
      section: { type: graphQL.GraphQLString },
      itemStatus: { type: graphQL.GraphQLString },
      itemId: { type: graphQL.GraphQLString },
      amount: { type: graphQL.GraphQLFloat },
      productId: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      productName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      orderedAt: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      preparedAt: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      preparationTime: { type: graphQL.GraphQLFloat },
      chefPreparationTime: { type: graphQL.GraphQLFloat },
      productStandardPreparationTime: { type: graphQL.GraphQLFloat },
      chefName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      confirmedByName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      deliveredByName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      confirmedAt: { type: graphQL.GraphQLString },
      deliveredAt: { type: graphQL.GraphQLString },
      waiterName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      quantity: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      status: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      chefStatus: { type: graphQL.GraphQLString },
      supervisorConfirmingTime: { type: graphQL.GraphQLFloat },
      supervisorStandardTime: { type: graphQL.GraphQLFloat },
      supervisorStatus: { type: graphQL.GraphQLString },
      waiterDeliverTime: { type: graphQL.GraphQLFloat },
      waiterStandardTime: { type: graphQL.GraphQLFloat },
      waiterStatus: { type: graphQL.GraphQLString },
    },
  })

  const ProductPreparationBillDetailsReportResultType = new graphQL.GraphQLObjectType({
    name: 'ProductPreparationBillDetailsReportResult',
    fields: {
      startDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      endDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      productId: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      availableChefs: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ProductPreparationBillDetailsAvailableChefType)),
        ),
      },
      details: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ProductPreparationBillDetailsItemType)),
        ),
      },
    },
  })

  const WaiterWiseFilterInputType = new graphQL.GraphQLInputObjectType({
    name: 'WaiterWiseReportFilterInput',
    fields: {
      startDate: { type: graphQL.GraphQLString },
      endDate: { type: graphQL.GraphQLString },
      branch: { type: graphQL.GraphQLString },
      waiter: { type: graphQL.GraphQLString },
      hour: { type: graphQL.GraphQLInt },
    },
  })

  const WaiterWiseReportStatType = new graphQL.GraphQLObjectType({
    name: 'WaiterWiseReportStat',
    fields: {
      waiterId: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      waiterName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      employeeId: { type: graphQL.GraphQLString },
      branchNames: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(graphQL.GraphQLString)),
        ),
      },
      branchIds: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(graphQL.GraphQLString)),
        ),
      },
      lastBillTime: { type: graphQL.GraphQLString },
      totalBills: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      qrAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      nonQrTableAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      billingAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cancelledAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cashAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      upiAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cardAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      customerCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
    },
  })

  const WaiterWiseReportTotalsType = new graphQL.GraphQLObjectType({
    name: 'WaiterWiseReportTotals',
    fields: {
      totalBills: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      qrAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      nonQrTableAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      billingAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cancelledAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cashAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      upiAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      cardAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const WaiterWiseReportActiveBranchType = new graphQL.GraphQLObjectType({
    name: 'WaiterWiseReportActiveBranch',
    fields: {
      id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      name: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
    },
  })

  const WaiterWiseReportTimelineType = new graphQL.GraphQLObjectType({
    name: 'WaiterWiseReportTimeline',
    fields: {
      minHour: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      maxHour: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
    },
  })

  const WaiterWiseReportBranchBenchmarkType = new graphQL.GraphQLObjectType({
    name: 'WaiterWiseReportBranchBenchmark',
    fields: {
      _id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalBills: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      totalWaiters: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
    },
  })

  const WaiterWiseReportResultType = new graphQL.GraphQLObjectType({
    name: 'WaiterWiseReportResult',
    fields: {
      startDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      endDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      stats: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(WaiterWiseReportStatType)),
        ),
      },
      totals: { type: new graphQL.GraphQLNonNull(WaiterWiseReportTotalsType) },
      activeBranches: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(WaiterWiseReportActiveBranchType)),
        ),
      },
      timeline: { type: new graphQL.GraphQLNonNull(WaiterWiseReportTimelineType) },
      branchBenchmarks: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(WaiterWiseReportBranchBenchmarkType)),
        ),
      },
    },
  })

  const ExpenseReportFilterInputType = new graphQL.GraphQLInputObjectType({
    name: 'ExpenseReportFilterInput',
    fields: {
      startDate: { type: graphQL.GraphQLString },
      endDate: { type: graphQL.GraphQLString },
      branch: { type: graphQL.GraphQLString },
      category: { type: graphQL.GraphQLString },
    },
  })

  const ExpenseReportItemType = new graphQL.GraphQLObjectType({
    name: 'ExpenseReportItem',
    fields: {
      expenseId: { type: graphQL.GraphQLString },
      detailId: { type: graphQL.GraphQLString },
      category: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      reason: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      amount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      time: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      imageUrl: { type: graphQL.GraphQLString },
      employeeId: { type: graphQL.GraphQLString },
      employeeName: { type: graphQL.GraphQLString },
      employeeRole: { type: graphQL.GraphQLString },
      notes: { type: graphQL.GraphQLString },
      verificationJson: { type: graphQL.GraphQLString },
    },
  })

  const ExpenseReportGroupType = new graphQL.GraphQLObjectType({
    name: 'ExpenseReportGroup',
    fields: {
      _id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      branchName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      total: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      count: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      items: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ExpenseReportItemType)),
        ),
      },
    },
  })

  const ExpenseReportCategoryStatType = new graphQL.GraphQLObjectType({
    name: 'ExpenseReportCategoryStat',
    fields: {
      category: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      total: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      count: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      percentage: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const ExpenseReportMetaType = new graphQL.GraphQLObjectType({
    name: 'ExpenseReportMeta',
    fields: {
      grandTotal: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      categories: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(graphQL.GraphQLString)),
        ),
      },
      categoryStats: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ExpenseReportCategoryStatType)),
        ),
      },
    },
  })

  const ExpenseReportResultType = new graphQL.GraphQLObjectType({
    name: 'ExpenseReportResult',
    fields: {
      startDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      endDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      groups: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ExpenseReportGroupType)),
        ),
      },
      meta: { type: new graphQL.GraphQLNonNull(ExpenseReportMetaType) },
    },
  })

  const ReturnOrderReportFilterInputType = new graphQL.GraphQLInputObjectType({
    name: 'ReturnOrderReportFilterInput',
    fields: {
      startDate: { type: graphQL.GraphQLString },
      endDate: { type: graphQL.GraphQLString },
      branch: { type: graphQL.GraphQLString },
      status: { type: graphQL.GraphQLString },
    },
  })

  const ReturnOrderReportItemType = new graphQL.GraphQLObjectType({
    name: 'ReturnOrderReportItem',
    fields: {
      id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      itemId: { type: graphQL.GraphQLString },
      itemIndex: { type: graphQL.GraphQLInt },
      returnNumber: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      status: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      product: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      quantity: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      unitPrice: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      subtotal: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      notes: { type: graphQL.GraphQLString },
      time: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      imageUrl: { type: graphQL.GraphQLString },
      verificationJson: { type: graphQL.GraphQLString },
    },
  })

  const ReturnOrderReportGroupType = new graphQL.GraphQLObjectType({
    name: 'ReturnOrderReportGroup',
    fields: {
      _id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      branchName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalQuantity: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      count: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      orderCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      items: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ReturnOrderReportItemType)),
        ),
      },
    },
  })

  const ReturnOrderReportStatusStatType = new graphQL.GraphQLObjectType({
    name: 'ReturnOrderReportStatusStat',
    fields: {
      status: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      total: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      count: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      percentage: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const ReturnOrderReportMetaType = new graphQL.GraphQLObjectType({
    name: 'ReturnOrderReportMeta',
    fields: {
      grandTotal: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      totalCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      totalQuantity: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      statuses: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(graphQL.GraphQLString)),
        ),
      },
      statusStats: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ReturnOrderReportStatusStatType)),
        ),
      },
    },
  })

  const ReturnOrderReportResultType = new graphQL.GraphQLObjectType({
    name: 'ReturnOrderReportResult',
    fields: {
      startDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      endDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      groups: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(ReturnOrderReportGroupType)),
        ),
      },
      meta: { type: new graphQL.GraphQLNonNull(ReturnOrderReportMetaType) },
    },
  })

  const StockOrderReportFilterInputType = new graphQL.GraphQLInputObjectType({
    name: 'StockOrderReportFilterInput',
    fields: {
      startDate: { type: graphQL.GraphQLString },
      endDate: { type: graphQL.GraphQLString },
      branch: { type: graphQL.GraphQLString },
      kitchen: { type: graphQL.GraphQLString },
      department: { type: graphQL.GraphQLString },
      category: { type: graphQL.GraphQLString },
      product: { type: graphQL.GraphQLString },
      chef: { type: graphQL.GraphQLString },
      status: { type: graphQL.GraphQLString },
      orderType: { type: graphQL.GraphQLString },
      invoice: { type: graphQL.GraphQLString },
    },
  })

  const StockOrderReportStatType = new graphQL.GraphQLObjectType({
    name: 'StockOrderReportStat',
    fields: {
      branchName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      stockOrders: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      liveOrders: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      totalOrders: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
    },
  })

  const StockOrderReportInvoiceType = new graphQL.GraphQLObjectType({
    name: 'StockOrderReportInvoice',
    fields: {
      invoice: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      isLive: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLBoolean) },
      createdAt: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      deliveryDate: { type: graphQL.GraphQLString },
      branchId: { type: graphQL.GraphQLString },
      branchName: { type: graphQL.GraphQLString },
      discountPercentage: { type: graphQL.GraphQLFloat },
    },
  })

  const StockOrderReportDetailType = new graphQL.GraphQLObjectType({
    name: 'StockOrderReportDetail',
    fields: {
      productName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      categoryName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      departmentName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      price: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      discountedPrice: { type: graphQL.GraphQLFloat },
      discountPercentage: { type: graphQL.GraphQLFloat },
      gstRate: { type: graphQL.GraphQLFloat },
      hsnCode: { type: graphQL.GraphQLString },
      unit: { type: graphQL.GraphQLString },
      invoiceNumber: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      ordQty: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      ordTime: { type: graphQL.GraphQLString },
      sntQty: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      sntTime: { type: graphQL.GraphQLString },
      conQty: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      conTime: { type: graphQL.GraphQLString },
      picQty: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      picTime: { type: graphQL.GraphQLString },
      recQty: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      recTime: { type: graphQL.GraphQLString },
      difQty: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
      ordUpdatedByName: { type: graphQL.GraphQLString },
      sntUpdatedByName: { type: graphQL.GraphQLString },
      conUpdatedByName: { type: graphQL.GraphQLString },
      picUpdatedByName: { type: graphQL.GraphQLString },
      recUpdatedByName: { type: graphQL.GraphQLString },
      branchId: { type: graphQL.GraphQLString },
      branchName: { type: graphQL.GraphQLString },
      branchDisplay: { type: graphQL.GraphQLString },
      orderId: { type: graphQL.GraphQLString },
      itemId: { type: graphQL.GraphQLString },
      itemIndex: { type: graphQL.GraphQLInt },
      verificationJson: { type: graphQL.GraphQLString },
    },
  })

  const StockOrderReportChefSummaryType = new graphQL.GraphQLObjectType({
    name: 'StockOrderReportChefSummary',
    fields: {
      chefName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      sendingAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
    },
  })

  const StockOrderReportTotalsType = new graphQL.GraphQLObjectType({
    name: 'StockOrderReportTotals',
    fields: {
      stockOrders: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      liveOrders: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
      totalOrders: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
    },
  })

  const StockOrderReportResultType = new graphQL.GraphQLObjectType({
    name: 'StockOrderReportResult',
    fields: {
      startDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      endDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
      stats: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(StockOrderReportStatType)),
        ),
      },
      totals: { type: new graphQL.GraphQLNonNull(StockOrderReportTotalsType) },
      details: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(StockOrderReportDetailType)),
        ),
      },
      invoiceNumbers: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(StockOrderReportInvoiceType)),
        ),
      },
      chefSummary: {
        type: new graphQL.GraphQLNonNull(
          new graphQL.GraphQLList(new graphQL.GraphQLNonNull(StockOrderReportChefSummaryType)),
        ),
      },
    },
  })

  return {
    branchBillingReport: {
      type: new graphQL.GraphQLNonNull(BranchBillingReportResultType),
      args: {
        filter: {
          type: BranchBillingFilterInputType,
        },
      },
      resolve: async (
        _source: unknown,
        args: BranchBillingQueryArgs,
        context: {
          req?: PayloadRequest
        },
        info: any,
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }

        const requestedFields = info?.fieldNodes?.[0]?.selectionSet?.selections?.map(
          (node: any) => node.name?.value
        ) || []

        const req = await getReportRequest(context.req, 'branch-billing')
        return getBranchBillingReportData(req, args.filter || {}, requestedFields)
      },
    },
    closingEntryReport: {
      type: new graphQL.GraphQLNonNull(ClosingEntryReportResultType),
      args: {
        filter: {
          type: ClosingEntryReportFilterInputType,
        },
      },
      resolve: async (
        _source: unknown,
        args: ClosingEntryQueryArgs,
        context: {
          req?: PayloadRequest
        },
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }

        const req = await getReportRequest(context.req, 'closing-entry')
        return getClosingEntryReportData(req, args.filter || {})
      },
    },
    inventoryReport: {
      type: new graphQL.GraphQLNonNull(InventoryReportResultType),
      args: {
        filter: {
          type: InventoryReportFilterInputType,
        },
      },
      resolve: async (
        _source: unknown,
        args: InventoryQueryArgs,
        context: {
          req?: PayloadRequest
        },
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }

        const req = await getReportRequest(context.req, 'inventory')
        return getInventoryReportData(req, args.filter || {})
      },
    },
    categoryWiseReport: {
      type: new graphQL.GraphQLNonNull(CategoryWiseReportResultType),
      args: {
        filter: {
          type: CategoryWiseFilterInputType,
        },
      },
      resolve: async (
        _source: unknown,
        args: CategoryWiseQueryArgs,
        context: {
          req?: PayloadRequest
        },
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }

        const req = await getReportRequest(context.req, 'category-wise')
        const report = await getCategoryWiseReportData(req, args.filter || {})

        return {
          ...report,
          stats: report.stats.map((stat) => ({
            ...stat,
            branchSales: Object.entries(stat.branchSales).map(([branchCode, value]) => ({
              branchCode,
              amount: value.amount,
              quantity: value.quantity,
            })),
          })),
          totals: {
            ...report.totals,
            branchTotals: Object.entries(report.totals.branchTotals).map(([branchCode, amount]) => ({
              branchCode,
              amount,
            })),
          },
        }
      },
    },
    productWiseReport: {
      type: new graphQL.GraphQLNonNull(ProductWiseReportResultType),
      args: {
        filter: {
          type: ProductWiseFilterInputType,
        },
      },
      resolve: async (
        _source: unknown,
        args: ProductWiseQueryArgs,
        context: {
          req?: PayloadRequest
        },
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }

        const req = await getReportRequest(context.req, 'product-wise')
        const report = await getProductWiseReportData(req, args.filter || {})

        return {
          ...report,
          stats: report.stats.map((stat) => ({
            ...stat,
            branchSales: Object.entries(stat.branchSales).map(([branchCode, value]) => ({
              branchCode,
              amount: value.amount,
              quantity: value.quantity,
            })),
          })),
          totals: {
            ...report.totals,
            branchTotals: Object.entries(report.totals.branchTotals).map(([branchCode, amount]) => ({
              branchCode,
              amount,
            })),
          },
        }
      },
    },
    productPreparationBillDetailsReport: {
      type: new graphQL.GraphQLNonNull(ProductPreparationBillDetailsReportResultType),
      args: {
        filter: {
          type: ProductPreparationBillDetailsReportFilterInputType,
        },
      },
      resolve: async (
        _source: unknown,
        args: ProductPreparationBillDetailsQueryArgs,
        context: {
          req?: PayloadRequest
        },
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }

        const req = await getReportRequest(context.req, 'product-time')
        return getProductPreparationBillDetailsData(req, args.filter || {})
      },
    },
    waiterWiseReport: {
      type: new graphQL.GraphQLNonNull(WaiterWiseReportResultType),
      args: {
        filter: {
          type: WaiterWiseFilterInputType,
        },
      },
      resolve: async (
        _source: unknown,
        args: WaiterWiseQueryArgs,
        context: {
          req?: PayloadRequest
        },
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }

        const req = await getReportRequest(context.req, 'waiter-wise')
        return getWaiterWiseBillingReportData(req, args.filter || {})
      },
    },
    expenseReport: {
      type: new graphQL.GraphQLNonNull(ExpenseReportResultType),
      args: {
        filter: {
          type: ExpenseReportFilterInputType,
        },
      },
      resolve: async (
        _source: unknown,
        args: ExpenseQueryArgs,
        context: {
          req?: PayloadRequest
        },
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }

        const req = await getReportRequest(context.req, 'expense')
        return getExpenseReportData(req, args.filter || {})
      },
    },
    returnOrderReport: {
      type: new graphQL.GraphQLNonNull(ReturnOrderReportResultType),
      args: {
        filter: {
          type: ReturnOrderReportFilterInputType,
        },
      },
      resolve: async (
        _source: unknown,
        args: ReturnOrderQueryArgs,
        context: {
          req?: PayloadRequest
        },
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }

        const req = await getReportRequest(context.req, 'return-order')
        return getReturnOrderReportData(req, args.filter || {})
      },
    },
    stockOrderReport: {
      type: new graphQL.GraphQLNonNull(StockOrderReportResultType),
      args: {
        filter: {
          type: StockOrderReportFilterInputType,
        },
      },
      resolve: async (
        _source: unknown,
        args: StockOrderQueryArgs,
        context: {
          req?: PayloadRequest
        },
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }

        const req = await getReportRequest(context.req, 'stock-order')
        return getStockOrderReportData(req, args.filter || {})
      },
    },
    timeWiseReport: {
      type: new graphQL.GraphQLNonNull(new graphQL.GraphQLObjectType({
        name: 'TimeWiseReportResult',
        fields: {
          startDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
          endDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
          totals: {
            type: new graphQL.GraphQLNonNull(new graphQL.GraphQLObjectType({
              name: 'TimeWiseReportTotals',
              fields: {
                totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                totalBills: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                completedCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                completedAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                settledCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                settledAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                cancelledCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                cancelledAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
              }
            }))
          },
          closingEntries: {
            type: new graphQL.GraphQLNonNull(new graphQL.GraphQLList(new graphQL.GraphQLNonNull(new graphQL.GraphQLObjectType({
              name: 'TimeWiseClosingEntry',
              fields: {
                id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                createdAt: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                totalSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                cash: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                upi: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                card: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                expenses: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                systemSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                manualSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                onlineSales: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
              }
            }))))
          },
          hourlyStats: {
            type: new graphQL.GraphQLNonNull(new graphQL.GraphQLList(new graphQL.GraphQLNonNull(new graphQL.GraphQLObjectType({
              name: 'TimeWiseHourlyStat',
              fields: {
                hour: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                totalBills: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                completedCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                completedAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                settledCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                settledAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                cancelledCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                cancelledAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
              }
            }))))
          },
          bills: {
            type: new graphQL.GraphQLNonNull(new graphQL.GraphQLList(new graphQL.GraphQLNonNull(new graphQL.GraphQLObjectType({
              name: 'TimeWiseBillDetail',
              fields: {
                id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                createdAt: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                totalAmount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                status: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                paymentMethod: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
              }
            }))))
          }
        }
      })),
      args: {
        filter: {
          type: new graphQL.GraphQLInputObjectType({
            name: 'TimeWiseReportFilterInput',
            fields: {
              startDate: { type: graphQL.GraphQLString },
              endDate: { type: graphQL.GraphQLString },
              branch: { type: graphQL.GraphQLString },
            }
          })
        }
      },
      resolve: async (
        _source: unknown,
        args: TimeWiseReportQueryArgs,
        context: {
          req?: PayloadRequest
        },
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }
        const req = await getReportRequest(context.req, 'time-wise')
        return getTimeWiseReportData(req, args.filter || {})
      }
    },
    attendanceReport: {
      type: new graphQL.GraphQLNonNull(
        new graphQL.GraphQLObjectType({
          name: 'AttendanceReportResult',
          fields: {
            startDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
            endDate: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
            items: {
              type: new graphQL.GraphQLNonNull(
                new graphQL.GraphQLList(
                  new graphQL.GraphQLNonNull(
                    new graphQL.GraphQLObjectType({
                      name: 'AttendanceReportItem',
                      fields: {
                        id: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        date: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        dateString: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        userId: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        userName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        userEmail: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        userRole: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        employeeObjectId: { type: graphQL.GraphQLString },
                        employeeId: { type: graphQL.GraphQLString },
                        employeeName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        employeeSalary: { type: graphQL.GraphQLFloat },
                        employeeSalaryType: { type: graphQL.GraphQLString },
                        employeeWorkingHours: { type: graphQL.GraphQLFloat },
                        employeeLoginTime: { type: graphQL.GraphQLString },
                        employeeLogoutTime: { type: graphQL.GraphQLString },
                        employeeTeam: { type: graphQL.GraphQLString },
                        employeePhone: { type: graphQL.GraphQLString },
                        employeePhotoUrl: { type: graphQL.GraphQLString },
                        branchId: { type: graphQL.GraphQLString },
                        branchName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        loginBranchId: { type: graphQL.GraphQLString },
                        loginBranchName: { type: graphQL.GraphQLString },
                        firstPunchIn: { type: graphQL.GraphQLString },
                        firstPunchInType: { type: graphQL.GraphQLString },
                        lastPunchOut: { type: graphQL.GraphQLString },
                        lastPunchOutType: { type: graphQL.GraphQLString },
                        totalWorkSeconds: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                        totalWorkFormatted: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        extraSeconds: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                        extraHoursFormatted: { type: graphQL.GraphQLString },
                        totalBreakSeconds: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                        totalBreakFormatted: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        sessionCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                        breakCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                        dayType: { type: graphQL.GraphQLString },
                        status: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        activities: {
                          type: new graphQL.GraphQLNonNull(
                            new graphQL.GraphQLList(
                              new graphQL.GraphQLNonNull(
                                new graphQL.GraphQLObjectType({
                                  name: 'AttendanceReportActivity',
                                  fields: {
                                    id: { type: graphQL.GraphQLString },
                                    type: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                                    punchIn: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                                    punchOut: { type: graphQL.GraphQLString },
                                    punchInType: { type: graphQL.GraphQLString },
                                    punchOutType: { type: graphQL.GraphQLString },
                                    status: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                                    durationSeconds: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                                    durationFormatted: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                                    ipAddress: { type: graphQL.GraphQLString },
                                    device: { type: graphQL.GraphQLString },
                                    capturedImageUrl: { type: graphQL.GraphQLString },
                                    latitude: { type: graphQL.GraphQLFloat },
                                    longitude: { type: graphQL.GraphQLFloat },
                                    branchId: { type: graphQL.GraphQLString },
                                    branchName: { type: graphQL.GraphQLString },
                                  },
                                }),
                              ),
                            ),
                          ),
                        },
                      },
                    }),
                  ),
                ),
              ),
            },
            totals: {
              type: new graphQL.GraphQLNonNull(
                new graphQL.GraphQLObjectType({
                  name: 'AttendanceReportTotals',
                  fields: {
                    totalRecords: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                    uniqueEmployees: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                    currentlyActive: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                    totalWorkSeconds: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                    totalWorkFormatted: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                    totalBreakSeconds: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                    totalBreakFormatted: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                    avgWorkSecondsPerDay: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                    avgWorkFormatted: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                  },
                }),
              ),
            },
            roleStats: {
              type: new graphQL.GraphQLNonNull(
                new graphQL.GraphQLList(
                  new graphQL.GraphQLNonNull(
                    new graphQL.GraphQLObjectType({
                      name: 'AttendanceReportRoleStat',
                      fields: {
                        role: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        count: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                        totalHours: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                      },
                    }),
                  ),
                ),
              ),
            },
            branchStats: {
              type: new graphQL.GraphQLNonNull(
                new graphQL.GraphQLList(
                  new graphQL.GraphQLNonNull(
                    new graphQL.GraphQLObjectType({
                      name: 'AttendanceReportBranchStat',
                      fields: {
                        branchId: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        branchName: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLString) },
                        presentCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                        activeCount: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLInt) },
                        totalHours: { type: new graphQL.GraphQLNonNull(graphQL.GraphQLFloat) },
                      },
                    }),
                  ),
                ),
              ),
            },
          },
        }),
      ),
      args: {
        filter: {
          type: new graphQL.GraphQLInputObjectType({
            name: 'AttendanceReportFilterInput',
            fields: {
              startDate: { type: graphQL.GraphQLString },
              endDate: { type: graphQL.GraphQLString },
              branch: { type: graphQL.GraphQLString },
              role: { type: graphQL.GraphQLString },
              employee: { type: graphQL.GraphQLString },
              status: { type: graphQL.GraphQLString },
            },
          }),
        },
      },
      resolve: async (
        _source: unknown,
        args: AttendanceReportQueryArgs,
        context: {
          req?: PayloadRequest
        },
      ) => {
        if (!context.req) {
          throw new Error('Request context is missing')
        }
        const req = await getReportRequest(context.req, 'attendance')
        return getAttendanceReportData(req, args.filter || {})
      },
    },
  }
}

