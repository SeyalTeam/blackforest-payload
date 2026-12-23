'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import Select, { components, OptionProps } from 'react-select'
import {
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  Database,
  Edit3,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  ShoppingBag,
  Target,
  TrendingUp,
} from 'lucide-react'
import {
  fetchCachedBranches,
  fetchCachedCategories,
  fetchCachedDepartments,
  fetchCachedProducts,
  type BranchOption,
  type CategoryOption,
  type DepartmentOption,
  type ProductOption,
} from '@/lib/reportCache'
import './index.scss'

type OptionItem = { value: string; label: string }

type SeasonRow = {
  productId: string
  productName: string
  categoryName: string
  requiredQty: number
  preparedQty: number
  preparedAmount: number
  confirmedQty: number
  pickedQty: number
  receivedQty: number
  soldQty: number
  soldAmount: number
  thisYearPreparedQty: number
  thisYearPreparedAmount: number
  thisYearReceivedQty: number
  thisYearSoldQty: number
  thisYearSoldAmount: number
}

type SeasonTotals = Omit<SeasonRow, 'productId' | 'productName' | 'categoryName'>

type BranchDataset = {
  branchId: string
  branchName: string
  totals: SeasonTotals
  rows: SeasonRow[]
}

type SeasonReportResponse = {
  startDate: string
  endDate: string
  thisYearStartDate: string
  thisYearEndDate: string
  lastSeasonDbName?: string
  thisYearDbName?: string
  overallTotals: SeasonTotals
  overallRows: SeasonRow[]
  branches: BranchDataset[]
}

type TargetEntry = {
  branchId: string
  productId: string
  targetProductionQty: number
  targetSalesQty: number
  targetDate: string
  notes: string
}

type SeasonPlanDoc = {
  id: string
  title: string
  isDefault?: boolean
  lastSeasonDbSource?: string
  thisYearDbSource?: string
  pinnedBranches?: any[]
  pinnedDepartments?: any[]
  pinnedCategories?: any[]
  pinnedProducts?: any[]
  referenceStartDate?: string
  referenceEndDate?: string
  targetStartDate?: string
  targetEndDate?: string
  targets?: Array<{
    branch?: any
    product?: any
    targetQty?: number
    targetProductionQty?: number
    targetSalesQty?: number
    targetDate?: string
    notes?: string
  }>
}

