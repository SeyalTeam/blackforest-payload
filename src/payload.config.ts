import { initLogHook } from './utilities/logBuffer'
initLogHook()

import { s3Storage } from '@payloadcms/storage-s3'
import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
// Force rebuild
import { buildConfig, type CollectionConfig, type GlobalConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

// ✅ Import all your collections
import { Users } from './collections/Users'
import { Branches } from './collections/Branches'
import { Companies } from './collections/Companies'
import Departments from './collections/Departments'
import Categories from './collections/Categories'
import Products from './collections/Products'
import Recipes from './collections/Recipes'
import RecipeVideos from './collections/RecipeVideos'
import RawMaterialCategories from './collections/RawMaterialCategories'
import RawMaterials from './collections/RawMaterials'
import RawMaterialDealers from './collections/RawMaterialDealers'
import { Media } from './collections/Media'
import Dealers from './collections/Dealers'
import Employees from './collections/Employees'
import Tasks from './collections/Tasks'
import TaskColumns from './collections/TaskColumns'
import TaskCompletions from './collections/TaskCompletions'
import TaskPhotoAudits from './collections/TaskPhotoAudits'
import Billings from './collections/Billings'
import { MessageThreads } from './collections/MessageThreads'
import { Messages } from './collections/Messages'
import { MessageReceipts } from './collections/MessageReceipts'
import { MessageAttachments } from './collections/MessageAttachments'
import ReturnOrder from './collections/ReturnOrder'
import ClosingEntries from './collections/ClosingEntries'
import Expenses from './collections/Expenses'
import StockOrders from './collections/StockOrders'
import StockOrderInvoices from './collections/StockOrderInvoices'
import SeasonPlans from './collections/SeasonPlans'
import DealerBillings from './collections/DealerBillings'
import RawMaterialBillings from './collections/RawMaterialBillings'
import RawMaterialInstockEntries from './collections/RawMaterialInstockEntries'
import ProductionRequests from './collections/ProductionRequests'
import DealerOrders from './collections/DealerOrders'
import { IPSettings } from './globals/IPSettings'
import { AllReportGlobal } from './globals/AllReport'
import { DashboardGlobal } from './globals/Dashboard'
import { BranchBillingReportGlobal } from './globals/BranchBillingReport'
import { AccountsBillsReportGlobal } from './globals/AccountsBillsReport'
import { BillSummaryGlobal } from './globals/BillSummary'
import { GSTReportGlobal } from './globals/GSTReport'
import { CategoryWiseReportGlobal } from './globals/CategoryWiseReport'
import { ProductWiseReportGlobal } from './globals/ProductWiseReport'
import { ProductTimeReportGlobal } from './globals/ProductTimeReport'
import { ChefReportGlobal } from './globals/ChefReport'
import { getBranchBillingReportHandler } from './endpoints/getBranchBillingReport'
import { getTallyExportHandler } from './endpoints/getTallyExport'
import { getAccountsBillsReportHandler } from './endpoints/getAccountsBillsReport'
import { updateBillVerificationStatusHandler } from './endpoints/updateBillVerificationStatus'
import { updateBillTransactionIdHandler } from './endpoints/updateBillTransactionId'
import { getCategoryWiseReportHandler } from './endpoints/getCategoryWiseReport'
import { getCategoryWiseReportPDFHandler } from './endpoints/getCategoryWiseReportPDF'
import { PaymentSettings } from './globals/PaymentSettings'
import { ReportVerificationSettings } from './globals/ReportVerificationSettings'
import { createPaymentSessionHandler } from './endpoints/createPaymentSession'
import { getProductWiseReportHandler } from './endpoints/getProductWiseReport'
import { getProductPreparationBillDetailsHandler } from './endpoints/getProductPreparationBillDetails'
import { getClosingEntryReportHandler } from './endpoints/getClosingEntryReport'
import { getWaiterWiseBillingReportHandler } from './endpoints/getWaiterWiseBillingReport'
import { ClosingEntryReportGlobal } from './globals/ClosingEntryReport'
import { WaiterWiseBillingReportGlobal } from './globals/WaiterWiseBillingReport'
import { ReportCardGlobal } from './globals/ReportCard'
import { AttendanceReportGlobal } from './globals/AttendanceReport'
import { DriverRouteReportGlobal } from './globals/DriverRouteReport'
import { getAttendanceReportHandler } from './endpoints/getAttendanceReport'
import { InventoryReportGlobal } from './globals/InventoryReport'
import { getInventoryReportHandler } from './endpoints/getInventoryReport'
import { StockOrderReportGlobal } from './globals/StockOrderReport'
import { StockOrderInvoiceReportGlobal } from './globals/StockOrderInvoiceReport'
import { SeasonReportGlobal } from './globals/SeasonReport'
import { getSeasonReportHandler } from './endpoints/getSeasonReport'
import { getChefTargetsHandler } from './endpoints/getChefTargets'
import { getStockOrderReportHandler } from './endpoints/getStockOrderReport'
import {
  getStockOrderInvoiceHandler,
  getStockOrderInvoiceReportHandler,
  getStockOrderInvoiceSummaryHandler,
  verifyStockOrderInvoiceHandler,
  verifyStockOrderInvoiceStepHandler,
} from './endpoints/getStockOrderInvoice'
import { getProductTimeInvoiceHandler } from './endpoints/getProductTimeInvoice'
import { getAfterstockCustomerReportHandler } from './endpoints/getAfterstockCustomerReport'
import { AfterstockCustomerReportGlobal } from './globals/AfterstockCustomerReport'
import { getReviewReportHandler } from './endpoints/getReviewReport'
import { ReviewReportGlobal } from './globals/ReviewReport'
import { resetInventoryHandler } from './endpoints/resetInventory'
import Reviews from './collections/Reviews'
import Cakes from './collections/Cakes'
import Customers from './collections/Customers'
import BillingCustomers from './collections/BillingCustomers'
import InstockEntries from './collections/InstockEntries'
import { getInstockEntryReportHandler } from './endpoints/getInstockEntryReport'
import { updateInstockStatusHandler } from './endpoints/updateInstockStatus'
import { InstockEntryReportGlobal } from './globals/InstockEntryReport'
import { getDashboardStatsHandler } from './endpoints/getDashboardStats'
import { getExpenseReportHandler } from './endpoints/getExpenseReport'
import { updateExpenseEmployeeHandler } from './endpoints/updateExpenseEmployee'
import { ExpenseReportGlobal } from './globals/ExpenseReport'
import { getDealerReportHandler } from './endpoints/getDealerReport'
import { DealerReportGlobal } from './globals/DealerReport'
import { getOtherProductsInventoryReportHandler } from './endpoints/getOtherProductsInventoryReport'
import { resetOtherProductStockHandler } from './endpoints/resetOtherProductStock'
import { OtherProductsInventoryReportGlobal } from './globals/OtherProductsInventoryReport'
import { getRawMaterialInventoryReportHandler } from './endpoints/getRawMaterialInventoryReport'
import { ensureAiAssistantAccounts } from './utilities/aiAssistants'
import { RawMaterialInventoryReportGlobal } from './globals/RawMaterialInventoryReport'
import { getRawMaterialBillingReportHandler } from './endpoints/getRawMaterialBillingReport'
import { RawMaterialBillingReportGlobal } from './globals/RawMaterialBillingReport'
import { getReturnOrderReportHandler } from './endpoints/getReturnOrderReport'
import { ReturnOrderReportGlobal } from './globals/ReturnOrderReport'
import { ReportGraphGlobal } from './globals/ReportGraph'
import { MessagesChatGlobal } from './globals/MessagesChat'
import { BranchGeoSettings } from './globals/BranchGeoSettings'
import { FactorySettings } from './globals/FactorySettings'
import { NetworkStatus } from './globals/NetworkStatus'
import { getNetworkStatusHandler } from './endpoints/getNetworkStatus'
import { getChefProductsAndMenuHandler, reviewRecipeHandler } from './endpoints/recipeActions'
import { downloadHandler, uploadHandler, pingHandler } from './endpoints/speedtest'
import Tables from './collections/Tables'
import Kitchens from './collections/Kitchens'
import Attendance from './collections/Attendance'
import DriverRoutes from './collections/DriverRoutes'
import PunchIn from './collections/PunchIn'
import CctvReports from './collections/CctvReports'

import { WidgetSettingsGlobal } from './globals/Widgets'
import { WorkSettingsGlobal } from './globals/WorkSettings'
import { WorkTasksGlobal } from './globals/WorkTasks'
import { WorkGPSGlobal } from './globals/WorkGPS'
import { createWidgetOrderHandler } from './endpoints/createWidgetOrder'
import { getTableCustomerDetailsVisibilityHandler } from './endpoints/getTableCustomerDetailsVisibility'
import { getAppKeyGatekeeperSettingsHandler } from './endpoints/getAppKeyGatekeeperSettings'
import { getLiveTableStatusHandler } from './endpoints/getLiveTableStatus'
import { allocateTableWaiterHandler } from './endpoints/allocateTableWaiter'
import { toggleTableOfflineHandler } from './endpoints/toggleTableOffline'
import { getLiveLoggedInUsersHandler } from './endpoints/getLiveLoggedInUsers'
import { getReportBranchesHandler } from './endpoints/getReportBranches'
import { getWidgetProductOptionsHandler } from './endpoints/getWidgetProductOptions'
import { getBillingMenuHandler } from './endpoints/getBillingMenu'
import { aiAssistantHandler } from './endpoints/aiAssistant'
import { getBillingCustomerLookupHandler } from './endpoints/getBillingCustomerLookup'
import { getRuntimeApiDomainHandler } from './endpoints/getRuntimeApiDomain'
import { syncFrontendEnvHandler } from './endpoints/syncFrontendEnv'
import { CustomerOfferSettings } from './globals/CustomerOfferSettings'
import APKFiles from './collections/APKFiles'
import { AppDownloadSettings } from './globals/AppDownloadSettings'
import { getLatestAppDownloadHandler } from './endpoints/getLatestAppDownload'
import { generateTableQRHandler } from './endpoints/generateTableQR'
import { tableRedirectHandler } from './endpoints/tableRedirect'
import { callWaiterHandler } from './endpoints/callWaiter'
import { ackWaiterCallHandler } from './endpoints/ackWaiterCall'
import { createTableOrderBatchHandler } from './endpoints/createTableOrderBatch'
import { StockAlerts } from './collections/StockAlerts'
import { reportGraphQLQueries } from './graphql/reportQueries'
import IdempotencyKeys from './collections/IdempotencyKeys'
import { getIdempotencyMetricsHandler } from './endpoints/getIdempotencyMetrics'
import { setupIdempotencyRetention } from './utilities/idempotencyRetention'
import WaiterCalls from './collections/WaiterCalls'
import CallLogs from './collections/CallLogs'
import { DatabaseSyncSettings } from './globals/DatabaseSyncSettings'
import {
  ReportDatabaseSettings,
  syncReportDatabaseCollectionOptions,
} from './globals/ReportDatabaseSettings'
import { triggerDatabaseSyncHandler } from './endpoints/triggerDatabaseSync'
import { testReportSecondDbHandler } from './endpoints/testReportSecondDb'
import { createCollectionSecondDbHook, withReportSecondDb } from './utilities/reportSecondDb'
import { checkDatabaseSyncCountsHandler } from './endpoints/checkDatabaseSyncCounts'
import ReportCardRules from './collections/ReportCardRules'
import { readGraphQLQueries } from './graphql/readQueries'
import { TimeWiseReportGlobal } from './globals/TimeWiseReport'
import { getTimeWiseReportHandler } from './endpoints/getTimeWiseReport'
import { toggleFavoriteRuleHandler } from './endpoints/toggleFavoriteRule'
import { updateFavoriteRuleProductsHandler } from './endpoints/updateFavoriteRuleProducts'
import { toggleFavoriteCategoryRuleHandler } from './endpoints/toggleFavoriteCategoryRule'
import { toggleBranchClosingAccessHandler } from './endpoints/toggleBranchClosingAccess'
import { toggleBranchCashDrawerAccessHandler } from './endpoints/toggleBranchCashDrawerAccess'
import { updateFavoriteCategoryRuleCategoriesHandler } from './endpoints/updateFavoriteCategoryRuleCategories'
import { AppVersionSettings } from './globals/AppVersionSettings'
import { checkAppVersionHandler } from './endpoints/checkAppVersion'
import { MenuSettingsGlobal, syncMenuSettingsOptions } from './globals/MenuSettings'
import { cashfreeCreateOrderHandler } from './endpoints/cashfreeCreateOrder'
import { cashfreeVerifyOrderHandler } from './endpoints/cashfreeVerifyOrder'
import { callSignalHandler } from './endpoints/callSignal'
import BankStatements from './collections/BankStatements'
import { BankStatementUploadGlobal } from './globals/BankStatementUpload'
import { getPublicServerURL } from './utilities/serverUrl'
import ManagerClosingReplies from './collections/ManagerClosingReplies'
import { getMyDailyTasksHandler } from './endpoints/getMyDailyTasks'
import { toggleDailyTaskHandler } from './endpoints/toggleDailyTask'
import { submitTaskAuditHandler } from './endpoints/submitTaskAudit'
import {
  getLiveStaffForCheckingHandler,
  triggerCheckingAuditHandler,
  getPendingAuditForAppHandler,
} from './endpoints/checkingEndpoints'
import { CheckingReportGlobal } from './globals/CheckingReport'
import { startWorkHandler } from './endpoints/startWork'
import { completeWorkHandler } from './endpoints/completeWork'
import { KotTimeGlobal } from './globals/KotTime'
import { ChefSettingsGlobal } from './globals/ChefSettings'
import { getKotTimeHandler } from './endpoints/getKotTime'
import { getReportCardDataHandler } from './endpoints/getReportCardData'
import { pingDriverRouteHandler } from './endpoints/driverRoutes'


// Path helpers
const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const wrapCollection = (collection: CollectionConfig): CollectionConfig => {
  const existingBeforeList = Array.isArray(collection.admin?.components?.beforeList)
    ? collection.admin.components.beforeList
    : collection.admin?.components?.beforeList
      ? [collection.admin.components.beforeList]
      : []

  const existingBeforeOperation = Array.isArray(collection.hooks?.beforeOperation)
    ? collection.hooks.beforeOperation
    : []

  return {
    ...collection,
    hooks: {
      ...(collection.hooks || {}),
      beforeOperation: [
        createCollectionSecondDbHook(collection.slug),
        ...existingBeforeOperation,
      ],
    },
    admin: {
      ...(collection.admin || {}),
      components: {
        ...(collection.admin?.components || {}),
        beforeList: [
          {
            path: '/components/SecondDbCollectionBanner/index.tsx#default',
            clientProps: { collectionSlug: collection.slug },
          },
          ...existingBeforeList,
        ],
      },
      hidden: (args) => {
        const { user } = args
        if (!user) return true
        if (user.role === 'superadmin' || user.role === 'admin') return false

        const originalHidden = collection.admin?.hidden
        if (typeof originalHidden === 'function') {
          if (originalHidden(args)) return true
        } else if (originalHidden === true) {
          return true
        }

        const allowedCollections = (user as any).allowedCollections
        if (Array.isArray(allowedCollections)) {
          return !allowedCollections.includes(collection.slug)
        }

        return false
      },
    },
    access: {
      ...(collection.access || {}),
      read: (args) => {
        const { req } = args
        const user = req?.user
        if (!user) {
          const originalRead = collection.access?.read
          if (typeof originalRead === 'function') {
            return originalRead(args)
          }
          return process.env.NODE_ENV === 'development'
        }
        if (user.role === 'superadmin' || user.role === 'admin') return true

        const allowedCollections = (user as any).allowedCollections
        if (Array.isArray(allowedCollections)) {
          if (allowedCollections.includes(collection.slug)) {
            const originalRead = collection.access?.read
            if (typeof originalRead === 'function') {
              return originalRead(args)
            }
            return true
          }
          // Not in allowedCollections — still check if the original collection
          // itself permits reads (e.g. `read: () => true` on Companies).
          const originalRead = collection.access?.read
          if (typeof originalRead === 'function') {
            return originalRead(args)
          }
          return false
        }

        const originalRead = collection.access?.read
        if (typeof originalRead === 'function') {
          return originalRead(args)
        }
        return false
      },
      create: (args) => {
        const { req } = args
        const user = req?.user
        if (!user) return false
        if (user.role === 'superadmin' || user.role === 'admin') return true

        const allowedCollections = (user as any).allowedCollections
        if (Array.isArray(allowedCollections)) {
          if (allowedCollections.includes(collection.slug)) {
            return true
          }
          const originalCreate = collection.access?.create
          if (typeof originalCreate === 'function') {
            return originalCreate(args)
          }
          return false
        }

        const originalCreate = collection.access?.create
        if (typeof originalCreate === 'function') {
          return originalCreate(args)
        }
        return false
      },
      update: (args) => {
        const { req } = args
        const user = req?.user
        if (!user) return false
        if (user.role === 'superadmin' || user.role === 'admin') return true

        const allowedCollections = (user as any).allowedCollections
        if (Array.isArray(allowedCollections)) {
          if (allowedCollections.includes(collection.slug)) {
            return true
          }
          const originalUpdate = collection.access?.update
          if (typeof originalUpdate === 'function') {
            return originalUpdate(args)
          }
          return false
        }

        const originalUpdate = collection.access?.update
        if (typeof originalUpdate === 'function') {
          return originalUpdate(args)
        }
        return false
      },
      delete: (args) => {
        const { req } = args
        const user = req?.user
        if (!user) return false
        if (user.role === 'superadmin' || user.role === 'admin') return true

        const originalDelete = collection.access?.delete
        if (typeof originalDelete === 'function') {
          return originalDelete(args)
        }
        return false
      },
    },
  }
}

const wrapGlobal = (global: GlobalConfig): GlobalConfig => {
  return {
    ...global,
    admin: {
      ...(global.admin || {}),
      hidden: (args) => {
        const { user } = args
        if (!user) return true
        if (user.role === 'superadmin' || user.role === 'admin') {
          if (global.slug === 'menu-settings' && user.role !== 'superadmin') return true
          return false
        }

        if (global.slug === 'menu-settings') return true

        const originalHidden = global.admin?.hidden
        if (typeof originalHidden === 'function') {
          if (originalHidden(args)) return true
        } else if (originalHidden === true) {
          return true
        }

        const allowedGlobals = (user as any).allowedGlobals
        if (Array.isArray(allowedGlobals)) {
          return !allowedGlobals.includes(global.slug)
        }

        return false
      },
    },
    access: {
      ...(global.access || {}),
      read: (args) => {
        const { req } = args
        const user = req?.user
        if (!user) {
          const originalRead = global.access?.read
          if (typeof originalRead === 'function') {
            return originalRead(args)
          }
          return process.env.NODE_ENV === 'development'
        }
        if (user.role === 'superadmin' || user.role === 'admin') return true

        const allowedGlobals = (user as any).allowedGlobals
        if (Array.isArray(allowedGlobals)) {
          if (allowedGlobals.includes(global.slug)) {
            const originalRead = global.access?.read
            if (typeof originalRead === 'function') {
              return originalRead(args)
            }
            return true
          }
          return false
        }

        const originalRead = global.access?.read
        if (typeof originalRead === 'function') {
          return originalRead(args)
        }
        return false
      },
      update: (args) => {
        const { req } = args
        const user = req?.user
        if (!user) return false
        if (user.role === 'superadmin' || user.role === 'admin') return true

        const allowedGlobals = (user as any).allowedGlobals
        if (Array.isArray(allowedGlobals)) {
          return allowedGlobals.includes(global.slug)
        }

        const originalUpdate = global.access?.update
        if (typeof originalUpdate === 'function') {
          return originalUpdate(args)
        }
        return false
      },
    },
  }
}

const withoutCollectionSidebarLinks = <T extends CollectionConfig>(collection: T): T => ({
  ...collection,
  admin: {
    ...(collection.admin || {}),
    group: undefined,
  },
})

const isLocalHostname = (hostname: string): boolean => {
  if (hostname === 'localhost' || hostname === '127.0.0.1') return true
  if (hostname.startsWith('192.168.')) return true
  if (hostname.startsWith('10.')) return true
  if (hostname.startsWith('172.')) {
    const parts = hostname.split('.')
    if (parts.length >= 2) {
      const secondPart = parseInt(parts[1], 10)
      if (!isNaN(secondPart) && secondPart >= 16 && secondPart <= 31) {
        return true
      }
    }
  }
  return false
}

const normalizeAbsoluteURL = (value?: string | null): string => {
  const input = value?.trim() || ''
  if (!input) return ''

  try {
    const url = new URL(input)
    if (url.protocol === 'http:' && !isLocalHostname(url.hostname)) {
      url.protocol = 'https:'
    }
    return url.toString().replace(/\/+$/, '')
  } catch (_error) {
    try {
      const url = new URL(`https://${input}`)
      return url.toString().replace(/\/+$/, '')
    } catch (_nestedError) {
      return ''
    }
  }
}

const publicServerURL = getPublicServerURL()

type SupportedDBMode = 'postgres' | 'mongo'

const resolveDBMode = (): SupportedDBMode => {
  const rawMode = process.env.PAYLOAD_DB_MODE?.trim().toLowerCase()
  if (rawMode === 'mongo') return 'mongo'
  if (rawMode === 'postgres') return 'postgres'

  // If not explicitly set, auto-detect using database connection string patterns
  const databaseURI = process.env.DATABASE_URI?.trim() || process.env.DATABASE_URL?.trim() || ''
  if (/^postgres(ql)?:\/\//i.test(databaseURI)) return 'postgres'

  const postgresKeys = [
    'POSTGRES_URI',
    'POSTGRES_URL',
    'POSTGRES_PRISMA_URL',
    'POSTGRES_URL_NON_POOLING',
    'DATABASE_URL',
    'DIRECT_URL',
  ]
  const hasPostgres = postgresKeys.some((key) => {
    const val = process.env[key]?.trim()
    return val && /^postgres(ql)?:\/\//i.test(val)
  })
  if (hasPostgres) return 'postgres'

  return 'mongo'
}

const dbMode = resolveDBMode()
const databaseURI = process.env.DATABASE_URI?.trim() || process.env.DATABASE_URL?.trim() || ''

const looksLikeMongoURI = (value: string): boolean => /^mongodb(\+srv)?:\/\//i.test(value)
const looksLikePostgresURI = (value: string): boolean => /^postgres(ql)?:\/\//i.test(value)

const postgresEnvKeys = [
  'POSTGRES_URI',
  'POSTGRES_URL',
  'POSTGRES_PRISMA_URL',
  'POSTGRES_URL_NON_POOLING',
  'DATABASE_URL',
  'DIRECT_URL',
] as const

const rawPostgresConnectionString =
  process.env.POSTGRES_URI?.trim() ||
  process.env.POSTGRES_URL?.trim() ||
  process.env.POSTGRES_PRISMA_URL?.trim() ||
  process.env.POSTGRES_URL_NON_POOLING?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  process.env.DIRECT_URL?.trim() ||
  ''

const postgresConnectionString =
  rawPostgresConnectionString ||
  (looksLikePostgresURI(databaseURI) ? databaseURI : '')

const rawMongoConnectionString =
  process.env.MONGODB_URI?.trim() || process.env.MONGO_URI?.trim() || ''

const mongoConnectionString =
  rawMongoConnectionString || (looksLikeMongoURI(databaseURI) ? databaseURI : '')

if (dbMode === 'postgres') {
  if (!postgresConnectionString) {
    const presentPostgresEnv = postgresEnvKeys.filter((key) => Boolean(process.env[key]?.trim()))
    const presentSummary = presentPostgresEnv.length
      ? `Present vars: ${presentPostgresEnv.join(', ')}`
      : 'No Postgres-like env vars detected.'

    throw new Error(
      `[DB config] Missing Postgres connection string. Set one of ${postgresEnvKeys.join(', ')} (or DATABASE_URI with a postgres:// URL) when PAYLOAD_DB_MODE=postgres. ${presentSummary}`,
    )
  }

  if (looksLikeMongoURI(postgresConnectionString)) {
    throw new Error(
      '[DB config] PAYLOAD_DB_MODE=postgres but connection string looks like MongoDB. Set POSTGRES_URI (or DATABASE_URI) to a postgres:// URL.',
    )
  }
}

if (dbMode === 'mongo') {
  if (!mongoConnectionString) {
    throw new Error(
      '[DB config] Missing MongoDB connection string. Set MONGODB_URI/MONGO_URI (or DATABASE_URI with a mongodb:// URL) when PAYLOAD_DB_MODE=mongo.',
    )
  }

  if (looksLikePostgresURI(mongoConnectionString)) {
    throw new Error(
      '[DB config] PAYLOAD_DB_MODE=mongo but connection string looks like PostgreSQL. Set MONGODB_URI to a mongodb:// or mongodb+srv:// URL.',
    )
  }
}

const dbAdapter =
  dbMode === 'mongo'
    ? mongooseAdapter({
        url: mongoConnectionString,
        connectOptions: {
          autoIndex: true,
          maxPoolSize: process.env.MONGODB_MAX_POOL_SIZE ? parseInt(process.env.MONGODB_MAX_POOL_SIZE) : 100,
          minPoolSize: process.env.MONGODB_MIN_POOL_SIZE ? parseInt(process.env.MONGODB_MIN_POOL_SIZE) : 10,
          maxIdleTimeMS: 20000,
          waitQueueTimeoutMS: 15000,
          serverSelectionTimeoutMS: 5000,
          socketTimeoutMS: 45000,
          retryWrites: true,
          retryReads: true,
        },
      })
    : postgresAdapter({
        pool: {
          connectionString: postgresConnectionString,
        },
        push: false,
      })

const rawR2Env = {
  S3_BUCKET: process.env.S3_BUCKET?.trim(),
  S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID?.trim(),
  S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY?.trim(),
  S3_ENDPOINT: process.env.S3_ENDPOINT?.trim(),
  S3_REGION: process.env.S3_REGION?.trim(),
}

const r2Env = {
  ...rawR2Env,
  S3_ENDPOINT: normalizeAbsoluteURL(rawR2Env.S3_ENDPOINT),
  S3_REGION: process.env.S3_REGION?.trim() || 'auto',
}

const missingR2Env = Object.entries(rawR2Env)
  .filter(([key, value]) => key !== 'S3_REGION' && !value)
  .map(([key]) => key)

if (missingR2Env.length > 0) {
  throw new Error(
    `[R2 config] Missing required environment variable(s): ${missingR2Env.join(', ')}`,
  )
}

if (rawR2Env.S3_ENDPOINT && !r2Env.S3_ENDPOINT) {
  throw new Error('[R2 config] Invalid S3_ENDPOINT. Use a full URL or hostname.')
}

  // All Globals
  const allGlobals: GlobalConfig[] = [
    DatabaseSyncSettings,
    ReportDatabaseSettings,
    PaymentSettings,
    ReportVerificationSettings,
    IPSettings,
    AllReportGlobal,
    DashboardGlobal,
    TimeWiseReportGlobal,
    BranchBillingReportGlobal,
    AccountsBillsReportGlobal,
    BankStatementUploadGlobal,
    BillSummaryGlobal,
    GSTReportGlobal,
    CategoryWiseReportGlobal,
    ProductWiseReportGlobal,
    ProductTimeReportGlobal,
    ChefReportGlobal,
    ClosingEntryReportGlobal,
    WaiterWiseBillingReportGlobal,
    ReportCardGlobal,
    AttendanceReportGlobal,
    DriverRouteReportGlobal,
    CheckingReportGlobal,
    InventoryReportGlobal,
    StockOrderReportGlobal,
    StockOrderInvoiceReportGlobal,
    SeasonReportGlobal,
    AfterstockCustomerReportGlobal,
    ReviewReportGlobal,
    InstockEntryReportGlobal,
    ExpenseReportGlobal,
    ReturnOrderReportGlobal,
    ReportGraphGlobal,
    DealerReportGlobal,
    RawMaterialBillingReportGlobal,
    OtherProductsInventoryReportGlobal,
    RawMaterialInventoryReportGlobal,
    BranchGeoSettings,
    FactorySettings,
    NetworkStatus,
    WidgetSettingsGlobal,
    CustomerOfferSettings,
    AppDownloadSettings,
    AppVersionSettings,
    WorkSettingsGlobal,
    WorkTasksGlobal,
    WorkGPSGlobal,
    MenuSettingsGlobal,
    MessagesChatGlobal,
    KotTimeGlobal,
    ChefSettingsGlobal,
  ]

  // All Collections
  const allCollections: CollectionConfig[] = [
    ManagerClosingReplies,
    Users,
    Companies,
    Branches,
    Departments,
    Categories,
    Products,
    Recipes,
    RecipeVideos,
    RawMaterialCategories,
    RawMaterials,
    RawMaterialDealers,
    Media,
    Dealers,
    Employees,
    Tasks,
    TaskColumns,
    TaskCompletions,
    TaskPhotoAudits,
    MessageThreads,
    MessageAttachments,
    Messages,
    MessageReceipts,
    Billings,
    ReturnOrder,
    ClosingEntries,
    Expenses,
    Cakes,
    StockOrders,
    StockOrderInvoices,
    SeasonPlans,
    DealerBillings,
    RawMaterialBillings,
    RawMaterialInstockEntries,
    ProductionRequests,
    DealerOrders,
    Reviews,
    Customers,
    BillingCustomers,
    InstockEntries,
    Tables,
    Kitchens,
    Attendance,
    DriverRoutes,
    PunchIn,
    APKFiles,
    BankStatements,
    StockAlerts,
    IdempotencyKeys,
    WaiterCalls,
    CallLogs,
    CctvReports,
    ReportCardRules,
  ]

  // Auto-sync all collection and global menus into MenuSettings so future additions automatically appear
  syncMenuSettingsOptions(allCollections as any, allGlobals as any)
  syncReportDatabaseCollectionOptions(allCollections as any)

  export default buildConfig({
    admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    timezones: {
      defaultTimezone: 'Asia/Calcutta',
      supportedTimezones: ({ defaultTimezones }) => [
        ...defaultTimezones,
        { label: 'India Standard Time', value: 'Asia/Calcutta' },
      ],
    },
    components: {
      views: {
        dashboard: {
          Component: '/components/AdminCollectionsDashboard/index.tsx#default',
          exact: true,
          path: '/',
        },
      },
      beforeNavLinks: [
        '/components/AdminCollapsedNavBehavior/index.tsx#default',
        '/components/AdminCollectionsNavLink/index.tsx#default',
      ],
    },
  },

  // ✅ Clean CORS + CSRF
  cors: [
    'http://localhost:3000',
    'http://localhost:3001', // standalone frontend (dev)
    'http://127.0.0.1',
    process.env.FRONTEND_URL || '',
    'https://app.theblackforestcakes.com',
    'https://blackforest-api.vseyal.com',
    'https://admin.theblackforestcakes.com',
    'https://superadmin.theblackforestcakes.com',
    'https://theblackforestcakes.com',
  ].filter(Boolean) as string[],

  csrf: [
    'http://localhost:3000',
    'http://localhost:3001', // standalone frontend (dev)
    'http://127.0.0.1',
    process.env.FRONTEND_URL || '',
    'https://app.theblackforestcakes.com',
    'https://blackforest-api.vseyal.com',
    'https://admin.theblackforestcakes.com',
    'https://superadmin.theblackforestcakes.com',
    'https://theblackforestcakes.com',
  ].filter(Boolean) as string[],

  graphQL: {
    queries: (graphQL) => ({
      ...reportGraphQLQueries(graphQL),
      ...readGraphQLQueries(graphQL),
    }),
  },

  bodyParser: {
    limits: {
      fileSize: 250 * 1024 * 1024, // 250MB max upload size
    },
  },

  endpoints: [
    {
      path: '/reports/branch-billing',
      method: 'get',
      handler: withReportSecondDb('branch-billing', getBranchBillingReportHandler),
    },
    {
      path: '/create-payment-session',
      method: 'post',
      handler: createPaymentSessionHandler,
    },
    {
      path: '/reports/tally-export',
      method: 'get',
      handler: withReportSecondDb('tally-export', getTallyExportHandler),
    },
    {
      path: '/reports/time-wise',
      method: 'get',
      handler: withReportSecondDb('time-wise', getTimeWiseReportHandler),
    },
    {
      path: '/reports/category-wise',
      method: 'get',
      handler: withReportSecondDb('category-wise', getCategoryWiseReportHandler),
    },
    {
      path: '/reports/category-wise/export-pdf',
      method: 'get',
      handler: withReportSecondDb('category-wise', getCategoryWiseReportPDFHandler),
    },
    {
      path: '/reports/product-wise',
      method: 'get',
      handler: withReportSecondDb('product-wise', getProductWiseReportHandler),
    },
    {
      path: '/reports/product-preparation-bill-details',
      method: 'get',
      handler: withReportSecondDb('product-time', getProductPreparationBillDetailsHandler),
    },
    {
      path: '/reports/closing-entry',
      method: 'get',
      handler: withReportSecondDb('closing-entry', getClosingEntryReportHandler),
    },
    {
      path: '/reports/waiter-wise',
      method: 'get',
      handler: withReportSecondDb('waiter-wise', getWaiterWiseBillingReportHandler),
    },
    {
      path: '/reports/attendance',
      method: 'get',
      handler: withReportSecondDb('attendance', getAttendanceReportHandler),
    },
    {
      path: '/reports/inventory',
      method: 'get',
      handler: withReportSecondDb('inventory', getInventoryReportHandler),
    },
    {
      path: '/reports/stock-order',
      method: 'get',
      handler: withReportSecondDb('stock-order', getStockOrderReportHandler),
    },
    {
      path: '/reports/season',
      method: 'get',
      handler: getSeasonReportHandler,
    },
    {
      path: '/reports/season',
      method: 'post',
      handler: getSeasonReportHandler,
    },
    {
      path: '/reports/chef-targets',
      method: 'get',
      handler: getChefTargetsHandler,
    },
    {
      path: '/reports/stock-order/invoice',
      method: 'get',
      handler: withReportSecondDb('stock-order', getStockOrderInvoiceHandler),
    },
    {
      path: '/reports/stock-order/invoice',
      method: 'post',
      handler: withReportSecondDb('stock-order', getStockOrderInvoiceHandler),
    },
    {
      path: '/reports/stock-order/invoice/verify',
      method: 'get',
      handler: withReportSecondDb('stock-order', verifyStockOrderInvoiceHandler),
    },
    {
      path: '/reports/stock-order/invoice/summary',
      method: 'get',
      handler: withReportSecondDb('stock-order', getStockOrderInvoiceSummaryHandler),
    },
    {
      path: '/reports/stock-order/invoice/report',
      method: 'get',
      handler: withReportSecondDb('stock-order', getStockOrderInvoiceReportHandler),
    },
    {
      path: '/reports/stock-order/invoice/verify-step',
      method: 'post',
      handler: withReportSecondDb('stock-order', verifyStockOrderInvoiceStepHandler),
    },
    {
      path: '/reports/product-time/invoice',
      method: 'get',
      handler: withReportSecondDb('product-time', getProductTimeInvoiceHandler),
    },
    {
      path: '/reports/afterstock-customer',
      method: 'get',
      handler: withReportSecondDb('afterstock-customer', getAfterstockCustomerReportHandler),
    },
    {
      path: '/reports/instock-entry',
      method: 'get',
      handler: withReportSecondDb('instock-entry', getInstockEntryReportHandler),
    },
    {
      path: '/reports/accounts-bills',
      method: 'get',
      handler: withReportSecondDb('accounts-bills', getAccountsBillsReportHandler),
    },
    {
      path: '/reports/accounts-bills/update-verification',
      method: 'post',
      handler: withReportSecondDb('accounts-bills', updateBillVerificationStatusHandler, {
        requireEdit: true,
      }),
    },
    {
      path: '/reports/accounts-bills/update-transaction-id',
      method: 'post',
      handler: withReportSecondDb('accounts-bills', updateBillTransactionIdHandler, {
        requireEdit: true,
      }),
    },
    {
      path: '/reports/other-products-inventory',
      method: 'get',
      handler: withReportSecondDb('other-products-inventory', getOtherProductsInventoryReportHandler),
    },
    {
      path: '/reports/other-products-inventory/reset',
      method: 'post',
      handler: withReportSecondDb('other-products-inventory', resetOtherProductStockHandler, {
        requireEdit: true,
      }),
    },
    {
      path: '/reports/raw-material-inventory',
      method: 'get',
      handler: withReportSecondDb('raw-material-inventory', getRawMaterialInventoryReportHandler),
    },
    {
      path: '/instock-params/update-status', // Choosing a path
      method: 'post',
      handler: updateInstockStatusHandler,
    },
    {
      path: '/reports/review',
      method: 'get',
      handler: withReportSecondDb('review', getReviewReportHandler),
    },
    {
      path: '/inventory/reset',
      method: 'post',
      handler: withReportSecondDb('inventory', resetInventoryHandler, { requireEdit: true }),
    },
    {
      path: '/dashboard-stats',
      method: 'get',
      handler: withReportSecondDb('dashboard', getDashboardStatsHandler),
    },
    {
      path: '/reports/expense',
      method: 'get',
      handler: withReportSecondDb('expense', getExpenseReportHandler),
    },
    {
      path: '/reports/expense/update-employee',
      method: 'post',
      handler: withReportSecondDb('expense', updateExpenseEmployeeHandler, { requireEdit: true }),
    },
    {
      path: '/reports/dealer',
      method: 'get',
      handler: withReportSecondDb('dealer', getDealerReportHandler),
    },
    {
      path: '/reports/raw-material-billing',
      method: 'get',
      handler: withReportSecondDb('raw-material-billing', getRawMaterialBillingReportHandler),
    },
    {
      path: '/reports/return-order',
      method: 'get',
      handler: withReportSecondDb('return-order', getReturnOrderReportHandler),
    },
    {
      path: '/reports/branches',
      method: 'get',
      handler: withReportSecondDb(
        [
          'branch-billing',
          'all-report',
          'gst-report',
          'chef-report',
          'bill-summary',
          'bank-statement-upload',
        ],
        getReportBranchesHandler,
      ),
    },
    {
      path: '/network-status',
      method: 'get',
      handler: getNetworkStatusHandler,
    },
    {
      path: '/speedtest/download',
      method: 'get',
      handler: downloadHandler,
    },
    {
      path: '/speedtest/upload',
      method: 'post',
      handler: uploadHandler,
    },
    {
      path: '/speedtest/ping',
      method: 'get',
      handler: pingHandler,
    },
    {
      path: '/widgets/create-order',
      method: 'post',
      handler: createWidgetOrderHandler,
    },
    {
      path: '/widgets/table-customer-details-visibility',
      method: 'get',
      handler: getTableCustomerDetailsVisibilityHandler,
    },
    {
      path: '/widgets/app-key-settings',
      method: 'get',
      handler: getAppKeyGatekeeperSettingsHandler,
    },
    {
      path: '/widgets/live-table-status',
      method: 'get',
      handler: getLiveTableStatusHandler,
    },
    {
      path: '/widgets/allocate-table-waiter',
      method: 'post',
      handler: allocateTableWaiterHandler,
    },
    {
      path: '/widgets/toggle-table-offline',
      method: 'post',
      handler: toggleTableOfflineHandler,
    },
    {
      path: '/widgets/live-logins',
      method: 'get',
      handler: getLiveLoggedInUsersHandler,
    },
    {
      path: '/widgets/product-options',
      method: 'get',
      handler: getWidgetProductOptionsHandler,
    },
    {
      path: '/widgets/billing-menu',
      method: 'get',
      handler: getBillingMenuHandler,
    },
    {
      path: '/widgets/ai-assistant',
      method: 'post',
      handler: aiAssistantHandler,
    },
    {
      path: '/runtime/api-domain',
      method: 'get',
      handler: getRuntimeApiDomainHandler,
    },
    {
      path: '/sync-frontend-env',
      method: 'post',
      handler: syncFrontendEnvHandler,
    },
    {
      path: '/sync-frontend-env',
      method: 'get',
      handler: syncFrontendEnvHandler,
    },
    {
      path: '/widgets/table-qr-preview',
      method: 'post',
      handler: generateTableQRHandler,
    },
    {
      path: '/table-redirect',
      method: 'get',
      handler: tableRedirectHandler,
    },
    {
      path: '/call-waiter',
      method: 'post',
      handler: callWaiterHandler,
    },
    {
      path: '/call-waiter/ack',
      method: 'post',
      handler: ackWaiterCallHandler,
    },
    {
      path: '/billing/customer-lookup-internal',
      method: 'get',
      handler: getBillingCustomerLookupHandler,
    },
    {
      path: '/billing/table-orders/batch',
      method: 'post',
      handler: createTableOrderBatchHandler,
    },
    {
      path: '/app-download/latest.apk',
      method: 'get',
      handler: getLatestAppDownloadHandler,
    },
    {
      path: '/app-download/:appKey.apk',
      method: 'get',
      handler: getLatestAppDownloadHandler,
    },
    {
      path: '/ops/idempotency-metrics',
      method: 'get',
      handler: getIdempotencyMetricsHandler,
    },
    {
      path: '/widgets/toggle-favorite-rule',
      method: 'post',
      handler: toggleFavoriteRuleHandler,
    },
    {
      path: '/widgets/update-favorite-rule-products',
      method: 'post',
      handler: updateFavoriteRuleProductsHandler,
    },
    {
      path: '/widgets/toggle-favorite-category-rule',
      method: 'post',
      handler: toggleFavoriteCategoryRuleHandler,
    },
    {
      path: '/widgets/update-favorite-category-rule-categories',
      method: 'post',
      handler: updateFavoriteCategoryRuleCategoriesHandler,
    },
    {
      path: '/check-app-version',
      method: 'get',
      handler: checkAppVersionHandler,
    },
    {
      path: '/cashfree/create-order',
      method: 'post',
      handler: cashfreeCreateOrderHandler,
    },
    {
      path: '/cashfree/verify-order',
      method: 'post',
      handler: cashfreeVerifyOrderHandler,
    },
    {
      path: '/call-signal',
      method: 'post',
      handler: withReportSecondDb('messages-chat', callSignalHandler, { requireEdit: true }),
    },
    {
      path: '/branches/toggle-closing-access',
      method: 'post',
      handler: toggleBranchClosingAccessHandler,
    },
    {
      path: '/branches/toggle-cashdrawer-access',
      method: 'post',
      handler: toggleBranchCashDrawerAccessHandler,
    },
    {
      path: '/branches/toggle-cashdrawer-access',
      method: 'get',
      handler: toggleBranchCashDrawerAccessHandler,
    },
    {
      path: '/daily-tasks/my-tasks',
      method: 'get',
      handler: getMyDailyTasksHandler,
    },
    {
      path: '/daily-tasks/toggle',
      method: 'post',
      handler: toggleDailyTaskHandler,
    },
    {
      path: '/daily-tasks/submit-audit',
      method: 'post',
      handler: submitTaskAuditHandler,
    },
    {
      path: '/tasks/submit-audit',
      method: 'post',
      handler: submitTaskAuditHandler,
    },
    {
      path: '/checking/live-staff',
      method: 'get',
      handler: withReportSecondDb('checking', getLiveStaffForCheckingHandler),
    },
    {
      path: '/checking/trigger',
      method: 'post',
      handler: withReportSecondDb('checking', triggerCheckingAuditHandler, { requireEdit: true }),
    },
    {
      path: '/checking/pending-audit',
      method: 'get',
      handler: withReportSecondDb('checking', getPendingAuditForAppHandler),
    },
    {
      path: '/attendance/start-work',
      method: 'post',
      handler: startWorkHandler,
    },
    {
      path: '/attendance/complete-work',
      method: 'post',
      handler: completeWorkHandler,
    },
    {
      path: '/start-work',
      method: 'post',
      handler: startWorkHandler,
    },
    {
      path: '/complete-work',
      method: 'post',
      handler: completeWorkHandler,
    },
    {
      path: '/daily-tasks/start-work',
      method: 'post',
      handler: startWorkHandler,
    },
    {
      path: '/daily-tasks/complete-work',
      method: 'post',
      handler: completeWorkHandler,
    },
    {
      path: '/my-daily-tasks',
      method: 'get',
      handler: getMyDailyTasksHandler,
    },
    {
      path: '/toggle-daily-task',
      method: 'post',
      handler: toggleDailyTaskHandler,
    },
    {
      path: '/kot-time',
      method: 'get',
      handler: getKotTimeHandler,
    },
    {
      path: '/reports/report-card-data',
      method: 'get',
      handler: withReportSecondDb('report-card', getReportCardDataHandler),
    },
    {
      path: '/trigger-database-sync',
      method: 'post',
      handler: triggerDatabaseSyncHandler,
    },
    {
      path: '/check-database-sync-counts',
      method: 'post',
      handler: checkDatabaseSyncCountsHandler,
    },
    {
      path: '/test-report-second-db',
      method: 'post',
      handler: testReportSecondDbHandler,
    },
    {
      path: '/chef/my-products-menu',
      method: 'get',
      handler: getChefProductsAndMenuHandler,
    },
    {
      path: '/recipes/:id/review',
      method: 'post',
      handler: reviewRecipeHandler,
    },
    {
      path: '/driver-routes/ping',
      method: 'post',
      handler: pingDriverRouteHandler,
    },
  ],

  globals: allGlobals.map(wrapGlobal),

  // Collections
  collections: allCollections.map(wrapCollection),


  editor: lexicalEditor(),

  secret: process.env.PAYLOAD_SECRET || '',

  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },

  db: dbAdapter,
  sharp,
  serverURL: publicServerURL,
  plugins: [
    s3Storage({
      collections: {
        media: {
          prefix: 'blackforest/uploads',
        },
        'message-attachments': {
          prefix: 'blackforest/uploads/messages',
        },
        'apk-files': {
          prefix: 'blackforest/uploads/apk',
        },
        'recipe-videos': {
          prefix: 'blackforest/uploads/recipe-videos',
        },
        'bank-statements': {
          prefix: 'blackforest/uploads/bank-statements',
        },
      } as any,
      bucket: r2Env.S3_BUCKET || '',
      config: {
        credentials: {
          accessKeyId: r2Env.S3_ACCESS_KEY_ID || '',
          secretAccessKey: r2Env.S3_SECRET_ACCESS_KEY || '',
        },
        region: r2Env.S3_REGION,
        endpoint: r2Env.S3_ENDPOINT || '',
        forcePathStyle: true,
      },
    }),
  ],
  onInit: async (payload) => {
    await setupIdempotencyRetention(payload)
    await ensureAiAssistantAccounts(payload)
    console.log(`[Payload] Initialization successful (db mode: ${dbMode})`)
  },
})
