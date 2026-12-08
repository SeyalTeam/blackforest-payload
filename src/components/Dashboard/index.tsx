'use client'

import React, { useEffect, useState, useCallback, useRef } from 'react'
import { Gutter } from '@payloadcms/ui'
import './index.scss'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import Select from 'react-select'
import { Calendar, RotateCw } from 'lucide-react'

interface StockStat {
  name: string
  rec: number
  recAmount: number
  cis: number
  cisAmount: number
  customStock: number
  customAmount: number
  realStock: number
  realAmount: number
  bill: number
  billAmount: number
  mismatchCount: number
  mismatchAmount: number
  blackStock: number
  blackAmount: number
}

const formatAmount = (val: number): string => {
  const num = Number(val) || 0
  const fixed = num.toFixed(2)
  return fixed.endsWith('.00') ? fixed.slice(0, -3) : fixed
}

import {
  fetchCachedBranches,
  fetchCachedCategories,
  fetchCachedDepartments,
  fetchCachedProducts,
  fetchWithCache,
} from '@/lib/reportCache'

// Custom Date Input Component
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
          <Calendar size={15} />
        </span>
      </button>
    )
  },
)
CustomInput.displayName = 'CustomInput'

// React Select Styles
const customStyles = {
  control: (base: any, state: { isFocused: boolean }) => ({
    ...base,
    backgroundColor: 'var(--theme-input-bg, #ffffff)',
    borderColor: state.isFocused ? '#0284c7' : 'var(--theme-elevation-200, #cbd5e1)',
    borderRadius: '10px',
    height: '40px',
    minHeight: '40px',
    minWidth: '110px',
    boxShadow: state.isFocused ? '0 0 0 2px rgba(2, 132, 199, 0.2)' : 'none',
    color: 'var(--theme-text-primary, #0f172a)',
    cursor: 'pointer',
    '&:hover': {
      borderColor: '#0284c7',
    },
  }),
  singleValue: (base: any) => ({
    ...base,
    color: 'var(--theme-text-primary, #0f172a)',
    fontWeight: '600',
    fontSize: '0.85rem',
  }),
  option: (base: any, state: { isSelected: boolean; isFocused: boolean }) => ({
    ...base,
    backgroundColor: state.isSelected
      ? '#0284c7'
      : state.isFocused
        ? 'var(--theme-elevation-100, #f1f5f9)'
        : 'var(--theme-elevation-0, #ffffff)',
    color: state.isSelected ? '#ffffff' : 'var(--theme-text-primary, #0f172a)',
    cursor: 'pointer',
    fontSize: '0.85rem',
  }),
  menu: (base: any) => ({
    ...base,
    backgroundColor: 'var(--theme-elevation-0, #ffffff)',
    border: '1px solid var(--theme-elevation-200, #cbd5e1)',
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
    zIndex: 9999,
    borderRadius: '10px',
    minWidth: '180px',
  }),
  input: (base: any) => ({
    ...base,
    color: 'var(--theme-text-primary, #0f172a)',
  }),
  placeholder: (base: any) => ({
    ...base,
    color: 'var(--theme-text-secondary, #64748b)',
    fontSize: '0.85rem',
  }),
  indicatorSeparator: () => ({
    display: 'none',
  }),
  dropdownIndicator: (base: any) => ({
    ...base,
    color: 'var(--theme-text-secondary, #64748b)',
    '&:hover': {
      color: '#0284c7',
    },
  }),
}

