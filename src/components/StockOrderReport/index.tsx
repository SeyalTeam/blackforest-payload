'use client'

import React, { useState, useEffect } from 'react'
import {
  ChevronDown as _ChevronDown,
  ChevronRight as _ChevronRight,
  FileText,
  X as _X,
  Search as _Search,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  SkipForward,
  Mail,
} from 'lucide-react'
import StockOrderGraph from './StockOrderGraph'
import { StockOrderInvoiceModal } from './StockOrderInvoiceModal'
import './index.scss'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import Select from 'react-select'

const formatTime = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
}

const formatQty = (val: number) => {
  const n = Number(val)
  if (Math.abs(n) % 1 === 0) return n.toFixed(0)
  return n.toFixed(2)
}

const formatUpdaterName = (name?: string) => {
  if (!name) return 'N/A'
  const trimmed = name.trim()
  return trimmed || 'N/A'
}

const getSummaryAmountFontSize = (formattedAmount: string) => {
  const len = formattedAmount.length
  if (len <= 8) return 'clamp(2.3rem, 2.8vw, 3rem)'
  if (len <= 10) return 'clamp(2rem, 2.5vw, 2.6rem)'
  if (len <= 12) return 'clamp(1.7rem, 2.2vw, 2.2rem)'
  if (len <= 14) return 'clamp(1.45rem, 2vw, 1.9rem)'
  return 'clamp(1.2rem, 1.7vw, 1.6rem)'
}

const getSummaryRefFontSize = (formattedAmount: string) => {
  const len = formattedAmount.length
  if (len <= 10) return '0.9rem'
  if (len <= 12) return '0.85rem'
  if (len <= 14) return '0.8rem'
  return '0.76rem'
}

const getStatusColor = (currentQty: number, targetQty: number, currentTime?: string) => {
  if (currentQty > targetQty) return '#FA8603'
  if (currentQty < targetQty && currentTime) return '#ef4444'
  if (currentTime) return '#a856f6'
  return undefined
}
const getDifColor = (val: number) => {
  if (val < 0) return '#FA8603'
  if (val > 0) return '#ef4444'
  return '#a856f6'
}

const getStatusCellStyle = (_currentQty: number, _targetQty: number, _currentTime?: string) => {
  return { backgroundColor: 'transparent', color: 'inherit' }
}

const getStatusQtyStyle = (currentQty: number, targetQty: number, currentTime?: string) => {
  const color = getStatusColor(currentQty, targetQty, currentTime)
  return {
    fontWeight: '700',
    fontSize: '1.2rem',
    color: color || 'inherit',
  }
}

const getStatusTimeStyle = (_currentQty: number, _targetQty: number, _currentTime?: string) => {
  return {
    color: 'var(--theme-elevation-450)',
    fontSize: '0.8rem',
  }
}

type ReportStats = {
  branchName: string
  stockOrders: number
  liveOrders: number
  totalOrders: number
}

type VerificationStepStatus = 'pending' | 'verified' | 'rejected' | 'skipped'
type OverallVerificationStatus = 'pending' | 'partially_verified' | 'verified' | 'rejected'

interface VerificationStepData {
  status?: VerificationStepStatus
  notes?: string
  verifiedByName?: string
  verifiedByRole?: string
  verifiedAt?: string
}

interface BillVerificationData {
  overallStatus?: OverallVerificationStatus
  accountant?: VerificationStepData
  watcher?: VerificationStepData
  manager?: VerificationStepData
}

const parseItemVerification = (jsonStr?: string | null): BillVerificationData | undefined => {
  if (!jsonStr) return undefined
  try {
    const parsed = JSON.parse(jsonStr)
    return parsed && typeof parsed === 'object' ? (parsed as BillVerificationData) : undefined
  } catch {
    return undefined
  }
}

type DetailItem = {
  productName: string
  price: number
  discountedPrice?: number
  discountPercentage?: number
  gstRate?: number
  hsnCode?: string
  unit?: string
  ordQty: number
  ordTime?: string
  sntQty: number
  sntTime?: string
  conQty: number
  conTime?: string
  picQty: number
  picTime?: string
  recQty: number
  recTime?: string
  difQty: number
  ordUpdatedByName?: string
  sntUpdatedByName?: string
  conUpdatedByName?: string
  picUpdatedByName?: string
  recUpdatedByName?: string
  branchId?: string
  branchName: string
  branchDisplay?: string
  categoryName?: string
  departmentName?: string
  invoiceNumber?: string
  orderId?: string
  itemId?: string
  itemIndex?: number
  verificationJson?: string | null
  verification?: BillVerificationData
}

type ReportData = {
  startDate: string
  endDate: string
  stats: ReportStats[]
  totals: {
    stockOrders: number
    liveOrders: number
    totalOrders: number
  }
  details: DetailItem[]
  invoiceNumbers?: Array<{
    invoice: string
    isLive: boolean
    createdAt?: string
    deliveryDate?: string
    branchId?: string
    branchName?: string
    discountPercentage?: number
  }>
  chefSummary?: Array<{
    chefName: string
    sendingAmount: number
  }>
}

type BranchStatusKey = 'ordered' | 'sending' | 'confirmed' | 'picked' | 'received'
type StageColumnKey = 'ord' | 'snt' | 'con' | 'pic' | 'rec' | 'dif'
type StageQtyKey = keyof Pick<DetailItem, 'ordQty' | 'sntQty' | 'conQty' | 'picQty' | 'recQty' | 'difQty'>
type StageTimeKey = keyof Pick<DetailItem, 'ordTime' | 'sntTime' | 'conTime' | 'picTime' | 'recTime'>
type StageUpdaterKey = keyof Pick<
  DetailItem,
  'ordUpdatedByName' | 'sntUpdatedByName' | 'conUpdatedByName' | 'picUpdatedByName' | 'recUpdatedByName'
>

type StageColumnConfig = {
  key: StageColumnKey
  label: string
  qtyKey: StageQtyKey
  timeKey?: StageTimeKey
  updaterKey?: StageUpdaterKey
  targetQtyKey?: StageQtyKey
  isDifference?: boolean
}

type DepartmentStageSummaryRow = {
  departmentName: string
  ordAmount: number
  sntAmount: number
  conAmount: number
  picAmount: number
  recAmount: number
  difAmount: number
}

const DETAIL_STAGE_COLUMNS: StageColumnConfig[] = [
  {
    key: 'ord',
    label: 'ORD',
    qtyKey: 'ordQty',
    timeKey: 'ordTime',
    updaterKey: 'ordUpdatedByName',
  },
  {
    key: 'snt',
    label: 'SNT',
    qtyKey: 'sntQty',
    timeKey: 'sntTime',
    updaterKey: 'sntUpdatedByName',
    targetQtyKey: 'ordQty',
  },
  {
    key: 'con',
    label: 'CON',
    qtyKey: 'conQty',
    timeKey: 'conTime',
    updaterKey: 'conUpdatedByName',
    targetQtyKey: 'sntQty',
  },
  {
    key: 'pic',
    label: 'PIC',
    qtyKey: 'picQty',
    timeKey: 'picTime',
    updaterKey: 'picUpdatedByName',
    targetQtyKey: 'conQty',
  },
  {
    key: 'rec',
    label: 'REC',
    qtyKey: 'recQty',
    timeKey: 'recTime',
    updaterKey: 'recUpdatedByName',
    targetQtyKey: 'picQty',
  },
  {
    key: 'dif',
    label: 'DIF',
    qtyKey: 'difQty',
    isDifference: true,
  },
]

const STATUS_VISIBLE_STAGE_COLUMN_KEYS: Record<BranchStatusKey, StageColumnKey[]> = {
  ordered: ['ord', 'snt', 'con', 'pic', 'rec', 'dif'],
  sending: ['ord', 'snt', 'con', 'pic', 'rec', 'dif'],
  confirmed: ['ord', 'snt', 'con', 'pic', 'rec', 'dif'],
  picked: ['ord', 'snt', 'con', 'pic', 'rec', 'dif'],
  received: ['ord', 'snt', 'con', 'pic', 'rec', 'dif'],
}

const BRANCH_STATUS_QTY_KEY: Record<
  BranchStatusKey,
  keyof Pick<DetailItem, 'ordQty' | 'sntQty' | 'conQty' | 'picQty' | 'recQty'>
> = {
  ordered: 'ordQty',
  sending: 'sntQty',
  confirmed: 'conQty',
  picked: 'picQty',
  received: 'recQty',
}

const BRANCH_STATUS_UPDATER_KEY: Record<
  BranchStatusKey,
  keyof Pick<
    DetailItem,
    'ordUpdatedByName' | 'sntUpdatedByName' | 'conUpdatedByName' | 'picUpdatedByName' | 'recUpdatedByName'
  >
> = {
  ordered: 'ordUpdatedByName',
  sending: 'sntUpdatedByName',
  confirmed: 'conUpdatedByName',
  picked: 'picUpdatedByName',
  received: 'recUpdatedByName',
}

const BRANCH_STATUS_UPDATER_LABEL: Record<BranchStatusKey, string> = {
  ordered: 'ORDERED BY',
  sending: 'SENT BY',
  confirmed: 'CONFIRMED BY',
  picked: 'PICKED BY',
  received: 'RECEIVED BY',
}

const SUMMARY_WIRE_STATUS_INDEX: Record<BranchStatusKey, number> = {
  ordered: 0,
  sending: 1,
  confirmed: 2,
  picked: 3,
  received: 4,
}

const STATUS_MINDMAP_THEME: Record<BranchStatusKey, { stroke: string; glow: string }> = {
  ordered: { stroke: '#818cf8', glow: 'rgba(129, 140, 248, 0.52)' },
  sending: { stroke: '#34d399', glow: 'rgba(52, 211, 153, 0.5)' },
  confirmed: { stroke: '#facc15', glow: 'rgba(250, 204, 21, 0.5)' },
  picked: { stroke: '#38bdf8', glow: 'rgba(56, 189, 248, 0.5)' },
  received: { stroke: '#fb7185', glow: 'rgba(251, 113, 133, 0.5)' },
}

const DEPARTMENT_SUMMARY_ROW_TEXT_COLORS = [
  '#fbbf24',
  '#60a5fa',
  '#34d399',
  '#c084fc',
  '#fb923c',
  '#e2e8f0',
]

const EMPLOYEE_UPDATER_TEXT_COLORS = [
  '#facc15',
  '#60a5fa',
  '#34d399',
  '#c084fc',
  '#fb7185',
  '#fdba74',
]

const resolveBranchStatus = (status: string): BranchStatusKey => {
  switch (status) {
    case 'sending':
    case 'confirmed':
    case 'picked':
    case 'received':
      return status
    default:
      return 'ordered'
  }
}

const getDepartmentSummaryAmountByColumn = (
  row: DepartmentStageSummaryRow,
  columnKey: StageColumnKey,
): number => {
  switch (columnKey) {
    case 'ord':
      return row.ordAmount
    case 'snt':
      return row.sntAmount
    case 'con':
      return row.conAmount
    case 'pic':
      return row.picAmount
    case 'rec':
      return row.recAmount
    case 'dif':
      return row.difAmount
    default:
      return 0
  }
}

const STOCK_ORDER_REPORT_QUERY = `
  query StockOrderReport($filter: StockOrderReportFilterInput) {
    stockOrderReport(filter: $filter) {
      startDate
      endDate
      stats {
        branchName
        stockOrders
        liveOrders
        totalOrders
      }
      totals {
        stockOrders
        liveOrders
        totalOrders
      }
      details {
        productName
        categoryName
        departmentName
        price
        discountedPrice
        discountPercentage
        gstRate
        hsnCode
        unit
        invoiceNumber
        ordQty
        ordTime
        sntQty
        sntTime
        conQty
        conTime
        picQty
        picTime
        recQty
        recTime
        difQty
        ordUpdatedByName
        sntUpdatedByName
        conUpdatedByName
        picUpdatedByName
        recUpdatedByName
        branchId
        branchName
        branchDisplay
        orderId
        itemId
        itemIndex
        verificationJson
      }
      invoiceNumbers {
        invoice
        isLive
        createdAt
        deliveryDate
        branchId
        branchName
        discountPercentage
      }
      chefSummary {
        chefName
        sendingAmount
      }
    }
  }
`