const DONUT_COLORS = ['#2563eb', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#6366f1']

const CheckboxOption = (props: OptionProps<OptionItem, true>) => (
  <components.Option {...props}>
    <input
      type="checkbox"
      checked={props.isSelected}
      onChange={() => null}
      style={{ marginRight: 8 }}
    />
    {props.label}
  </components.Option>
)

const extractId = (val: any): string => {
  if (!val) return ''
  if (typeof val === 'string' || typeof val === 'number') return String(val)
  if (typeof val === 'object') return String(val.id || val._id || val.value || '')
  return ''
}

const toYMD = (d: Date | null): string => {
  if (!d) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const parseYMD = (s?: string | null): Date | null => {
  if (!s) return null
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d)
}

const fmtNum = (n: number) => {
  const num = Number(n) || 0
  return Number.isInteger(num)
    ? num.toLocaleString('en-IN')
    : (Math.round(num * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

export default function SeasonReport() {
  const [branches, setBranches] = useState<BranchOption[]>([])
  const [departments, setDepartments] = useState<DepartmentOption[]>([])
  const [categories, setCategories] = useState<CategoryOption[]>([])
  const [products, setProducts] = useState<ProductOption[]>([])

  const [plans, setPlans] = useState<SeasonPlanDoc[]>([])
  const [activePlanId, setActivePlanId] = useState<string>('')
  const [planTitle, setPlanTitle] = useState<string>('Christmas Season 2026')

  // 5 Filters
  const [selectedBranches, setSelectedBranches] = useState<OptionItem[]>([])
  const [selectedDepartments, setSelectedDepartments] = useState<OptionItem[]>([])
  const [selectedCategories, setSelectedCategories] = useState<OptionItem[]>([])
  const [selectedProducts, setSelectedProducts] = useState<OptionItem[]>([])

  // Calendar ranges
  const [refStartDate, setRefStartDate] = useState<Date | null>(new Date(2025, 11, 15))
  const [refEndDate, setRefEndDate] = useState<Date | null>(new Date(2025, 11, 25))
  const [targetStartDate, setTargetStartDate] = useState<Date | null>(new Date(2026, 11, 15))
  const [targetEndDate, setTargetEndDate] = useState<Date | null>(new Date(2026, 11, 25))

  const [targetMap, setTargetMap] = useState<Record<string, TargetEntry>>({})
  const [reportData, setReportData] = useState<SeasonReportResponse | null>(null)
  const [activeTab, setActiveTab] = useState<string>('overall')
  const [viewMode, setViewMode] = useState<'comparison' | 'this_year'>('comparison')
  const [lastSeasonDbUri, setLastSeasonDbUri] = useState<string>('')
  const [thisYearDbUri, setThisYearDbUri] = useState<string>('')
  const [rowLimit, setRowLimit] = useState<number>(100)
  const [activeCatFilter, setActiveCatFilter] = useState<string>('ALL')
  const [isEditingTargets, setIsEditingTargets] = useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(false)
  const [saving, setSaving] = useState<boolean>(false)
  const [statusMsg, setStatusMsg] = useState<string>('')

  const applyPlanToState = useCallback(
    (
      plan: SeasonPlanDoc,
      bList: BranchOption[],
      dList: DepartmentOption[],
      cList: CategoryOption[],
      pList: ProductOption[],
    ) => {
      setActivePlanId(plan.id)
      setPlanTitle(plan.title || 'Season Plan')
      setLastSeasonDbUri(plan.lastSeasonDbSource && plan.lastSeasonDbSource !== 'none' ? plan.lastSeasonDbSource : '')
      setThisYearDbUri(plan.thisYearDbSource && plan.thisYearDbSource !== 'none' ? plan.thisYearDbSource : '')

      const bMap = new Map(bList.map((b) => [String(b.id), b.name]))
      const dMap = new Map(dList.map((d) => [String(d.id), d.name]))
      const cMap = new Map(cList.map((c) => [String(c.id), c.name]))
      const pMap = new Map(pList.map((p) => [String(p.id), p.name]))

      setSelectedBranches(
        (plan.pinnedBranches || []).map(extractId).filter(Boolean).map((id) => ({ value: id, label: bMap.get(id) || id })),
      )
      setSelectedDepartments(
        (plan.pinnedDepartments || []).map(extractId).filter(Boolean).map((id) => ({ value: id, label: dMap.get(id) || id })),
      )
      setSelectedCategories(
        (plan.pinnedCategories || []).map(extractId).filter(Boolean).map((id) => ({ value: id, label: cMap.get(id) || id })),
      )
      setSelectedProducts(
        (plan.pinnedProducts || []).map(extractId).filter(Boolean).map((id) => ({ value: id, label: pMap.get(id) || id })),
      )

      if (plan.referenceStartDate) setRefStartDate(parseYMD(plan.referenceStartDate))
      if (plan.referenceEndDate) setRefEndDate(parseYMD(plan.referenceEndDate))
      if (plan.targetStartDate) setTargetStartDate(parseYMD(plan.targetStartDate))
      if (plan.targetEndDate) setTargetEndDate(parseYMD(plan.targetEndDate))

      const nextTargets: Record<string, TargetEntry> = {}
      for (const t of plan.targets || []) {
        const bid = extractId(t.branch)
        const pid = extractId(t.product)
        if (!pid) continue
        const fallback = Number(t.targetQty) || 0
        nextTargets[`${bid}::${pid}`] = {
          branchId: bid,
          productId: pid,
          targetProductionQty: Number(t.targetProductionQty ?? fallback) || 0,
          targetSalesQty: Number(t.targetSalesQty ?? fallback) || 0,
          targetDate: t.targetDate ? t.targetDate.slice(0, 10) : '',
          notes: t.notes || '',
        }
      }
      setTargetMap(nextTargets)
    },
    [],
  )

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const [bList, dList, cList, pList, plansRes] = await Promise.all([
          fetchCachedBranches(),
          fetchCachedDepartments(),
          fetchCachedCategories(),
          fetchCachedProducts(),
          fetch('/api/season-plans?limit=50&depth=0', { credentials: 'include' }).then((r) => r.json()),
        ])
        if (!mounted) return
        setBranches(bList)
        setDepartments(dList)
        setCategories(cList)
        setProducts(pList)

        const docs: SeasonPlanDoc[] = plansRes?.docs || []
        setPlans(docs)
        if (docs.length > 0) {
          const def = docs.find((d) => d.isDefault) || docs[0]
          applyPlanToState(def, bList, dList, cList, pList)
        } else {
          try {
            const ls = localStorage.getItem('season_lastSeasonDbUri') || ''
            const ty = localStorage.getItem('season_thisYearDbUri') || ''
            if (ls) setLastSeasonDbUri(ls)
            if (ty) setThisYearDbUri(ty)
          } catch {}
        }
      } catch (err) {
        console.error('[SeasonReport] Init failed:', err)
      }
    })()
    return () => {
      mounted = false
    }
  }, [applyPlanToState])

  // Cascading Sub-Filters
  const branchOptions: OptionItem[] = useMemo(
    () => branches.map((b) => ({ value: String(b.id), label: b.name })),
    [branches],
  )
  const departmentOptions: OptionItem[] = useMemo(
    () => departments.map((d) => ({ value: String(d.id), label: d.name })),
    [departments],
  )
  const categoryOptions: OptionItem[] = useMemo(() => {
    const deptIds = new Set(selectedDepartments.map((d) => d.value))
    return categories
      .filter((c) => deptIds.size === 0 || deptIds.has(extractId(c.department)))
      .map((c) => ({ value: String(c.id), label: c.name }))
  }, [categories, selectedDepartments])

  const productOptions: OptionItem[] = useMemo(() => {
    const catIds = new Set(selectedCategories.map((c) => c.value))
    const deptIds = new Set(selectedDepartments.map((d) => d.value))
    const catDeptMap = new Map(categories.map((c) => [String(c.id), extractId(c.department)]))

    return products
      .filter((p) => {
        const cid = extractId((p as any).category)
        if (catIds.size > 0 && !catIds.has(cid)) return false
        if (deptIds.size > 0 && !deptIds.has(catDeptMap.get(cid) || '')) return false
        return true
      })
      .map((p) => ({ value: String(p.id), label: p.name }))
  }, [products, categories, selectedCategories, selectedDepartments])

  const fetchReport = useCallback(async () => {
    if (!refStartDate || !refEndDate) return
    const lsUri = lastSeasonDbUri.trim()
    const tyUri = thisYearDbUri.trim()
    const isMongo = (u: string) => u.startsWith('mongodb://') || u.startsWith('mongodb+srv://')
    if (!isMongo(lsUri) && !isMongo(tyUri)) {
      setReportData({
        startDate: toYMD(refStartDate),
        endDate: toYMD(refEndDate),
        thisYearStartDate: toYMD(targetStartDate),
        thisYearEndDate: toYMD(targetEndDate),
        lastSeasonDbName: 'Not Set',
        thisYearDbName: 'Not Set',
        overallTotals: {
          requiredQty: 0,
          preparedQty: 0,
          preparedAmount: 0,
          confirmedQty: 0,
          pickedQty: 0,
          receivedQty: 0,
          soldQty: 0,
          soldAmount: 0,
          thisYearPreparedQty: 0,
          thisYearPreparedAmount: 0,
          thisYearReceivedQty: 0,
          thisYearSoldQty: 0,
          thisYearSoldAmount: 0,
        },
        overallRows: [],
        branches: [],
      })
      return
    }
    setLoading(true)
    setStatusMsg('')
    try {
      const payload = {
        startDate: toYMD(refStartDate),
        endDate: toYMD(refEndDate),
        thisYearStartDate: targetStartDate ? toYMD(targetStartDate) : undefined,
        thisYearEndDate: targetEndDate ? toYMD(targetEndDate) : undefined,
        lastSeasonDbUri: lsUri,
        thisYearDbUri: tyUri,
        branch: selectedBranches.length > 0 ? selectedBranches.map((b) => b.value).join(',') : undefined,
        department: selectedDepartments.length > 0 ? selectedDepartments.map((d) => d.value).join(',') : undefined,
        category: selectedCategories.length > 0 ? selectedCategories.map((c) => c.value).join(',') : undefined,
        product: selectedProducts.length > 0 ? selectedProducts.map((p) => p.value).join(',') : undefined,
      }

      const res = await fetch('/api/reports/season', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(`Failed (${res.status})`)
      const json: SeasonReportResponse = await res.json()
      setReportData(json)
      if (selectedBranches.length === 1) {
        setActiveTab(selectedBranches[0].value)
      } else if (activeTab !== 'overall' && !json.branches.some((b) => b.branchId === activeTab)) {
        setActiveTab('overall')
      }
    } catch (err: any) {
      setStatusMsg(`Error loading report: ${err?.message || 'Unknown error'}`)
    } finally {
      setLoading(false)
    }
  }, [refStartDate, refEndDate, targetStartDate, targetEndDate, selectedBranches, selectedDepartments, selectedCategories, selectedProducts, activeTab, lastSeasonDbUri, thisYearDbUri])

  useEffect(() => {
    fetchReport()
  }, [fetchReport])

  const updateTarget = (branchId: string, productId: string, patch: Partial<TargetEntry>) => {
    const key = `${branchId}::${productId}`
    setTargetMap((prev) => {
      const existing = prev[key] || {
        branchId,
        productId,
        targetProductionQty: 0,
        targetSalesQty: 0,
        targetDate: toYMD(targetEndDate),
        notes: '',
      }
      return { ...prev, [key]: { ...existing, ...patch } }
    })
  }

  const handleStartNewSeason = () => {
    setActivePlanId('')
    setPlanTitle('')
    setTargetMap({})
    setIsEditingTargets(true)
    setStatusMsg('New target ready — enter title & targets, then click Save.')
  }

  const handleSaveNotebook = async (createNew = false) => {
    setSaving(true)
    setStatusMsg('')
    try {
      const payloadBody = {
        title: planTitle.trim() || 'Season Plan',
        isDefault: true,
        lastSeasonDbSource: lastSeasonDbUri.trim(),
        thisYearDbSource: thisYearDbUri.trim(),
        pinnedBranches: selectedBranches.map((b) => b.value),
        pinnedDepartments: selectedDepartments.map((d) => d.value),
        pinnedCategories: selectedCategories.map((c) => c.value),
        pinnedProducts: selectedProducts.map((p) => p.value),
        referenceStartDate: refStartDate ? toYMD(refStartDate) : undefined,
        referenceEndDate: refEndDate ? toYMD(refEndDate) : undefined,
        targetStartDate: targetStartDate ? toYMD(targetStartDate) : undefined,
        targetEndDate: targetEndDate ? toYMD(targetEndDate) : undefined,
        targets: Object.values(targetMap)
          .filter((t) => t.targetProductionQty > 0 || t.targetSalesQty > 0 || t.notes.trim() !== '')
          .map((t) => ({
            branch: t.branchId || undefined,
            product: t.productId,
            targetQty: Number(t.targetSalesQty) || 0,
            targetProductionQty: Number(t.targetProductionQty) || 0,
            targetSalesQty: Number(t.targetSalesQty) || 0,
            targetDate: t.targetDate || undefined,
            notes: t.notes || undefined,
          })),
      }

      const isUpdate = Boolean(activePlanId && !createNew)
      const url = isUpdate ? `/api/season-plans/${activePlanId}` : '/api/season-plans'
      const res = await fetch(url, {
        method: isUpdate ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadBody),
      })
      if (!res.ok) throw new Error(`Save failed (${res.status})`)
      const saved = await res.json()
      const doc: SeasonPlanDoc = saved.doc || saved

      setPlans((prev) => {
        const idx = prev.findIndex((p) => p.id === doc.id)
        if (idx >= 0) {
          const copy = [...prev]
          copy[idx] = doc
          return copy
        }
        return [doc, ...prev]
      })
      setActivePlanId(doc.id)
      setIsEditingTargets(false)
      setStatusMsg('Season Notebook saved!')
    } catch (err: any) {
      setStatusMsg(`Save failed: ${err?.message || 'Unknown error'}`)
    } finally {
      setSaving(false)
    }
  }

  const handleApplyAndSaveDbs = async () => {
    try {
      localStorage.setItem('season_lastSeasonDbUri', lastSeasonDbUri.trim())
      localStorage.setItem('season_thisYearDbUri', thisYearDbUri.trim())
    } catch {}
    await handleSaveNotebook(false)
    await fetchReport()
  }

  const currentBranchId = activeTab === 'overall' ? '' : activeTab
  const currentRows: SeasonRow[] = useMemo(() => {
    if (!reportData) return []
    if (activeTab === 'overall') return reportData.overallRows
    return reportData.branches.find((b) => b.branchId === activeTab)?.rows || []
  }, [reportData, activeTab])

  const prodCatNameMap = useMemo(() => {
    const cMap = new Map(categories.map((c) => [String(c.id), c.name]))
    const m = new Map<string, string>()
    for (const p of products) {
      const cid = extractId((p as any).category)
      m.set(String(p.id), cMap.get(cid) || 'Uncategorized')
    }
    return m
  }, [categories, products])

  const categorySummary = useMemo(() => {
    const map = new Map<
      string,
      { name: string; count: number; prodTarget: number; salesTarget: number; tyProd: number; tySales: number }
    >()
    for (const r of currentRows) {
      const cname = r.categoryName || prodCatNameMap.get(r.productId) || 'Uncategorized'
      const entry = targetMap[`${currentBranchId}::${r.productId}`]
      const prev = map.get(cname) || {
        name: cname,
        count: 0,
        prodTarget: 0,
        salesTarget: 0,
        tyProd: 0,
        tySales: 0,
      }
      prev.count += 1
      prev.prodTarget += Number(entry?.targetProductionQty) || 0
      prev.salesTarget += Number(entry?.targetSalesQty) || 0
      prev.tyProd += Number(r.thisYearPreparedQty) || 0
      prev.tySales += Number(r.thisYearSoldQty) || 0
      map.set(cname, prev)
    }
    return Array.from(map.values()).sort(
      (a, b) => b.prodTarget + b.salesTarget - (a.prodTarget + a.salesTarget) || a.name.localeCompare(b.name),
    )
  }, [currentRows, targetMap, currentBranchId, prodCatNameMap])

  const filteredCurrentRows: SeasonRow[] = useMemo(() => {
    if (activeCatFilter === 'ALL') return currentRows
    return currentRows.filter(
      (r) => (r.categoryName || prodCatNameMap.get(r.productId) || 'Uncategorized') === activeCatFilter,
    )
  }, [currentRows, activeCatFilter, prodCatNameMap])

  const displayedRows: SeasonRow[] = useMemo(() => {
    if (rowLimit === 0) return filteredCurrentRows
    return filteredCurrentRows.slice(0, rowLimit)
  }, [filteredCurrentRows, rowLimit])

  const currentTotals: SeasonTotals | null = useMemo(() => {
    if (!reportData) return null
    if (activeTab === 'overall') return reportData.overallTotals
    return reportData.branches.find((b) => b.branchId === activeTab)?.totals || null
  }, [reportData, activeTab])

  const totalProdTarget = useMemo(
    () =>
      currentRows.reduce((acc, r) => {
        const entry = targetMap[`${currentBranchId}::${r.productId}`]
        return acc + (Number(entry?.targetProductionQty) || 0)
      }, 0),
    [currentRows, targetMap, currentBranchId],
  )

  const totalSalesTarget = useMemo(
    () =>
      currentRows.reduce((acc, r) => {
        const entry = targetMap[`${currentBranchId}::${r.productId}`]
        return acc + (Number(entry?.targetSalesQty) || 0)
      }, 0),
    [currentRows, targetMap, currentBranchId],
  )

  const lsProd = currentTotals?.preparedQty || 0
  const lsProdAmt = currentTotals?.preparedAmount || 0
  const lsSales = currentTotals?.soldQty || 0
  const lsSalesAmt = currentTotals?.soldAmount || 0
  const tyProd = currentTotals?.thisYearPreparedQty || 0
  const tyProdAmt = currentTotals?.thisYearPreparedAmount || 0
  const tySales = currentTotals?.thisYearSoldQty || 0
  const tySalesAmt = currentTotals?.thisYearSoldAmount || 0
  const prodTargetPct = totalProdTarget > 0 ? Math.min(100, Math.round((tyProd / totalProdTarget) * 1000) / 10) : 0
  const salesTargetPct = totalSalesTarget > 0 ? Math.min(100, Math.round((tySales / totalSalesTarget) * 1000) / 10) : 0
  const prodRemaining = Math.max(0, totalProdTarget - tyProd)
  const salesRemaining = Math.max(0, totalSalesTarget - tySales)
  const activeScopeLabel =
    activeTab === 'overall'
      ? 'All Branches'
      : reportData?.branches.find((b) => b.branchId === activeTab)?.branchName || ''

  const fmtAmt = (n: number) => `₹${fmtNum(Math.round(Number(n) || 0))}`

  // Season Overview Bar Chart scaling
  const barMax = Math.max(lsSales, totalSalesTarget, tySales, 1)

  // Branch Donut Chart
  const branchDonut = useMemo(() => {
    const list = (reportData?.branches || []).map((b) => ({
      name: b.branchName,
      val: b.totals.thisYearSoldQty > 0 ? b.totals.thisYearSoldQty : b.totals.soldQty,
    }))
    const total = list.reduce((s, x) => s + x.val, 0)
    let cumPct = 0
    const slices = list.slice(0, 6).map((x, i) => {
      const pct = total > 0 ? (x.val / total) * 100 : 0
      const start = cumPct
      cumPct += pct
      return {
        ...x,
        pct: Math.round(pct),
        color: DONUT_COLORS[i % DONUT_COLORS.length],
        start,
        end: cumPct,
      }
    })
    const gradient =
      slices.length > 0
        ? `conic-gradient(${slices.map((s) => `${s.color} ${s.start}% ${s.end}%`).join(', ')})`
        : 'conic-gradient(#e2e8f0 0% 100%)'
    return { total, slices, gradient }
  }, [reportData])

  // Top 3 Products
  const top3Products = useMemo(() => {
    const sorted = [...currentRows].sort((a, b) => {
      const av = a.thisYearSoldQty > 0 ? a.thisYearSoldQty : a.soldQty
      const bv = b.thisYearSoldQty > 0 ? b.thisYearSoldQty : b.soldQty
      return bv - av
    })
    const total = sorted.reduce((s, r) => s + (r.thisYearSoldQty > 0 ? r.thisYearSoldQty : r.soldQty), 0)
    return sorted.slice(0, 3).map((r) => {
      const val = r.thisYearSoldQty > 0 ? r.thisYearSoldQty : r.soldQty
      return {
        ...r,
        val,
        pct: total > 0 ? Math.round((val / total) * 100) : 0,
      }
    })
  }, [currentRows])

  const getFilterSummary = (items: OptionItem[], defaultLabel: string) => {
    if (items.length === 0) return defaultLabel
    if (items.length === 1) return items[0].label
    return `${items.length} selected`
  }

  return (
    <div className="season-dashboard-page">
      {/* Top Header */}
      <div className="season-topbar">
        <div>
          <h1>
            <BarChart3 size={22} /> Target Dashboard
          </h1>
          <p>
            Seasonal Production & Sales Performance
            {reportData ? ` · Last Season: ${reportData.lastSeasonDbName || 'None'} · Target/This Year: ${reportData.thisYearDbName || 'None'}` : ''}
          </p>
        </div>
        <div className="topbar-actions">
          {plans.length > 0 && (
            <div className="plan-select-wrap">
              <Select<OptionItem, false>
                isSearchable
                options={plans.map((p) => ({ value: p.id, label: p.title }))}
                value={
                  plans.find((p) => p.id === activePlanId)
                    ? {
                        value: activePlanId,
                        label: plans.find((p) => p.id === activePlanId)!.title,
                      }
                    : null
                }
                onChange={(opt) => {
                  const found = plans.find((p) => p.id === opt?.value)
                  if (found) applyPlanToState(found, branches, departments, categories, products)
                }}
                placeholder="Select Target..."
                classNamePrefix="season-plan-rs"
              />
            </div>
          )}
          {isEditingTargets && (
            <>
              <input
                type="text"
                className="plan-title-input"
                value={planTitle}
                onChange={(e) => setPlanTitle(e.target.value)}
                placeholder="Target Name (e.g. Christmas 2026)"
              />
              <button type="button" className="btn-primary" disabled={saving} onClick={() => handleSaveNotebook(false)}>
                <Save size={14} /> {saving ? 'Saving...' : activePlanId ? 'Save' : 'Create Target'}
              </button>
              {activePlanId && (
                <button type="button" className="btn-outline" disabled={saving} onClick={() => handleSaveNotebook(true)}>
                  Save as New
                </button>
              )}
            </>
          )}
          <button type="button" className="btn-outline" onClick={handleStartNewSeason} title="Start a blank new target">
            <Plus size={14} /> New Target
          </button>
          <button type="button" className="btn-navy" onClick={fetchReport} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> View Report
          </button>
        </div>
      </div>

      {statusMsg && <div className="status-toast">{statusMsg}</div>}

      {/* 5 Requested Filters */}
      <div className="filters-card">
        <div className="filter-col">
          <label>Branch</label>
          <Select<OptionItem, true>
            isMulti
            controlShouldRenderValue={false}
            closeMenuOnSelect={false}
            hideSelectedOptions={false}
            components={{ Option: CheckboxOption }}
            options={branchOptions}
            value={selectedBranches}
            onChange={(val) => {
              const nextBranches = [...(val || [])]
              setSelectedBranches(nextBranches)
              if (nextBranches.length === 1) {
                setActiveTab(nextBranches[0].value)
              } else if (nextBranches.length === 0) {
                setActiveTab('overall')
              }
            }}
            placeholder={getFilterSummary(selectedBranches, 'All Branches')}
          />
        </div>
        <div className="filter-col">
          <label>Department</label>
          <Select<OptionItem, true>
            isMulti
            controlShouldRenderValue={false}
            closeMenuOnSelect={false}
            hideSelectedOptions={false}
            components={{ Option: CheckboxOption }}
            options={departmentOptions}
            value={selectedDepartments}
            onChange={(val) => {
              const nextDepts = [...(val || [])]
              setSelectedDepartments(nextDepts)
              if (nextDepts.length > 0) {
                const deptSet = new Set(nextDepts.map((d) => d.value))
                const validCats = new Set(
                  categories
                    .filter((c) => deptSet.has(extractId(c.department)))
                    .map((c) => String(c.id)),
                )
                setSelectedCategories((prev) => prev.filter((sc) => validCats.has(sc.value)))
                setSelectedProducts((prev) =>
                  prev.filter((sp) => {
                    const pDoc = products.find((p) => String(p.id) === sp.value)
                    return pDoc ? validCats.has(extractId((pDoc as any).category)) : false
                  }),
                )
              }
            }}
            placeholder={getFilterSummary(selectedDepartments, 'All Departments')}
          />
        </div>
        <div className="filter-col">
          <label>Category</label>
          <Select<OptionItem, true>
            isMulti
            controlShouldRenderValue={false}
            closeMenuOnSelect={false}
            hideSelectedOptions={false}
            components={{ Option: CheckboxOption }}
            options={categoryOptions}
            value={selectedCategories}
            onChange={(val) => {
              const nextCats = [...(val || [])]
              setSelectedCategories(nextCats)
              if (nextCats.length > 0) {
                const catSet = new Set(nextCats.map((c) => c.value))
                setSelectedProducts((prev) =>
                  prev.filter((sp) => {
                    const pDoc = products.find((p) => String(p.id) === sp.value)
                    return pDoc ? catSet.has(extractId((pDoc as any).category)) : false
                  }),
                )
              }
            }}
            placeholder={getFilterSummary(selectedCategories, 'All Categories')}
          />
        </div>
        <div className="filter-col">
          <label>Product</label>
          <Select<OptionItem, true>
            isMulti
            controlShouldRenderValue={false}
            closeMenuOnSelect={false}
            hideSelectedOptions={false}
            components={{ Option: CheckboxOption }}
            options={productOptions}
            value={selectedProducts}
            onChange={(val) => setSelectedProducts([...(val || [])])}
            placeholder={getFilterSummary(selectedProducts, 'All (Default)')}
          />
        </div>
        <div className="filter-col">
          <label>
            <Calendar size={12} /> Last Season Calendar
            <span className="db-source-badge">
              {reportData?.lastSeasonDbName || 'None'}
            </span>
          </label>
          <div className="date-range-row">
            <DatePicker selected={refStartDate} onChange={(d: Date | null) => setRefStartDate(d)} dateFormat="dd/MM/yy" />
            <span>to</span>
            <DatePicker selected={refEndDate} onChange={(d: Date | null) => setRefEndDate(d)} dateFormat="dd/MM/yy" />
          </div>
        </div>
        <div className="filter-col">
          <label>
            <Target size={12} /> This Year / Target Calendar
            <span className="db-source-badge">
              {reportData?.thisYearDbName || 'None'}
            </span>
          </label>
          <div className="date-range-row">
            <DatePicker selected={targetStartDate} onChange={(d: Date | null) => setTargetStartDate(d)} dateFormat="dd/MM/yy" />
            <span>to</span>
            <DatePicker selected={targetEndDate} onChange={(d: Date | null) => setTargetEndDate(d)} dateFormat="dd/MM/yy" />
          </div>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card kpi-lavender">
          <div className="kpi-icon"><Calendar size={20} /></div>
          <div className="kpi-body">
            <span className="kpi-label">Last Season Production</span>
            <strong className="kpi-value">{fmtNum(lsProd)} <small>Units</small></strong>
            <span className="kpi-amt">{fmtAmt(lsProdAmt)}</span>
          </div>
        </div>

        <div className="kpi-card kpi-rose">
          <div className="kpi-icon"><ShoppingBag size={20} /></div>
          <div className="kpi-body">
            <span className="kpi-label">Last Season Sales</span>
            <strong className="kpi-value">{fmtNum(lsSales)} <small>Units</small></strong>
            <span className="kpi-amt">{fmtAmt(lsSalesAmt)}</span>
          </div>
        </div>

        <div className="kpi-card kpi-sky">
          <div className="kpi-icon"><Target size={20} /></div>
          <div className="kpi-body">
            <span className="kpi-label">This Year Target (Prod / Sales)</span>
            <strong className="kpi-value">{fmtNum(totalProdTarget)} / {fmtNum(totalSalesTarget)}</strong>
            <span className="kpi-amt">Prod: {fmtNum(tyProd)} ({fmtAmt(tyProdAmt)})</span>
          </div>
        </div>

        <div className="kpi-card kpi-mint">
          <div className="kpi-icon"><CheckCircle2 size={20} /></div>
          <div className="kpi-body">
            <span className="kpi-label">This Year Sales</span>
            <div className="kpi-row">
              <div>
                <strong className="kpi-value">{fmtNum(tySales)} <small>Units</small></strong>
                <span className="kpi-amt">{fmtAmt(tySalesAmt)}</span>
              </div>
              <div className="kpi-pct">
                <strong>{salesTargetPct}%</strong>
                <span>of Target</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Visual Row: Bar Chart, Donut Chart, Top 3 Products */}
      <div className="visuals-grid">
        <article className="visual-card">
          <div className="card-head">
            <h3><BarChart3 size={16} /> Season Overview</h3>
            <div className="legend-inline">
              <span><i className="dot gray" /> Last Season</span>
              <span><i className="dot blue" /> Target</span>
              <span><i className="dot green" /> This Year</span>
            </div>
          </div>
          <div className="bar-chart-area">
            <div className="bar-col">
              <span className="bar-val">{fmtNum(lsSales)}</span>
              <div className="bar-track">
                <div className="bar-fill gray" style={{ height: `${Math.max(8, (lsSales / barMax) * 100)}%` }} />
              </div>
              <span className="bar-lbl">Last Season</span>
            </div>
            <div className="bar-col">
              <span className="bar-val">{fmtNum(totalSalesTarget)}</span>
              <div className="bar-track">
                <div className="bar-fill blue" style={{ height: `${Math.max(8, (totalSalesTarget / barMax) * 100)}%` }} />
              </div>
              <span className="bar-lbl">Sales Target</span>
            </div>
            <div className="bar-col">
              <span className="bar-val">{fmtNum(tySales)}</span>
              <div className="bar-track">
                <div className="bar-fill green" style={{ height: `${Math.max(8, (tySales / barMax) * 100)}%` }} />
              </div>
              <span className="bar-lbl">This Year Sales</span>
            </div>
          </div>
        </article>

        <article className="visual-card">
          <div className="card-head">
            <h3><MapPin size={16} /> Sales by Branch</h3>
          </div>
          <div className="donut-wrap">
            <div className="donut-ring" style={{ background: branchDonut.gradient }}>
              <div className="donut-hole">
                <strong>{fmtNum(branchDonut.total)}</strong>
                <span>Units</span>
              </div>
            </div>
            <div className="donut-legend">
              {branchDonut.slices.map((s) => (
                <div key={s.name} className="legend-row">
                  <span className="legend-name">
                    <i className="dot" style={{ background: s.color }} /> {s.name}
                  </span>
                  <strong>{s.pct}%</strong>
                </div>
              ))}
            </div>
          </div>
        </article>

        <article className="visual-card">
          <div className="card-head">
            <h3><Award size={16} /> Top 3 Products</h3>
          </div>
          <div className="top3-list">
            {top3Products.length === 0 ? (
              <p className="muted-empty">No product sales in selected range.</p>
            ) : (
              top3Products.map((p, i) => (
                <div key={p.productId} className="top3-item">
                  <span className="top3-rank">#{i + 1}</span>
                  <span className="top3-name">{p.productName}</span>
                  <strong className="top3-val">{fmtNum(p.val)}</strong>
                  <span className="top3-badge">{p.pct}%</span>
                </div>
              ))
            )}
          </div>
        </article>
      </div>

      {/* Remaining to Target Row (3 Equal-Height Boxes) */}
      <section className="remaining-section" aria-label="Remaining to Target">
        <div className="remaining-head">
          <h3><Target size={16} /> Remaining to Target</h3>
          {activeScopeLabel && <span className="summary-scope-pill">{activeScopeLabel}</span>}
        </div>
        <div className="remaining-grid">
          <div className="rem-box rem-green">
            <div className="rem-top">
              <span>Production Remaining</span>
              <span className="rem-pct">{prodTargetPct}% done</span>
            </div>
            <div className="rem-main">
              <strong>{fmtNum(prodRemaining)} <small>Units</small></strong>
              <span className="rem-target">of {fmtNum(totalProdTarget)}</span>
            </div>
            <div className="rem-bar">
              <div className="rem-bar-fill" style={{ width: `${prodTargetPct}%` }} />
            </div>
          </div>

          <div className="rem-box rem-amber">
            <div className="rem-top">
              <span>Sales Remaining</span>
              <span className="rem-pct">{salesTargetPct}% done</span>
            </div>
            <div className="rem-main">
              <strong>{fmtNum(salesRemaining)} <small>Units</small></strong>
              <span className="rem-target">of {fmtNum(totalSalesTarget)}</span>
            </div>
            <div className="rem-bar">
              <div className="rem-bar-fill" style={{ width: `${salesTargetPct}%` }} />
            </div>
          </div>

          <div className="track-banner">
            <div className="track-top">
              <strong>{salesTargetPct >= 80 ? 'On Track!' : 'In Progress'}</strong>
              <span className="track-pct">{salesTargetPct}%</span>
            </div>
            <span className="track-sub">{salesTargetPct}% of sales target achieved</span>
            <div className="track-bar">
              <div className="track-bar-fill" style={{ width: `${salesTargetPct}%` }} />
            </div>
          </div>
        </div>
      </section>

      {/* Branch Tabs */}
      <div className="branch-tabs-bar">
        {selectedBranches.length !== 1 && (
          <button
            type="button"
            className={activeTab === 'overall' ? 'btab active' : 'btab'}
            onClick={() => setActiveTab('overall')}
          >
            All Branches ({reportData?.overallRows.length || 0})
          </button>
        )}
        {(reportData?.branches || []).map((b) => (
          <button
            key={b.branchId}
            type="button"
            className={activeTab === b.branchId ? 'btab active' : 'btab'}
            onClick={() => setActiveTab(b.branchId)}
          >
            {b.branchName} ({b.rows.length})
          </button>
        ))}
      </div>

      {/* Bottom Split: Product Performance Table + Total Summary Sidebar */}
      <div className="bottom-split">
        <div className="perf-card">
          <div className="perf-head">
            <h3>
              Product Performance
              {activeTab !== 'overall'
                ? ` — ${reportData?.branches.find((b) => b.branchId === activeTab)?.branchName || ''}`
                : ''}{' '}
              ({filteredCurrentRows.length} Products)
            </h3>
            <div className="perf-actions">
              <select
                className="limit-select"
                value={rowLimit}
                onChange={(e) => setRowLimit(Number(e.target.value))}
                title="Products to display"
              >
                <option value={50}>Show 50</option>
                <option value={100}>Show 100</option>
                <option value={500}>Show 500</option>
                <option value={1000}>Show 1000</option>
                <option value={0}>Show All ({currentRows.length})</option>
              </select>
              <div className="mode-toggle">
                <button
                  type="button"
                  className={viewMode === 'comparison' ? 'active' : ''}
                  onClick={() => setViewMode('comparison')}
                >
                  Comparison
                </button>
                <button
                  type="button"
                  className={viewMode === 'this_year' ? 'active' : ''}
                  onClick={() => setViewMode('this_year')}
                >
                  This Year Only
                </button>
              </div>
              {!isEditingTargets ? (
                <button
                  type="button"
                  className="btn-edit-targets"
                  onClick={() => setIsEditingTargets(true)}
                >
                  <Edit3 size={13} /> Edit Targets
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-save-targets"
                  disabled={saving}
                  onClick={() => handleSaveNotebook(false)}
                >
                  <Save size={13} /> {saving ? 'Saving...' : 'Save Targets'}
                </button>
              )}
            </div>
          </div>

          {categorySummary.length > 0 && (
            <div className="cat-target-strip">
              <button
                type="button"
                className={activeCatFilter === 'ALL' ? 'cat-chip active' : 'cat-chip'}
                onClick={() => setActiveCatFilter('ALL')}
              >
                All Categories ({currentRows.length})
              </button>
              {categorySummary.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  className={activeCatFilter === c.name ? 'cat-chip active' : 'cat-chip'}
                  onClick={() => setActiveCatFilter(activeCatFilter === c.name ? 'ALL' : c.name)}
                >
                  <span className="cat-chip-name">{c.name}</span>
                  <span className="cat-chip-meta">
                    T: {fmtNum(c.prodTarget)}/{fmtNum(c.salesTarget)}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="table-scroll">
            <table className="perf-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>PRODUCT</th>
                  <th>CATEGORY</th>
                  {viewMode === 'comparison' && (
                    <>
                      <th className="num">LAST SEASON PROD.</th>
                      <th className="num">LAST SEASON SALES</th>
                    </>
                  )}
                  <th className="num">PROD. TARGET</th>
                  <th className="num">SALES TARGET</th>
                  <th className="num">THIS YEAR PROD.</th>
                  <th className="num">THIS YEAR SALES</th>
                  <th>PROGRESS</th>
                </tr>
              </thead>
              <tbody>
                {filteredCurrentRows.length === 0 ? (
                  <tr>
                    <td colSpan={viewMode === 'comparison' ? 10 : 8} className="empty-row">
                      {loading ? 'Loading season data...' : 'No records found for selected filters.'}
                    </td>
                  </tr>
                ) : (
                  displayedRows.map((row, idx) => {
                    const entry = targetMap[`${currentBranchId}::${row.productId}`]
                    const pTarget = Number(entry?.targetProductionQty) || 0
                    const sTarget = Number(entry?.targetSalesQty) || 0
                    const pct = sTarget > 0 ? Math.min(100, Math.round((row.thisYearSoldQty / sTarget) * 100)) : 0
                    const catLabel = row.categoryName || prodCatNameMap.get(row.productId) || '-'
                    return (
                      <tr key={row.productId}>
                        <td>{idx + 1}</td>
                        <td className="prod-cell">{row.productName}</td>
                        <td><span className="cat-badge">{catLabel}</span></td>
                        {viewMode === 'comparison' && (
                          <>
                            <td className="num">{fmtNum(row.preparedQty)}</td>
                            <td className="num">{fmtNum(row.soldQty)}</td>
                          </>
                        )}
                        <td className="num">
                          {isEditingTargets ? (
                            <input
                              type="number"
                              min={0}
                              className="inline-target-input"
                              value={entry?.targetProductionQty ?? ''}
                              placeholder={String(Math.ceil(row.preparedQty || 0))}
                              onChange={(e) =>
                                updateTarget(currentBranchId, row.productId, {
                                  targetProductionQty: Number(e.target.value) || 0,
                                })
                              }
                            />
                          ) : (
                            <span>{fmtNum(pTarget)}</span>
                          )}
                        </td>
                        <td className="num">
                          {isEditingTargets ? (
                            <input
                              type="number"
                              min={0}
                              className="inline-target-input"
                              value={entry?.targetSalesQty ?? ''}
                              placeholder={String(Math.ceil(row.soldQty || 0))}
                              onChange={(e) =>
                                updateTarget(currentBranchId, row.productId, {
                                  targetSalesQty: Number(e.target.value) || 0,
                                })
                              }
                            />
                          ) : (
                            <span>{fmtNum(sTarget)}</span>
                          )}
                        </td>
                        <td className="num">{fmtNum(row.thisYearPreparedQty)}</td>
                        <td className="num">{fmtNum(row.thisYearSoldQty)}</td>
                        <td>
                          <div className="prog-wrap">
                            <div className="prog-track">
                              <div className="prog-fill" style={{ width: `${pct}%` }} />
                            </div>
                            <span>{pct}%</span>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
              {currentTotals && currentRows.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={3}>TOTAL</td>
                    {viewMode === 'comparison' && (
                      <>
                        <td className="num">{fmtNum(lsProd)}</td>
                        <td className="num">{fmtNum(lsSales)}</td>
                      </>
                    )}
                    <td className="num">{fmtNum(totalProdTarget)}</td>
                    <td className="num">{fmtNum(totalSalesTarget)}</td>
                    <td className="num">{fmtNum(tyProd)}</td>
                    <td className="num">{fmtNum(tySales)}</td>
                    <td>
                      <div className="prog-wrap">
                        <div className="prog-track">
                          <div className="prog-fill" style={{ width: `${salesTargetPct}%` }} />
                        </div>
                        <span>{salesTargetPct}%</span>
                      </div>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {isEditingTargets && (
            <div className="db-entry-box">
              <h4><Database size={14} /> Database Connections</h4>
              <div className="db-inputs-row">
                <label className="db-input-group">
                  <span>Last Season DB URL</span>
                  <input
                    type="text"
                    value={lastSeasonDbUri}
                    onChange={(e) => setLastSeasonDbUri(e.target.value)}
                    placeholder="mongodb+srv://... (Leave blank for no data)"
                  />
                </label>
                <label className="db-input-group">
                  <span>This Year DB URL</span>
                  <input
                    type="text"
                    value={thisYearDbUri}
                    onChange={(e) => setThisYearDbUri(e.target.value)}
                    placeholder="mongodb+srv://... (Leave blank for no data)"
                  />
                </label>
                <button type="button" className="btn-apply-db" onClick={handleApplyAndSaveDbs} disabled={loading || saving}>
                  <RefreshCw size={13} className={loading ? 'spin' : ''} /> {saving ? 'Saving...' : 'Apply & Save DBs'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