const Dashboard: React.FC = () => {
  const [stats, setStats] = useState<StockStat[]>([])
  const [loading, setLoading] = useState(true)

  // Filter State
  const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([new Date(), new Date()])
  const [startDate, endDate] = dateRange

  // Quick Date Preset State
  const [datePreset, setDatePreset] = useState('today')

  const [branches, setBranches] = useState<any[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [products, setProducts] = useState<any[]>([])

  const [selectedBranch, setSelectedBranch] = useState('')
  const [selectedSource, setSelectedSource] = useState('')
  const [selectedDept, setSelectedDept] = useState('')
  const [selectedCat, setSelectedCat] = useState('')
  const [selectedProd, setSelectedProd] = useState('')
  const requestIdRef = useRef(0)

  // 1. Fetch Options on Mount
  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const [resBranches, resDepts, resCats, resProds] = await Promise.all([
          fetchCachedBranches(),
          fetchCachedDepartments(),
          fetchCachedCategories(),
          fetchCachedProducts(),
        ])
        setBranches(resBranches || [])
        setDepartments(resDepts || [])
        setCategories(resCats || [])
        setProducts(resProds || [])
      } catch (err) {
        console.error('Error fetching filter options', err)
      }
    }
    fetchOptions()
  }, [])

  // Handle Date Preset Change
  const handleDatePresetChange = (option: any) => {
    const val = option?.value || 'custom'
    setDatePreset(val)

    const today = new Date()
    let start = new Date()
    let end = new Date()

    switch (val) {
      case 'today':
        // start/end is today
        break
      case 'yesterday':
        start.setDate(today.getDate() - 1)
        end.setDate(today.getDate() - 1)
        break
      case 'last_7_days':
        start.setDate(today.getDate() - 6)
        break
      case 'this_month':
        start = new Date(today.getFullYear(), today.getMonth(), 1)
        break
      case 'last_month':
        start = new Date(today.getFullYear(), today.getMonth() - 1, 1)
        end = new Date(today.getFullYear(), today.getMonth(), 0)
        break
      case 'custom':
        return // Don't change dates, user will use picker
      default:
        break
    }
    setDateRange([start, end])
  }

  // Handle Manual Date Change (set preset to custom)
  const handleManualDateChange = (update: [Date | null, Date | null]) => {
    setDateRange(update)
    setDatePreset('custom')
  }

  // 2. Fetch Dashboard Stats
  const fetchStats = useCallback(
    async (forceRefresh = false) => {
      if (!startDate || !endDate) return

      const requestId = ++requestIdRef.current
      setLoading(true)
      try {
        const query = new URLSearchParams()
        query.append('startDate', startDate.toISOString())
        query.append('endDate', endDate.toISOString())
        if (selectedBranch) query.append('branch', selectedBranch)
        if (selectedSource) query.append('source', selectedSource)
        if (selectedDept) query.append('department', selectedDept)
        if (selectedCat) query.append('category', selectedCat)
        if (selectedProd) query.append('product', selectedProd)

        const cacheKey = `dashboardStats:v12:${query.toString()}`

        const data = await fetchWithCache<StockStat[]>(
          cacheKey,
          async () => {
            const res = await fetch(`/api/dashboard-stats?${query.toString()}`)
            if (!res.ok) throw new Error('Failed to fetch dashboard stats')
            return res.json()
          },
          60000,
          forceRefresh,
        )

        if (requestId !== requestIdRef.current) return
        setStats(data || [])
      } catch (error) {
        if (requestId !== requestIdRef.current) return
        console.error('Error fetching dashboard stats:', error)
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false)
        }
      }
    },
    [startDate, endDate, selectedBranch, selectedSource, selectedDept, selectedCat, selectedProd],
  )

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  // Helpers for Dependent Dropdowns
  const filteredCategories = selectedDept
    ? categories.filter((c) => {
        const deptId = typeof c.department === 'object' ? c.department?.id : c.department
        return deptId === selectedDept
      })
    : categories

  const filteredCategoryIds = new Set(filteredCategories.map((c) => c.id))

  const filteredProducts = selectedCat
    ? products.filter((p) => {
        const catId = typeof p.category === 'object' ? p.category?.id : p.category
        return catId === selectedCat
      })
    : selectedDept
      ? products.filter((p) => {
          const catId = typeof p.category === 'object' ? p.category?.id : p.category
          return filteredCategoryIds.has(catId)
        })
      : products

  const handleDeptChange = (opt: any) => {
    const nextDept = opt?.value || ''
    setSelectedDept(nextDept)
    if (nextDept) {
      const nextCatIds = new Set(
        categories
          .filter((c) => {
            const deptId = typeof c.department === 'object' ? c.department?.id : c.department
            return deptId === nextDept
          })
          .map((c) => c.id),
      )
      if (selectedCat && !nextCatIds.has(selectedCat)) {
        setSelectedCat('')
      }
      if (selectedProd) {
        const prod = products.find((p) => p.id === selectedProd)
        const prodCatId = prod
          ? typeof prod.category === 'object'
            ? prod.category?.id
            : prod.category
          : ''
        if (!nextCatIds.has(prodCatId)) {
          setSelectedProd('')
        }
      }
    }
  }

  const handleCatChange = (opt: any) => {
    const nextCat = opt?.value || ''
    setSelectedCat(nextCat)
    if (nextCat && selectedProd) {
      const prod = products.find((p) => p.id === selectedProd)
      const prodCatId = prod
        ? typeof prod.category === 'object'
          ? prod.category?.id
          : prod.category
        : ''
      if (prodCatId !== nextCat) {
        setSelectedProd('')
      }
    }
  }

  const [selectedColumn, setSelectedColumn] = useState('')
  const [selectedStockFilter, setSelectedStockFilter] = useState('')

  const sourceOptions = [
    { value: '', label: 'All Sources' },
    { value: 'stock-order', label: 'Stock Order' },
    { value: 'other-products', label: 'Other Products' },
  ]

  const stockFilterOptions = [
    { value: '', label: 'All Stock Status' },
    { value: 'out_of_stock', label: 'Out of Stock' },
    { value: 'unreceived', label: 'Unreceived' },
    { value: 'non_selling', label: 'Non-Selling' },
  ]

  const columnOptions = [
    { value: 'rec', label: 'Received' },
    { value: 'recAmount', label: 'Rec Amount' },
    { value: 'cis', label: 'System Stock' },
    { value: 'cisAmount', label: 'Sys Amount' },
    { value: 'customStock', label: 'Custom Stock' },
    { value: 'customAmount', label: 'Custom Amount' },
    { value: 'realStock', label: 'Real Stock' },
    { value: 'realAmount', label: 'Real Amount' },
    { value: 'bill', label: 'Billing' },
    { value: 'billAmount', label: 'Bill Amount' },
    { value: 'mismatchCount', label: 'Mis Count' },
    { value: 'mismatchAmount', label: 'Mis Amount' },
    { value: 'blackStock', label: 'Black Stock' },
    { value: 'blackAmount', label: 'Black Amount' },
  ]

  const productPriceMap = React.useMemo(() => {
    const map = new Map<string, number>()
    for (const p of products) {
      let price = Number(p?.defaultPriceDetails?.price)
      if (selectedBranch && Array.isArray(p?.branchOverrides)) {
        const override = p.branchOverrides.find((ov: any) => {
          const bId =
            typeof ov?.branch === 'object' && ov?.branch !== null
              ? String(ov.branch.id ?? ov.branch._id ?? '')
              : String(ov?.branch ?? '')
          return bId === String(selectedBranch)
        })
        const ovPrice = override?.price != null ? Number(override.price) : NaN
        if (Number.isFinite(ovPrice) && ovPrice >= 0) {
          price = ovPrice
        }
      }
      const resolved = Number.isFinite(price) && price >= 0 ? price : 0
      const key = String(p?.name || '')
      if (key) map.set(key, resolved)
    }
    return map
  }, [products, selectedBranch])

  const getFallbackPrice = (stat: StockStat): number => productPriceMap.get(String(stat.name || '')) || 0

  const getResolvedStat = (stat: StockStat) => {
    const unitPrice = getFallbackPrice(stat)
    const displayCis = Math.max(0, stat.cis ?? 0)
    const customStockVal = stat.customStock ?? 0
    const realStockVal = stat.realStock ?? 0
    const blackStockVal = stat.blackStock ?? (stat.cis < 0 ? Math.abs(stat.cis) : 0)
    return {
      rec: stat.rec ?? 0,
      recAmount: typeof stat.recAmount === 'number' ? stat.recAmount : (stat.rec ?? 0) * unitPrice,
      cis: displayCis,
      cisAmount: typeof stat.cisAmount === 'number' ? stat.cisAmount : displayCis * unitPrice,
      customStock: customStockVal,
      customAmount:
        typeof stat.customAmount === 'number' ? stat.customAmount : customStockVal * unitPrice,
      realStock: realStockVal,
      realAmount: typeof stat.realAmount === 'number' ? stat.realAmount : realStockVal * unitPrice,
      bill: stat.bill ?? 0,
      billAmount: typeof stat.billAmount === 'number' ? stat.billAmount : (stat.bill ?? 0) * unitPrice,
      mismatchCount: stat.mismatchCount ?? 0,
      mismatchAmount: stat.mismatchAmount ?? 0,
      blackStock: blackStockVal,
      blackAmount:
        typeof stat.blackAmount === 'number' ? stat.blackAmount : blackStockVal * unitPrice,
    }
  }

  const getStatColumnValue = (stat: StockStat, col: string): number => {
    const resolved = getResolvedStat(stat)
    return Number((resolved as unknown as Record<string, unknown>)[col] ?? 0)
  }

  const visibleStats = stats
    .filter((stat) => {
      const displayCis = Math.max(0, stat.cis ?? 0)
      if (selectedStockFilter === 'out_of_stock' && displayCis !== 0) return false
      if (selectedStockFilter === 'unreceived' && (stat.rec ?? 0) !== 0) return false
      if (
        selectedStockFilter === 'non_selling' &&
        !(displayCis > 0 && (stat.bill ?? 0) === 0)
      ) {
        return false
      }
      return true
    })
    .sort((a, b) => {
      if (selectedColumn) {
        const valA = getStatColumnValue(a, selectedColumn)
        const valB = getStatColumnValue(b, selectedColumn)
        const nonZeroA = valA !== 0 ? 0 : 1
        const nonZeroB = valB !== 0 ? 0 : 1
        if (nonZeroA !== nonZeroB) return nonZeroA - nonZeroB
        if (valB !== valA) return valB - valA
        return a.name.localeCompare(b.name)
      }

      const activeA =
        a.rec !== 0 ||
        Math.max(0, a.cis ?? 0) !== 0 ||
        (a.customStock ?? 0) !== 0 ||
        (a.realStock ?? 0) !== 0 ||
        a.bill !== 0 ||
        getStatColumnValue(a, 'blackStock') !== 0
          ? 0
          : 1
      const activeB =
        b.rec !== 0 ||
        Math.max(0, b.cis ?? 0) !== 0 ||
        (b.customStock ?? 0) !== 0 ||
        (b.realStock ?? 0) !== 0 ||
        b.bill !== 0 ||
        getStatColumnValue(b, 'blackStock') !== 0
          ? 0
          : 1
      if (activeA !== activeB) return activeA - activeB
      return a.name.localeCompare(b.name)
    })

  const totals = visibleStats.reduce(
    (acc, stat) => {
      const r = getResolvedStat(stat)
      acc.rec += r.rec
      acc.recAmount += r.recAmount
      acc.cis += r.cis
      acc.cisAmount += r.cisAmount
      acc.customStock += r.customStock
      acc.customAmount += r.customAmount
      acc.realStock += r.realStock
      acc.realAmount += r.realAmount
      acc.bill += r.bill
      acc.billAmount += r.billAmount
      acc.mismatchCount += r.mismatchCount
      acc.mismatchAmount += r.mismatchAmount
      acc.blackStock += r.blackStock
      acc.blackAmount += r.blackAmount
      return acc
    },
    {
      rec: 0,
      recAmount: 0,
      cis: 0,
      cisAmount: 0,
      customStock: 0,
      customAmount: 0,
      realStock: 0,
      realAmount: 0,
      bill: 0,
      billAmount: 0,
      mismatchCount: 0,
      mismatchAmount: 0,
      blackStock: 0,
      blackAmount: 0,
    },
  )

  const handleExport = () => {
    const headers = [
      'S.NO',
      'PRODUCT',
      'RECEIVED',
      'REC AMOUNT',
      'SYSTEM STOCK',
      'SYS AMOUNT',
      'CUSTOM STOCK',
      'CUSTOM AMOUNT',
      'REAL STOCK',
      'REAL AMOUNT',
      'BILLING',
      'BILL AMOUNT',
      'MIS COUNT',
      'MIS AMOUNT',
      'BLACK STOCK',
      'BLACK AMOUNT',
    ]
    const rows = visibleStats.map((s, i) => {
      const r = getResolvedStat(s)
      return [
        i + 1,
        `"${String(s.name || '').replace(/"/g, '""')}"`,
        r.rec,
        r.recAmount,
        r.cis,
        r.cisAmount,
        r.customStock,
        r.customAmount,
        r.realStock,
        r.realAmount,
        r.bill,
        r.billAmount,
        r.mismatchCount,
        r.mismatchAmount,
        r.blackStock,
        r.blackAmount,
      ]
    })

    const totalRow =
      visibleStats.length > 0
        ? [
            [
              '',
              '"TOTAL"',
              Number(totals.rec.toFixed(2)),
              Number(totals.recAmount.toFixed(2)),
              Number(totals.cis.toFixed(2)),
              Number(totals.cisAmount.toFixed(2)),
              Number(totals.customStock.toFixed(2)),
              Number(totals.customAmount.toFixed(2)),
              Number(totals.realStock.toFixed(2)),
              Number(totals.realAmount.toFixed(2)),
              Number(totals.bill.toFixed(2)),
              Number(totals.billAmount.toFixed(2)),
              Number(totals.mismatchCount.toFixed(2)),
              Number(totals.mismatchAmount.toFixed(2)),
              Number(totals.blackStock.toFixed(2)),
              Number(totals.blackAmount.toFixed(2)),
            ],
          ]
        : []

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(',')), ...totalRow.map((r) => r.join(','))].join(
        '\n',
      )
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', 'overall_report.csv')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleReset = () => {
    setDatePreset('today')
    setDateRange([new Date(), new Date()])
    setSelectedBranch('')
    setSelectedSource('')
    setSelectedDept('')
    setSelectedCat('')
    setSelectedProd('')
    setSelectedColumn('')
    setSelectedStockFilter('')
    fetchStats(true)
  }

  const dateOptions = [
    { value: 'today', label: 'Today' },
    { value: 'yesterday', label: 'Yesterday' },
    { value: 'last_7_days', label: 'Last 7 Days' },
    { value: 'this_month', label: 'This Month' },
    { value: 'last_month', label: 'Last Month' },
    { value: 'custom', label: 'Custom' },
  ]

  return (
    <div className="dashboard-page">
      <Gutter>
        <div className="header-row">
          <h1>Overall Report</h1>
          <div className="top-actions">
            <Select
              options={dateOptions}
              value={dateOptions.find((o) => o.value === datePreset)}
              onChange={handleDatePresetChange}
              styles={customStyles}
              isSearchable={false}
              className="filter-select-container"
            />
            <DatePicker
              selectsRange={true}
              startDate={startDate}
              endDate={endDate}
              onChange={handleManualDateChange}
              customInput={<CustomInput />}
              dateFormat="yyyy-MM-dd"
              calendarClassName="custom-calendar"
            />
            <button className="export-btn" onClick={handleExport}>
              Export ↓
            </button>
            <button className="reset-btn" onClick={handleReset} title="Reset">
              <RotateCw size={18} />
            </button>
          </div>
        </div>

        <div className="filters-row">
          <Select
            options={[
              { value: '', label: 'All Branches' },
              ...branches.map((b) => ({ value: b.id, label: b.name })),
            ]}
            value={
              selectedBranch
                ? {
                    value: selectedBranch,
                    label: branches.find((b) => b.id === selectedBranch)?.name,
                  }
                : null
            }
            onChange={(opt: any) => setSelectedBranch(opt?.value || '')}
            placeholder="All Branches"
            styles={customStyles}
            isClearable
            className="filter-select-container"
          />

          <Select
            options={sourceOptions}
            value={selectedSource ? sourceOptions.find((o) => o.value === selectedSource) : null}
            onChange={(opt: any) => setSelectedSource(opt?.value || '')}
            placeholder="All Sources"
            styles={customStyles}
            isClearable
            className="filter-select-container"
          />

          <Select
            options={[{ value: '', label: 'All Columns' }, ...columnOptions]}
            value={selectedColumn ? columnOptions.find((o) => o.value === selectedColumn) : null}
            onChange={(opt: any) => setSelectedColumn(opt?.value || '')}
            placeholder="All Columns"
            styles={customStyles}
            isClearable
            className="filter-select-container"
          />

          <Select
            options={[
              { value: '', label: 'All Departments' },
              ...departments.map((d) => ({ value: d.id, label: d.name })),
            ]}
            value={
              selectedDept
                ? {
                    value: selectedDept,
                    label: departments.find((d) => d.id === selectedDept)?.name,
                  }
                : null
            }
            onChange={handleDeptChange}
            placeholder="All Departments"
            styles={customStyles}
            isClearable
            className="filter-select-container"
          />
          <Select
            options={[
              { value: '', label: 'All Categories' },
              ...filteredCategories.map((c) => ({ value: c.id, label: c.name })),
            ]}
            value={
              selectedCat
                ? { value: selectedCat, label: categories.find((c) => c.id === selectedCat)?.name }
                : null
            }
            onChange={handleCatChange}
            placeholder="All Categories"
            styles={customStyles}
            isClearable
            className="filter-select-container"
          />
          <Select
            options={[
              { value: '', label: 'All Products' },
              ...filteredProducts.map((p) => ({ value: p.id, label: p.name })),
            ]}
            value={
              selectedProd
                ? { value: selectedProd, label: products.find((p) => p.id === selectedProd)?.name }
                : null
            }
            onChange={(opt: any) => setSelectedProd(opt?.value || '')}
            placeholder="All Products"
            styles={customStyles}
            isClearable
            className="filter-select-container"
          />

          <Select
            options={stockFilterOptions}
            value={
              selectedStockFilter
                ? stockFilterOptions.find((o) => o.value === selectedStockFilter)
                : null
            }
            onChange={(opt: any) => setSelectedStockFilter(opt?.value || '')}
            placeholder="All Stock Status"
            styles={customStyles}
            isClearable
            className="filter-select-container"
          />
        </div>

        {loading ? (
          <p className="loading-text">Loading...</p>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr className="group-header-row">
                  <th className="text-cell" rowSpan={2} style={{ width: '44px' }}>
                    S.NO
                  </th>
                  <th className="text-cell" rowSpan={2} style={{ maxWidth: '210px' }}>
                    PRODUCT
                  </th>
                  <th className="group-header group-start col-hdr-rec" colSpan={2}>
                    RECEIVED
                  </th>
                  <th className="group-header group-start col-hdr-sys" colSpan={2}>
                    SYSTEM STOCK
                  </th>
                  <th className="group-header group-start col-hdr-custom" colSpan={2}>
                    CUSTOM STOCK
                  </th>
                  <th className="group-header group-start col-hdr-real" colSpan={2}>
                    REAL STOCK
                  </th>
                  <th className="group-header group-start col-hdr-bill" colSpan={2}>
                    BILLING
                  </th>
                  <th className="group-header group-start col-hdr-mis" colSpan={2}>
                    MISMATCH
                  </th>
                  <th className="group-header group-start col-black-header" colSpan={2}>
                    BLACK STOCK
                  </th>
                </tr>
                <tr className="sub-header-row">
                  <th className="sub-header group-start group-alt" style={{ width: '74px' }}>
                    COUNT
                  </th>
                  <th className="sub-header group-alt amount-sub" style={{ width: '88px' }}>
                    AMOUNT
                  </th>
                  <th className="sub-header group-start" style={{ width: '74px' }}>
                    COUNT
                  </th>
                  <th className="sub-header amount-sub" style={{ width: '88px' }}>
                    AMOUNT
                  </th>
                  <th className="sub-header group-start group-alt" style={{ width: '74px' }}>
                    COUNT
                  </th>
                  <th className="sub-header group-alt amount-sub" style={{ width: '88px' }}>
                    AMOUNT
                  </th>
                  <th className="sub-header group-start" style={{ width: '74px' }}>
                    COUNT
                  </th>
                  <th className="sub-header amount-sub" style={{ width: '88px' }}>
                    AMOUNT
                  </th>
                  <th className="sub-header group-start group-alt" style={{ width: '74px' }}>
                    COUNT
                  </th>
                  <th className="sub-header group-alt amount-sub" style={{ width: '88px' }}>
                    AMOUNT
                  </th>
                  <th className="sub-header group-start" style={{ width: '74px' }}>
                    COUNT
                  </th>
                  <th className="sub-header amount-sub" style={{ width: '88px' }}>
                    AMOUNT
                  </th>
                  <th className="sub-header group-start col-black-stock" style={{ width: '74px' }}>
                    COUNT
                  </th>
                  <th className="sub-header col-black-amount amount-sub" style={{ width: '88px' }}>
                    AMOUNT
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleStats.length > 0 ? (
                  visibleStats.map((stat, index) => {
                    const r = getResolvedStat(stat)
                    return (
                      <tr key={index}>
                        <td className="text-cell">{index + 1}</td>
                        <td className="text-cell product-cell">{stat.name}</td>
                        <td className="metric-cell group-start group-alt">{r.rec}</td>
                        <td className="metric-cell amount-cell group-alt">
                          ₹{formatAmount(r.recAmount)}
                        </td>
                        <td className="metric-cell group-start">{r.cis}</td>
                        <td className="metric-cell amount-cell">₹{formatAmount(r.cisAmount)}</td>
                        <td className="metric-cell group-start group-alt">{r.customStock}</td>
                        <td className="metric-cell amount-cell group-alt">
                          ₹{formatAmount(r.customAmount)}
                        </td>
                        <td className="metric-cell group-start">{r.realStock}</td>
                        <td className="metric-cell amount-cell">₹{formatAmount(r.realAmount)}</td>
                        <td className="metric-cell group-start group-alt">{r.bill}</td>
                        <td className="metric-cell amount-cell group-alt">
                          ₹{formatAmount(r.billAmount)}
                        </td>
                        <td className="metric-cell group-start">{r.mismatchCount}</td>
                        <td className="metric-cell amount-cell">
                          ₹{formatAmount(r.mismatchAmount)}
                        </td>
                        <td
                          className={`metric-cell group-start col-black-stock ${
                            r.blackStock > 0 ? 'stock-bear' : 'stock-neutral'
                          }`}
                        >
                          {r.blackStock}
                        </td>
                        <td
                          className={`metric-cell amount-cell col-black-amount ${
                            r.blackAmount > 0 ? 'stock-bear-amount' : 'stock-neutral'
                          }`}
                        >
                          ₹{formatAmount(r.blackAmount)}
                        </td>
                      </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td colSpan={16} style={{ textAlign: 'center', padding: '20px' }}>
                      No Data Found
                    </td>
                  </tr>
                )}
              </tbody>
              {visibleStats.length > 0 && (
                <tfoot>
                  <tr className="total-row">
                    <td className="text-cell total-label-cell" colSpan={2}>
                      TOTAL
                    </td>
                    <td className="metric-cell group-start group-alt">
                      {formatAmount(totals.rec)}
                    </td>
                    <td className="metric-cell amount-cell group-alt">
                      ₹{formatAmount(totals.recAmount)}
                    </td>
                    <td className="metric-cell group-start">{formatAmount(totals.cis)}</td>
                    <td className="metric-cell amount-cell">
                      ₹{formatAmount(totals.cisAmount)}
                    </td>
                    <td className="metric-cell group-start group-alt">
                      {formatAmount(totals.customStock)}
                    </td>
                    <td className="metric-cell amount-cell group-alt">
                      ₹{formatAmount(totals.customAmount)}
                    </td>
                    <td className="metric-cell group-start">{formatAmount(totals.realStock)}</td>
                    <td className="metric-cell amount-cell">
                      ₹{formatAmount(totals.realAmount)}
                    </td>
                    <td className="metric-cell group-start group-alt">
                      {formatAmount(totals.bill)}
                    </td>
                    <td className="metric-cell amount-cell group-alt">
                      ₹{formatAmount(totals.billAmount)}
                    </td>
                    <td className="metric-cell group-start">
                      {formatAmount(totals.mismatchCount)}
                    </td>
                    <td className="metric-cell amount-cell">
                      ₹{formatAmount(totals.mismatchAmount)}
                    </td>
                    <td
                      className={`metric-cell group-start col-black-stock ${
                        totals.blackStock > 0 ? 'stock-bear' : 'stock-neutral'
                      }`}
                    >
                      {formatAmount(totals.blackStock)}
                    </td>
                    <td
                      className={`metric-cell amount-cell col-black-amount ${
                        totals.blackAmount > 0 ? 'stock-bear-amount' : 'stock-neutral'
                      }`}
                    >
                      ₹{formatAmount(totals.blackAmount)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Gutter>
    </div>
  )
}

export default Dashboard