const StockOrderReport: React.FC = () => {
  // ... (existing state)
  const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([new Date(), new Date()])
  const [startDate, endDate] = dateRange
  const [dateRangePreset, setDateRangePreset] = useState<string>('today')
  const [data, setData] = useState<ReportData | null>(null)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Filters State
  const [selectedBranch, setSelectedBranch] = useState('')
  const [selectedDept, setSelectedDept] = useState('')
  const [selectedCat, setSelectedCat] = useState('')
  const [selectedProd, setSelectedProd] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('')

  const [selectedOrderType, setSelectedOrderType] = useState<'' | 'stock' | 'live'>('')
  const [selectedDetailProduct, setSelectedDetailProduct] = useState<DetailItem | null>(null)
  const [selectedInvoice, setSelectedInvoice] = useState('')
  const [selectedUpdater, setSelectedUpdater] = useState('')
  const [selectedBranchCard, setSelectedBranchCard] = useState('')

  // 3-Step Verification state
  const [userRole, setUserRole] = useState('')
  const [verificationSettings, setVerificationSettings] = useState<{
    flowType: 'sequential' | 'any'
    requireAccountant: boolean
    requireWatcher: boolean
    requireManager: boolean
  }>({
    flowType: 'sequential',
    requireAccountant: true,
    requireWatcher: true,
    requireManager: true,
  })
  const [showVerificationModal, setShowVerificationModal] = useState(false)
  const [verificationModalItem, setVerificationModalItem] = useState<DetailItem | null>(null)
  const [activeStepTab, setActiveStepTab] = useState<'accountant' | 'watcher' | 'manager'>('manager')
  const [stepNotes, setStepNotes] = useState<{ accountant: string; watcher: string; manager: string }>({
    accountant: '',
    watcher: '',
    manager: '',
  })
  const [stepSkipReason, setStepSkipReason] = useState<{ accountant: string; watcher: string; manager: string }>({
    accountant: '',
    watcher: '',
    manager: '',
  })
  const [isSubmittingVerification, setIsSubmittingVerification] = useState(false)

  const isAdmin = userRole === 'superadmin' || userRole === 'admin'
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false)
  const [invoiceModalTarget, setInvoiceModalTarget] = useState<{
    invoice: string
    branchId: string
  }>({ invoice: '', branchId: '' })
  const branchRowRef = React.useRef<HTMLDivElement | null>(null)
  const branchCardRefs = React.useRef<Array<HTMLDivElement | null>>([])
  const [branchWireTargets, setBranchWireTargets] = useState<number[]>([])
  const [branchWireViewportWidth, setBranchWireViewportWidth] = useState(0)

  // React Select Constants
  const statusOptions = [
    { value: 'ordered', label: 'Ordered' },
    { value: 'sending', label: 'Sending' },
    { value: 'confirmed', label: 'Confirmed' },
    { value: 'picked', label: 'Picked' },
    { value: 'received', label: 'Received' },
  ]

  const customStyles = {
    control: (base: any, state: { isFocused: boolean }) => ({
      ...base,
      backgroundColor: 'var(--theme-input-bg, var(--theme-elevation-50))',
      borderColor: state.isFocused ? 'var(--theme-info-500)' : 'var(--theme-elevation-200)',
      borderRadius: '6px',
      height: '38px',
      minHeight: '38px',
      minWidth: '90px',
      padding: '0 2px',
      boxShadow: 'none',
      color: 'var(--theme-text-primary, var(--theme-text))',
      '&:hover': {
        borderColor: 'var(--theme-elevation-350)',
      },
    }),
    singleValue: (base: any) => ({
      ...base,
      color: 'var(--theme-text-primary, var(--theme-text))',
      fontWeight: '500',
    }),
    option: (base: any, state: { isSelected: boolean; isFocused: boolean }) => ({
      ...base,
      backgroundColor: state.isSelected
        ? 'var(--theme-info-500)'
        : state.isFocused
          ? 'var(--theme-elevation-100)'
          : 'var(--theme-input-bg, var(--theme-elevation-50))',
      color: state.isSelected
        ? 'var(--theme-text-invert, #fff)'
        : 'var(--theme-text-primary, var(--theme-text))',
      cursor: 'pointer',
    }),
    menu: (base: any) => ({
      ...base,
      backgroundColor: 'var(--theme-input-bg, var(--theme-elevation-50))',
      border: '1px solid var(--theme-elevation-150)',
      zIndex: 9999,
    }),
    input: (base: any) => ({
      ...base,
      color: 'var(--theme-text-primary, var(--theme-text))',
    }),
    indicatorSeparator: () => ({ display: 'none' }),
    dropdownIndicator: (base: any) => ({
      ...base,
      color: 'var(--theme-text-secondary, var(--theme-elevation-600))',
      padding: '4px',
    }),
    placeholder: (base: any) => ({
      ...base,
      color: 'var(--theme-text-secondary, var(--theme-elevation-600))',
    }),
  }

  const dateRangeOptions = [
    { value: 'today', label: 'Today' },
    { value: 'yesterday', label: 'Yesterday' },
    { value: 'last_7_days', label: 'Last 7 Days' },
    { value: 'this_month', label: 'This Month' },
    { value: 'last_30_days', label: 'Last 30 Days' },
    { value: 'last_month', label: 'Last Month' },
  ]

  const handleDatePresetChange = (value: string) => {
    setDateRangePreset(value)
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

    let start: Date | null = null
    let end: Date | null = today

    switch (value) {
      case 'today':
        start = today
        end = today
        break
      case 'yesterday':
        const yest = new Date(today)
        yest.setDate(yest.getDate() - 1)
        start = yest
        end = yest
        break
      case 'last_7_days':
        const last7 = new Date(today)
        last7.setDate(last7.getDate() - 6)
        start = last7
        break
      case 'this_month':
        const thisMonthStart = new Date(today.getFullYear(), today.getMonth(), 1)
        start = thisMonthStart
        end = today
        break
      case 'last_30_days':
        const last30 = new Date(today)
        last30.setDate(last30.getDate() - 29)
        start = last30
        break
      case 'last_month':
        const prevMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1)
        const prevMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0)
        start = prevMonthStart
        end = prevMonthEnd
        break
    }

    if (start && end) {
      setDateRange([start, end])
    }
  }

  // Options Lists
  const [branches, setBranches] = useState<any[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [products, setProducts] = useState<any[]>([])

  useEffect(() => {
    // Fetch Filter Options
    const fetchOptions = async () => {
      try {
        const [resBranches, resDepts, resCats, resProds] = await Promise.all([
          fetch('/api/reports/branches').then((res) => res.json()),
          fetch('/api/departments?limit=1000&sort=name').then((res) => res.json()),
          fetch('/api/categories?limit=1000&sort=name').then((res) => res.json()),
          fetch('/api/products?limit=1000&sort=name').then((res) => res.json()),
        ])
        setBranches(resBranches.docs || [])
        setDepartments(resDepts.docs || [])
        setCategories(resCats.docs || [])
        setProducts(resProds.docs || [])
      } catch (err) {
        console.error('Error fetching filter options', err)
      }
    }
    const fetchUserAndRules = async () => {
      try {
        const [meRes, setRes] = await Promise.all([
          fetch('/api/users/me'),
          fetch('/api/reports/verification-settings'),
        ])
        if (meRes.ok) {
          const meData = await meRes.json()
          if (meData?.user?.role) setUserRole(meData.user.role)
        }
        if (setRes.ok) {
          const setData = await setRes.json()
          if (setData?.settings?.stockOrder) {
            setVerificationSettings(setData.settings.stockOrder)
          }
        }
      } catch (err) {
        console.error('Failed to fetch verification settings', err)
      }
    }
    fetchOptions()
    fetchUserAndRules()
  }, [])

  const openVerificationModal = (item: DetailItem) => {
    const parsedVer = item.verification || parseItemVerification(item.verificationJson)
    const normalizedItem: DetailItem = { ...item, verification: parsedVer }
    setVerificationModalItem(normalizedItem)
    setStepNotes({
      accountant: parsedVer?.accountant?.notes || '',
      watcher: parsedVer?.watcher?.notes || '',
      manager: parsedVer?.manager?.notes || '',
    })
    setStepSkipReason({ accountant: '', watcher: '', manager: '' })

    if (userRole === 'account') {
      setActiveStepTab('accountant')
    } else if (userRole === 'watcher') {
      setActiveStepTab('watcher')
    } else if (userRole === 'manager') {
      setActiveStepTab('manager')
    } else {
      if (parsedVer?.manager?.status !== 'verified' && parsedVer?.manager?.status !== 'skipped') {
        setActiveStepTab('manager')
      } else if (
        parsedVer?.accountant?.status !== 'verified' &&
        parsedVer?.accountant?.status !== 'skipped'
      ) {
        setActiveStepTab('accountant')
      } else {
        setActiveStepTab('watcher')
      }
    }
    setShowVerificationModal(true)
  }

  const handleVerificationSubmit = async (
    targetOrderId: string,
    step: 'accountant' | 'watcher' | 'manager',
    status: 'verified' | 'rejected' | 'skipped',
    itemId?: string,
    itemIndex?: number,
  ) => {
    setIsSubmittingVerification(true)
    try {
      const res = await fetch('/api/stock-orders/update-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stockOrderId: targetOrderId,
          itemId,
          itemIndex,
          step,
          status,
          notes: stepNotes[step],
          skipReason: stepSkipReason[step],
        }),
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.message || `Failed to update verification (HTTP ${res.status})`)
      }
      const json = await res.json()
      const nextVerJson = JSON.stringify(json.verification)

      setData((prev) => {
        if (!prev) return prev
        const updatedDetails = prev.details.map((d) => {
          const isMatch =
            itemId && d.itemId
              ? d.orderId === targetOrderId && d.itemId === itemId
              : typeof itemIndex === 'number' && typeof d.itemIndex === 'number'
                ? d.orderId === targetOrderId && d.itemIndex === itemIndex
                : d.orderId === targetOrderId
          if (!isMatch) return d
          return {
            ...d,
            verification: json.verification,
            verificationJson: nextVerJson,
          }
        })
        return { ...prev, details: updatedDetails }
      })

      setVerificationModalItem((prev) =>
        prev
          ? {
              ...prev,
              verification: json.verification,
              verificationJson: nextVerJson,
            }
          : null,
      )
    } catch (err: any) {
      alert(err.message || 'Error updating verification status')
    } finally {
      setIsSubmittingVerification(false)
    }
  }

  const toLocalDateStr = (d: Date) => {
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  const formatTime = (isoString?: string) => {
    if (!isoString) return ''
    const date = new Date(isoString)
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  const fetchReport = React.useCallback(async (start: Date, end: Date, filters: any) => {
    setLoading(true)
    setError('')
    try {
      const startStr = toLocalDateStr(start)
      const endStr = toLocalDateStr(end)

      const res = await fetch('/api/graphql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: STOCK_ORDER_REPORT_QUERY,
          variables: {
            filter: {
              startDate: startStr,
              endDate: endStr,
              branch: filters.branch || 'all',
              department: filters.department || 'all',
              category: filters.category || 'all',
              product: filters.product || 'all',
              // Keep full-stage data so status comparisons (e.g. SENDING vs ORDERED)
              // are always accurate in branch/department cards.
              status: 'all',
              orderType: filters.orderType || 'all',
            },
          },
        }),
      })

      if (!res.ok) throw new Error('Failed to fetch report')
      const json = await res.json()
      if (json.errors) throw new Error(json.errors[0]?.message || 'Failed to fetch report')

      setData(json.data.stockOrderReport)
    } catch (err) {
      console.error(err)
      setError('Error loading report data')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (startDate && endDate) {
      fetchReport(startDate, endDate, {
        branch: selectedBranch,
        department: selectedDept,
        category: selectedCat,
        product: selectedProd,
        status: selectedStatus,
        orderType: selectedOrderType,
        invoice: undefined, // Client-side filtering only
      })
    }
  }, [
    dateRange,
    startDate,
    endDate,
    fetchReport,
    selectedBranch,
    selectedDept,
    selectedCat,
    selectedProd,
    selectedStatus,
    selectedOrderType,
  ])

  const CustomInput = React.forwardRef<HTMLButtonElement, { value?: string; onClick?: () => void }>(
    ({ value, onClick }, ref) => {
      const [start, end] = value ? value.split(' - ') : ['', '']
      return (
        <button className="custom-date-input" onClick={onClick} ref={ref}>
          <span className="date-text">{start}</span>
          <span className="separator" style={{ padding: '0 5px' }}>
            →
          </span>
          <span className="date-text">{end || start}</span>
          <span className="icon">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="16" y1="2" x2="16" y2="6"></line>
              <line x1="8" y1="2" x2="8" y2="6"></line>
              <line x1="3" y1="10" x2="21" y2="10"></line>
            </svg>
          </span>
        </button>
      )
    },
  )
  CustomInput.displayName = 'CustomInput'

  const handleExportExcel = () => {
    if (!data) return
    const csvRows = []

    // Chef Summary Export (requested format)
    csvRows.push(['CHEF REPORT'])
    csvRows.push(['Chef Name', 'Sending Amount'])
    const chefSummaryRows = data.chefSummary || []
    chefSummaryRows.forEach((item) => {
      csvRows.push([`"${item.chefName}"`, item.sendingAmount].join(','))
    })
    const chefSummaryTotal = chefSummaryRows.reduce((sum, item) => sum + item.sendingAmount, 0)
    csvRows.push(['TOTAL', chefSummaryTotal].join(','))
    csvRows.push([])

    // Header Row: Metric, Branch Name 1, Branch Name 2, ..., Total
    const branchNames = data.stats.map((s) => `"${s.branchName.substring(0, 3).toUpperCase()}"`)
    const headers = ['Metric', ...branchNames, 'TOTAL']
    csvRows.push(headers.join(','))

    // Stock Orders Row
    const stockValues = data.stats.map((s) => s.stockOrders)
    csvRows.push(['Stock Orders', ...stockValues, data.totals.stockOrders].join(','))

    // Live Orders Row
    const liveValues = data.stats.map((s) => s.liveOrders)
    csvRows.push(['Live Orders', ...liveValues, data.totals.liveOrders].join(','))

    // Total Orders Row
    const totalValues = data.stats.map((s) => s.totalOrders)
    csvRows.push(['Total Orders', ...totalValues, data.totals.totalOrders].join(','))

    // Details Table Export
    csvRows.push([])
    csvRows.push(['PRODUCT ORDER DETAILS'])
    csvRows.push([
      'Product Name',
      'Branch',
      'Price',
      'ORD',
      'SNT',
      'Time',
      'CON',
      'Time',
      'PIC',
      'Time',
      'REC',
      'Time',
      'DIF',
    ])

    data.details.forEach((item) => {
      csvRows.push(
        [
          `"${item.productName}"`,
          `"${item.branchName}"`,
          item.price,
          item.ordQty,
          item.sntQty,
          formatTime(item.sntTime),
          item.conQty,
          formatTime(item.conTime),
          item.picQty,
          formatTime(item.picTime),
          item.recQty,
          formatTime(item.recTime),
          item.difQty,
        ].join(','),
      )
    })

    const csvContent = 'data:text/csv;charset=utf-8,' + csvRows.join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute(
      'download',
      `stock_order_report_transposed_${startDate ? toLocalDateStr(startDate) : ''}_to_${endDate ? toLocalDateStr(endDate) : ''}.csv`,
    )
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Helper to filter categories based on selected department (simple logic)
  const filteredCategories = selectedDept
    ? categories.filter((c) => {
        if (!c.department) return false
        const deptId = typeof c.department === 'object' ? c.department.id : c.department
        return deptId === selectedDept
      })
    : categories

  // Helper to filter products based on selected category
  const filteredProducts = selectedCat
    ? products.filter((p) => {
        if (!p.category) return false
        const catId = typeof p.category === 'object' ? p.category.id : p.category
        return catId === selectedCat
      })
    : products

  // Group Details by Department -> Category
  // Group Details by Department -> Category
  const groupedDetails = React.useMemo(() => {
    if (!data?.details) return {}
    const branchScopedDetails = selectedBranchCard
      ? data.details.filter((item) => (item.branchName || 'Unknown Branch') === selectedBranchCard)
      : data.details

    let processedItems: DetailItem[] = []

    if (selectedInvoice) {
      // If invoice selected, show only items for that invoice
      processedItems = branchScopedDetails.filter((item) => item.invoiceNumber === selectedInvoice)
    } else {
      // If NO invoice selected, Aggregate duplicates (same product in multiple invoices)
      const aggregationMap = new Map<string, DetailItem>()

      const mergeBranchDisplays = (d1: string | undefined, d2: string | undefined) => {
        const map = new Map<string, number>()
        const parse = (str: string | undefined) => {
          if (!str) return
          str.split(',').forEach((part) => {
            const [code, qty] = part.split('-').map((s) => s.trim())
            if (code && qty) map.set(code, (map.get(code) || 0) + parseInt(qty, 10))
          })
        }
        parse(d1)
        parse(d2)
        return Array.from(map.entries())
          .map(([code, qty]) => `${code} - ${qty}`)
          .join(',')
      }

      branchScopedDetails.forEach((item) => {
        const key = `${item.departmentName}||${item.categoryName}||${item.productName}`

        if (!aggregationMap.has(key)) {
          aggregationMap.set(key, { ...item })
        } else {
          const existing = aggregationMap.get(key)!
          // Sum Quantities
          existing.ordQty += item.ordQty
          existing.sntQty += item.sntQty
          existing.conQty += item.conQty
          existing.picQty += item.picQty
          existing.recQty += item.recQty
          existing.difQty += item.difQty

          // Keep latest stage time and matching updater name while aggregating
          const getLatestStage = (
            existingTime?: string,
            existingName?: string,
            incomingTime?: string,
            incomingName?: string,
          ) => {
            if (!incomingTime) {
              return {
                time: existingTime,
                name: existingName || incomingName || '',
              }
            }
            if (!existingTime || incomingTime > existingTime) {
              return {
                time: incomingTime,
                name: incomingName || '',
              }
            }
            if (incomingTime === existingTime && !existingName && incomingName) {
              return {
                time: existingTime,
                name: incomingName,
              }
            }
            return {
              time: existingTime,
              name: existingName || '',
            }
          }

          const ordStage = getLatestStage(
            existing.ordTime,
            existing.ordUpdatedByName,
            item.ordTime,
            item.ordUpdatedByName,
          )
          existing.ordTime = ordStage.time
          existing.ordUpdatedByName = ordStage.name

          const sntStage = getLatestStage(
            existing.sntTime,
            existing.sntUpdatedByName,
            item.sntTime,
            item.sntUpdatedByName,
          )
          existing.sntTime = sntStage.time
          existing.sntUpdatedByName = sntStage.name

          const conStage = getLatestStage(
            existing.conTime,
            existing.conUpdatedByName,
            item.conTime,
            item.conUpdatedByName,
          )
          existing.conTime = conStage.time
          existing.conUpdatedByName = conStage.name

          const picStage = getLatestStage(
            existing.picTime,
            existing.picUpdatedByName,
            item.picTime,
            item.picUpdatedByName,
          )
          existing.picTime = picStage.time
          existing.picUpdatedByName = picStage.name

          const recStage = getLatestStage(
            existing.recTime,
            existing.recUpdatedByName,
            item.recTime,
            item.recUpdatedByName,
          )
          existing.recTime = recStage.time
          existing.recUpdatedByName = recStage.name

          // Merge Branch Display
          existing.branchDisplay = mergeBranchDisplays(existing.branchDisplay, item.branchDisplay)
        }
      })
      processedItems = Array.from(aggregationMap.values())
    }

    return processedItems.reduce(
      (acc, item) => {
        const dept = item.departmentName || 'No Department'
        const cat = item.categoryName || 'Uncategorized'

        if (!acc[dept]) acc[dept] = {}
        if (!acc[dept][cat]) acc[dept][cat] = []

        acc[dept][cat].push(item)
        return acc
      },
      {} as Record<string, Record<string, DetailItem[]>>,
    )
  }, [data?.details, selectedInvoice, selectedBranchCard])

  const tableGroupedDetails = React.useMemo(() => {
    if (!selectedStatus) return groupedDetails

    const shouldShowItemByStatus = (item: DetailItem) => {
      switch (selectedStatus) {
        case 'ordered':
          return item.ordQty > 0 && item.sntQty === 0 && item.conQty === 0 && item.picQty === 0 && item.recQty === 0
        case 'sending':
          return item.sntQty > 0 && item.conQty === 0 && item.picQty === 0 && item.recQty === 0
        case 'confirmed':
          return item.conQty > 0 && item.picQty === 0 && item.recQty === 0
        case 'picked':
          return item.picQty > 0 && item.recQty === 0
        case 'received':
          return item.recQty > 0
        default:
          return true
      }
    }

    const filtered: Record<string, Record<string, DetailItem[]>> = {}
    Object.entries(groupedDetails).forEach(([dept, categories]) => {
      const filteredCategories: Record<string, DetailItem[]> = {}
      Object.entries(categories).forEach(([category, items]) => {
        const visibleItems = items.filter(shouldShowItemByStatus)
        if (visibleItems.length > 0) {
          filteredCategories[category] = visibleItems
        }
      })

      if (Object.keys(filteredCategories).length > 0) {
        filtered[dept] = filteredCategories
      }
    })

    return filtered
  }, [groupedDetails, selectedStatus])

  const departmentStageSummaryRows = React.useMemo<DepartmentStageSummaryRow[]>(() => {
    return Object.entries(groupedDetails)
      .map(([departmentName, categories]) => {
        const items = Object.values(categories).flat()
        return {
          departmentName,
          ordAmount: items.reduce((sum, item) => sum + item.ordQty * item.price, 0),
          sntAmount: items.reduce((sum, item) => sum + item.sntQty * item.price, 0),
          conAmount: items.reduce((sum, item) => sum + item.conQty * item.price, 0),
          picAmount: items.reduce((sum, item) => sum + item.picQty * item.price, 0),
          recAmount: items.reduce((sum, item) => sum + item.recQty * item.price, 0),
          difAmount: items.reduce((sum, item) => sum + item.difQty * item.price, 0),
        }
      })
      .sort((a, b) => b.ordAmount - a.ordAmount)
  }, [groupedDetails])

  const departmentStageSummaryTotalRow = React.useMemo<DepartmentStageSummaryRow>(() => {
    return departmentStageSummaryRows.reduce(
      (acc, row) => ({
        departmentName: 'TOTAL',
        ordAmount: acc.ordAmount + row.ordAmount,
        sntAmount: acc.sntAmount + row.sntAmount,
        conAmount: acc.conAmount + row.conAmount,
        picAmount: acc.picAmount + row.picAmount,
        recAmount: acc.recAmount + row.recAmount,
        difAmount: acc.difAmount + row.difAmount,
      }),
      {
        departmentName: 'TOTAL',
        ordAmount: 0,
        sntAmount: 0,
        conAmount: 0,
        picAmount: 0,
        recAmount: 0,
        difAmount: 0,
      },
    )
  }, [departmentStageSummaryRows])

  const invoiceList = React.useMemo(() => {
    if (!data?.invoiceNumbers) return []

    // 1. Calculate Amount per Invoice
    const amounts = new Map<string, number>()
    if (data.details) {
      data.details.forEach((item) => {
        if (item.invoiceNumber) {
          amounts.set(
            item.invoiceNumber,
            (amounts.get(item.invoiceNumber) || 0) + item.price * item.ordQty,
          )
        }
      })
    }

    // 2. Filter & Map
    return data.invoiceNumbers
      .filter((inv) => {
        if (!selectedOrderType) return true
        if (selectedOrderType === 'stock') return !inv.isLive
        if (selectedOrderType === 'live') return inv.isLive
        return true
      })
      .map((inv) => ({
        ...inv,
        amount: amounts.get(inv.invoice) || 0,
      }))
  }, [data?.invoiceNumbers, data?.details, selectedOrderType])

  const stageSummaryCards = React.useMemo(() => {
    type StageQtyKey = 'ordQty' | 'sntQty' | 'conQty' | 'picQty' | 'recQty' | 'difQty'
    type StageCardTone = 'total' | 'existing' | 'new' | 'table' | 'billing' | 'difference'
    type StatusFilterKey = '' | 'ordered' | 'sending' | 'confirmed' | 'picked' | 'received'
    type StageReference = {
      label: string
      amount: number
    }
    const allItems = Object.values(groupedDetails).flatMap((categories) =>
      Object.values(categories).flat(),
    ) as DetailItem[]

    const stageAmounts: Record<Exclude<StatusFilterKey, ''>, number> = {
      ordered: allItems.reduce((sum, item) => sum + item.ordQty * item.price, 0),
      sending: allItems.reduce((sum, item) => sum + item.sntQty * item.price, 0),
      confirmed: allItems.reduce((sum, item) => sum + item.conQty * item.price, 0),
      picked: allItems.reduce((sum, item) => sum + item.picQty * item.price, 0),
      received: allItems.reduce((sum, item) => sum + item.recQty * item.price, 0),
    }

    const getReferenceForStatus = (statusKey: StatusFilterKey): StageReference | null => {
      switch (statusKey) {
        case 'sending':
          return { label: 'ORDERED', amount: stageAmounts.ordered }
        case 'confirmed':
          return { label: 'SENDING', amount: stageAmounts.sending }
        case 'picked':
          return { label: 'CONFIRMED', amount: stageAmounts.confirmed }
        case 'received':
          return { label: 'PICKED', amount: stageAmounts.picked }
        default:
          return null
      }
    }

    const toCard = (
      title: string,
      qtyKey: StageQtyKey,
      tone: StageCardTone,
      statusKey: StatusFilterKey = '',
    ) => {
      const baseAmount = allItems.reduce((sum, item) => sum + item[qtyKey] * item.price, 0)
      const amount = selectedStatus && selectedStatus !== statusKey ? 0 : baseAmount
      const reference = selectedStatus === statusKey ? getReferenceForStatus(statusKey) : null
      return { title, amount, tone, reference, statusKey }
    }

    return [
      toCard('BRANCH ORDERED', 'ordQty', 'total', 'ordered'),
      toCard('CHEF PREPARED', 'sntQty', 'existing', 'sending'),
      toCard('SUPERVISOR CONFIRMED', 'conQty', 'new', 'confirmed'),
      toCard('DRIVER PICKED', 'picQty', 'table', 'picked'),
      toCard('BRANCH RECEIVED', 'recQty', 'billing', 'received'),
      toCard('DIFFERENCE', 'difQty', 'difference'),
    ]
  }, [groupedDetails, selectedStatus])

  const activeBranchStatus = resolveBranchStatus(selectedStatus)
  const hasExplicitStatusFilter = Boolean(selectedStatus)
  const visibleStageColumnKeys = React.useMemo<StageColumnKey[]>(() => {
    if (!hasExplicitStatusFilter) {
      return DETAIL_STAGE_COLUMNS.map((column) => column.key)
    }
    return STATUS_VISIBLE_STAGE_COLUMN_KEYS[activeBranchStatus]
  }, [activeBranchStatus, hasExplicitStatusFilter])

  const visibleStageColumns = React.useMemo(() => {
    return DETAIL_STAGE_COLUMNS.filter((column) => visibleStageColumnKeys.includes(column.key))
  }, [visibleStageColumnKeys])
  const detailsNameColumnWidth = 220
  const detailsPriceColumnWidth = 90
  const detailsStageColumnWidth = 90
  const detailsVerificationColumnWidth = 132
  const detailsTableMinWidth =
    detailsNameColumnWidth +
    detailsPriceColumnWidth +
    visibleStageColumns.length * detailsStageColumnWidth +
    detailsVerificationColumnWidth
  const detailsTableStyle: React.CSSProperties = {
    minWidth: `${detailsTableMinWidth}px`,
    width: '100%',
    tableLayout: 'fixed',
  }

  const renderDetailsTableColGroup = (keyPrefix: string) => (
    <colgroup>
      <col style={{ width: `${detailsNameColumnWidth}px` }} />
      <col style={{ width: `${detailsPriceColumnWidth}px` }} />
      {visibleStageColumns.map((column) => (
        <col key={`${keyPrefix}-col-${column.key}`} style={{ width: `${detailsStageColumnWidth}px` }} />
      ))}
      <col style={{ width: `${detailsVerificationColumnWidth}px` }} />
    </colgroup>
  )

  const summaryWireSourceRatio = (SUMMARY_WIRE_STATUS_INDEX[activeBranchStatus] + 0.5) / 6
  const summaryWireSourceX = branchWireViewportWidth * summaryWireSourceRatio
  const activeMindmapTheme = STATUS_MINDMAP_THEME[activeBranchStatus]
  const activeUpdaterLabel = BRANCH_STATUS_UPDATER_LABEL[activeBranchStatus]
  const handleSummaryCardClick = (
    statusKey: '' | 'ordered' | 'sending' | 'confirmed' | 'picked' | 'received',
  ) => {
    if (!statusKey) return
    setSelectedStatus((prev) => (prev === statusKey ? '' : statusKey))
  }

  const baseScopedDetails = React.useMemo(() => {
    if (!data?.details) return []
    const invoiceScopedDetails = selectedInvoice
      ? data.details.filter((item) => item.invoiceNumber === selectedInvoice)
      : data.details
    if (!selectedBranchCard) return invoiceScopedDetails
    return invoiceScopedDetails.filter(
      (item) => (item.branchName || 'Unknown Branch') === selectedBranchCard,
    )
  }, [data?.details, selectedInvoice, selectedBranchCard])

  const branchOrderedTotals = React.useMemo(() => {
    const totalsByBranch = new Map<
      string,
      {
        amount: number
        orderedAmount: number
        sendingAmount: number
        confirmedAmount: number
        pickedAmount: number
      }
    >()
    const qtyKey = BRANCH_STATUS_QTY_KEY[activeBranchStatus]
    baseScopedDetails.forEach((item) => {
      const branchName = item.branchName || 'Unknown Branch'
      const current = totalsByBranch.get(branchName) || {
        amount: 0,
        orderedAmount: 0,
        sendingAmount: 0,
        confirmedAmount: 0,
        pickedAmount: 0,
      }
      const statusAmount = current.amount + item[qtyKey] * item.price
      const orderedAmount = current.orderedAmount + item.ordQty * item.price
      const sendingAmount = current.sendingAmount + item.sntQty * item.price
      const confirmedAmount = current.confirmedAmount + item.conQty * item.price
      const pickedAmount = current.pickedAmount + item.picQty * item.price
      totalsByBranch.set(branchName, {
        amount: statusAmount,
        orderedAmount,
        sendingAmount,
        confirmedAmount,
        pickedAmount,
      })
    })

    return Array.from(totalsByBranch.entries())
      .map(([branchName, totals]) => ({
        branchName,
        amount: totals.amount,
        orderedAmount: totals.orderedAmount,
        sendingAmount: totals.sendingAmount,
        confirmedAmount: totals.confirmedAmount,
        pickedAmount: totals.pickedAmount,
      }))
      .sort((a, b) => b.amount - a.amount)
  }, [baseScopedDetails, activeBranchStatus])

  const getComparisonRow = (totals: {
    orderedAmount: number
    sendingAmount: number
    confirmedAmount: number
    pickedAmount: number
  }) => {
    switch (activeBranchStatus) {
      case 'sending':
        return { label: 'ORDERED', amount: totals.orderedAmount }
      case 'confirmed':
        return { label: 'SENDING', amount: totals.sendingAmount }
      case 'picked':
        return { label: 'CONFIRMED', amount: totals.confirmedAmount }
      case 'received':
        return { label: 'PICKED', amount: totals.pickedAmount }
      default:
        return null
    }
  }

  const reportDepartmentsOrdered = React.useMemo(() => {
    const totalsByDept = new Map<string, number>()
    const qtyKey = BRANCH_STATUS_QTY_KEY[activeBranchStatus]
    baseScopedDetails.forEach((item) => {
      const lineAmount = item[qtyKey] * item.price
      if (!lineAmount) return
      const deptName = item.departmentName || 'No Department'
      totalsByDept.set(deptName, (totalsByDept.get(deptName) || 0) + lineAmount)
    })
    return Array.from(totalsByDept.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount)
  }, [baseScopedDetails, activeBranchStatus])

  const employeeStatusTotals = React.useMemo(() => {
    if (activeBranchStatus === 'ordered') {
      return branchOrderedTotals.map((branch) => ({
        name: branch.branchName,
        amount: branch.amount,
        branchAmounts: { [branch.branchName]: branch.amount } as Record<string, number>,
        departmentAmounts: {} as Record<string, number>,
      }))
    }

    const qtyKey = BRANCH_STATUS_QTY_KEY[activeBranchStatus]
    const updaterKey = BRANCH_STATUS_UPDATER_KEY[activeBranchStatus]
    const totalsByEmployee = new Map<string, number>()
    const branchTotalsByEmployee = new Map<string, Map<string, number>>()
    const departmentTotalsByEmployee = new Map<string, Map<string, number>>()

    baseScopedDetails.forEach((item) => {
      const updaterName = formatUpdaterName(item[updaterKey])
      if (updaterName === 'N/A') return

      const lineAmount = item[qtyKey] * item.price
      if (!lineAmount) return

      totalsByEmployee.set(updaterName, (totalsByEmployee.get(updaterName) || 0) + lineAmount)

      const branchName = item.branchName || 'Unknown Branch'
      if (!branchTotalsByEmployee.has(updaterName)) {
        branchTotalsByEmployee.set(updaterName, new Map<string, number>())
      }
      const employeeBranchMap = branchTotalsByEmployee.get(updaterName)!
      employeeBranchMap.set(branchName, (employeeBranchMap.get(branchName) || 0) + lineAmount)

      const departmentName = item.departmentName || 'No Department'
      if (!departmentTotalsByEmployee.has(updaterName)) {
        departmentTotalsByEmployee.set(updaterName, new Map<string, number>())
      }
      const employeeDeptMap = departmentTotalsByEmployee.get(updaterName)!
      employeeDeptMap.set(departmentName, (employeeDeptMap.get(departmentName) || 0) + lineAmount)
    })

    return Array.from(totalsByEmployee.entries())
      .map(([name, amount]) => {
        const branchMap = branchTotalsByEmployee.get(name)
        const branchAmounts: Record<string, number> = {}
        if (branchMap) {
          branchMap.forEach((val, br) => {
            branchAmounts[br] = val
          })
        }

        const deptMap = departmentTotalsByEmployee.get(name)
        const departmentAmounts: Record<string, number> = {}
        if (deptMap) {
          deptMap.forEach((val, dept) => {
            departmentAmounts[dept] = val
          })
        }

        return { name, amount, branchAmounts, departmentAmounts }
      })
      .sort((a, b) => b.amount - a.amount)
  }, [activeBranchStatus, branchOrderedTotals, baseScopedDetails])

  const selectedUpdaterDetails = React.useMemo(() => {
    if (!selectedUpdater) return baseScopedDetails

    if (activeBranchStatus === 'ordered') {
      return baseScopedDetails.filter(
        (item) => (item.branchName || 'Unknown Branch') === selectedUpdater,
      )
    }

    const qtyKey = BRANCH_STATUS_QTY_KEY[activeBranchStatus]
    const updaterKey = BRANCH_STATUS_UPDATER_KEY[activeBranchStatus]
    return baseScopedDetails.filter((item) => {
      const updaterName = formatUpdaterName(item[updaterKey])
      if (updaterName !== selectedUpdater) return false
      return item[qtyKey] * item.price !== 0
    })
  }, [selectedUpdater, activeBranchStatus, baseScopedDetails])

  const departmentOrderedTotals = React.useMemo(() => {
    const totalsByDepartment = new Map<
      string,
      {
        amount: number
        orderedAmount: number
        sendingAmount: number
        confirmedAmount: number
        pickedAmount: number
      }
    >()
    const qtyKey = BRANCH_STATUS_QTY_KEY[activeBranchStatus]
    selectedUpdaterDetails.forEach((item) => {
      const departmentName = item.departmentName || 'No Department'
      const current = totalsByDepartment.get(departmentName) || {
        amount: 0,
        orderedAmount: 0,
        sendingAmount: 0,
        confirmedAmount: 0,
        pickedAmount: 0,
      }
      const statusAmount = current.amount + item[qtyKey] * item.price
      const orderedAmount = current.orderedAmount + item.ordQty * item.price
      const sendingAmount = current.sendingAmount + item.sntQty * item.price
      const confirmedAmount = current.confirmedAmount + item.conQty * item.price
      const pickedAmount = current.pickedAmount + item.picQty * item.price
      totalsByDepartment.set(departmentName, {
        amount: statusAmount,
        orderedAmount,
        sendingAmount,
        confirmedAmount,
        pickedAmount,
      })
    })

    return Array.from(totalsByDepartment.entries())
      .map(([departmentName, totals]) => ({
        departmentName,
        amount: totals.amount,
        orderedAmount: totals.orderedAmount,
        sendingAmount: totals.sendingAmount,
        confirmedAmount: totals.confirmedAmount,
        pickedAmount: totals.pickedAmount,
      }))
      .sort((a, b) => b.amount - a.amount)
  }, [selectedUpdaterDetails, activeBranchStatus])

  const visibleBranchOrderedTotals = React.useMemo(() => {
    if (!selectedUpdater) return branchOrderedTotals

    const totalsByBranch = new Map<
      string,
      {
        amount: number
        orderedAmount: number
        sendingAmount: number
        confirmedAmount: number
        pickedAmount: number
      }
    >()
    const qtyKey = BRANCH_STATUS_QTY_KEY[activeBranchStatus]
    selectedUpdaterDetails.forEach((item) => {
      const branchName = item.branchName || 'Unknown Branch'
      const current = totalsByBranch.get(branchName) || {
        amount: 0,
        orderedAmount: 0,
        sendingAmount: 0,
        confirmedAmount: 0,
        pickedAmount: 0,
      }
      const statusAmount = current.amount + item[qtyKey] * item.price
      const orderedAmount = current.orderedAmount + item.ordQty * item.price
      const sendingAmount = current.sendingAmount + item.sntQty * item.price
      const confirmedAmount = current.confirmedAmount + item.conQty * item.price
      const pickedAmount = current.pickedAmount + item.picQty * item.price
      totalsByBranch.set(branchName, {
        amount: statusAmount,
        orderedAmount,
        sendingAmount,
        confirmedAmount,
        pickedAmount,
      })
    })

    return Array.from(totalsByBranch.entries())
      .map(([branchName, totals]) => ({
        branchName,
        amount: totals.amount,
        orderedAmount: totals.orderedAmount,
        sendingAmount: totals.sendingAmount,
        confirmedAmount: totals.confirmedAmount,
        pickedAmount: totals.pickedAmount,
      }))
      .sort((a, b) => b.amount - a.amount)
  }, [selectedUpdater, branchOrderedTotals, activeBranchStatus, selectedUpdaterDetails])

  useEffect(() => {
    setSelectedUpdater('')
  }, [activeBranchStatus, selectedInvoice])

  useEffect(() => {
    if (!selectedUpdater) return
    const isUpdaterAvailable = employeeStatusTotals.some((employee) => employee.name === selectedUpdater)
    if (!isUpdaterAvailable) {
      setSelectedUpdater('')
    }
  }, [selectedUpdater, employeeStatusTotals])

  useEffect(() => {
    if (!selectedBranchCard) return
    const hasBranchData = baseScopedDetails.some(
      (item) => (item.branchName || 'Unknown Branch') === selectedBranchCard,
    )
    if (!hasBranchData) {
      setSelectedBranchCard('')
    }
  }, [selectedBranchCard, baseScopedDetails])

  const combinedEntityCardCount = Math.max(
    visibleBranchOrderedTotals.length + departmentOrderedTotals.length,
    1,
  )

  const recalculateBranchWireTargets = React.useCallback(() => {
    const rowEl = branchRowRef.current
    if (!rowEl || visibleBranchOrderedTotals.length === 0) {
      setBranchWireTargets([])
      setBranchWireViewportWidth(0)
      return
    }

    const rowRect = rowEl.getBoundingClientRect()
    const viewportWidth = rowEl.clientWidth
    const targets = branchCardRefs.current
      .slice(0, visibleBranchOrderedTotals.length)
      .map((cardEl) => {
        if (!cardEl) return null
        const cardRect = cardEl.getBoundingClientRect()
        const centerX = cardRect.left - rowRect.left + cardRect.width / 2
        return Math.max(0, Math.min(viewportWidth, centerX))
      })
      .filter((x): x is number => typeof x === 'number')

    setBranchWireViewportWidth(viewportWidth)
    setBranchWireTargets(targets)
  }, [visibleBranchOrderedTotals])

  useEffect(() => {
    recalculateBranchWireTargets()
    const rowEl = branchRowRef.current
    if (!rowEl) return

    const rafId = requestAnimationFrame(recalculateBranchWireTargets)
    const handleResize = () => recalculateBranchWireTargets()
    const handleScroll = () => recalculateBranchWireTargets()

    window.addEventListener('resize', handleResize)
    rowEl.addEventListener('scroll', handleScroll, { passive: true })

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', handleResize)
      rowEl.removeEventListener('scroll', handleScroll)
    }
  }, [recalculateBranchWireTargets])

  const renderDetailsMetricHeaderRow = (rowKey: string) => {
    const headerBg = '#f3f4f6'
    const headerBorder = '#9ca3af'
    const sharedHeaderCellStyle = {
      padding: '6px 8px',
      fontSize: '11px',
      color: '#000000',
      fontWeight: 700,
      position: 'static' as const,
      backgroundColor: headerBg,
      borderColor: headerBorder,
    }

    return (
      <tr
        key={rowKey}
        style={{
          backgroundColor: headerBg,
          borderTop: `1px solid ${headerBorder}`,
          borderBottom: `1px solid ${headerBorder}`,
        }}
      >
        <th
          style={{
            ...sharedHeaderCellStyle,
            width: `${detailsNameColumnWidth}px`,
            textAlign: 'left',
            padding: '6px 12px',
          }}
        >
          PRODUCT NAME
        </th>
        <th
          style={{
            ...sharedHeaderCellStyle,
            width: `${detailsPriceColumnWidth}px`,
            textAlign: 'right',
          }}
        >
          PRC
        </th>
        {visibleStageColumns.map((column) => (
          <th
            key={`${rowKey}-header-${column.key}`}
            style={{
              ...sharedHeaderCellStyle,
              width: `${detailsStageColumnWidth}px`,
              textAlign: 'center',
            }}
          >
            {column.label}
          </th>
        ))}
        <th
          key={`${rowKey}-header-ver`}
          style={{
            ...sharedHeaderCellStyle,
            width: `${detailsVerificationColumnWidth}px`,
            textAlign: 'center',
          }}
        >
          VER
        </th>
      </tr>
    )
  }

  const formatCardDate = (iso?: string) => {
    if (!iso) return ''
    const d = new Date(iso)
    const dd = String(d.getDate()).padStart(2, '0')
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const yy = String(d.getFullYear()).slice(-2)
    const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
    return `${dd}.${mm}.${yy}- ${time.replace(':', '.')}`
  }

  return (
    <div className="stock-order-report-container">
      <div className="report-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <h1>Stock Order Report</h1>
        </div>

        <div className="date-filter">
          <div className="filter-group">
            <Select
              instanceId="date-preset-select"
              options={dateRangeOptions}
              value={dateRangeOptions.find((o) => o.value === dateRangePreset)}
              onChange={(option: { value: string; label: string } | null) => {
                if (option) handleDatePresetChange(option.value)
              }}
              styles={customStyles}
              classNamePrefix="react-select"
              placeholder="Date Range..."
              isSearchable={false}
            />
          </div>

          <div className="filter-group">
            <DatePicker
              selectsRange={true}
              startDate={startDate}
              endDate={endDate}
              onChange={(update: [Date | null, Date | null]) => {
                setDateRange(update)
              }}
              monthsShown={1}
              dateFormat="yyyy-MM-dd"
              customInput={<CustomInput />}
              calendarClassName="custom-calendar"
              popperPlacement="bottom-start"
              portalId="root"
            />
          </div>

          <div className="filter-group">
            <button
              className="export-btn invoice-trigger-btn"
              onClick={() => {
                if (selectedInvoice) {
                  const invMeta = invoiceList.find((i) => i.invoice === selectedInvoice)
                  setInvoiceModalTarget({
                    invoice: selectedInvoice,
                    branchId: invMeta?.branchId || selectedBranch || '',
                  })
                } else {
                  const branchFromCard = selectedBranchCard
                    ? branches.find((b: any) => b.name === selectedBranchCard)?.id || ''
                    : ''
                  setInvoiceModalTarget({
                    invoice: '',
                    branchId: selectedBranch || branchFromCard || '',
                  })
                }
                setInvoiceModalOpen(true)
              }}
              title="Generate Factory Stock Order Tax Invoice"
            >
              <FileText size={16} />
              <span>Factory Invoice</span>
            </button>
          </div>

          <div className="filter-group">
            <button className="export-btn" onClick={handleExportExcel} title="Export to Excel">
              Export Excel
              <span className="icon">↓</span>
            </button>
          </div>

          <div className="filter-group">
            <button
              onClick={() => {
                setDateRange([new Date(), new Date()]) // Reset to Today
                setSelectedBranch('')
                setSelectedDept('')
                setSelectedCat('')
                setSelectedProd('')
                setSelectedStatus('')
                setSelectedBranchCard('')
                setSelectedUpdater('')
              }}
              title="Reset Filters"
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '0 0 0 10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--theme-text-primary)',
              }}
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M23 4v6h-6"></path>
                <path d="M1 20v-6h6"></path>
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
              </svg>
            </button>
          </div>
        </div>
      </div>

      {loading && !data && <p>Loading...</p>}
      {error && <p className="error">{error}</p>}

      {data && (
        <div
          className="report-content"
          style={{ opacity: loading ? 0.7 : 1, transition: 'opacity 0.2s' }}
        >
          <div
            className="filters-row"
            style={{
              display: 'flex',
              gap: '10px',
              flexWrap: 'wrap',
              alignItems: 'center',
              marginBottom: '15px',
              position: 'sticky',
              top: 0,
              zIndex: 10,
              backgroundColor: 'var(--theme-elevation-50)', // Dark background for sticky header
              paddingTop: '10px',
              paddingBottom: '10px',
              borderBottom: '1px solid var(--theme-elevation-200)',
            }}
          >
            <div style={{ flex: '0 0 140px' }}>
              <Select
                options={[
                  { value: '', label: 'All Orders' },
                  { value: 'stock', label: 'Stock Orders' },
                  { value: 'live', label: 'Live Orders' },
                ]}
                value={
                  selectedOrderType
                    ? {
                        value: selectedOrderType,
                        label: selectedOrderType === 'stock' ? 'Stock Orders' : 'Live Orders',
                      }
                    : { value: '', label: 'All Orders' }
                }
                onChange={(opt: any) => setSelectedOrderType(opt?.value || '')}
                styles={customStyles}
                isSearchable={false}
              />
            </div>
            <div style={{ flex: '0 0 140px' }}>
              <Select
                options={[
                  { value: '', label: 'All Branches' },
                  ...branches.map((b: any) => ({ value: b.id, label: b.name })),
                ]}
                value={
                  selectedBranch
                    ? {
                        value: selectedBranch,
                        label:
                          branches.find((b: any) => b.id === selectedBranch)?.name ||
                          'All Branches',
                      }
                    : null
                }
                onChange={(option: any) => {
                  setLoading(true)
                  setSelectedBranch(option?.value || '')
                }}
                styles={customStyles}
                placeholder="All Branches"
                isClearable={true}
              />
            </div>

            <div style={{ flex: '0 0 140px' }}>
              <Select
                options={[
                  { value: '', label: 'Departments' },
                  ...departments.map((d: any) => ({ value: d.id, label: d.name })),
                ]}
                value={
                  selectedDept
                    ? {
                        value: selectedDept,
                        label:
                          departments.find((d: any) => d.id === selectedDept)?.name ||
                          'Departments',
                      }
                    : null
                }
                onChange={(option: any) => setSelectedDept(option?.value || '')}
                styles={customStyles}
                placeholder="Departments"
                isClearable={true}
              />
            </div>

            <div style={{ flex: '0 0 140px' }}>
              <Select
                options={[
                  { value: '', label: 'All Categories' },
                  ...filteredCategories.map((c: any) => ({ value: c.id, label: c.name })),
                ]}
                value={
                  selectedCat
                    ? {
                        value: selectedCat,
                        label:
                          filteredCategories.find((c: any) => c.id === selectedCat)?.name ||
                          'All Categories',
                      }
                    : null
                }
                onChange={(option: any) => setSelectedCat(option?.value || '')}
                styles={customStyles}
                placeholder="All Categories"
                isClearable={true}
              />
            </div>

            <div style={{ flex: '0 0 140px' }}>
              <Select
                options={[
                  { value: '', label: 'All Products' },
                  ...filteredProducts.map((p: any) => ({ value: p.id, label: p.name })),
                ]}
                value={
                  selectedProd
                    ? {
                        value: selectedProd,
                        label:
                          filteredProducts.find((p: any) => p.id === selectedProd)?.name ||
                          'All Products',
                      }
                    : null
                }
                onChange={(option: any) => setSelectedProd(option?.value || '')}
                styles={customStyles}
                placeholder="All Products"
                isClearable={true}
              />
            </div>

            <div style={{ flex: '0 0 140px' }}>
              <Select
                options={[{ value: '', label: 'All Status' }, ...statusOptions]}
                value={
                  selectedStatus ? statusOptions.find((opt) => opt.value === selectedStatus) : null
                }
                onChange={(option: any) => setSelectedStatus(option?.value || '')}
                styles={customStyles}
                placeholder="All Status"
                isClearable={true}
              />
            </div>
          </div>
          <div className="report-body">
            {/* Main Content */}
            <div className="main-content">
              <div className="summary-cards-grid">
                {stageSummaryCards.map((card) => {
                  const formattedAmount = card.amount.toLocaleString('en-IN')
                  const isFilterCard = Boolean(card.statusKey)
                  const isActiveFilterCard = Boolean(card.statusKey && selectedStatus === card.statusKey)
                  return (
                    <article
                      key={card.title}
                      className={`stock-summary-card stock-summary-card--${card.tone}${isFilterCard ? ' stock-summary-card--clickable' : ''}${isActiveFilterCard ? ' stock-summary-card--active' : ''}`}
                      onClick={isFilterCard ? () => handleSummaryCardClick(card.statusKey) : undefined}
                      onKeyDown={
                        isFilterCard
                          ? (event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault()
                                handleSummaryCardClick(card.statusKey)
                              }
                            }
                          : undefined
                      }
                      role={isFilterCard ? 'button' : undefined}
                      tabIndex={isFilterCard ? 0 : undefined}
                    >
                      <div className="stock-summary-title">{card.title}</div>
                      <div
                        className="stock-summary-amount"
                        style={{
                          fontSize: getSummaryAmountFontSize(formattedAmount),
                        }}
                      >
                        ₹ {formattedAmount}
                      </div>
                      {card.reference && (
                        <div
                          className="stock-summary-ref"
                          style={{
                            fontSize: getSummaryRefFontSize(
                              card.reference.amount.toLocaleString('en-IN'),
                            ),
                          }}
                        >
                          {card.reference.label}: ₹ {card.reference.amount.toLocaleString('en-IN')}
                        </div>
                      )}
                    </article>
                  )
                })}
              </div>

              {visibleBranchOrderedTotals.length > 0 && branchWireTargets.length > 0 && (
                <div className="summary-branch-wire" aria-hidden="true">
                  {(() => {
                    const wireHeight = 92
                    const startY = 4
                    const endY = wireHeight - 4
                    const c1Y = 34
                    const c2Y = 66
                    return (
                  <svg
                    className="summary-branch-wire-svg"
                    viewBox={`0 0 ${Math.max(branchWireViewportWidth, 1)} ${wireHeight}`}
                    preserveAspectRatio="none"
                  >
                    <g className="summary-branch-wire-paths">
                      {branchWireTargets.map((targetX, index) => (
                        <path
                          key={`wire-path-${index}-${Math.round(targetX)}`}
                          d={`M ${summaryWireSourceX} ${startY} C ${summaryWireSourceX} ${c1Y}, ${targetX} ${c2Y}, ${targetX} ${endY}`}
                          fill="none"
                          stroke={activeMindmapTheme.stroke}
                          strokeWidth="3.2"
                          strokeLinecap="round"
                          style={{
                            filter: `drop-shadow(0 0 6px ${activeMindmapTheme.glow})`,
                          }}
                        />
                      ))}
                    </g>
                    <circle
                      className="summary-branch-wire-node"
                      cx={summaryWireSourceX}
                      cy={startY}
                      r={4.5}
                      fill={activeMindmapTheme.stroke}
                      style={{
                        filter: `drop-shadow(0 0 7px ${activeMindmapTheme.glow})`,
                      }}
                    />
                  </svg>
                    )
                  })()}
                </div>
              )}

              {(visibleBranchOrderedTotals.length > 0 || departmentOrderedTotals.length > 0) && (
                <div
                  className={`branch-ordered-row${activeBranchStatus === 'ordered' ? ' branch-ordered-row--ordered' : ''}`}
                  style={
                    {
                      '--entity-card-count': String(combinedEntityCardCount),
                    } as React.CSSProperties
                  }
                  ref={branchRowRef}
                >
                  {visibleBranchOrderedTotals.map((branch, index) => {
                    const comparison = getComparisonRow(branch)
                    const isActiveBranchCard = selectedBranchCard === branch.branchName
                    return (
                      <div
                        key={branch.branchName}
                        className={`branch-ordered-chip branch-ordered-chip--tone-${index % 6}${isActiveBranchCard ? ' branch-ordered-chip--active' : ''}`}
                        ref={(el) => {
                          branchCardRefs.current[index] = el
                        }}
                        onClick={() => {
                          setSelectedUpdater('')
                          setSelectedBranchCard((prev) =>
                            prev === branch.branchName ? '' : branch.branchName,
                          )
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            setSelectedUpdater('')
                            setSelectedBranchCard((prev) =>
                              prev === branch.branchName ? '' : branch.branchName,
                            )
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isActiveBranchCard}
                      >
                        <div className="branch-head">
                          <span className="branch-name">{branch.branchName}</span>
                        </div>
                        <span className="branch-amount">₹ {branch.amount.toLocaleString('en-IN')}</span>
                        {comparison && (
                          <span className="branch-ordered-ref">
                            {comparison.label}: ₹ {comparison.amount.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    )
                  })}

                  {departmentOrderedTotals.map((department, index) => {
                    const comparison = getComparisonRow(department)
                    return (
                      <div
                        key={department.departmentName}
                        className={`department-ordered-chip department-ordered-chip--tone-${index % 6}`}
                      >
                        <div className="department-ordered-head">{department.departmentName}</div>
                        <div className="department-ordered-amount">
                          ₹ {department.amount.toLocaleString('en-IN')}
                        </div>
                        {comparison && (
                          <span className="department-ordered-ref">
                            {comparison.label}: ₹ {comparison.amount.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {departmentStageSummaryRows.length > 0 && (
                <div className="table-container summary-table" style={{ marginBottom: '16px' }}>
                  <table className="report-table">
                    <thead>
                      <tr
                        style={{
                          backgroundColor: '#f3f4f6',
                          borderTop: '1px solid #9ca3af',
                          borderBottom: '1px solid #9ca3af',
                        }}
                      >
                        <th
                          style={{
                            minWidth: '220px',
                            position: 'sticky',
                            left: 0,
                            zIndex: 2,
                            padding: '12px 12px',
                            backgroundColor: '#f3f4f6',
                            border: '1px solid #9ca3af',
                            color: '#000000',
                            fontWeight: 800,
                            letterSpacing: '0.08em',
                          }}
                        >
                          NAME
                        </th>
                        {visibleStageColumns.map((column) => (
                          <th
                            key={`dept-summary-head-${column.key}`}
                            style={{
                              textAlign: 'center',
                              padding: '12px 10px',
                              border: '1px solid #9ca3af',
                              color: '#000000',
                              fontWeight: 800,
                              backgroundColor: '#f3f4f6',
                            }}
                          >
                            {column.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {departmentStageSummaryRows.map((row, index) => {
                        const rowTextColor =
                          DEPARTMENT_SUMMARY_ROW_TEXT_COLORS[
                            index % DEPARTMENT_SUMMARY_ROW_TEXT_COLORS.length
                          ]
                        const zebraBg =
                          index % 2 === 0
                            ? 'var(--theme-elevation-0, var(--theme-bg))'
                            : 'var(--theme-elevation-50)'
                        const valueCellStyle: React.CSSProperties = {
                          textAlign: 'center',
                          padding: '14px 10px',
                          color: rowTextColor,
                          fontWeight: 800,
                          fontSize: '1.65rem',
                          lineHeight: 1.15,
                        }

                        return (
                          <tr key={`dept-summary-${row.departmentName}`}>
                            <td
                              style={{
                                position: 'sticky',
                                left: 0,
                                zIndex: 1,
                                padding: '14px 12px',
                                backgroundColor: zebraBg,
                                fontWeight: 800,
                                color: rowTextColor,
                                fontSize: '14px',
                                letterSpacing: '1px',
                                textTransform: 'uppercase',
                              }}
                            >
                              {row.departmentName}
                            </td>
                            {visibleStageColumns.map((column) => (
                              <td key={`${row.departmentName}-${column.key}`} style={valueCellStyle}>
                                {getDepartmentSummaryAmountByColumn(row, column.key).toLocaleString('en-IN')}
                              </td>
                            ))}
                          </tr>
                        )
                      })}
                      <tr key="dept-summary-total-row" style={{ backgroundColor: '#0f172a' }}>
                        <td
                          style={{
                            position: 'sticky',
                            left: 0,
                            zIndex: 1,
                            padding: '14px 12px',
                            backgroundColor: '#0f172a',
                            fontWeight: 900,
                            color: '#f8fafc',
                            fontSize: '14px',
                            letterSpacing: '1px',
                            textTransform: 'uppercase',
                          }}
                        >
                          TOTAL
                        </td>
                        {visibleStageColumns.map((column) => (
                          <td
                            key={`dept-total-${column.key}`}
                            style={{
                              textAlign: 'center',
                              padding: '14px 10px',
                              color: '#f8fafc',
                              fontWeight: 900,
                              fontSize: '1.65rem',
                              lineHeight: 1.15,
                              backgroundColor: '#0f172a',
                            }}
                          >
                            {getDepartmentSummaryAmountByColumn(
                              departmentStageSummaryTotalRow,
                              column.key,
                            ).toLocaleString('en-IN')}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {activeBranchStatus !== 'ordered' && employeeStatusTotals.length > 0 && (
                <div className="employee-updater-section">
                  <div className="employee-updater-title">{activeUpdaterLabel}</div>
                  <div className="employee-updater-table-wrap">
                    <table className="employee-updater-table">
                      <thead>
                        <tr>
                          <th style={{ textAlign: 'left' }}>NAME</th>
                          <th style={{ textAlign: 'right' }}>TOTAL AMOUNT</th>
                          {reportDepartmentsOrdered.map((dept) => (
                            <th key={dept.name} style={{ textAlign: 'right' }}>
                              {dept.name.toUpperCase()}
                            </th>
                          ))}
                          {branchOrderedTotals.map((branch) => (
                            <th key={branch.branchName} style={{ textAlign: 'right' }}>
                              {branch.branchName.substring(0, 3).toUpperCase()}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {employeeStatusTotals.map((employee) => {
                          const isActive = selectedUpdater === employee.name
                          return (
                            <tr
                              key={employee.name}
                              className={`employee-updater-clickable-row${isActive ? ' employee-updater-row--active' : ''}`}
                              onClick={() =>
                                setSelectedUpdater((prev) => (prev === employee.name ? '' : employee.name))
                              }
                              onKeyDown={(event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                  event.preventDefault()
                                  setSelectedUpdater((prev) =>
                                    prev === employee.name ? '' : employee.name,
                                  )
                                }
                              }}
                              tabIndex={0}
                              role="button"
                              aria-pressed={isActive}
                            >
                              <td
                                className="employee-updater-name"
                                style={{ textAlign: 'left' }}
                              >
                                {employee.name}
                              </td>
                              <td
                                className="employee-updater-amount"
                                style={{ textAlign: 'right' }}
                              >
                                {employee.amount.toLocaleString('en-IN')}
                              </td>
                              {reportDepartmentsOrdered.map((dept) => {
                                const amt = employee.departmentAmounts?.[dept.name] || 0
                                return (
                                  <td
                                    key={dept.name}
                                    className="employee-updater-branch-amount"
                                    style={{ textAlign: 'right' }}
                                  >
                                    {amt > 0 ? amt.toLocaleString('en-IN') : '-'}
                                  </td>
                                )
                              })}
                              {branchOrderedTotals.map((branch) => {
                                const amt = employee.branchAmounts?.[branch.branchName] || 0
                                return (
                                  <td
                                    key={branch.branchName}
                                    className="employee-updater-branch-amount"
                                    style={{ textAlign: 'right' }}
                                  >
                                    {amt > 0 ? amt.toLocaleString('en-IN') : '-'}
                                  </td>
                                )
                              })}
                            </tr>
                          )
                        })}
                        {/* Totals Row */}
                        <tr style={{ borderTop: '2px solid rgba(148, 163, 184, 0.4)' }}>
                          <td
                            className="employee-updater-name"
                            style={{ textAlign: 'left', color: '#fbbf24', backgroundColor: '#0f172a' }}
                          >
                            TOTAL
                          </td>
                          <td
                            className="employee-updater-amount"
                            style={{ textAlign: 'right', color: '#fbbf24', backgroundColor: '#0f172a' }}
                          >
                            {employeeStatusTotals.reduce((sum, e) => sum + e.amount, 0).toLocaleString('en-IN')}
                          </td>
                          {reportDepartmentsOrdered.map((dept) => {
                            const totalDeptAmt = employeeStatusTotals.reduce(
                              (sum, e) => sum + (e.departmentAmounts?.[dept.name] || 0),
                              0,
                            )
                            return (
                              <td
                                key={`total-dept-${dept.name}`}
                                className="employee-updater-branch-amount"
                                style={{ textAlign: 'right', color: '#fbbf24', backgroundColor: '#0f172a' }}
                              >
                                {totalDeptAmt > 0 ? totalDeptAmt.toLocaleString('en-IN') : '-'}
                              </td>
                            )
                          })}
                          {branchOrderedTotals.map((branch) => {
                            const totalBranchAmt = employeeStatusTotals.reduce(
                              (sum, e) => sum + (e.branchAmounts?.[branch.branchName] || 0),
                              0,
                            )
                            return (
                              <td
                                key={`total-branch-${branch.branchName}`}
                                className="employee-updater-branch-amount"
                                style={{ textAlign: 'right', color: '#fbbf24', backgroundColor: '#0f172a' }}
                              >
                                {totalBranchAmt > 0 ? totalBranchAmt.toLocaleString('en-IN') : '-'}
                              </td>
                            )
                          })}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div
                className="table-title"
                style={{
                  marginTop: '10px',
                  marginBottom: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '15px',
                }}
              >
                <h3 style={{ margin: 0, color: 'var(--theme-text-primary, var(--theme-text))' }}>
                  Product Order Details
                </h3>
              </div>

              <div className="tables-with-sidebar">
                <div className="tables-main">
                  <div className="details-table">
                {Object.entries(tableGroupedDetails).map(([dept, categories]) => {
                      // Calculate Department Totals
                      const deptItems = Object.values(categories).flat()
                      // Items are already processed
                      const filteredDeptItems = deptItems

                      const departmentTotalsByColumn = visibleStageColumns.reduce(
                        (acc, column) => {
                          acc[column.key] = filteredDeptItems.reduce(
                            (sum, item) => sum + item[column.qtyKey] * item.price,
                            0,
                          )
                          return acc
                        },
                        {} as Record<StageColumnKey, number>,
                      )
                      const departmentTotalCellStyle: React.CSSProperties = {
                        textAlign: 'center',
                        fontWeight: 800,
                        fontSize: '1.9rem',
                        color: '#fbbf24',
                        borderTop: '1px solid var(--theme-elevation-250)',
                        borderBottom: '1px solid var(--theme-elevation-250)',
                      }

                      // Don't render dept if empty after filter? (Optional, but user might want to see empty headers)
                      // If "All Branches" and filter hides everything, maybe hide dept.
                      if (filteredDeptItems.length === 0) return null

                      return (
                        <div key={dept} className="table-container" style={{ marginBottom: '18px' }}>
                          <table
                            className="report-table"
                            style={detailsTableStyle}
                          >
                            {renderDetailsTableColGroup(`${dept}-details`)}
                            <tbody>
                          {/* Department Header Row */}
                          <tr style={{ backgroundColor: 'var(--theme-elevation-50)' }}>
                            <td
                              style={{
                                padding: '10px 12px',
                                fontWeight: '800',
                                color: '#fbbf24',
                                fontSize: '14px',
                                textAlign: 'left',
                                letterSpacing: '1px',
                                borderTop: '1px solid var(--theme-elevation-250)',
                                borderBottom: '1px solid var(--theme-elevation-250)',
                                textTransform: 'uppercase',
                              }}
                            >
                              {dept}
                            </td>
                            <td
                              style={{
                                padding: '10px 8px',
                                borderTop: '1px solid var(--theme-elevation-250)',
                                borderBottom: '1px solid var(--theme-elevation-250)',
                              }}
                            />
                            {visibleStageColumns.map((column) => (
                              <td key={`${dept}-total-${column.key}`} style={departmentTotalCellStyle}>
                                {departmentTotalsByColumn[column.key].toLocaleString('en-IN')}
                              </td>
                            ))}
                            <td
                              style={{
                                borderTop: '1px solid var(--theme-elevation-250)',
                                borderBottom: '1px solid var(--theme-elevation-250)',
                              }}
                            />
                          </tr>

                          {Object.entries(categories).map(([category, items]) => {
                            // Items are already processed in groupedDetails
                            const filteredItems = items

                            if (filteredItems.length === 0) return null

                            const categoryTotalsByColumn = visibleStageColumns.reduce(
                              (acc, column) => {
                                acc[column.key] = filteredItems.reduce(
                                  (sum, item) => sum + item[column.qtyKey] * item.price,
                                  0,
                                )
                                return acc
                              },
                              {} as Record<StageColumnKey, number>,
                            )
                            const categoryTotalCellStyle: React.CSSProperties = {
                              textAlign: 'center',
                              fontWeight: 800,
                              fontSize: '1.8rem',
                              color: '#38bdf8',
                              borderTop: '1px solid var(--theme-elevation-250)',
                              borderBottom: '1px solid var(--theme-elevation-250)',
                            }

                            return (
                              <React.Fragment key={category}>
                                {renderDetailsMetricHeaderRow(`${dept}-${category}-metric-header`)}
                                {/* Category Header Row */}
                                <tr style={{ backgroundColor: 'var(--theme-elevation-100)' }}>
                                  <td
                                    style={{
                                      padding: '8px 12px',
                                      fontWeight: 'bold',
                                      color: '#38bdf8',
                                      fontSize: '14px',
                                      textAlign: 'left',
                                      letterSpacing: '0.5px',
                                      borderTop: '1px solid var(--theme-elevation-250)',
                                      borderBottom: '1px solid var(--theme-elevation-250)',
                                    }}
                                  >
                                    {category}
                                  </td>
                                  <td
                                    style={{
                                      padding: '8px',
                                      borderTop: '1px solid var(--theme-elevation-250)',
                                      borderBottom: '1px solid var(--theme-elevation-250)',
                                    }}
                                  />
                                  {visibleStageColumns.map((column) => (
                                    <td key={`${dept}-${category}-total-${column.key}`} style={categoryTotalCellStyle}>
                                      {categoryTotalsByColumn[column.key].toLocaleString('en-IN')}
                                    </td>
                                  ))}
                                  <td
                                    style={{
                                      borderTop: '1px solid var(--theme-elevation-250)',
                                      borderBottom: '1px solid var(--theme-elevation-250)',
                                    }}
                                  />
                                </tr>

                                {/* Items for this Category */}
                                {/* Items for this Category */}
                                {filteredItems.map((item, idx) => (
                                  <tr
                                    key={`${dept}-${category}-${idx}`}
                                    onClick={() =>
                                      !selectedInvoice && setSelectedDetailProduct(item)
                                    }
                                    style={{ cursor: !selectedInvoice ? 'pointer' : 'default' }}
                                  >
                                    <td
                                      style={{
                                        maxWidth: '180px',
                                        whiteSpace: 'normal',
                                        fontSize: '16px',
                                        padding: '12px 8px',
                                      }}
                                    >
                                      <div style={{ fontWeight: 700 }}>{item.productName}</div>
                                    </td>

                                    <td
                                      style={{
                                        textAlign: 'right',
                                        fontSize: '0.8rem',
                                        padding: '12px 8px',
                                      }}
                                    >
                                      {item.price}
                                    </td>
                                    {visibleStageColumns.map((column) => {
                                      const currentQty = Number(item[column.qtyKey] || 0)

                                      if (column.isDifference) {
                                        return (
                                          <td
                                            key={`${dept}-${category}-${idx}-${column.key}`}
                                            style={{
                                              textAlign: 'center',
                                              fontSize: '0.8rem',
                                              padding: '12px 8px',
                                            }}
                                          >
                                            <div
                                              style={{
                                                fontWeight: '700',
                                                fontSize: '1.2rem',
                                                color: getDifColor(currentQty),
                                              }}
                                            >
                                              {formatQty(currentQty)}
                                            </div>
                                          </td>
                                        )
                                      }

                                      const currentTime = column.timeKey ? item[column.timeKey] : undefined
                                      const targetQty = column.targetQtyKey
                                        ? Number(item[column.targetQtyKey] || 0)
                                        : 0
                                      const updaterName =
                                        column.key === 'rec'
                                          ? formatUpdaterName(
                                              (column.updaterKey && item[column.updaterKey]) ||
                                                item.ordUpdatedByName,
                                            )
                                          : formatUpdaterName(
                                              column.updaterKey ? item[column.updaterKey] : undefined,
                                            )

                                      return (
                                        <td
                                          key={`${dept}-${category}-${idx}-${column.key}`}
                                          style={{
                                            textAlign: 'center',
                                            fontSize: '0.8rem',
                                            padding: '12px 8px',
                                            ...(column.targetQtyKey
                                              ? getStatusCellStyle(currentQty, targetQty, currentTime)
                                              : {}),
                                          }}
                                        >
                                          <div
                                            style={
                                              column.targetQtyKey
                                                ? getStatusQtyStyle(currentQty, targetQty, currentTime)
                                                : { fontWeight: '700', fontSize: '1.2rem' }
                                            }
                                          >
                                            {formatQty(currentQty)}
                                          </div>
                                          <div
                                            style={
                                              column.targetQtyKey
                                                ? {
                                                    fontWeight: '600',
                                                    ...getStatusTimeStyle(currentQty, targetQty, currentTime),
                                                  }
                                                : {
                                                    fontSize: '0.8rem',
                                                    fontWeight: '600',
                                                    color: 'var(--theme-elevation-450)',
                                                  }
                                            }
                                          >
                                            {formatTime(currentTime)}
                                          </div>
                                          <div
                                            style={{
                                              fontSize: '0.72rem',
                                              fontWeight: 600,
                                              color: 'var(--theme-elevation-500)',
                                            }}
                                          >
                                            {updaterName}
                                          </div>
                                        </td>
                                      )
                                    })}
                                    <td
                                      style={{ textAlign: 'center', padding: '10px 6px' }}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {(() => {
                                        const matchingItems = (data?.details || []).filter(
                                          (d) =>
                                            d.productName === item.productName &&
                                            d.categoryName === item.categoryName &&
                                            d.departmentName === item.departmentName &&
                                            (!selectedInvoice || d.invoiceNumber === selectedInvoice),
                                        )
                                        if (matchingItems.length === 1 && matchingItems[0].orderId) {
                                          const singleItem = matchingItems[0]
                                          const ver =
                                            singleItem.verification ||
                                            parseItemVerification(singleItem.verificationJson)
                                          const mgrStatus = ver?.manager?.status || 'pending'
                                          const accStatus = ver?.accountant?.status || 'pending'
                                          const watStatus = ver?.watcher?.status || 'pending'
                                          return (
                                            <div
                                              className="verification-cell-container"
                                              onClick={() => openVerificationModal(singleItem)}
                                              title="Click to view/update 3-Step Verification"
                                              style={{ cursor: 'pointer' }}
                                            >
                                              <div
                                                className="verification-chips"
                                                style={{
                                                  display: 'flex',
                                                  gap: '3px',
                                                  justifyContent: 'center',
                                                  flexWrap: 'wrap',
                                                }}
                                              >
                                                <span
                                                  className={`ver-chip ver-${mgrStatus} ${!verificationSettings.requireManager ? 'ver-disabled' : ''}`}
                                                >
                                                  {mgrStatus === 'verified'
                                                    ? '✓'
                                                    : mgrStatus === 'rejected'
                                                      ? '✕'
                                                      : mgrStatus === 'skipped'
                                                        ? '↷'
                                                        : '○'}{' '}
                                                  Mgr
                                                </span>
                                                <span
                                                  className={`ver-chip ver-${accStatus} ${!verificationSettings.requireAccountant ? 'ver-disabled' : ''}`}
                                                >
                                                  {accStatus === 'verified'
                                                    ? '✓'
                                                    : accStatus === 'rejected'
                                                      ? '✕'
                                                      : accStatus === 'skipped'
                                                        ? '↷'
                                                        : '○'}{' '}
                                                  Acc
                                                </span>
                                                <span
                                                  className={`ver-chip ver-${watStatus} ${!verificationSettings.requireWatcher ? 'ver-disabled' : ''}`}
                                                >
                                                  {watStatus === 'verified'
                                                    ? '✓'
                                                    : watStatus === 'rejected'
                                                      ? '✕'
                                                      : watStatus === 'skipped'
                                                        ? '↷'
                                                        : '○'}{' '}
                                                  Wat
                                                </span>
                                              </div>
                                            </div>
                                          )
                                        }

                                        const statuses = matchingItems.map((m) => {
                                          const v = m.verification || parseItemVerification(m.verificationJson)
                                          return v?.overallStatus || 'pending'
                                        })
                                        const verifiedCount = statuses.filter((s) => s === 'verified').length
                                        const aggStatus = statuses.some((s) => s === 'rejected')
                                          ? 'rejected'
                                          : statuses.length > 0 && verifiedCount === statuses.length
                                            ? 'verified'
                                            : statuses.some((s) => s === 'verified' || s === 'partially_verified')
                                              ? 'partially_verified'
                                              : 'pending'
                                        const badgeClass =
                                          aggStatus === 'verified'
                                            ? 'ver-verified'
                                            : aggStatus === 'rejected'
                                              ? 'ver-rejected'
                                              : aggStatus === 'partially_verified'
                                                ? 'ver-skipped'
                                                : 'ver-pending'
                                        const badgeLabel =
                                          aggStatus === 'verified'
                                            ? 'Verified'
                                            : aggStatus === 'rejected'
                                              ? 'Rejected'
                                              : aggStatus === 'partially_verified'
                                                ? `Partial (${verifiedCount}/${statuses.length})`
                                                : `Pending (${statuses.length})`
                                        return (
                                          <button
                                            type="button"
                                            className={`ver-role-action-btn ${badgeClass}`}
                                            onClick={() => setSelectedDetailProduct(item)}
                                            title="Open branch details to verify each product"
                                          >
                                            {badgeLabel}
                                          </button>
                                        )
                                      })()}
                                    </td>
                                  </tr>
                                ))}
                              </React.Fragment>
                            )
                          })}
                            </tbody>
                          </table>
                        </div>
                      )
                    })}
                {Object.keys(tableGroupedDetails).length === 0 && (
                  <div className="table-container">
                    <table
                      className="report-table"
                      style={detailsTableStyle}
                    >
                      <tbody>
                        <tr>
                          <td
                            colSpan={3 + visibleStageColumns.length}
                            style={{ textAlign: 'center', padding: '20px' }}
                          >
                            No items found.
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="table-container summary-table" style={{ marginTop: '40px' }}>
                <table className="report-table">
                  <thead>
                    <tr>
                      <th style={{ minWidth: '150px', position: 'sticky', left: 0, zIndex: 2 }}>
                        METRIC
                      </th>
                      {data.stats.map((row) => (
                        <th key={row.branchName} style={{ textAlign: 'center' }}>
                          {row.branchName.substring(0, 3).toUpperCase()}
                        </th>
                      ))}
                      <th style={{ textAlign: 'center', minWidth: '100px', fontWeight: 'bold' }}>
                        TOTAL
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Stock Orders Row */}
                    <tr>
                      <td
                        style={{
                          fontWeight: '600',
                          position: 'sticky',
                          left: 0,
                          backgroundColor: 'var(--theme-elevation-50)',
                          zIndex: 1,
                          borderRight: '1px solid var(--theme-elevation-200)',
                        }}
                      >
                        Stock Orders
                      </td>
                      {data.stats.map((row) => (
                        <td key={row.branchName} style={{ textAlign: 'center' }}>
                          {row.stockOrders}
                        </td>
                      ))}
                      <td style={{ textAlign: 'center', fontWeight: 'bold' }}>
                        {data.totals.stockOrders}
                      </td>
                    </tr>

                    {/* Live Orders Row */}
                    <tr>
                      <td
                        style={{
                          fontWeight: '600',
                          position: 'sticky',
                          left: 0,
                          backgroundColor: 'var(--theme-elevation-50)',
                          zIndex: 1,
                          borderRight: '1px solid var(--theme-elevation-200)',
                        }}
                      >
                        Live Orders
                      </td>
                      {data.stats.map((row) => (
                        <td key={row.branchName} style={{ textAlign: 'center' }}>
                          {row.liveOrders}
                        </td>
                      ))}
                      <td style={{ textAlign: 'center', fontWeight: 'bold' }}>
                        {data.totals.liveOrders}
                      </td>
                    </tr>

                    {/* Total Orders Row */}
                    <tr
                      style={{
                        backgroundColor: 'var(--theme-elevation-100)',
                        fontWeight: 'bold',
                      }}
                    >
                      <td
                        style={{
                          position: 'sticky',
                          left: 0,
                          backgroundColor: 'var(--theme-elevation-100)',
                          zIndex: 1,
                          borderRight: '1px solid var(--theme-elevation-200)',
                        }}
                      >
                        Total Orders
                      </td>
                      {data.stats.map((row) => (
                        <td key={row.branchName} style={{ textAlign: 'center' }}>
                          {row.totalOrders}
                        </td>
                      ))}
                      <td style={{ textAlign: 'center', fontWeight: 'bold' }}>
                        {data.totals.totalOrders}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div style={{ marginBottom: '20px', marginTop: '30px' }}>
                <StockOrderGraph
                  items={
                    selectedInvoice
                      ? data.details.filter((item) => item.invoiceNumber === selectedInvoice)
                      : data.details
                  }
                />
              </div>
                </div>

                <div className="report-sidebar">
                  <div className="order-list">
                    {invoiceList.map((inv) => (
                      <div
                        key={inv.invoice}
                        className={`order-card ${selectedInvoice === inv.invoice ? 'active' : ''}`}
                        onClick={() =>
                          setSelectedInvoice((prev) => (prev === inv.invoice ? '' : inv.invoice))
                        }
                      >
                        <div className="card-header">
                          <h4>{inv.invoice}</h4>
                          {(inv.discountPercentage || 0) > 0 && (
                            <span className="card-discount-badge">
                              {inv.discountPercentage}% OFF
                            </span>
                          )}
                        </div>
                        <div className="card-row">
                          <span className="value">Ord: {formatCardDate(inv.createdAt)}</span>
                        </div>
                        <div className="card-row">
                          <span className="value">
                            Del: {formatCardDate(inv.deliveryDate) || 'N/A'}
                          </span>
                        </div>
                        <div className="card-row amount" style={{ justifyContent: 'space-between' }}>
                          <span className="value" style={{ color: 'var(--theme-success-500)' }}>
                            Amt: ₹ {(inv.amount ?? 0).toLocaleString('en-IN')}
                          </span>
                          <button
                            type="button"
                            className="card-invoice-btn"
                            onClick={(e) => {
                              e.stopPropagation()
                              setInvoiceModalTarget({
                                invoice: inv.invoice,
                                branchId: inv.branchId || '',
                              })
                              setInvoiceModalOpen(true)
                            }}
                            title={`Open Factory Tax Invoice for ${inv.invoice}`}
                          >
                            <FileText size={12} />
                            <span>Invoice</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {selectedDetailProduct && data?.details && (
        <ProductDetailPopup
          product={selectedDetailProduct}
          allDetails={data.details}
          verificationSettings={verificationSettings}
          onVerifyItem={openVerificationModal}
          onClose={() => setSelectedDetailProduct(null)}
        />
      )}
      <StockOrderInvoiceModal
        isOpen={invoiceModalOpen}
        onClose={() => setInvoiceModalOpen(false)}
        initialInvoice={invoiceModalTarget.invoice}
        initialBranchId={invoiceModalTarget.branchId}
        startDate={startDate ? toLocalDateStr(startDate) : ''}
        endDate={endDate ? toLocalDateStr(endDate) : ''}
        department={selectedDept}
        category={selectedCat}
        product={selectedProd}
        orderType={selectedOrderType}
        branches={branches.map((b: any) => ({
          id: String(b.id),
          name: String(b.name || 'Unknown'),
          factoryDiscountPercentage: Number(b.factoryDiscountPercentage || 0),
        }))}
        invoiceOptions={invoiceList.map((inv) => ({
          invoice: inv.invoice,
          branchId: inv.branchId,
          branchName: inv.branchName,
          discountPercentage: inv.discountPercentage,
        }))}
      />

      {showVerificationModal && verificationModalItem && (
        <div className="stock-ver-modal-overlay" onClick={() => setShowVerificationModal(false)}>
          <div
            className="stock-ver-modal-content"
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--theme-elevation-200)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={22} color="#10b981" />
                <h3 style={{ margin: 0, fontSize: '1.2rem' }}>3-Step Verification & Remarks</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowVerificationModal(false)}
                style={{ background: 'transparent', border: 'none', fontSize: '1.5rem', cursor: 'pointer', color: 'var(--theme-text-secondary)' }}
              >
                &times;
              </button>
            </div>

            <div style={{ background: 'var(--theme-elevation-50)', padding: '12px', borderRadius: '8px', marginBottom: '16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', fontSize: '0.85rem' }}>
              <div>
                <span style={{ color: 'var(--theme-text-secondary)', display: 'block' }}>Invoice No:</span>
                <strong>{verificationModalItem.invoiceNumber || 'N/A'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--theme-text-secondary)', display: 'block' }}>Branch:</span>
                <strong>{verificationModalItem.branchName}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--theme-text-secondary)', display: 'block' }}>Product:</span>
                <strong>{verificationModalItem.productName}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--theme-text-secondary)', display: 'block' }}>Overall Status:</span>
                <strong style={{ textTransform: 'capitalize' }}>
                  {(verificationModalItem.verification?.overallStatus || 'pending').replace('_', ' ')}
                </strong>
              </div>
            </div>

            {isAdmin && (
              <div className="verification-step-tabs">
                {(['manager', 'accountant', 'watcher'] as const).map((stepKey) => {
                  const stepLabel =
                    stepKey === 'manager'
                      ? '1. Manager'
                      : stepKey === 'accountant'
                        ? '2. Accountant'
                        : '3. Watcher'
                  const stepData = verificationModalItem.verification?.[stepKey]
                  const status = stepData?.status || 'pending'
                  const isRequired =
                    stepKey === 'manager'
                      ? verificationSettings.requireManager
                      : stepKey === 'accountant'
                        ? verificationSettings.requireAccountant
                        : verificationSettings.requireWatcher

                  return (
                    <button
                      key={stepKey}
                      type="button"
                      className={`step-tab-btn ${activeStepTab === stepKey ? 'active' : ''}`}
                      onClick={() => setActiveStepTab(stepKey)}
                    >
                      <span className="step-status-icon">
                        {status === 'verified' ? '✓' : status === 'rejected' ? '✕' : status === 'skipped' ? '↷' : '○'}
                      </span>
                      <span>{stepLabel}</span>
                      {!isRequired && <span style={{ fontSize: '0.7rem', opacity: 0.6 }}>(Optional)</span>}
                    </button>
                  )
                })}
              </div>
            )}

            {(['manager', 'accountant', 'watcher'] as const).map((stepKey) => {
              if (isAdmin && activeStepTab !== stepKey) return null
              if (!isAdmin) {
                if (userRole === 'manager' && stepKey !== 'manager') return null
                if (userRole === 'account' && stepKey !== 'accountant') return null
                if (userRole === 'watcher' && stepKey !== 'watcher') return null
              }

              const stepTitle =
                stepKey === 'manager'
                  ? 'Step 1: Manager Approval & Verification'
                  : stepKey === 'accountant'
                    ? 'Step 2: Accountant / Office Admin Verification'
                    : 'Step 3: Watcher Verification'
              const stepData = verificationModalItem.verification?.[stepKey]
              const currentStatus = stepData?.status || 'pending'
              const canEditThisStep =
                isAdmin ||
                (stepKey === 'accountant' && userRole === 'account') ||
                (stepKey === 'watcher' && userRole === 'watcher') ||
                (stepKey === 'manager' && userRole === 'manager')

              const isStepLocked =
                !isAdmin &&
                verificationSettings.flowType !== 'any' &&
                ((stepKey === 'accountant' &&
                  verificationSettings.requireManager &&
                  verificationModalItem.verification?.manager?.status !== 'verified' &&
                  verificationModalItem.verification?.manager?.status !== 'skipped') ||
                  (stepKey === 'watcher' &&
                    verificationSettings.requireAccountant &&
                    verificationModalItem.verification?.accountant?.status !== 'verified' &&
                    verificationModalItem.verification?.accountant?.status !== 'skipped'))

              return (
                <div key={stepKey} className="verification-step-card">
                  <div className="step-card-header">
                    <span className="step-title">{stepTitle}</span>
                    <span className={`ver-chip ver-${currentStatus}`}>{currentStatus}</span>
                  </div>

                  {isStepLocked && (
                    <div
                      style={{
                        padding: '10px 14px',
                        background: 'rgba(245, 158, 11, 0.1)',
                        border: '1px solid rgba(245, 158, 11, 0.3)',
                        borderRadius: '6px',
                        color: '#f59e0b',
                        fontSize: '0.85rem',
                        marginBottom: '14px',
                      }}
                    >
                      🔒 <strong>Step Locked:</strong>{' '}
                      {stepKey === 'accountant'
                        ? 'Step 1 (Manager) must be verified or skipped before Accountant verification can proceed.'
                        : 'Step 2 (Accountant / Office Admin) must be verified or skipped before Watcher verification can proceed.'}
                    </div>
                  )}

                  {stepData?.verifiedByName && (
                    <div className="step-meta-info">
                      Updated by <strong>{stepData.verifiedByName}</strong> ({stepData.verifiedByRole || 'Admin'})
                      {stepData.verifiedAt
                        ? ` on ${new Date(stepData.verifiedAt).toLocaleString('en-IN')}`
                        : ''}
                    </div>
                  )}

                  <div style={{ marginBottom: '12px' }}>
                    <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '6px', fontWeight: 600 }}>
                      Remarks / Notes for {stepKey}:
                    </label>
                    <textarea
                      className="step-textarea"
                      rows={3}
                      placeholder={`Enter ${stepKey} remarks, observations, or verification notes...`}
                      value={stepNotes[stepKey]}
                      onChange={(e) => setStepNotes({ ...stepNotes, [stepKey]: e.target.value })}
                      disabled={!canEditThisStep || isStepLocked || isSubmittingVerification}
                    />
                  </div>

                  {isAdmin && (
                    <div style={{ marginBottom: '12px' }}>
                      <label style={{ display: 'block', fontSize: '0.8rem', marginBottom: '4px', color: 'var(--theme-text-secondary)' }}>
                        Skip Reason (required if skipping step):
                      </label>
                      <input
                        type="text"
                        placeholder="Reason for skipping this step..."
                        value={stepSkipReason[stepKey]}
                        onChange={(e) => setStepSkipReason({ ...stepSkipReason, [stepKey]: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '6px 10px',
                          borderRadius: '4px',
                          border: '1px solid var(--theme-elevation-250)',
                          background: 'var(--theme-elevation-0)',
                          color: 'var(--theme-text-primary)',
                          fontSize: '0.85rem',
                        }}
                      />
                    </div>
                  )}

                  {canEditThisStep && !isStepLocked && verificationModalItem.orderId && (
                    <div className="step-actions">
                      <button
                        type="button"
                        className="ver-btn ver-btn--reject"
                        onClick={() =>
                          handleVerificationSubmit(
                            verificationModalItem.orderId!,
                            stepKey,
                            'rejected',
                            verificationModalItem.itemId,
                            verificationModalItem.itemIndex,
                          )
                        }
                        disabled={isSubmittingVerification}
                      >
                        <XCircle size={15} /> Flag / Reject
                      </button>

                      {isAdmin && (
                        <button
                          type="button"
                          className="ver-btn ver-btn--skip"
                          onClick={() => {
                            if (!stepSkipReason[stepKey]?.trim()) {
                              alert('Please enter a skip reason first.')
                              return
                            }
                            handleVerificationSubmit(
                              verificationModalItem.orderId!,
                              stepKey,
                              'skipped',
                              verificationModalItem.itemId,
                              verificationModalItem.itemIndex,
                            )
                          }}
                          disabled={isSubmittingVerification}
                        >
                          <SkipForward size={15} /> Skip Step
                        </button>
                      )}

                      <button
                        type="button"
                        className="ver-btn ver-btn--approve"
                        onClick={() =>
                          handleVerificationSubmit(
                            verificationModalItem.orderId!,
                            stepKey,
                            'verified',
                            verificationModalItem.itemId,
                            verificationModalItem.itemIndex,
                          )
                        }
                        disabled={isSubmittingVerification}
                      >
                        <CheckCircle2 size={15} /> Verify & Approve
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

const ProductDetailPopup = ({
  product,
  allDetails,
  verificationSettings,
  onVerifyItem,
  onClose,
}: {
  product: DetailItem
  allDetails: DetailItem[]
  verificationSettings: {
    flowType: 'sequential' | 'any'
    requireAccountant: boolean
    requireWatcher: boolean
    requireManager: boolean
  }
  onVerifyItem: (item: DetailItem) => void
  onClose: () => void
}) => {
  const branchDetails = allDetails.filter(
    (d) =>
      d.productName === product.productName &&
      d.categoryName === product.categoryName &&
      d.departmentName === product.departmentName,
  )

  return (
    <div className="popup-overlay" onClick={onClose}>
      <div className="popup-container" onClick={(e) => e.stopPropagation()}>
        <div className="popup-header">
          <h2>{product.productName}</h2>
          <button onClick={onClose}>CLOSE</button>
        </div>

        <div className="popup-body">
          <table className="report-table">
            <thead>
              <tr>
                <th style={{ width: '25%' }}>Branch Name</th>
                <th style={{ textAlign: 'center', width: '60px' }}>PRC</th>
                <th style={{ textAlign: 'center', width: '60px' }}>ORD</th>
                <th style={{ textAlign: 'center', width: '60px' }}>SNT</th>
                <th style={{ textAlign: 'center', width: '60px' }}>CON</th>
                <th style={{ textAlign: 'center', width: '60px' }}>PIC</th>
                <th style={{ textAlign: 'center', width: '60px' }}>REC</th>
                <th style={{ textAlign: 'center', width: '60px' }}>DIF</th>
                <th style={{ textAlign: 'center', width: '130px' }}>VER</th>
              </tr>
            </thead>
            <tbody>
              {branchDetails.map((item, idx) => (
                <tr key={idx}>
                  <td>
                    <div style={{ fontWeight: 600, padding: '12px 8px' }}>{item.branchName}</div>
                    <div style={{ fontSize: '10px', color: 'var(--theme-text-secondary, var(--theme-elevation-600))', padding: '0 8px' }}>
                      {item.invoiceNumber}
                    </div>
                  </td>
                  <td style={{ textAlign: 'center', padding: '12px 8px' }}>{item.price}</td>

                  {/* ORD */}
                  <td style={{ textAlign: 'center', padding: '12px 8px' }}>
                    <div style={{ fontWeight: '700', fontSize: '1.2rem' }}>
                      {formatQty(item.ordQty)}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--theme-elevation-450)' }}>
                      {formatTime(item.ordTime)}
                    </div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--theme-elevation-500)' }}>
                      {formatUpdaterName(item.ordUpdatedByName)}
                    </div>
                  </td>

                  {/* SNT */}
                  <td
                    style={{
                      textAlign: 'center',
                      padding: '12px 8px',
                      ...getStatusCellStyle(item.sntQty, item.ordQty, item.sntTime),
                    }}
                  >
                    <div
                      style={{
                        ...getStatusQtyStyle(item.sntQty, item.ordQty, item.sntTime),
                      }}
                    >
                      {formatQty(item.sntQty)}
                    </div>
                    <div
                      style={{
                        fontWeight: '600',
                        ...getStatusTimeStyle(item.sntQty, item.ordQty, item.sntTime),
                      }}
                    >
                      {formatTime(item.sntTime)}
                    </div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--theme-elevation-500)' }}>
                      {formatUpdaterName(item.sntUpdatedByName)}
                    </div>
                  </td>

                  {/* CON */}
                  <td
                    style={{
                      textAlign: 'center',
                      padding: '12px 8px',
                      ...getStatusCellStyle(item.conQty, item.sntQty, item.conTime),
                    }}
                  >
                    <div
                      style={{
                        ...getStatusQtyStyle(item.conQty, item.sntQty, item.conTime),
                      }}
                    >
                      {formatQty(item.conQty)}
                    </div>
                    <div
                      style={{
                        fontWeight: '600',
                        ...getStatusTimeStyle(item.conQty, item.sntQty, item.conTime),
                      }}
                    >
                      {formatTime(item.conTime)}
                    </div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--theme-elevation-500)' }}>
                      {formatUpdaterName(item.conUpdatedByName)}
                    </div>
                  </td>

                  {/* PIC */}
                  <td
                    style={{
                      textAlign: 'center',
                      ...getStatusCellStyle(item.picQty, item.conQty, item.picTime),
                    }}
                  >
                    <div
                      style={{
                        ...getStatusQtyStyle(item.picQty, item.conQty, item.picTime),
                      }}
                    >
                      {formatQty(item.picQty)}
                    </div>
                    <div
                      style={{
                        fontWeight: '600',
                        ...getStatusTimeStyle(item.picQty, item.conQty, item.picTime),
                      }}
                    >
                      {formatTime(item.picTime)}
                    </div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--theme-elevation-500)' }}>
                      {formatUpdaterName(item.picUpdatedByName)}
                    </div>
                  </td>

                  {/* REC */}
                  <td
                    style={{
                      textAlign: 'center',
                      ...getStatusCellStyle(item.recQty, item.picQty, item.recTime),
                    }}
                  >
                    <div
                      style={{
                        ...getStatusQtyStyle(item.recQty, item.picQty, item.recTime),
                      }}
                    >
                      {formatQty(item.recQty)}
                    </div>
                    <div
                      style={{
                        fontWeight: '600',
                        ...getStatusTimeStyle(item.recQty, item.picQty, item.recTime),
                      }}
                    >
                      {formatTime(item.recTime)}
                    </div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--theme-elevation-500)' }}>
                      {formatUpdaterName(item.recUpdatedByName || item.ordUpdatedByName)}
                    </div>
                  </td>

                  <td
                    style={{
                      textAlign: 'center',
                      color: getDifColor(item.difQty),
                      fontWeight: item.difQty !== 0 ? '700' : '700',
                      fontSize: '1.2rem',
                      padding: '12px 8px',
                    }}
                  >
                    {formatQty(Math.abs(item.difQty))}
                  </td>
                  <td style={{ textAlign: 'center', padding: '10px 6px' }}>
                    {(() => {
                      const ver = item.verification || parseItemVerification(item.verificationJson)
                      const mgrStatus = ver?.manager?.status || 'pending'
                      const accStatus = ver?.accountant?.status || 'pending'
                      const watStatus = ver?.watcher?.status || 'pending'
                      return (
                        <div
                          className="verification-cell-container"
                          onClick={() => onVerifyItem(item)}
                          title="Click to view/update 3-Step Verification"
                          style={{ cursor: 'pointer' }}
                        >
                          <div
                            className="verification-chips"
                            style={{
                              display: 'flex',
                              gap: '3px',
                              justifyContent: 'center',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span
                              className={`ver-chip ver-${mgrStatus} ${!verificationSettings.requireManager ? 'ver-disabled' : ''}`}
                            >
                              {mgrStatus === 'verified' ? '✓' : mgrStatus === 'rejected' ? '✕' : mgrStatus === 'skipped' ? '↷' : '○'} Mgr
                            </span>
                            <span
                              className={`ver-chip ver-${accStatus} ${!verificationSettings.requireAccountant ? 'ver-disabled' : ''}`}
                            >
                              {accStatus === 'verified' ? '✓' : accStatus === 'rejected' ? '✕' : accStatus === 'skipped' ? '↷' : '○'} Acc
                            </span>
                            <span
                              className={`ver-chip ver-${watStatus} ${!verificationSettings.requireWatcher ? 'ver-disabled' : ''}`}
                            >
                              {watStatus === 'verified' ? '✓' : watStatus === 'rejected' ? '✕' : watStatus === 'skipped' ? '↷' : '○'} Wat
                            </span>
                            {(ver?.manager?.notes || ver?.accountant?.notes || ver?.watcher?.notes) && (
                              <span className="ver-note-icon-btn" title="Has verification remarks">
                                <Mail size={12} fill="#2563eb" color="#1e3a8a" strokeWidth={1.8} />
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default StockOrderReport
