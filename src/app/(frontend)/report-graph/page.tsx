'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { Menu, Home as HomeIcon, FileText, BarChart2, TrendingUp, MousePointerClick, CheckCircle, Settings, ChevronDown, Check, X, CheckSquare, Square, Building2, Tag, Maximize2, Minimize2 } from 'lucide-react'
import Link from 'next/link'
import { GoogleDateRangePicker, getPresetDates } from '../../../components/RawMaterialBillingReport/GoogleDateRangePicker'
import { AreaChart, Area, BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine, ComposedChart } from 'recharts'
import dayjs from 'dayjs'

const GRAPH_PRESETS = [
  { label: 'Today', key: 'today' },
  { label: 'Yesterday', key: 'yesterday' },
  { label: '7 Days', key: 'last7Days' },
  { label: 'This Month', key: 'thisMonth' },
  { label: 'Last Month', key: 'lastMonth' },
  { label: 'Last 30 Days', key: 'last30Days' },
  { label: '3 Months', key: 'last90Days' },
  { label: 'YTD', key: 'thisYear' },
  { label: '1 Year', key: 'lastYear' },
  { label: 'All', key: 'all' },
]

const BRANCH_BILLING_REPORT_QUERY = `
  query BranchBillingReport($filter: BranchBillingReportFilterInput) {
    branchBillingReport(filter: $filter) {
      totals {
        totalAmount
        nonTableOrderAmount
        tableOrderAmount
        cancelledAmount
      }
      trendData {
        label
        totalAmount
        totalBills
        branchesData {
          branchId
          amount
          billCount
        }
      }
    }
  }
`
const toLocalDateStr = (d: Date) => dayjs(d).format('YYYY-MM-DD')

const AnimatedNumber = ({ value }: { value: number }) => {
  const [displayValue, setDisplayValue] = useState(0)

  useEffect(() => {
    let startTimestamp: number | null = null
    const duration = 800 // 800ms
    const startValue = displayValue

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp
      const progress = Math.min((timestamp - startTimestamp) / duration, 1)
      const easeProgress = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress)
      
      setDisplayValue(Math.floor(startValue + (value - startValue) * easeProgress))
      
      if (progress < 1) {
        window.requestAnimationFrame(step)
      } else {
        setDisplayValue(value)
      }
    }
    
    window.requestAnimationFrame(step)
  }, [value])

  return <>{displayValue.toLocaleString('en-IN')}</>
}

export default function ReportGraphPage() {
  const [isSidebarOpen, setSidebarOpen] = useState(true)
  const [activeMenu, setActiveMenu] = useState('branch-billing')
  const [startDate, setStartDate] = useState<Date | null>(new Date())
  const [endDate, setEndDate] = useState<Date | null>(new Date())
  const [presetKey, setPresetKey] = useState<string>('today')
  const [branches, setBranches] = useState<{ id: string, name: string }[]>([])
  const [selectedBranch, setSelectedBranch] = useState<string>('all')

  const [loading, setLoading] = useState(false)
  const [chartData, setChartData] = useState<any[]>([])
  const [totals, setTotals] = useState({ totalAmount: 0, nonTableOrderAmount: 0, tableOrderAmount: 0, cancelledAmount: 0 })
  const [activeLegendBranch, setActiveLegendBranch] = useState<string | null>(null)
  const [isLive, setIsLive] = useState(false)
  const [activeMetricFilter, setActiveMetricFilter] = useState<'total' | 'counter' | 'table' | 'cancelled'>('total')
  const [visibleMetrics, setVisibleMetrics] = useState({ total: true, counter: true, table: true, cancelled: true })

  useEffect(() => {
    if (visibleMetrics.counter && visibleMetrics.table) {
      setActiveMetricFilter('total')
    } else if (visibleMetrics.counter) {
      setActiveMetricFilter('counter')
    } else if (visibleMetrics.table) {
      setActiveMetricFilter('table')
    } else if (visibleMetrics.cancelled) {
      setActiveMetricFilter('cancelled')
    } else {
      setActiveMetricFilter('total')
    }
  }, [visibleMetrics.counter, visibleMetrics.table, visibleMetrics.cancelled])

  const [graphType, setGraphType] = useState<'line' | 'bar'>('line')
  const [isPresetDropdownOpen, setIsPresetDropdownOpen] = useState(false)
  const [selectedStatus, setSelectedStatus] = useState<string>('all')
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false)
  const [dealers, setDealers] = useState<{ id: string; name: string }[]>([])
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([])
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([])

  const [selectedDealer, setSelectedDealer] = useState<string>('all')
  const [selectedCompany, setSelectedCompany] = useState<string>('all')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  
  const [isDealerDropdownOpen, setIsDealerDropdownOpen] = useState(false)
  const [dealerSearchQuery, setDealerSearchQuery] = useState('')
  const [isCompanyDropdownOpen, setIsCompanyDropdownOpen] = useState(false)
  const [companySearchQuery, setCompanySearchQuery] = useState('')
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false)
  const [categorySearchQuery, setCategorySearchQuery] = useState('')

  const [visibleLines, setVisibleLines] = useState({ total: true, paid: true, pending: true, cancelled: false })
  const [expandedSummaryView, setExpandedSummaryView] = useState<'none' | 'dealers' | 'categories'>('none')
  const [expandedSelectedDealer, setExpandedSelectedDealer] = useState<string | null>(null)
  const [expandedSelectedCategory, setExpandedSelectedCategory] = useState<string | null>(null)
  const [expandedCategorySelectedDealer, setExpandedCategorySelectedDealer] = useState<string | null>(null)



  useEffect(() => {
    const fetchBranches = async () => {
      try {
        const response = await fetch('/api/branches?limit=1000&where[status][not_equals]=inactive')
        const json = await response.json()
        if (json?.docs) {
          setBranches(
            json.docs
              .filter((b: any) => b?.status !== 'inactive')
              .map((b: any) => ({ id: b.id, name: b.name })),
          )
        }
      } catch (err) {
        console.error('Error fetching branches:', err)
      }
    }
    const fetchDealers = async () => {
      try {
        const response = await fetch('/api/raw-material-dealers?limit=1000&sort=companyName')
        const json = await response.json()
        if (json?.docs) {
          setDealers(json.docs.map((d: any) => ({ id: d.id, name: d.companyName || d.name })))
        }
      } catch (err) {
        console.error('Error fetching dealers:', err)
      }
    }
    const fetchCompanies = async () => {
      try {
        const response = await fetch('/api/companies?limit=1000')
        const json = await response.json()
        if (json?.docs) {
          setCompanies(json.docs.map((c: any) => ({ id: c.id, name: c.name })))
        }
      } catch (err) {
        console.error('Error fetching companies:', err)
      }
    }
    const fetchCategories = async () => {
      try {
        const response = await fetch('/api/raw-material-categories?limit=1000')
        const json = await response.json()
        if (json?.docs) {
          setCategories(json.docs.map((c: any) => ({ id: c.id, name: c.name })))
        }
      } catch (err) {
        console.error('Error fetching categories:', err)
      }
    }
    fetchBranches()
    fetchDealers()
    fetchCompanies()
    fetchCategories()
  }, [])

  const fetchBranchBillingData = useCallback(async (start: Date, end: Date, currentPreset: string, branch: string, metricFilter: string, isBackground: boolean = false) => {
    if (!isBackground) {
      setActiveLegendBranch(null)
      setLoading(true)
    }
    const isHourly = toLocalDateStr(start) === toLocalDateStr(end)
    try {
      const response = await fetch('/api/graphql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-report-source': 'report-graph',
        },
        body: JSON.stringify({
          query: BRANCH_BILLING_REPORT_QUERY,
          variables: { 
            filter: { 
              startDate: toLocalDateStr(start), 
              endDate: toLocalDateStr(end), 
              trendPeriod: 'hourly', 
              branch: branch === 'all' ? '' : branch,
              trendMetricFilter: metricFilter === 'total' ? null : metricFilter
            } 
          },
        }),
      })
      const json = await response.json()
      if (json.data?.branchBillingReport?.totals) {
        setTotals({
          totalAmount: json.data.branchBillingReport.totals.totalAmount,
          nonTableOrderAmount: json.data.branchBillingReport.totals.nonTableOrderAmount,
          tableOrderAmount: json.data.branchBillingReport.totals.tableOrderAmount,
          cancelledAmount: json.data.branchBillingReport.totals.cancelledAmount || 0,
        })
      } else {
        setTotals({ totalAmount: 0, nonTableOrderAmount: 0, tableOrderAmount: 0, cancelledAmount: 0 })
      }
      if (json.data?.branchBillingReport?.trendData) {
        const rawData = json.data.branchBillingReport.trendData
        const allBranchIds = new Set<string>()
        rawData.forEach((pt: any) => {
          if (pt.branchesData) {
            pt.branchesData.forEach((bd: any) => allBranchIds.add(bd.branchId))
          }
        })
        
        const isToday = toLocalDateStr(start) === toLocalDateStr(new Date())
        const currentHour = new Date().getHours()

        const mappedData = rawData.map((pt: any) => {
          let isFuture = false
          if (isHourly && isToday && pt.label) {
            const match = pt.label.match(/(\d+) (AM|PM)/)
            if (match) {
              let h = parseInt(match[1])
              if (match[2] === 'PM' && h !== 12) h += 12
              if (match[2] === 'AM' && h === 12) h = 0
              if (h > currentHour) isFuture = true
            }
          }

          const point: any = { label: pt.label, totalAmount: isFuture ? null : pt.totalAmount, totalBills: isFuture ? null : pt.totalBills }
          allBranchIds.forEach(id => {
            const bd = pt.branchesData?.find((b: any) => b.branchId === id)
            point[id] = isFuture ? null : (bd ? bd.amount : 0)
            point[`${id}_count`] = isFuture ? null : (bd ? bd.billCount : 0)
          })
          return point
        })

        let trimmedData = mappedData
        if (trimmedData.length > 0) {
          const firstValidIndex = trimmedData.findIndex((pt: any) => pt.totalAmount > 0 || pt.totalBills > 0)
          if (firstValidIndex > 0) {
            trimmedData = trimmedData.slice(firstValidIndex)
          }
        }
        
        setChartData(trimmedData)
      }
    } catch (err) {
      console.error('Error fetching branch billing data:', err)
    } finally {
      if (!isBackground) {
        setLoading(false)
      }
    }
  }, [])

  const [rawMaterialData, setRawMaterialData] = useState<any[]>([])
  const [selectedBill, setSelectedBill] = useState<any>(null)
  const [rawMaterialLoading, setRawMaterialLoading] = useState(false)
  const [rawMaterialViewMode, setRawMaterialViewMode] = useState<'single' | 'combined'>('single')

  useEffect(() => {
    if (activeMenu === 'raw-material' && rawMaterialData.length > 0) {
      const hasCancelled = filteredGraphData.some(d => d.cancelledTotal > 0)
      setVisibleLines(prev => ({ ...prev, cancelled: hasCancelled }))
    }
  }, [rawMaterialData, activeMenu])
  const fetchRawMaterialData = useCallback(async (start: Date, end: Date, mode: 'single' | 'combined' = rawMaterialViewMode) => {
    setRawMaterialLoading(true)
    try {
      const startStr = [start.getFullYear(), String(start.getMonth() + 1).padStart(2, '0'), String(start.getDate()).padStart(2, '0')].join('-')
      const endStr = [end.getFullYear(), String(end.getMonth() + 1).padStart(2, '0'), String(end.getDate()).padStart(2, '0')].join('-')
      const res = await fetch(`/api/reports/raw-material-billing?startDate=${startStr}&endDate=${endStr}&company=${selectedCompany}&dealer=${selectedDealer}&category=${selectedCategory}&viewMode=${mode}`, {
        headers: { 'x-report-source': 'report-graph' },
      })
      if (!res.ok) throw new Error('Failed to fetch raw material')
      const reportData = await res.json()
      
      const isSingleDay = startStr === endStr
      
      let data: any[] = []
      
      const getActiveDates = (item: any, status: string, isSingleDay: boolean) => {
        const results: { bin: string; matchedDate: string; matchedReason: 'creation' | 'payment'; matchedAmount: number }[] = []
        
        const startDay = dayjs(startStr).startOf('day')
        const endDay = dayjs(endStr).endOf('day')
        const isValidDate = (dateStr: string) => {
          if (!dateStr) return false;
          const d = dayjs(dateStr);
          if ((d.isAfter(startDay) || d.isSame(startDay, 'day')) && (d.isBefore(endDay) || d.isSame(endDay, 'day'))) {
            return true;
          }
          const formatted = d.format('YYYY-MM-DD');
          if (formatted >= startStr && formatted <= endStr) {
            return true;
          }
          const rawPrefix = String(dateStr).slice(0, 10);
          if (rawPrefix >= startStr && rawPrefix <= endStr) {
            return true;
          }
          return false;
        }

        const creationAmt = item.amount || 0;
        const paymentFallbackAmt = item.paidAmount || item.amount || 0;
        const creationDate = item.time || item.createdAt || item.date;

        if (status === 'all' || status === 'pending' || status === 'cancelled' || status === 'paid') {
          // ALWAYS bucket by creation time if it falls in the date range, so 'Total Bill' is correct
          if (creationDate && isValidDate(creationDate)) {
            const bin = isSingleDay ? dayjs(creationDate).hour().toString() : dayjs(creationDate).format('YYYY-MM-DD')
            results.push({ bin, matchedDate: creationDate, matchedReason: 'creation', matchedAmount: creationAmt })
          }
        }
        
        if (status === 'all' || status === 'paid') {
          // Bucket by payment times
          if (item.payments && item.payments.length > 0) {
            item.payments.forEach((p: any) => {
              const paymentDateToUse = p.date || item.updatedAt || creationDate;
              if (paymentDateToUse && isValidDate(paymentDateToUse)) {
                const bin = isSingleDay ? dayjs(paymentDateToUse).hour().toString() : dayjs(paymentDateToUse).format('YYYY-MM-DD')
                results.push({ bin, matchedDate: paymentDateToUse, matchedReason: 'payment', matchedAmount: (typeof p.amount === 'number' && p.amount > 0) ? p.amount : paymentFallbackAmt })
              }
            })
          } else {
            const fallbackDate = item.updatedAt || creationDate;
            if (item.status === 'paid' && fallbackDate && isValidDate(fallbackDate)) {
              // Fallback if marked paid but has no payments array
              const bin = isSingleDay ? dayjs(fallbackDate).hour().toString() : dayjs(fallbackDate).format('YYYY-MM-DD')
              if (!results.some(r => r.bin === bin && r.matchedReason === 'payment')) {
                results.push({ bin, matchedDate: fallbackDate, matchedReason: 'payment', matchedAmount: paymentFallbackAmt })
              }
            }
          }
        }
        return results
      }

      if (isSingleDay) {
        let minHour = 24
        let maxHour = -1
        const hourlyItems: Record<string, any[]> = {}

        if (reportData && reportData.groups) {
          reportData.groups.forEach((group: any) => {
            if (group.items) {
              group.items.forEach((item: any) => {
                if (selectedStatus !== 'all' && item.status !== selectedStatus) return;
                const activeHours = getActiveDates(item, selectedStatus, true)
                if (activeHours.length === 0) {
                  const fallbackDate = item.time || item.createdAt || item.date || ''
                  const parsedHour = fallbackDate ? dayjs(fallbackDate).hour() : 12
                  const safeHour = isNaN(parsedHour) ? '12' : parsedHour.toString()
                  activeHours.push({
                    bin: safeHour,
                    matchedDate: fallbackDate,
                    matchedReason: 'creation',
                    matchedAmount: item.amount || 0,
                  })
                  if (item.status === 'paid' || (typeof item.paidAmount === 'number' && item.paidAmount > 0)) {
                    activeHours.push({
                      bin: safeHour,
                      matchedDate: fallbackDate,
                      matchedReason: 'payment',
                      matchedAmount: item.paidAmount || item.amount || 0,
                    })
                  }
                }
                activeHours.forEach(({ bin: hourStrVal, matchedDate, matchedReason, matchedAmount }) => {
                  const h = parseInt(hourStrVal, 10)
                  if (isNaN(h)) return
                  if (h < minHour) minHour = h
                  if (h > maxHour) maxHour = h
                  const hourStr = `${h.toString().padStart(2, '0')}:00`
                  if (!hourlyItems[hourStr]) hourlyItems[hourStr] = []
                  hourlyItems[hourStr].push({ ...item, matchedDate, matchedReason, matchedAmount, companyName: group.companyName || 'Unknown Company' })
                })
              })
            }
          })
        }
        
        if (minHour <= maxHour) {
          for (let h = minHour; h <= maxHour; h++) {
            const hourStr = `${h.toString().padStart(2, '0')}:00`
            const items = hourlyItems[hourStr] || []
            const total = items.filter(i => i.matchedReason === 'creation').reduce((acc, item) => acc + item.matchedAmount, 0)
            const pendingTotal = items
              .filter(i => i.matchedReason === 'creation' && i.status !== 'cancelled' && i.status !== 'paid')
              .reduce((acc, item) => acc + Math.max(0, (item.amount || 0) - (item.paidAmount || 0)), 0)
            const cancelledTotal = items.filter(i => i.matchedReason === 'creation' && i.status === 'cancelled').reduce((acc, item) => acc + item.matchedAmount, 0)
            const paidTotal = items.filter(i => i.matchedReason === 'payment').reduce((acc, item) => acc + item.matchedAmount, 0)
            
            // Get unique dealer names
            const dealerSet = new Set(items.map(i => i.dealerName || 'Unknown'))
        const dealerNames = dealerSet.size > 0 ? Array.from(dealerSet).join(', ') : 'No Bills'
            
            data.push({
              sortKey: hourStr,
              label: hourStr,
              dealer: dealerNames,
              timeStr: hourStr,
              totalPaid: total,
              pendingTotal,
              paidTotal,
              cancelledTotal,
              rawItems: items,
              timeRangeStr: `${hourStr} - ${(h + 1).toString().padStart(2, '0')}:00`
            })
          }
        }
      } else {
        const dailyItems: Record<string, any[]> = {}
        if (reportData && reportData.groups) {
          reportData.groups.forEach((group: any) => {
            if (group.items) {
              group.items.forEach((item: any) => {
                if (selectedStatus !== 'all' && item.status !== selectedStatus) return;
                const activeDates = getActiveDates(item, selectedStatus, false)
                if (activeDates.length === 0) {
                  const fallbackDate = item.time || item.createdAt || item.date || startStr
                  const formattedDate = dayjs(fallbackDate).format('YYYY-MM-DD')
                  activeDates.push({
                    bin: formattedDate && formattedDate !== 'Invalid Date' ? formattedDate : startStr,
                    matchedDate: fallbackDate,
                    matchedReason: 'creation',
                    matchedAmount: item.amount || 0,
                  })
                  if (item.status === 'paid' || (typeof item.paidAmount === 'number' && item.paidAmount > 0)) {
                    activeDates.push({
                      bin: formattedDate && formattedDate !== 'Invalid Date' ? formattedDate : startStr,
                      matchedDate: fallbackDate,
                      matchedReason: 'payment',
                      matchedAmount: item.paidAmount || item.amount || 0,
                    })
                  }
                }
                
                activeDates.forEach(({ bin: key, matchedDate, matchedReason, matchedAmount }) => {
                  if (!dailyItems[key]) dailyItems[key] = []
                  dailyItems[key].push({ ...item, matchedDate, matchedReason, matchedAmount, companyName: group.companyName || 'Unknown Company' })
                })
              })
            }
          })
        }
        const sortedKeys = Object.keys(dailyItems).sort((a, b) => a.localeCompare(b))
        const uniqueMonths = new Set(
          sortedKeys.filter(k => k !== 'Unknown').map(k => dayjs(k).format('YYYY-MM'))
        )
        const isSingleMonth = uniqueMonths.size === 1
        
        let prevMonth = ''
        
        data = sortedKeys.map(key => {
          const items = dailyItems[key] || [];
          const total = items.filter(i => i.matchedReason === 'creation').reduce((acc, item) => acc + item.matchedAmount, 0)
          const pendingTotal = items
            .filter(i => i.matchedReason === 'creation' && i.status !== 'cancelled' && i.status !== 'paid')
            .reduce((acc, item) => acc + Math.max(0, (item.amount || 0) - (item.paidAmount || 0)), 0)
          const cancelledTotal = items.filter(i => i.matchedReason === 'creation' && i.status === 'cancelled').reduce((acc, item) => acc + item.matchedAmount, 0)
          const paidTotal = items.filter(i => i.matchedReason === 'payment').reduce((acc, item) => acc + item.matchedAmount, 0)

          if (key === 'Unknown') {
            return { 
              sortKey: key, 
              label: 'Unknown', 
              fullDate: 'Unknown', 
              totalPaid: total, 
              pendingTotal,
              paidTotal,
              cancelledTotal,
              rawItems: items 
            }
          }
          
          const d = dayjs(key)
          const currentMonth = d.format('YYYY-MM')
          
          let label = ''
          if (isSingleMonth) {
            label = d.format('DD')
          } else {
            if (currentMonth !== prevMonth) {
              label = d.format('MMM DD')
              prevMonth = currentMonth
            } else {
              label = d.format('DD')
            }
          }

          return {
            sortKey: key,
            label,
            fullDate: d.format('MMM DD, YYYY'),
            totalPaid: total,
            pendingTotal,
            paidTotal,
            cancelledTotal,
            rawItems: items
          }
        })
      }
      setRawMaterialData(data)
    } catch (err) {
      console.error(err)
    } finally {
      setRawMaterialLoading(false)
    }
  }, [selectedStatus, selectedDealer, selectedCompany, selectedCategory, rawMaterialViewMode])

  useEffect(() => {
    if (activeMenu === 'raw-material' && startDate && endDate) {
      fetchRawMaterialData(startDate, endDate, rawMaterialViewMode)
    }
  }, [activeMenu, startDate, endDate, rawMaterialViewMode, fetchRawMaterialData])

  useEffect(() => {
    if (activeMenu === 'branch-billing' && startDate && endDate) {
      fetchBranchBillingData(startDate, endDate, presetKey, selectedBranch, activeMetricFilter, false)
      
      let intervalId: NodeJS.Timeout
      if (isLive) {
        intervalId = setInterval(() => {
          fetchBranchBillingData(startDate, endDate, presetKey, selectedBranch, activeMetricFilter, true)
        }, 10000) // Poll every 10 seconds
      }
      return () => {
        if (intervalId) clearInterval(intervalId)
      }
    }
  }, [activeMenu, startDate, endDate, presetKey, selectedBranch, activeMetricFilter, isLive, fetchBranchBillingData])

  const handleDateApply = (start: Date, end: Date, preset: string) => {
    setStartDate(start)
    setEndDate(end)
    setPresetKey(preset)
  }
  const branchesWithTotals = branches.map((b, i) => {
    let color = ''
    let isLight = false

    if (b.name.toUpperCase().includes('THOOTHUKUDI HOTEL')) {
      color = '#f97316' // Orange
      isLight = false // White text
    } else {
      const hue = Math.round(i * (360 / branches.length))
      color = `hsl(${hue}, 75%, 55%)`
      isLight = hue > 35 && hue < 200
    }
    
    const textColor = isLight ? '#1f2937' : '#ffffff'
    const total = chartData.reduce((acc, point) => acc + (point[b.id] || 0), 0)
    return { ...b, color, textColor, total }
  }).filter((b) => b.total > 0).sort((a, b) => b.total - a.total)

  let splitOffset = 0
  let average = 0
  if (selectedBranch !== 'all' && chartData.length > 0) {
    const dataKey = 'totalAmount'
    const validData = chartData.filter(i => i[dataKey] !== null)
    const dataMax = validData.length > 0 ? Math.max(...validData.map(i => i[dataKey])) : 0
    const dataMin = validData.length > 0 ? Math.min(...validData.map(i => i[dataKey])) : 0
    average = validData.length > 0 ? validData.reduce((acc, i) => acc + i[dataKey], 0) / validData.length : 0
    if (dataMax !== dataMin) {
      splitOffset = (dataMax - average) / (dataMax - dataMin)
      splitOffset = Math.max(0, Math.min(1, splitOffset))
    }
  }

  const validBranches = branchesWithTotals.filter(b => b.total > 0)
  
  let heatmapMax = 0
  let totalHeatmapMax = 0
  if (selectedBranch === 'all' && chartData.length > 0) {
    chartData.forEach(pt => {
      let currentHourTotal = 0
      validBranches.forEach(b => {
        if (pt[b.id]) {
          if (pt[b.id] > heatmapMax) heatmapMax = pt[b.id]
          currentHourTotal += pt[b.id]
        }
      })
      if (currentHourTotal > totalHeatmapMax) totalHeatmapMax = currentHourTotal
    })
  }

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const sortedPayload = [...payload].sort((a: any, b: any) => (b.value || 0) - (a.value || 0));
      const totalHourAmount = payload.reduce((sum: number, entry: any) => sum + (entry.value || 0), 0);
      return (
        <div style={{ backgroundColor: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(8px)', border: '1px solid #e5e7eb', borderRadius: '12px', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)', padding: '12px 16px', minWidth: '220px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', borderBottom: '1px solid #e5e7eb', paddingBottom: '6px' }}>
            <span style={{ color: '#374151', fontWeight: 700, fontSize: '14px' }}>{label}</span>
            {selectedBranch === 'all' && (
              <span style={{ color: '#111827', fontWeight: 800, fontSize: '14px' }}>₹{totalHourAmount.toLocaleString('en-IN')}</span>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {sortedPayload.map((entry: any, index: number) => {
              const val = entry.value || 0
              if (val === 0 && sortedPayload.length > 1) return null // Hide zero values in tooltip for multiple branches
              
              let branchName = ''
              if (selectedBranch === 'all') {
                const branch = branches.find(b => b.id === (entry.dataKey || entry.name))
                branchName = branch ? branch.name : entry.name
              } else {
                branchName = activeMetricFilter === 'total' ? 'Total Amount' : activeMetricFilter === 'counter' ? 'Counter Sales' : activeMetricFilter === 'table' ? 'Table Order' : 'Cancelled Bill'
              }

              return (
                <div key={index} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '13px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: entry.color || '#9333ea' }}></div>
                    <span style={{ color: '#4b5563', fontWeight: 500, maxWidth: '160px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{branchName}</span>
                  </div>
                  <span style={{ color: '#111827', fontWeight: 700, paddingLeft: '16px' }}>₹{val.toLocaleString('en-IN')}</span>
                </div>
              )
            })}
          </div>
        </div>
      );
    }
    return null;
  };

  const dealerSummary = useMemo(() => {
    if (activeMenu !== 'raw-material' || !rawMaterialData.length) return [];
    
    const map: Record<string, { amount: number, count: number }> = {};
    const processedBills = new Set<string>();

    rawMaterialData.forEach(d => {
      if (d.rawItems) {
        d.rawItems.forEach((item: any) => {
          let shouldInclude = false;
          if (visibleLines.total && item.matchedReason === 'creation') shouldInclude = true;
          if (visibleLines.paid && item.matchedReason === 'payment') shouldInclude = true;
          if (visibleLines.pending && item.matchedReason === 'creation' && item.status === 'pending') shouldInclude = true;
          if (visibleLines.cancelled && item.matchedReason === 'creation' && item.status === 'cancelled') shouldInclude = true;
          
          if (shouldInclude && !processedBills.has(item.id)) {
            processedBills.add(item.id);
            const name = item.dealerName || 'Unknown';
            const amt = item.matchedAmount || 0;
            if (!map[name]) map[name] = { amount: 0, count: 0 };
            map[name].amount += amt;
            map[name].count += 1;
          }
        });
      }
    });

    return Object.entries(map)
      .map(([name, data]) => ({ name, amount: data.amount, count: data.count }))
      .sort((a, b) => b.amount - a.amount);
  }, [rawMaterialData, activeMenu, selectedStatus, visibleLines]);

  const categorySummary = useMemo(() => {
    if (activeMenu !== 'raw-material' || !rawMaterialData.length) return [];
    
    const map: Record<string, number> = {};
    const processedBills = new Set<string>();

    rawMaterialData.forEach(d => {
      if (d.rawItems) {
        d.rawItems.forEach((item: any) => {
          let shouldInclude = false;
          if (visibleLines.total && item.matchedReason === 'creation') shouldInclude = true;
          if (visibleLines.paid && item.matchedReason === 'payment') shouldInclude = true;
          if (visibleLines.pending && item.matchedReason === 'creation' && item.status === 'pending') shouldInclude = true;
          if (visibleLines.cancelled && item.matchedReason === 'creation' && item.status === 'cancelled') shouldInclude = true;
          
          if (shouldInclude && !processedBills.has(item.id)) {
             processedBills.add(item.id);
             let billCategorizedAmount = 0;
             if (item.rawMaterials) {
               item.rawMaterials.forEach((rm: any) => {
                  const amt = rm.totalAmount || 0;
                  const billTotal = item.amount || 1;
                  const factor = item.matchedAmount / billTotal;
                  const scaledAmt = amt * factor;
                  
                  let catName = 'Others';
                  if (rm.category) {
                    catName = categories.find(c => c.id === rm.category)?.name || 'Others';
                  }
                  map[catName] = (map[catName] || 0) + scaledAmt;
                  billCategorizedAmount += scaledAmt;
               });
             }
             const remaining = (item.matchedAmount || 0) - billCategorizedAmount;
             if (remaining > 0.01 || remaining < -0.01) {
                map['Others'] = (map['Others'] || 0) + remaining;
             }
          }
        });
      }
    });

    const sorted = Object.entries(map).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
    const others = sorted.find(c => c.name === 'Others');
    const rest = sorted.filter(c => c.name !== 'Others');
    return others ? [...rest, others] : rest;
  }, [rawMaterialData, activeMenu, visibleLines, categories]);

  const dealerBills = useMemo(() => {
    if (activeMenu !== 'raw-material' || selectedDealer === 'all' || !rawMaterialData.length) return [];
    
    const bills: any[] = [];
    const processedBills = new Set<string>();

    rawMaterialData.forEach(d => {
      if (d.rawItems) {
        d.rawItems.forEach((item: any) => {
          let shouldInclude = false;
          if (visibleLines.total && item.matchedReason === 'creation') shouldInclude = true;
          if (visibleLines.paid && item.matchedReason === 'payment') shouldInclude = true;
          if (visibleLines.pending && item.matchedReason === 'creation' && item.status === 'pending') shouldInclude = true;
          if (visibleLines.cancelled && item.matchedReason === 'creation' && item.status === 'cancelled') shouldInclude = true;
          
          if (shouldInclude && !processedBills.has(item.id)) {
            processedBills.add(item.id);
            bills.push(item);
          }
        });
      }
    });

    return bills.sort((a, b) => new Date(b.matchedDate || b.date || b.time || 0).getTime() - new Date(a.matchedDate || a.date || a.time || 0).getTime());
  }, [rawMaterialData, activeMenu, selectedDealer, selectedStatus, visibleLines]);

  const totalDealerAmount = useMemo(() => {
    if (selectedDealer !== 'all') {
      return dealerBills.reduce((acc, b) => acc + (b.matchedAmount || 0), 0);
    }
    return dealerSummary.reduce((acc, d) => acc + d.amount, 0);
  }, [dealerSummary, dealerBills, selectedDealer]);

  const expandedDealerBills = useMemo(() => {
    if (!expandedSelectedDealer || !rawMaterialData.length) return [];
    
    const bills: any[] = [];
    const processedBills = new Set<string>();

    rawMaterialData.forEach(d => {
      if (d.rawItems) {
        d.rawItems.forEach((item: any) => {
          if (item.dealerName === expandedSelectedDealer) {
            let shouldInclude = false;
            if (visibleLines.total && item.matchedReason === 'creation') shouldInclude = true;
            if (visibleLines.paid && item.matchedReason === 'payment') shouldInclude = true;
            if (visibleLines.pending && item.matchedReason === 'creation' && item.status === 'pending') shouldInclude = true;
            if (visibleLines.cancelled && item.matchedReason === 'creation' && item.status === 'cancelled') shouldInclude = true;
            
            if (shouldInclude && !processedBills.has(item.id)) {
              processedBills.add(item.id);
              bills.push(item);
            }
          }
        });
      }
    });
    return bills.sort((a, b) => new Date(b.matchedDate || b.date || b.time || 0).getTime() - new Date(a.matchedDate || a.date || a.time || 0).getTime());
  }, [rawMaterialData, expandedSelectedDealer, visibleLines]);

  const expandedCategoryDealers = useMemo(() => {
    if (!expandedSelectedCategory || !rawMaterialData.length) return [];
    
    const map: Record<string, { amount: number, count: number }> = {};
    const processedBills = new Set<string>();

    rawMaterialData.forEach(d => {
      if (d.rawItems) {
        d.rawItems.forEach((item: any) => {
          let shouldInclude = false;
          if (visibleLines.total && item.matchedReason === 'creation') shouldInclude = true;
          if (visibleLines.paid && item.matchedReason === 'payment') shouldInclude = true;
          if (visibleLines.pending && item.matchedReason === 'creation' && item.status === 'pending') shouldInclude = true;
          if (visibleLines.cancelled && item.matchedReason === 'creation' && item.status === 'cancelled') shouldInclude = true;
          
          if (shouldInclude && !processedBills.has(item.id)) {
            processedBills.add(item.id);
            
            let catAmountInBill = 0;
            let billCategorizedAmount = 0;
            if (item.rawMaterials) {
              item.rawMaterials.forEach((rm: any) => {
                const amt = rm.totalAmount || 0;
                const billTotal = item.amount || 1;
                const factor = item.matchedAmount / billTotal;
                const scaledAmt = amt * factor;
                
                let catName = 'Others';
                if (rm.category) {
                  catName = categories.find((c: any) => c.id === rm.category)?.name || 'Others';
                }
                
                billCategorizedAmount += scaledAmt;
                if (catName === expandedSelectedCategory) {
                  catAmountInBill += scaledAmt;
                }
              });
            }
            if (expandedSelectedCategory === 'Others') {
              const remaining = (item.matchedAmount || 0) - billCategorizedAmount;
              if (remaining > 0.01 || remaining < -0.01) {
                 catAmountInBill += remaining;
              }
            }

            if (catAmountInBill > 0.01 || catAmountInBill < -0.01) {
               const dealerName = item.dealerName || 'Unknown';
               if (!map[dealerName]) map[dealerName] = { amount: 0, count: 0 };
               map[dealerName].amount += catAmountInBill;
               map[dealerName].count += 1;
            }
          }
        });
      }
    });

    return Object.entries(map)
      .map(([dealerName, data]) => ({ dealerName, amount: data.amount, count: data.count }))
      .sort((a, b) => b.amount - a.amount);
  }, [rawMaterialData, expandedSelectedCategory, visibleLines, categories]);

  const filteredGraphData = useMemo(() => {
    if (expandedSummaryView === 'none') return rawMaterialData;
    
    return rawMaterialData.map(bin => {
      let filteredItems = bin.rawItems || [];
      
      if (expandedSummaryView === 'dealers' && expandedSelectedDealer) {
        filteredItems = filteredItems.filter((item: any) => item.dealerName === expandedSelectedDealer);
      } else if (expandedSummaryView === 'categories' && expandedSelectedCategory) {
        if (expandedCategorySelectedDealer) {
          filteredItems = filteredItems.filter((item: any) => {
             if (item.dealerName !== expandedCategorySelectedDealer) return false;
             if (!item.rawMaterials) return expandedSelectedCategory === 'Others';
             let hasCat = false;
             item.rawMaterials.forEach((rm: any) => {
                const catName = rm.category ? (categories.find((c: any) => c.id === rm.category)?.name || 'Others') : 'Others';
                if (catName === expandedSelectedCategory) hasCat = true;
             });
             return hasCat || expandedSelectedCategory === 'Others';
          });
        } else {
          filteredItems = filteredItems.filter((item: any) => {
             if (!item.rawMaterials) return expandedSelectedCategory === 'Others';
             let hasCat = false;
             item.rawMaterials.forEach((rm: any) => {
                const catName = rm.category ? (categories.find((c: any) => c.id === rm.category)?.name || 'Others') : 'Others';
                if (catName === expandedSelectedCategory) hasCat = true;
             });
             return hasCat || expandedSelectedCategory === 'Others'; // Wait, what if they bought A but not Others? If expandedSelectedCategory is 'Others', the remaining calculation will include it.
          });
        }
      }

      let totalPaid = 0;
      let paidTotal = 0;
      let pendingTotal = 0;
      let cancelledTotal = 0;
      const dealerAmounts: Record<string, number> = {};

      const adjustedItems = filteredItems.map((item: any) => {
         let amountToAdd = item.matchedAmount || 0;
         
         if (expandedSummaryView === 'categories' && expandedSelectedCategory) {
            let catAmountInBill = 0;
            let billCategorizedAmount = 0;
            if (item.rawMaterials) {
               item.rawMaterials.forEach((rm: any) => {
                 const amt = rm.totalAmount || 0;
                 const billTotal = item.amount || 1;
                 const factor = (item.matchedAmount || 0) / billTotal;
                 const scaledAmt = amt * factor;
                 const catName = rm.category ? (categories.find((c: any) => c.id === rm.category)?.name || 'Others') : 'Others';
                 billCategorizedAmount += scaledAmt;
                 if (catName === expandedSelectedCategory) catAmountInBill += scaledAmt;
               });
            }
            if (expandedSelectedCategory === 'Others') {
               const remaining = (item.matchedAmount || 0) - billCategorizedAmount;
               if (remaining > 0.01 || remaining < -0.01) catAmountInBill += remaining;
            }
            amountToAdd = catAmountInBill;
         }

         if (item.matchedReason === 'creation') {
            totalPaid += amountToAdd;
            if (item.status === 'pending') pendingTotal += amountToAdd;
            if (item.status === 'cancelled') cancelledTotal += amountToAdd;
         }
         if (item.matchedReason === 'payment') {
            paidTotal += amountToAdd;
         }
         
         if (expandedSummaryView === 'categories' && expandedSelectedCategory && !expandedCategorySelectedDealer && item.matchedReason === 'creation') {
            const dealerName = item.dealerName || 'Unknown';
            dealerAmounts[dealerName] = (dealerAmounts[dealerName] || 0) + amountToAdd;
         }

         return { ...item, matchedAmount: amountToAdd };
      }).filter((item: any) => (item.matchedAmount > 0.01 || item.matchedAmount < -0.01)); // Only keep items that actually have amount for this category!

      return {
        ...bin,
        totalPaid,
        paidTotal,
        pendingTotal,
        cancelledTotal,
        ...dealerAmounts,
        rawItems: adjustedItems
      };
    });
  }, [rawMaterialData, expandedSummaryView, expandedSelectedCategory, expandedCategorySelectedDealer, expandedSelectedDealer, categories]);

  const expandedCategoryDealerBills = useMemo(() => {
    if (!expandedSelectedCategory || !expandedCategorySelectedDealer || !rawMaterialData.length) return [];
    
    const bills: any[] = [];
    const processedBills = new Set<string>();

    rawMaterialData.forEach(d => {
      if (d.rawItems) {
        d.rawItems.forEach((item: any) => {
          if (item.dealerName !== expandedCategorySelectedDealer) return;
          
          let shouldInclude = false;
          if (visibleLines.total && item.matchedReason === 'creation') shouldInclude = true;
          if (visibleLines.paid && item.matchedReason === 'payment') shouldInclude = true;
          if (visibleLines.pending && item.matchedReason === 'creation' && item.status === 'pending') shouldInclude = true;
          if (visibleLines.cancelled && item.matchedReason === 'creation' && item.status === 'cancelled') shouldInclude = true;
          
          if (shouldInclude && !processedBills.has(item.id)) {
            let catAmountInBill = 0;
            let billCategorizedAmount = 0;
            if (item.rawMaterials) {
              item.rawMaterials.forEach((rm: any) => {
                const amt = rm.totalAmount || 0;
                const billTotal = item.amount || 1;
                const factor = item.matchedAmount / billTotal;
                const scaledAmt = amt * factor;
                
                let catName = 'Others';
                if (rm.category) {
                  catName = categories.find((c: any) => c.id === rm.category)?.name || 'Others';
                }
                
                billCategorizedAmount += scaledAmt;
                if (catName === expandedSelectedCategory) {
                  catAmountInBill += scaledAmt;
                }
              });
            }

            if (expandedSelectedCategory === 'Others') {
              const remaining = (item.matchedAmount || 0) - billCategorizedAmount;
              if (remaining > 0.01 || remaining < -0.01) {
                 catAmountInBill += remaining;
              }
            }

            if (catAmountInBill > 0.01 || catAmountInBill < -0.01) {
               processedBills.add(item.id);
               bills.push({ ...item, categorySpecificAmount: catAmountInBill });
            }
          }
        });
      }
    });

    return bills.sort((a, b) => new Date(b.matchedDate || b.date || b.time || 0).getTime() - new Date(a.matchedDate || a.date || a.time || 0).getTime());
  }, [rawMaterialData, expandedSelectedCategory, expandedCategorySelectedDealer, visibleLines, categories]);

  const totalCategoryAmount = useMemo(() => {
    return categorySummary.reduce((acc, c) => acc + c.amount, 0);
  }, [categorySummary]);

  return (
    <div style={{ backgroundColor: '#f0f4f9', minHeight: '100vh', width: '100vw', margin: 0, padding: 0, overflowX: 'hidden' }}>
      
      {/* Header */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        height: '64px',
        backgroundColor: '#fff',
        borderBottom: '1px solid #e0e0e0',
        padding: '0 20px',
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 40
      }}>
        <button 
          onClick={() => setSidebarOpen(!isSidebarOpen)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '8px', marginRight: '16px', display: 'flex', alignItems: 'center' }}
        >
          <Menu size={24} color="#5f6368" />
        </button>
        
        <div style={{ fontSize: '22px', color: '#5f6368', marginRight: '40px', display: 'flex', alignItems: 'center', letterSpacing: '-0.5px' }}>
          <span style={{ fontWeight: 600, color: '#4285f4' }}>Report</span>
          <span style={{ marginLeft: '4px', color: '#5f6368' }}>Graph</span>
        </div>



        {/* Date Picker on the right */}
        <div 
          style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }} 
          data-theme="light"
        >
          <style dangerouslySetInnerHTML={{__html: `
            .google-daterange-popover {
              left: auto !important;
              right: 0 !important;
            }
            .google-sidebar {
              position: fixed;
              top: 64px;
              left: 0;
              width: 72px;
              height: calc(100vh - 64px);
              background-color: #f8f9fa;
              z-index: 50;
              padding-top: 12px;
              transition: width 0.2s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.2s;
              overflow: hidden;
              white-space: nowrap;
              border-right: 1px solid #e8eaed;
              display: flex;
              flex-direction: column;
            }
            .google-sidebar:hover {
              width: 256px;
              background-color: #ffffff;
              box-shadow: 1px 0 2px 0 rgba(60,64,67,.1), 2px 0 6px 2px rgba(60,64,67,.05);
            }
            .google-nav-item {
              display: flex;
              align-items: center;
              height: 48px;
              width: 48px;
              border-radius: 24px;
              text-decoration: none;
              font-weight: 500;
              color: #3c4043;
              margin-bottom: 8px;
              transition: width 0.2s cubic-bezier(0.4, 0, 0.2, 1), background-color 0.2s, color 0.2s;
              overflow: hidden;
              cursor: pointer;
            }
            .google-sidebar:hover .google-nav-item {
              width: 100%;
            }
            .google-nav-item.active {
              background-color: #9333ea;
              color: #ffffff;
            }
            .google-nav-item:not(.active):hover {
              background-color: #f1f3f4;
            }
            .google-nav-icon {
              width: 48px;
              height: 48px;
              display: flex;
              align-items: center;
              justify-content: center;
              flex-shrink: 0;
            }
            .google-nav-label {
              padding-left: 12px;
              opacity: 0;
              transition: opacity 0.2s;
            }
            .google-sidebar:hover .google-nav-label {
              opacity: 1;
              transition-delay: 0.1s;
            }
          `}} />
          <GoogleDateRangePicker
            startDate={startDate}
            endDate={endDate}
            presetKey={presetKey}
            onApply={handleDateApply}
            isFilterActive={presetKey !== 'today'}
          />
        </div>
      </header>

      {/* Left Sidebar Overlay */}
      <aside className="google-sidebar">
        <div style={{ padding: '0 12px', flex: 1 }}>
          <Link href="/admin" className={`google-nav-item ${activeMenu === 'home' ? 'active' : ''}`}>
            <div className="google-nav-icon">
              <HomeIcon size={22} />
            </div>
            <span className="google-nav-label">Home</span>
          </Link>
          <a href="#" onClick={(e) => { e.preventDefault(); setActiveMenu('branch-billing'); }} className={`google-nav-item ${activeMenu === 'branch-billing' ? 'active' : ''}`}>
            <div className="google-nav-icon">
              <BarChart2 size={22} />
            </div>
            <span className="google-nav-label">Branch Billings</span>
          </a>
          <a href="#" onClick={(e) => { e.preventDefault(); setActiveMenu('raw-material'); }} className={`google-nav-item ${activeMenu === 'raw-material' ? 'active' : ''}`}>
            <div className="google-nav-icon">
              <FileText size={22} />
            </div>
            <span className="google-nav-label">Raw Material</span>
          </a>
        </div>
      </aside>

      {/* Main Content Area */}
      <main style={{ 
        paddingTop: '64px', 
        paddingLeft: '72px', 
        minHeight: '100vh',
      }}>
        <div style={{ padding: '24px' }}>
          
          {/* Toolbar Container */}
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
            padding: '16px 24px',
            width: '100%',
            marginBottom: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            {/* Filters */}
            <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
              <div style={{ position: 'relative' }}>
                <button
                  onClick={() => setIsPresetDropdownOpen(!isPresetDropdownOpen)}
                  style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 16px',
                  backgroundColor: isPresetDropdownOpen ? '#f3e8ff' : '#faf5ff',
                  color: '#9333ea',
                  border: '1px solid #e9d5ff',
                  borderRadius: '8px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontSize: '13px',
                  outline: 'none',
                  transition: 'all 0.2s'
                }}
              >
                {GRAPH_PRESETS.find(p => p.key === (presetKey === 'custom' ? 'all' : presetKey))?.label || 'Timeframe'}
                <ChevronDown size={16} />
              </button>

              {isPresetDropdownOpen && (
                <>
                  <div 
                    style={{ position: 'fixed', inset: 0, zIndex: 40 }} 
                    onClick={() => setIsPresetDropdownOpen(false)} 
                  />
                  <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    left: 0,
                    backgroundColor: '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                    padding: '8px 0',
                    minWidth: '180px',
                    zIndex: 50,
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    {GRAPH_PRESETS.map((preset) => {
                      const isSelected = presetKey === preset.key || (presetKey === 'custom' && preset.key === 'all');
                      return (
                        <button
                          key={preset.key}
                          onClick={() => {
                            if (preset.key === 'all') {
                              handleDateApply(new Date('2020-01-01'), new Date(), 'custom');
                            } else {
                              const [s, e] = getPresetDates(preset.key, 'past');
                              handleDateApply(s, e, preset.key);
                            }
                            setIsPresetDropdownOpen(false);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            width: '100%',
                            padding: '8px 16px',
                            backgroundColor: isSelected ? '#faf5ff' : 'transparent',
                            color: isSelected ? '#9333ea' : '#374151',
                            border: 'none',
                            textAlign: 'left',
                            fontSize: '13px',
                            fontWeight: isSelected ? 600 : 500,
                            cursor: 'pointer',
                            transition: 'background-color 0.1s'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#faf5ff' : '#f9fafb'}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#faf5ff' : 'transparent'}
                        >
                          {preset.label}
                          {isSelected && <Check size={16} color="#9333ea" />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {activeMenu === 'raw-material' && (
              <div style={{
                display: 'flex',
                backgroundColor: '#f3f4f6',
                border: '1px solid #e5e7eb',
                borderRadius: '8px',
                padding: '3px',
                gap: '2px',
                alignItems: 'center'
              }}>
                <button
                  type="button"
                  onClick={() => setRawMaterialViewMode('single')}
                  title="Single: Show only bills submitted on selected dates"
                  style={{
                    padding: '6px 14px',
                    fontSize: '13px',
                    fontWeight: rawMaterialViewMode === 'single' ? 700 : 500,
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: rawMaterialViewMode === 'single' ? '#ffffff' : 'transparent',
                    color: rawMaterialViewMode === 'single' ? '#111827' : '#6b7280',
                    boxShadow: rawMaterialViewMode === 'single' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  Single
                </button>
                <button
                  type="button"
                  onClick={() => setRawMaterialViewMode('combined')}
                  title="Combined: Show submitted bills and older bills with payments on selected dates"
                  style={{
                    padding: '6px 14px',
                    fontSize: '13px',
                    fontWeight: rawMaterialViewMode === 'combined' ? 700 : 500,
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: rawMaterialViewMode === 'combined' ? '#ffffff' : 'transparent',
                    color: rawMaterialViewMode === 'combined' ? '#111827' : '#6b7280',
                    boxShadow: rawMaterialViewMode === 'combined' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  Combined
                </button>
              </div>
            )}

            {activeMenu === 'raw-material' && (
              <div style={{ position: 'relative' }}>
                <button
                  onClick={() => setIsStatusDropdownOpen(!isStatusDropdownOpen)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 16px',
                    backgroundColor: isStatusDropdownOpen ? '#f3f4f6' : '#ffffff',
                    color: '#374151',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontSize: '13px',
                    outline: 'none',
                    transition: 'all 0.2s'
                  }}
                >
                  {selectedStatus === 'all' ? 'All Status' : selectedStatus.charAt(0).toUpperCase() + selectedStatus.slice(1)}
                  <ChevronDown size={16} color="#6b7280" />
                </button>

                {isStatusDropdownOpen && (
                  <>
                    <div 
                      style={{ position: 'fixed', inset: 0, zIndex: 40 }} 
                      onClick={() => setIsStatusDropdownOpen(false)} 
                    />
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 4px)',
                      left: 0,
                      backgroundColor: '#ffffff',
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px',
                      boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                      padding: '8px 0',
                      minWidth: '140px',
                      zIndex: 50,
                      display: 'flex',
                      flexDirection: 'column'
                    }}>
                      {[
                        { value: 'all', label: 'All Status' },
                        { value: 'pending', label: 'Pending' },
                        { value: 'paid', label: 'Paid' },
                        { value: 'cancelled', label: 'Cancelled' }
                      ].map((status) => {
                        const isSelected = selectedStatus === status.value;
                        return (
                          <button
                            key={status.value}
                            onClick={() => {
                              setSelectedStatus(status.value);
                              setIsStatusDropdownOpen(false);
                              if (status.value === 'all') {
                                setVisibleLines({ total: true, paid: true, pending: true, cancelled: true });
                              } else if (status.value === 'paid') {
                                setVisibleLines({ total: false, paid: true, pending: false, cancelled: false });
                              } else if (status.value === 'pending') {
                                setVisibleLines({ total: false, paid: false, pending: true, cancelled: false });
                              } else if (status.value === 'cancelled') {
                                setVisibleLines({ total: false, paid: false, pending: false, cancelled: true });
                              }
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              width: '100%',
                              padding: '8px 16px',
                              backgroundColor: isSelected ? '#f3f4f6' : 'transparent',
                              color: isSelected ? '#111827' : '#374151',
                              border: 'none',
                              textAlign: 'left',
                              fontSize: '13px',
                              fontWeight: isSelected ? 600 : 500,
                              cursor: 'pointer',
                              transition: 'background-color 0.1s'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#f3f4f6' : '#f9fafb'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#f3f4f6' : 'transparent'}
                          >
                            {status.label}
                            {isSelected && <Check size={16} color="#374151" />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}

            {activeMenu === 'raw-material' && (
              <div style={{ position: 'relative' }}>
                <button
                  onClick={() => {
                    if (!isDealerDropdownOpen) setDealerSearchQuery('');
                    setIsDealerDropdownOpen(!isDealerDropdownOpen);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 16px',
                    backgroundColor: isDealerDropdownOpen ? '#f3f4f6' : '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    color: '#374151',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    outline: 'none',
                    transition: 'all 0.2s'
                  }}
                >
                  {selectedDealer === 'all' ? 'All Dealers' : dealers.find(d => d.id === selectedDealer)?.name || 'All Dealers'}
                  <ChevronDown size={14} color="#6b7280" />
                </button>

                {isDealerDropdownOpen && (
                  <>
                    <div 
                      style={{ position: 'fixed', inset: 0, zIndex: 40 }} 
                      onClick={() => setIsDealerDropdownOpen(false)} 
                    />
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 4px)',
                      left: 0,
                      width: '240px',
                      maxHeight: '350px',
                      overflowY: 'auto',
                      backgroundColor: '#ffffff',
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px',
                      boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                      zIndex: 50,
                      display: 'flex',
                      flexDirection: 'column',
                      padding: '8px 0'
                    }}>
                      <div style={{ padding: '0 12px 8px 12px', borderBottom: '1px solid #f3f4f6', marginBottom: '4px' }}>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            autoFocus
                            type="text"
                            placeholder="Search dealer..."
                            value={dealerSearchQuery}
                            onChange={(e) => setDealerSearchQuery(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              width: '100%',
                              padding: '6px 28px 6px 12px',
                              border: '1px solid #e5e7eb',
                              borderRadius: '6px',
                              fontSize: '13px',
                              outline: 'none'
                            }}
                          />
                          {dealerSearchQuery && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setDealerSearchQuery('');
                                setSelectedDealer('all');
                              }}
                              style={{
                                position: 'absolute',
                                right: '6px',
                                background: 'transparent',
                                border: 'none',
                                cursor: 'pointer',
                                padding: '4px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#9ca3af'
                              }}
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                      {[{ id: 'all', name: 'All Dealers' }, ...dealers.filter(d => d.name.toLowerCase().includes(dealerSearchQuery.toLowerCase()))].map((dealer) => {
                        const isSelected = selectedDealer === dealer.id;
                        return (
                          <button
                            key={dealer.id}
                            onClick={() => {
                              setSelectedDealer(dealer.id);
                              setIsDealerDropdownOpen(false);
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              width: '100%',
                              padding: '8px 16px',
                              backgroundColor: isSelected ? '#f3f4f6' : 'transparent',
                              color: isSelected ? '#111827' : '#374151',
                              border: 'none',
                              textAlign: 'left',
                              fontSize: '13px',
                              fontWeight: isSelected ? 600 : 500,
                              cursor: 'pointer',
                              transition: 'background-color 0.1s'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#f3f4f6' : '#f9fafb'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#f3f4f6' : 'transparent'}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '140px' }}>
                              {dealer.name}
                            </span>
                            {isSelected && <Check size={16} color="#374151" style={{ flexShrink: 0 }} />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}

            {activeMenu === 'raw-material' && (
              <div style={{ position: 'relative' }}>
                <button
                  onClick={() => {
                    if (!isCompanyDropdownOpen) setCompanySearchQuery('');
                    setIsCompanyDropdownOpen(!isCompanyDropdownOpen);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 16px',
                    backgroundColor: isCompanyDropdownOpen ? '#f3f4f6' : '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    color: '#374151',
                    fontSize: '13px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                  }}
                >
                  <Building2 size={16} color="#6b7280" />
                  <span style={{ maxWidth: '100px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {selectedCompany === 'all' ? 'All Companies' : companies.find(c => c.id === selectedCompany)?.name || 'Unknown Company'}
                  </span>
                  <ChevronDown size={14} color="#9ca3af" />
                </button>

                {isCompanyDropdownOpen && (
                  <>
                    <div style={{ position: 'fixed', inset: 0, zIndex: 40 }} onClick={() => setIsCompanyDropdownOpen(false)}></div>
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      left: 0,
                      width: '240px',
                      maxHeight: '300px',
                      overflowY: 'auto',
                      backgroundColor: '#ffffff',
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px',
                      boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                      zIndex: 50,
                      display: 'flex',
                      flexDirection: 'column'
                    }}>
                      <div style={{ padding: '0 12px 8px 12px', borderBottom: '1px solid #f3f4f6', marginBottom: '4px' }}>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            autoFocus
                            type="text"
                            placeholder="Search company..."
                            value={companySearchQuery}
                            onChange={(e) => setCompanySearchQuery(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            style={{ width: '100%', padding: '6px 28px 6px 12px', border: '1px solid #e5e7eb', borderRadius: '6px', fontSize: '13px', outline: 'none' }}
                          />
                          {companySearchQuery && (
                            <button onClick={(e) => { e.stopPropagation(); setCompanySearchQuery(''); setSelectedCompany('all'); }} style={{ position: 'absolute', right: '6px', background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9ca3af' }}>
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                      {[{ id: 'all', name: 'All Companies' }, ...companies.filter(c => c.name.toLowerCase().includes(companySearchQuery.toLowerCase()))].map((company) => {
                        const isSelected = selectedCompany === company.id;
                        return (
                          <button
                            key={company.id}
                            onClick={() => { setSelectedCompany(company.id); setIsCompanyDropdownOpen(false); }}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: '8px 16px', backgroundColor: isSelected ? '#f3f4f6' : 'transparent', color: isSelected ? '#111827' : '#374151', border: 'none', textAlign: 'left', fontSize: '13px', fontWeight: isSelected ? 600 : 500, cursor: 'pointer' }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#f3f4f6' : '#f9fafb'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#f3f4f6' : 'transparent'}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '140px' }}>{company.name}</span>
                            {isSelected && <Check size={16} color="#374151" style={{ flexShrink: 0 }} />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}

            {activeMenu === 'raw-material' && (
              <div style={{ position: 'relative' }}>
                <button
                  onClick={() => {
                    if (!isCategoryDropdownOpen) setCategorySearchQuery('');
                    setIsCategoryDropdownOpen(!isCategoryDropdownOpen);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 16px',
                    backgroundColor: isCategoryDropdownOpen ? '#f3f4f6' : '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    color: '#374151',
                    fontSize: '13px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                  }}
                >
                  <Tag size={16} color="#6b7280" />
                  <span style={{ maxWidth: '100px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {selectedCategory === 'all' ? 'All Categories' : categories.find(c => c.id === selectedCategory)?.name || 'Unknown Category'}
                  </span>
                  <ChevronDown size={14} color="#9ca3af" />
                </button>

                {isCategoryDropdownOpen && (
                  <>
                    <div style={{ position: 'fixed', inset: 0, zIndex: 40 }} onClick={() => setIsCategoryDropdownOpen(false)}></div>
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      left: 0,
                      width: '240px',
                      maxHeight: '300px',
                      overflowY: 'auto',
                      backgroundColor: '#ffffff',
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px',
                      boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                      zIndex: 50,
                      display: 'flex',
                      flexDirection: 'column'
                    }}>
                      <div style={{ padding: '0 12px 8px 12px', borderBottom: '1px solid #f3f4f6', marginBottom: '4px' }}>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            autoFocus
                            type="text"
                            placeholder="Search category..."
                            value={categorySearchQuery}
                            onChange={(e) => setCategorySearchQuery(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            style={{ width: '100%', padding: '6px 28px 6px 12px', border: '1px solid #e5e7eb', borderRadius: '6px', fontSize: '13px', outline: 'none' }}
                          />
                          {categorySearchQuery && (
                            <button onClick={(e) => { e.stopPropagation(); setCategorySearchQuery(''); setSelectedCategory('all'); }} style={{ position: 'absolute', right: '6px', background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9ca3af' }}>
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                      {[{ id: 'all', name: 'All Categories' }, ...categories.filter(c => c.name.toLowerCase().includes(categorySearchQuery.toLowerCase()))].map((category) => {
                        const isSelected = selectedCategory === category.id;
                        return (
                          <button
                            key={category.id}
                            onClick={() => { setSelectedCategory(category.id); setIsCategoryDropdownOpen(false); }}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: '8px 16px', backgroundColor: isSelected ? '#f3f4f6' : 'transparent', color: isSelected ? '#111827' : '#374151', border: 'none', textAlign: 'left', fontSize: '13px', fontWeight: isSelected ? 600 : 500, cursor: 'pointer' }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#f3f4f6' : '#f9fafb'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#f3f4f6' : 'transparent'}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '140px' }}>{category.name}</span>
                            {isSelected && <Check size={16} color="#374151" style={{ flexShrink: 0 }} />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
            </div>
            
            {/* Actions */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                   <div style={{ display: 'flex', backgroundColor: '#f3f4f6', padding: '4px', borderRadius: '20px' }}>
                     <button onClick={() => setGraphType('line')} style={{ padding: '4px 12px', fontSize: '12px', fontWeight: 600, borderRadius: '16px', border: 'none', backgroundColor: graphType === 'line' ? '#fff' : 'transparent', color: graphType === 'line' ? '#374151' : '#6b7280', boxShadow: graphType === 'line' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none', cursor: 'pointer', transition: 'all 0.2s' }}>Line</button>
                     <button onClick={() => setGraphType('bar')} style={{ padding: '4px 12px', fontSize: '12px', fontWeight: 600, borderRadius: '16px', border: 'none', backgroundColor: graphType === 'bar' ? '#fff' : 'transparent', color: graphType === 'bar' ? '#374151' : '#6b7280', boxShadow: graphType === 'bar' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none', cursor: 'pointer', transition: 'all 0.2s' }}>Bar</button>
                   </div>
               {activeMenu === 'branch-billing' && (
                 <>
                   <button
                     onClick={() => {
                       const nextLive = !isLive
                       setIsLive(nextLive)
                       if (nextLive) {
                         setStartDate(new Date())
                         setEndDate(new Date())
                         setPresetKey('today')
                       }
                     }}
                     style={{
                       display: 'flex',
                       alignItems: 'center',
                       gap: '6px',
                       padding: '6px 16px',
                       background: isLive ? '#fef2f2' : '#ffffff',
                       border: `1px solid ${isLive ? '#ef4444' : '#e5e7eb'}`,
                       borderRadius: '20px',
                       color: isLive ? '#ef4444' : '#374151',
                       fontSize: '13px',
                       fontWeight: 600,
                       cursor: 'pointer',
                       transition: 'all 0.2s'
                     }}
                   >
                     <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: isLive ? '#ef4444' : '#9ca3af', boxShadow: isLive ? '0 0 8px rgba(239, 68, 68, 0.6)' : 'none' }}></div>
                     Live
                   </button>
                   <select 
                     value={selectedBranch}
                     onChange={(e) => setSelectedBranch(e.target.value)}
                     style={{ padding: '6px 28px 6px 12px', background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '20px', color: '#374151', fontSize: '13px', fontWeight: 600, outline: 'none', cursor: 'pointer', appearance: 'none', backgroundImage: 'url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2212%22%20height%3D%2212%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23374151%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 8px center' }}
                   >
                     <option value="all">All Branches</option>
                     {branches.map(b => (
                       <option key={b.id} value={b.id}>{b.name}</option>
                     ))}
                   </select>
                 </>
               )}
            </div>
          </div>

          {/* Main Content Layout */}
          <div style={{ display: 'flex', gap: '20px', width: '100%', alignItems: 'flex-start' }}>
            {/* Graph Container */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
              padding: '20px 24px',
              flex: 1,
              minWidth: 0,
              margin: '0',
              height: '520px',
              display: 'flex',
              flexDirection: 'column'
            }}>
            {/* Graph Area */}
            <div style={{ flex: 1, border: '1px dashed #e5e7eb', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9ca3af', backgroundColor: '#fafafa', position: 'relative' }}>
              {activeMenu === 'raw-material' ? (
                rawMaterialLoading ? (
                  <div style={{ color: '#9ca3af' }}>Loading raw material data...</div>
                ) : rawMaterialData.length > 0 ? (
                  <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', position: 'relative' }}>
                    {true && (
                      <div style={{ position: 'absolute', top: 0, left: 0, zIndex: 10, display: 'flex', borderRadius: '8px 0 8px 0', overflow: 'hidden', boxShadow: '2px 2px 10px rgba(0, 0, 0, 0.05)' }}>
                        <div 
                          onClick={() => setVisibleLines(prev => ({ ...prev, total: !prev.total }))}
                          style={{ backgroundColor: '#9333ea', padding: '12px 16px', color: '#fff', minWidth: '130px', display: 'flex', flexDirection: 'column', justifyContent: 'center', cursor: 'pointer', opacity: visibleLines.total ? 1 : 0.6, transition: 'all 0.2s' }}
                        >
                          <div style={{ fontSize: '11px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', opacity: 0.9, marginBottom: '6px' }}>
                            {visibleLines.total ? <CheckSquare size={12} /> : <Square size={12} />} TOTAL BILL
                          </div>
                          <div style={{ fontSize: '22px', fontWeight: 500 }}>₹{filteredGraphData.reduce((acc, d) => acc + (d.totalPaid || 0), 0).toLocaleString('en-IN')}</div>
                        </div>

                        <div 
                          onClick={() => setVisibleLines(prev => ({ ...prev, paid: !prev.paid }))}
                          style={{ backgroundColor: '#16a34a', padding: '12px 16px', color: '#fff', minWidth: '130px', display: 'flex', flexDirection: 'column', justifyContent: 'center', cursor: 'pointer', opacity: visibleLines.paid ? 1 : 0.6, transition: 'all 0.2s' }}
                        >
                          <div style={{ fontSize: '11px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', opacity: 0.9, marginBottom: '6px' }}>
                            {visibleLines.paid ? <CheckSquare size={12} /> : <Square size={12} />} PAID
                          </div>
                          <div style={{ fontSize: '22px', fontWeight: 500 }}>₹{filteredGraphData.reduce((acc, d) => acc + (d.paidTotal || 0), 0).toLocaleString('en-IN')}</div>
                        </div>

                        <div 
                          onClick={() => setVisibleLines(prev => ({ ...prev, pending: !prev.pending }))}
                          style={{ backgroundColor: '#ca8a04', padding: '12px 16px', color: '#fff', minWidth: '130px', display: 'flex', flexDirection: 'column', justifyContent: 'center', cursor: 'pointer', opacity: visibleLines.pending ? 1 : 0.6, transition: 'all 0.2s' }}
                        >
                          <div style={{ fontSize: '11px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', opacity: 0.9, marginBottom: '6px' }}>
                            {visibleLines.pending ? <CheckSquare size={12} /> : <Square size={12} />} PENDING
                          </div>
                          <div style={{ fontSize: '22px', fontWeight: 500 }}>₹{filteredGraphData.reduce((acc, d) => acc + (d.pendingTotal || 0), 0).toLocaleString('en-IN')}</div>
                        </div>

                        <div 
                          onClick={() => setVisibleLines(prev => ({ ...prev, cancelled: !prev.cancelled }))}
                          style={{ backgroundColor: '#ef4444', padding: '12px 16px', color: '#fff', minWidth: '130px', display: 'flex', flexDirection: 'column', justifyContent: 'center', cursor: 'pointer', opacity: visibleLines.cancelled ? 1 : 0.6, transition: 'all 0.2s' }}
                        >
                          <div style={{ fontSize: '11px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', opacity: 0.9, marginBottom: '6px' }}>
                            {visibleLines.cancelled ? <CheckSquare size={12} /> : <Square size={12} />} CANCELLED
                          </div>
                          <div style={{ fontSize: '22px', fontWeight: 500 }}>₹{filteredGraphData.reduce((acc, d) => acc + (d.cancelledTotal || 0), 0).toLocaleString('en-IN')}</div>
                        </div>
                      </div>
                    )}
                    <div style={{ flex: 1, minHeight: 0, marginTop: '20px' }}>
                      <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={filteredGraphData} margin={{ top: 85, right: 0, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} dy={10} interval={0} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} dx={-10} tickFormatter={(val) => val >= 1000 ? `₹${(val / 1000).toFixed(1)}K` : `₹${val}`} orientation="left" />
                        <Tooltip 
                          cursor={{ fill: 'rgba(0,0,0,0.05)' }}
                          position={{ y: 0 }}
                          allowEscapeViewBox={{ x: true, y: true }}
                          wrapperStyle={{ zIndex: 100 }}
                          content={(props: any) => {
                            const { active, payload } = props;
                            if (active && payload && payload.length) {
                              const data = payload[0].payload;
                              const label = data.label;
                              
                              let filteredItems = [];
                              if (data.rawItems && data.rawItems.length > 0) {
                                filteredItems = data.rawItems.filter((item: any) => {
                                  if (visibleLines.total && item.matchedReason === 'creation') return true;
                                  if (visibleLines.paid && item.matchedReason === 'payment') return true;
                                  if (visibleLines.pending && item.matchedReason === 'creation' && item.status === 'pending') return true;
                                  if (visibleLines.cancelled && item.matchedReason === 'creation' && item.status === 'cancelled') return true;
                                  return false;
                                });
                              }
                              const tooltipTotal = filteredItems.reduce((acc: number, item: any) => acc + (item.matchedAmount || 0), 0);

                              return (
                                <div style={{ backgroundColor: '#fff', padding: '10px 14px', border: '1px solid #e5e7eb', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)', minWidth: '150px' }}>
                                  {filteredItems.length > 0 ? (
                                    <>
                                      <div style={{ color: '#6b7280', fontSize: '12px', marginBottom: '8px', borderBottom: '1px solid #f3f4f6', paddingBottom: '6px' }}>
                                        {data.timeStr ? 'Time: ' : 'Date: '}
                                        <span style={{ color: '#111827', fontWeight: 600 }}>{data.timeRangeStr || data.timeStr || data.fullDate || label}</span>
                                      </div>
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '8px', maxHeight: '250px', overflowY: 'scroll', paddingRight: '8px' }}>
                                        {/* Force scrollbar to be visible so Mac users know there are more items */}
                                        {filteredItems.map((item: any, i: number) => (
                                          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
                                            <div>
                                              <div style={{ color: '#111827', fontWeight: 600, fontSize: '13px' }}>{item.dealerName || 'Unknown'}</div>
                                              <div style={{ color: '#9ca3af', fontSize: '11px' }}>
                                                {item.companyName && <span style={{ marginRight: '4px' }}>{item.companyName} •</span>}
                                                {(() => {
                                                  if (item.matchedReason === 'payment') return item.matchedDate ? dayjs(item.matchedDate).format('HH:mm') : '';
                                                  if (item.status === 'cancelled' || item.status === 'paid') return dayjs(item.updatedAt || item.time).format('HH:mm');
                                                  return item.time ? dayjs(item.time).format('HH:mm') : '';
                                                })()}
                                              </div>
                                            </div>
                                            <div style={{ color: '#111827', fontWeight: 600, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                              <div style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: item.status === 'paid' ? '#16a34a' : item.status === 'pending' ? '#ca8a04' : item.status === 'cancelled' ? '#ef4444' : '#60a5fa' }}></div>
                                              ₹{(item.matchedAmount || 0).toLocaleString('en-IN')}
                                              {item.status && (
                                                <span style={{ 
                                                  fontSize: '10px', 
                                                  padding: '2px 6px', 
                                                  borderRadius: '12px', 
                                                  backgroundColor: item.status === 'paid' ? '#dcfce7' : item.status === 'pending' ? '#fef9c3' : '#fee2e2', 
                                                  color: item.status === 'paid' ? '#166534' : item.status === 'pending' ? '#854d0e' : '#991b1b',
                                                  marginLeft: '4px',
                                                  textTransform: 'capitalize',
                                                  fontWeight: 500
                                                }}>
                                                  {item.matchedReason === 'payment' ? 'Paid' : 'New'}
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                      {filteredItems.length > 5 && (
                                        <div style={{ textAlign: 'center', fontSize: '11px', color: '#9ca3af', marginBottom: '8px', paddingBottom: '4px', borderBottom: '1px dashed #e5e7eb' }}>
                                          ↓ Scroll down inside popup to see all {filteredItems.length} bills ↓
                                        </div>
                                      )}
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', borderTop: '1px solid #f3f4f6', paddingTop: '6px' }}>
                                        {visibleLines.total && (
                                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <span style={{ color: '#6b7280', fontSize: '12px', fontWeight: 500 }}>Total Bill:</span>
                                            <span style={{ color: '#9333ea', fontWeight: 700, fontSize: '13px' }}>₹{(data.totalPaid || 0).toLocaleString('en-IN')}</span>
                                          </div>
                                        )}
                                        {visibleLines.paid && (
                                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <span style={{ color: '#6b7280', fontSize: '12px', fontWeight: 500 }}>Paid:</span>
                                            <span style={{ color: '#16a34a', fontWeight: 700, fontSize: '13px' }}>₹{(data.paidTotal || 0).toLocaleString('en-IN')}</span>
                                          </div>
                                        )}
                                        {visibleLines.pending && (
                                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <span style={{ color: '#6b7280', fontSize: '12px', fontWeight: 500 }}>Pending:</span>
                                            <span style={{ color: '#ca8a04', fontWeight: 700, fontSize: '13px' }}>₹{(data.pendingTotal || 0).toLocaleString('en-IN')}</span>
                                          </div>
                                        )}
                                        {visibleLines.cancelled && (
                                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <span style={{ color: '#6b7280', fontSize: '12px', fontWeight: 500 }}>Cancelled:</span>
                                            <span style={{ color: '#ef4444', fontWeight: 700, fontSize: '13px' }}>₹{(data.cancelledTotal || 0).toLocaleString('en-IN')}</span>
                                          </div>
                                        )}
                                      </div>
                                    </>
                                  ) : (
                                    <div style={{ color: '#6b7280', fontSize: '12px' }}>No bills matched</div>
                                  )}
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        
                        {(expandedSummaryView === 'categories' && expandedSelectedCategory && !expandedCategorySelectedDealer) ? (
                           expandedCategoryDealers.map((d, index) => {
                             const colors = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#6366f1', '#14b8a6'];
                             const color = colors[index % colors.length];
                             return <Line key={d.dealerName} type="monotone" dataKey={d.dealerName} stroke={color} strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} name={d.dealerName} />
                           })
                        ) : graphType === 'bar' ? (
                          <>
                            {visibleLines.total && <Bar dataKey="totalPaid" fill="#9333ea" radius={[4, 4, 0, 0]} maxBarSize={30} name="Total Bill" />}
                            {visibleLines.paid && <Bar dataKey="paidTotal" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={30} name="Paid" />}
                            {visibleLines.pending && <Bar dataKey="pendingTotal" fill="#ca8a04" radius={[4, 4, 0, 0]} maxBarSize={30} name="Pending" />}
                            {visibleLines.cancelled && <Bar dataKey="cancelledTotal" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={30} name="Cancelled" />}
                          </>
                        ) : (
                          <>
                            {visibleLines.total && (
                              <Bar dataKey="totalPaid" fill="#9333ea" fillOpacity={(visibleLines.paid || visibleLines.pending || visibleLines.cancelled) ? 0.2 : 1} radius={[4, 4, 0, 0]} barSize={16} name="Total Bill" />
                            )}
                            {!visibleLines.total && visibleLines.paid && (
                              <Bar dataKey="paidTotal" fill="#16a34a" fillOpacity={(visibleLines.pending || visibleLines.cancelled) ? 0.2 : 1} radius={[4, 4, 0, 0]} barSize={16} name="Paid" />
                            )}
                            {!visibleLines.total && !visibleLines.paid && visibleLines.pending && (
                              <Bar dataKey="pendingTotal" fill="#ca8a04" fillOpacity={(visibleLines.cancelled) ? 0.2 : 1} radius={[4, 4, 0, 0]} barSize={16} name="Pending" />
                            )}
                            {!visibleLines.total && !visibleLines.paid && !visibleLines.pending && visibleLines.cancelled && (
                              <Bar dataKey="cancelledTotal" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={16} name="Cancelled" />
                            )}
                            
                            {visibleLines.paid && visibleLines.total && filteredGraphData.some(d => d.paidTotal > 0) && <Line type="monotone" dataKey="paidTotal" stroke="#16a34a" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} name="Paid" />}
                            {visibleLines.pending && (visibleLines.total || visibleLines.paid) && filteredGraphData.some(d => d.pendingTotal > 0) && <Line type="monotone" dataKey="pendingTotal" stroke="#ca8a04" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} name="Pending" />}
                            {visibleLines.cancelled && (visibleLines.total || visibleLines.paid || visibleLines.pending) && filteredGraphData.some(d => d.cancelledTotal > 0) && <Line type="monotone" dataKey="cancelledTotal" stroke="#ef4444" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} name="Cancelled" />}
                          </>
                        )}
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                  </div>
                ) : (
                  <div style={{ color: '#9ca3af' }}>No raw material data available</div>
                )
              ) : activeMenu !== 'branch-billing' ? (
                <div style={{ color: '#9ca3af' }}>Select a report from the menu</div>
              ) : (loading && chartData.length === 0) ? (
                <div style={{ color: '#9ca3af' }}>Loading chart data...</div>
              ) : chartData.length > 0 ? (
                <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', opacity: loading ? 0.6 : 1, pointerEvents: loading ? 'none' : 'auto', transition: 'opacity 0.2s' }}>
                  <div style={{ position: 'absolute', top: 0, left: 0, zIndex: 10, display: 'flex', borderRadius: '8px 0 8px 0', overflow: 'hidden', boxShadow: '2px 2px 10px rgba(0, 0, 0, 0.05)' }}>
                    <div onClick={() => setVisibleMetrics({ total: true, counter: true, table: true, cancelled: true })} style={{ cursor: 'pointer', opacity: visibleMetrics.counter && visibleMetrics.table ? 1 : 0.6, backgroundColor: '#9333ea', color: '#fff', padding: '12px 16px', minWidth: '130px', display: 'flex', flexDirection: 'column', justifyContent: 'center', transition: 'all 0.2s' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', opacity: 0.9, marginBottom: '6px' }}>
                        {visibleMetrics.counter && visibleMetrics.table ? <CheckSquare size={12} /> : <Square size={12} />} TOTAL BILL
                      </div>
                      <div style={{ fontSize: '22px', fontWeight: 500 }}>₹<AnimatedNumber value={totals.totalAmount} /></div>
                    </div>
                    <div onClick={() => setVisibleMetrics(prev => ({ ...prev, counter: !prev.counter }))} style={{ cursor: 'pointer', opacity: visibleMetrics.counter ? 1 : 0.6, backgroundColor: '#ec4899', color: '#fff', padding: '12px 16px', minWidth: '130px', display: 'flex', flexDirection: 'column', justifyContent: 'center', transition: 'all 0.2s' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', opacity: 0.9, marginBottom: '6px' }}>
                        {visibleMetrics.counter ? <CheckSquare size={12} /> : <Square size={12} />} COUNTER SALES
                      </div>
                      <div style={{ fontSize: '22px', fontWeight: 500 }}>₹<AnimatedNumber value={totals.nonTableOrderAmount} /></div>
                    </div>
                    <div onClick={() => setVisibleMetrics(prev => ({ ...prev, table: !prev.table }))} style={{ cursor: 'pointer', opacity: visibleMetrics.table ? 1 : 0.6, backgroundColor: '#009688', color: '#fff', padding: '12px 16px', minWidth: '130px', display: 'flex', flexDirection: 'column', justifyContent: 'center', transition: 'all 0.2s' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', opacity: 0.9, marginBottom: '6px' }}>
                        {visibleMetrics.table ? <CheckSquare size={12} /> : <Square size={12} />} TABLE ORDER
                      </div>
                      <div style={{ fontSize: '22px', fontWeight: 500 }}>₹<AnimatedNumber value={totals.tableOrderAmount} /></div>
                    </div>
                    <div onClick={() => setVisibleMetrics(prev => ({ ...prev, cancelled: !prev.cancelled }))} style={{ cursor: 'pointer', opacity: visibleMetrics.cancelled ? 1 : 0.6, backgroundColor: '#EF4444', color: '#fff', padding: '12px 16px', minWidth: '130px', display: 'flex', flexDirection: 'column', justifyContent: 'center', transition: 'all 0.2s' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', opacity: 0.9, marginBottom: '6px' }}>
                        {visibleMetrics.cancelled ? <CheckSquare size={12} /> : <Square size={12} />} CANCELLED BILL
                      </div>
                      <div style={{ fontSize: '22px', fontWeight: 500 }}>₹<AnimatedNumber value={totals.cancelledAmount} /></div>
                    </div>
                  </div>
                  <div style={{ flex: 1, minHeight: 0, marginTop: '20px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      {selectedBranch === 'all' ? (
                        graphType === 'bar' ? (
                          <BarChart data={chartData} margin={{ top: 85, right: 0, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} dy={10} minTickGap={30} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} dx={-10} tickFormatter={(val) => `₹${val.toLocaleString('en-IN')}`} orientation="right" />
                            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0,0,0,0.05)' }} />
                            {branchesWithTotals
                              .filter(b => activeLegendBranch === null || activeLegendBranch === b.id)
                              .map(b => (
                              <Bar key={b.id} dataKey={b.id} fill={b.color} radius={[4, 4, 0, 0]} />
                            ))}
                          </BarChart>
                        ) : (
                        <AreaChart data={chartData} margin={{ top: 85, right: 0, left: 0, bottom: 0 }}>
                          <defs>
                            {branchesWithTotals.map(b => (
                              <linearGradient key={`grad-${b.id}`} id={`color-${b.id}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={b.color} stopOpacity={0.4}/>
                                <stop offset="95%" stopColor={b.color} stopOpacity={0}/>
                              </linearGradient>
                            ))}
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} dy={10} minTickGap={30} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} dx={-10} tickFormatter={(val) => `₹${val.toLocaleString('en-IN')}`} orientation="right" />
                          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0,0,0,0.05)' }} />
                          {branchesWithTotals
                            .filter(b => activeLegendBranch === null || activeLegendBranch === b.id)
                            .map(b => (
                            <Area key={b.id} type="linear" dataKey={b.id} stroke={b.color} strokeWidth={2} fillOpacity={1} fill={`url(#color-${b.id})`} activeDot={{ r: 4, strokeWidth: 0, fill: b.color }} />
                          ))}
                        </AreaChart>
                        )
                      ) : (
                        graphType === 'bar' ? (
                          <BarChart data={chartData} margin={{ top: 85, right: 0, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} dy={10} minTickGap={30} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} dx={-10} tickFormatter={(val) => `₹${val.toLocaleString('en-IN')}`} orientation="right" />
                            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0,0,0,0.05)' }} />
                            <ReferenceLine y={average} stroke="#d1d5db" strokeDasharray="3 3" />
                            <Bar dataKey="totalAmount" fill="url(#splitColor)" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        ) : (
                        <AreaChart data={chartData} margin={{ top: 85, right: 0, left: 0, bottom: 0 }}>
                          <defs>
                            <linearGradient id="splitColor" x1="0" y1="0" x2="0" y2="1">
                              <stop offset={splitOffset} stopColor="#10b981" stopOpacity={1} />
                              <stop offset={splitOffset} stopColor="#ef4444" stopOpacity={1} />
                            </linearGradient>
                            <linearGradient id="splitFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset={0} stopColor="#10b981" stopOpacity={0.4} />
                              <stop offset={splitOffset} stopColor="#10b981" stopOpacity={0} />
                              <stop offset={splitOffset} stopColor="#ef4444" stopOpacity={0} />
                              <stop offset={1} stopColor="#ef4444" stopOpacity={0.4} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} dy={10} minTickGap={30} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} dx={-10} tickFormatter={(val) => `₹${val.toLocaleString('en-IN')}`} orientation="right" />
                          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0,0,0,0.05)' }} />
                          <ReferenceLine y={average} stroke="#d1d5db" strokeDasharray="3 3" />
                          <Area type="linear" dataKey="totalAmount" stroke="url(#splitColor)" strokeWidth={2} fillOpacity={1} fill="url(#splitFill)" activeDot={{ r: 6, strokeWidth: 0, fill: '#10b981' }} />
                        </AreaChart>
                        )
                      )}
                    </ResponsiveContainer>
                  </div>
                  {selectedBranch === 'all' && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', padding: '16px 20px', justifyContent: 'center', backgroundColor: '#fff', borderTop: '1px solid #e5e7eb', maxHeight: '120px', overflowY: 'auto' }}>
                      {branchesWithTotals.filter(b => b.total > 0).map(b => {
                        const isActive = activeLegendBranch === null || activeLegendBranch === b.id;
                        return (
                          <div 
                            key={b.id} 
                            onClick={() => setActiveLegendBranch(activeLegendBranch === b.id ? null : b.id)}
                            style={{ 
                              cursor: 'pointer',
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: '6px', 
                              padding: '6px 12px', 
                              backgroundColor: isActive ? b.color : '#f3f4f6', 
                              borderRadius: '16px', 
                              fontSize: '12px', 
                              fontWeight: 600, 
                              color: isActive ? b.textColor : '#9ca3af', 
                              textShadow: isActive && b.textColor === '#ffffff' ? '0px 1px 1px rgba(0,0,0,0.2)' : 'none',
                              opacity: isActive ? 1 : 0.6,
                              transition: 'all 0.2s ease-in-out'
                            }}
                          >
                            {b.name.trim().substring(0, 3).toUpperCase()} <span style={{ color: isActive ? (b.textColor === '#ffffff' ? 'rgba(255, 255, 255, 0.9)' : 'rgba(31, 41, 55, 0.8)') : '#9ca3af', fontWeight: 500 }}>₹<AnimatedNumber value={b.total} /></span>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ color: '#9ca3af' }}>No data available for this date range</div>
              )}
            </div>
          </div>
          
          {/* Right Side Panel: Dealers Summary */}
          {activeMenu === 'raw-material' && (
             <div style={{
               backgroundColor: '#ffffff',
               borderRadius: '12px',
               boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
               padding: '20px 16px',
               flex: '0 0 170px',
               height: '520px',
               display: 'flex',
               flexDirection: 'column'
             }}>
                <div style={{ paddingBottom: '16px', borderBottom: '1px solid #f3f4f6', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: '0', color: '#111827', fontSize: '16px', fontWeight: 600 }}>
                      {selectedDealer === 'all' ? 'Dealers Summary' : 'Bills Summary'}
                    </h3>
                    <button 
                      onClick={() => setExpandedSummaryView(prev => prev === 'dealers' ? 'none' : 'dealers')} 
                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280', borderRadius: '4px' }}
                      title={expandedSummaryView === 'dealers' ? "Collapse" : "Expand to bottom"}
                    >
                      {expandedSummaryView === 'dealers' ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                    </button>
                  </div>
                  <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
                    {selectedDealer === 'all' ? 'Total across selected date range' : (dealers.find(d => d.id === selectedDealer)?.name || 'Unknown Dealer')}
                  </div>
                </div>
                
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingRight: '8px' }}>
                  {selectedDealer === 'all' ? (
                    dealerSummary.length > 0 ? (
                      dealerSummary.map((dealer, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', borderRadius: '6px', backgroundColor: idx % 2 === 0 ? '#f9fafb' : '#ffffff' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                            <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 600, flexShrink: 0 }}>
                              {idx + 1}
                            </div>
                            <span style={{ color: '#374151', fontSize: '13px', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={dealer.name}>
                              {dealer.name}
                            </span>
                          </div>
                          <span style={{ color: '#111827', fontSize: '13px', fontWeight: 600, paddingLeft: '8px' }}>
                            ₹{dealer.amount.toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div style={{ color: '#9ca3af', fontSize: '13px', textAlign: 'center', marginTop: '40px' }}>No dealers found</div>
                    )
                  ) : (
                    dealerBills.length > 0 ? (
                      dealerBills.map((bill, idx) => {
                        const isSameDayPaid = bill.status === 'paid' && (
                          (bill.payments && bill.payments.length > 0 && bill.payments.some((p: any) => p.date && dayjs(p.date).isSame(bill.time, 'day'))) ||
                          (!bill.payments || bill.payments.length === 0)
                        );
                        
                        return (
                        <div key={bill.id || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px', marginBottom: '4px', borderRadius: '8px', backgroundColor: isSameDayPaid ? '#f0fdf4' : 'transparent', borderBottom: (!isSameDayPaid && idx < dealerBills.length - 1) ? '1px solid #f9fafb' : 'none' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', overflow: 'hidden' }}>
                            <span style={{ color: '#374151', fontSize: '13px', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {bill.companyName && <span style={{ marginRight: '4px', color: '#6b7280' }}>{bill.companyName} •</span>}
                              {(() => {
                                if (bill.matchedReason === 'payment') return bill.matchedDate ? dayjs(bill.matchedDate).format('MMM DD, YYYY - HH:mm') : '';
                                if (bill.status === 'cancelled' || bill.status === 'paid') return dayjs(bill.updatedAt || bill.time).format('MMM DD, YYYY - HH:mm');
                                return dayjs(bill.time || bill.date).format('MMM DD, YYYY - HH:mm');
                              })()}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              {bill.status && (
                                <span style={{ 
                                  fontSize: '10px', 
                                  padding: '2px 6px', 
                                  borderRadius: '12px', 
                                  backgroundColor: bill.status === 'paid' ? '#dcfce7' : bill.status === 'pending' ? '#fef9c3' : '#fee2e2', 
                                  color: bill.status === 'paid' ? '#166534' : bill.status === 'pending' ? '#854d0e' : '#991b1b',
                                  textTransform: 'capitalize',
                                  fontWeight: 500,
                                  width: 'fit-content'
                                }}>
                                  {bill.matchedReason === 'payment' ? 'Paid' : 'New'}
                                </span>
                              )}
                              {isSameDayPaid && (
                                <span style={{ fontSize: '10px', color: '#15803d', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '2px' }}>
                                  <CheckSquare size={10} /> Same Day Paid
                                </span>
                              )}
                            </div>
                          </div>
                          <span style={{ color: '#111827', fontSize: '13px', fontWeight: 600, paddingLeft: '8px' }}>
                            ₹{(bill.matchedAmount || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      );
                      })
                    ) : (
                      <div style={{ color: '#9ca3af', fontSize: '13px', textAlign: 'center', marginTop: '40px' }}>No bills found</div>
                    )
                  )}
                </div>
                
                {(selectedDealer === 'all' ? dealerSummary.length > 8 : dealerBills.length > 8) && (
                  <div style={{ textAlign: 'center', fontSize: '11px', color: '#9ca3af', marginTop: '8px', paddingBottom: '4px', borderBottom: '1px dashed #e5e7eb' }}>
                    ↓ Scroll down to see all {selectedDealer === 'all' ? dealerSummary.length : dealerBills.length} items ↓
                  </div>
                )}
                
                <div style={{ paddingTop: '16px', borderTop: '1px solid #e5e7eb', marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#4b5563', fontSize: '14px', fontWeight: 600 }}>Total Amount</span>
                  <span style={{ color: '#111827', fontSize: '16px', fontWeight: 700 }}>
                    ₹{totalDealerAmount.toLocaleString('en-IN')}
                  </span>
                </div>
             </div>
           )}

          {/* Right Side Panel: Category Summary */}
          {activeMenu === 'raw-material' && selectedCategory === 'all' && (
             <div style={{
               backgroundColor: '#ffffff',
               borderRadius: '12px',
               boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
               padding: '20px 16px',
               flex: '0 0 170px',
               height: '520px',
               display: 'flex',
               flexDirection: 'column'
             }}>
                <div style={{ paddingBottom: '16px', borderBottom: '1px solid #f3f4f6', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: '0', color: '#111827', fontSize: '16px', fontWeight: 600 }}>
                      Category Summary
                    </h3>
                    <button 
                      onClick={() => setExpandedSummaryView(prev => prev === 'categories' ? 'none' : 'categories')} 
                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280', borderRadius: '4px' }}
                      title={expandedSummaryView === 'categories' ? "Collapse" : "Expand to bottom"}
                    >
                      {expandedSummaryView === 'categories' ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                    </button>
                  </div>
                  <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
                    Total across selected date range
                  </div>
                </div>
                
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingRight: '8px' }}>
                  {categorySummary.length > 0 ? (
                    categorySummary.map((cat, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', borderRadius: '6px', backgroundColor: idx % 2 === 0 ? '#f9fafb' : '#ffffff' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                          <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#fdf4ff', color: '#c026d3', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 600, flexShrink: 0 }}>
                            {idx + 1}
                          </div>
                          <span style={{ color: '#374151', fontSize: '13px', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={cat.name}>
                            {cat.name}
                          </span>
                        </div>
                        <span style={{ color: '#111827', fontSize: '13px', fontWeight: 600, paddingLeft: '8px' }}>
                          ₹{Math.round(cat.amount).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div style={{ color: '#9ca3af', fontSize: '13px', textAlign: 'center', marginTop: '40px' }}>No categories found</div>
                  )}
                </div>
                
                {categorySummary.length > 8 && (
                  <div style={{ textAlign: 'center', fontSize: '11px', color: '#9ca3af', marginTop: '8px', paddingBottom: '4px', borderBottom: '1px dashed #e5e7eb' }}>
                    ↓ Scroll down to see all {categorySummary.length} items ↓
                  </div>
                )}
                
                <div style={{ paddingTop: '16px', borderTop: '1px solid #e5e7eb', marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#4b5563', fontSize: '14px', fontWeight: 600 }}>Total Amount</span>
                  <span style={{ color: '#111827', fontSize: '16px', fontWeight: 700 }}>
                    ₹{Math.round(totalCategoryAmount).toLocaleString('en-IN')}
                  </span>
                </div>
             </div>
          )}
        </div>
          {/* Heatmap Container */}
          {activeMenu === 'branch-billing' && chartData.length > 0 && selectedBranch === 'all' && (
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
              padding: '20px 24px',
              width: '100%',
              marginTop: '20px',
              overflowX: 'auto'
            }}>
              <h3 style={{ fontSize: '15px', fontWeight: 600, color: '#374151', marginBottom: '16px' }}>Branch Performance Heatmap</h3>
              <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '2px', fontSize: '12px', tableLayout: 'auto' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '8px', color: '#6b7280', fontWeight: 600, position: 'sticky', left: 0, backgroundColor: '#fff', zIndex: 2, borderBottom: '2px solid #f3f4f6', borderRight: '2px solid #f3f4f6', maxWidth: '120px', whiteSpace: 'normal', lineHeight: '1.3' }}>Branch Name</th>
                    {chartData.filter(pt => validBranches.some(b => pt[b.id] !== null)).map((pt, i) => (
                      <th key={i} style={{ textAlign: 'center', padding: '8px 4px', color: '#374151', fontWeight: 600, borderBottom: '2px solid #f3f4f6', whiteSpace: 'nowrap' }}>
                        {pt.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {validBranches.map(b => (
                    <tr key={b.id}>
                      <td style={{ padding: '8px', color: '#1f2937', fontWeight: 700, textTransform: 'uppercase', position: 'sticky', left: 0, backgroundColor: '#fff', zIndex: 1, whiteSpace: 'normal', maxWidth: '120px', borderRight: '2px solid #f3f4f6', borderBottom: '1px solid #f3f4f6', lineHeight: '1.3' }}>
                        {b.name}
                      </td>
                      {chartData.filter(pt => validBranches.some(b2 => pt[b2.id] !== null)).map((pt, i) => {
                        const val = pt[b.id]
                        const isNull = val === null
                        const intensity = (!isNull && heatmapMax > 0) ? val / heatmapMax : 0
                        
                        const opacity = isNull ? 0 : Math.max(0.04, intensity)
                        const bgColor = `rgba(147, 51, 234, ${opacity})` // Tailwind purple-600
                        const textColor = intensity > 0.4 ? '#ffffff' : '#000000'

                        return (
                          <td key={i} style={{ padding: '8px 4px', textAlign: 'center', backgroundColor: bgColor, color: textColor, borderRadius: '4px', fontWeight: isNull ? 400 : 500, borderBottom: '1px solid #f3f4f6' }}>
                            {isNull ? '-' : `₹${val.toLocaleString('en-IN')}`}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                  <tr style={{ backgroundColor: '#f9fafb' }}>
                    <td style={{ padding: '8px', color: '#1f2937', fontWeight: 700, position: 'sticky', left: 0, backgroundColor: '#f9fafb', zIndex: 1, whiteSpace: 'nowrap', borderRight: '2px solid #f3f4f6', borderTop: '2px solid #e5e7eb' }}>
                      TOTAL
                    </td>
                    {chartData.filter(pt => validBranches.some(b2 => pt[b2.id] !== null)).map((pt, i) => {
                      const totalVal = validBranches.reduce((acc, b) => acc + (pt[b.id] || 0), 0)
                      const intensity = (totalVal > 0 && totalHeatmapMax > 0) ? totalVal / totalHeatmapMax : 0
                      
                      const opacity = totalVal === 0 ? 0 : Math.max(0.04, intensity)
                      const bgColor = `rgba(21, 128, 61, ${opacity})` // Tailwind green-700
                      const textColor = intensity > 0.4 ? '#ffffff' : '#000000'

                      return (
                        <td key={i} style={{ padding: '8px 4px', textAlign: 'center', backgroundColor: bgColor, color: textColor, borderRadius: '4px', fontWeight: totalVal === 0 ? 400 : 700, borderTop: '2px solid #e5e7eb' }}>
                          {totalVal === 0 ? '-' : `₹${totalVal.toLocaleString('en-IN')}`}
                        </td>
                      )
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Raw Material Details Table */}
          {activeMenu === 'raw-material' && rawMaterialData.length > 0 && (
            <div style={{ display: 'flex', gap: '20px', width: '100%', alignItems: 'flex-start', marginTop: '20px' }}>
              <div style={{
                backgroundColor: '#ffffff',
                borderRadius: '12px',
                boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
                padding: '20px 16px',
                flex: (expandedSummaryView === 'categories' && expandedCategorySelectedDealer) ? '0 0 25%' : (expandedSummaryView !== 'none' ? '0 0 35%' : 1),
                minWidth: 0,
                overflowX: 'auto'
              }}>
                <h3 style={{ fontSize: '15px', fontWeight: 600, color: '#374151', marginBottom: '16px' }}>
                  {expandedSummaryView === 'dealers' ? (selectedDealer === 'all' ? 'Dealers Summary' : 'Bills Summary') : 
                   expandedSummaryView === 'categories' ? 'Category Summary' : 
                   'Bill Details'}
                </h3>
                <div style={{ width: '100%', overflowX: 'auto' }}>
                  {expandedSummaryView === 'dealers' ? (
                     <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: '0', fontSize: '13px' }}>
                       <thead>
                         <tr>
                           <th style={{ width: '10%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>S.NO</th>
                           <th style={{ backgroundColor: '#f9fafb', width: selectedDealer === 'all' ? '40%' : '45%', textAlign: 'left', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>
                             {selectedDealer === 'all' ? 'Dealer Name' : 'Bill Info'}
                           </th>
                           <th style={{ width: selectedDealer === 'all' ? '30%' : '45%', textAlign: 'right', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: selectedDealer === 'all' ? '1px solid #f3f4f6' : 'none' }}>Amount</th>
                           {selectedDealer === 'all' && (
                             <th style={{ backgroundColor: '#f9fafb', width: '20%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6' }}>Bills</th>
                           )}
                         </tr>
                       </thead>
                       <tbody>
                         {selectedDealer === 'all' ? (
                            dealerSummary.map((dealer, i) => (
                              <tr 
                                key={i} 
                                onClick={() => setExpandedSelectedDealer(dealer.name)}
                                style={{ 
                                  borderBottom: '1px solid #e5e7eb', 
                                  cursor: 'pointer',
                                  backgroundColor: expandedSelectedDealer === dealer.name ? '#eef2ff' : 'transparent',
                                  outline: expandedSelectedDealer === dealer.name ? '2px solid #6366f1' : 'none',
                                  outlineOffset: '-2px'
                                }}
                              >
                                <td style={{ backgroundColor: expandedSelectedDealer === dealer.name ? 'transparent' : i % 2 === 0 ? '#f9fafb' : '#ffffff', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontSize: '12px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{i + 1}</td>
                                <td style={{ backgroundColor: expandedSelectedDealer === dealer.name ? 'transparent' : i % 2 === 0 ? '#f3f4f6' : '#f9fafb', padding: '12px 8px', color: '#374151', fontWeight: 700, textTransform: 'uppercase', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{dealer.name}</td>
                                <td style={{ backgroundColor: expandedSelectedDealer === dealer.name ? 'transparent' : i % 2 === 0 ? '#f9fafb' : '#ffffff', padding: '12px 8px', color: '#111827', fontWeight: 700, fontSize: '14.5px', textAlign: 'right', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>₹{dealer.amount.toLocaleString('en-IN')}</td>
                                <td style={{ backgroundColor: expandedSelectedDealer === dealer.name ? 'transparent' : i % 2 === 0 ? '#f3f4f6' : '#f9fafb', padding: '12px 8px', color: '#4b5563', fontWeight: 600, textAlign: 'center', borderBottom: '1px solid #f3f4f6' }}>
                                  <span style={{ backgroundColor: expandedSelectedDealer === dealer.name ? '#c7d2fe' : '#e5e7eb', padding: '2px 8px', borderRadius: '12px', fontSize: '12px', color: expandedSelectedDealer === dealer.name ? '#3730a3' : 'inherit' }}>{dealer.count}</span>
                                </td>
                              </tr>
                            ))
                         ) : (
                           dealerBills.map((bill, i) => {
                             const isSameDayPaid = bill.status === 'paid' && (
                               (bill.payments && bill.payments.length > 0 && bill.payments.some((p: any) => p.date && dayjs(p.date).isSame(bill.time, 'day'))) ||
                               (!bill.payments || bill.payments.length === 0)
                             );
                             return (
                             <tr key={i} style={{ borderBottom: '1px solid #e5e7eb', backgroundColor: isSameDayPaid ? '#f0fdf4' : 'transparent' }}>
                               <td style={{ backgroundColor: i % 2 === 0 ? '#f9fafb' : '#ffffff', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontSize: '12px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{i + 1}</td>
                               <td style={{ backgroundColor: i % 2 === 0 ? '#f3f4f6' : '#f9fafb', padding: '12px 8px', color: '#374151', fontWeight: 700, textTransform: 'uppercase', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>
                                 {bill.companyName && <span style={{ marginRight: '4px', color: '#6b7280' }}>{bill.companyName} •</span>}
                                 {(() => {
                                   if (bill.matchedReason === 'payment') return bill.matchedDate ? dayjs(bill.matchedDate).format('MMM DD, YYYY - HH:mm') : '';
                                   if (bill.status === 'cancelled' || bill.status === 'paid') return dayjs(bill.updatedAt || bill.time).format('MMM DD, YYYY - HH:mm');
                                   return dayjs(bill.time || bill.date).format('MMM DD, YYYY - HH:mm');
                                 })()}
                                 {bill.status && (
                                   <span style={{ marginLeft: '8px', fontSize: '10px', padding: '2px 6px', borderRadius: '12px', backgroundColor: bill.status === 'paid' ? '#dcfce7' : bill.status === 'pending' ? '#fef9c3' : '#fee2e2', color: bill.status === 'paid' ? '#166534' : bill.status === 'pending' ? '#854d0e' : '#991b1b', textTransform: 'capitalize', fontWeight: 500 }}>
                                     {bill.matchedReason === 'payment' ? 'Paid' : 'New'}
                                   </span>
                                 )}
                               </td>
                               <td style={{ backgroundColor: i % 2 === 0 ? '#f9fafb' : '#ffffff', padding: '12px 8px', color: '#111827', fontWeight: 700, fontSize: '14.5px', textAlign: 'right', borderBottom: '1px solid #f3f4f6' }}>₹{(bill.matchedAmount || 0).toLocaleString('en-IN')}</td>
                             </tr>
                           )})
                         )}
                         <tr style={{ backgroundColor: '#fff', borderTop: '2px solid #e5e7eb' }}>
                           <td style={{ padding: '16px 8px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}></td>
                           <td style={{ backgroundColor: '#f9fafb', padding: '16px 8px', color: '#111827', fontWeight: 700, borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6', textAlign: 'left' }}>Total Amount</td>
                           <td style={{ backgroundColor: '#f9fafb', padding: '16px 8px', color: '#111827', fontWeight: 800, fontSize: '15px', textAlign: 'right', borderBottom: '1px solid #f3f4f6', borderRight: selectedDealer === 'all' ? '1px solid #f3f4f6' : 'none' }}>₹{totalDealerAmount.toLocaleString('en-IN')}</td>
                           {selectedDealer === 'all' && (
                             <td style={{ backgroundColor: '#f9fafb', padding: '16px 8px', borderBottom: '1px solid #f3f4f6' }}></td>
                           )}
                         </tr>
                       </tbody>
                     </table>
                  ) : expandedSummaryView === 'categories' ? (
                     <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: '0', fontSize: '13px' }}>
                       <thead>
                         <tr>
                           <th style={{ width: '10%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>S.NO</th>
                           <th style={{ backgroundColor: '#f9fafb', width: '45%', textAlign: 'left', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Category Name</th>
                           <th style={{ width: '45%', textAlign: 'right', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6' }}>Amount</th>
                         </tr>
                       </thead>
                       <tbody>
                         {categorySummary.map((cat, i) => (
                           <tr key={i} onClick={() => { setExpandedSelectedCategory(cat.name); setExpandedCategorySelectedDealer(null); }} style={{ borderBottom: '1px solid #e5e7eb', cursor: 'pointer', backgroundColor: expandedSelectedCategory === cat.name ? '#eef2ff' : 'transparent', outline: expandedSelectedCategory === cat.name ? '2px solid #6366f1' : 'none', outlineOffset: '-2px' }}>
                             <td style={{ backgroundColor: expandedSelectedCategory === cat.name ? 'transparent' : i % 2 === 0 ? '#f9fafb' : '#ffffff', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontSize: '12px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{i + 1}</td>
                             <td style={{ backgroundColor: expandedSelectedCategory === cat.name ? 'transparent' : i % 2 === 0 ? '#f3f4f6' : '#f9fafb', padding: '12px 8px', color: '#374151', fontWeight: 700, textTransform: 'uppercase', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{cat.name}</td>
                             <td style={{ backgroundColor: expandedSelectedCategory === cat.name ? 'transparent' : i % 2 === 0 ? '#f9fafb' : '#ffffff', padding: '12px 8px', color: '#111827', fontWeight: 700, fontSize: '14.5px', textAlign: 'right', borderBottom: '1px solid #f3f4f6' }}>₹{Math.round(cat.amount).toLocaleString('en-IN')}</td>
                           </tr>
                         ))}
                         <tr style={{ backgroundColor: '#fff', borderTop: '2px solid #e5e7eb' }}>
                           <td style={{ padding: '16px 8px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}></td>
                           <td style={{ backgroundColor: '#f9fafb', padding: '16px 8px', color: '#111827', fontWeight: 700, borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6', textAlign: 'left' }}>Total Amount</td>
                           <td style={{ backgroundColor: '#f9fafb', padding: '16px 8px', color: '#111827', fontWeight: 800, fontSize: '15px', textAlign: 'right', borderBottom: '1px solid #f3f4f6' }}>₹{Math.round(totalCategoryAmount).toLocaleString('en-IN')}</td>
                         </tr>
                       </tbody>
                     </table>
                  ) : (
                  <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: '0', fontSize: '13px' }}>
                    <thead>
                      <tr>
                        <th style={{ width: '5%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>S.NO</th>
                        <th style={{ backgroundColor: '#f9fafb', width: '20%', textAlign: 'left', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Dealer Name</th>
                        <th style={{ width: '18%', textAlign: 'left', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Company Name</th>
                        <th style={{ backgroundColor: '#f9fafb', width: '13%', textAlign: 'left', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Amount</th>
                        <th style={{ width: '10%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Status</th>
                        <th style={{ backgroundColor: '#f9fafb', width: '17%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Created Time</th>
                        <th style={{ width: '17%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6' }}>Paid Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const displayedItems = Array.from(new Map(
                          rawMaterialData.flatMap(d => d.rawItems || []).filter((item: any) => {
                            if (visibleLines.total && item.matchedReason === 'creation') return true;
                            if (visibleLines.paid && item.matchedReason === 'payment') return true;
                            if (visibleLines.pending && item.matchedReason === 'creation' && item.status === 'pending') return true;
                            if (visibleLines.cancelled && item.matchedReason === 'creation' && item.status === 'cancelled') return true;
                            return false;
                          }).map((item: any) => [item.id || Math.random(), item])
                        ).values())
                          .sort((a: any, b: any) => new Date(b.time || 0).getTime() - new Date(a.time || 0).getTime());

                        const totalAmount = displayedItems.reduce((acc, item: any) => acc + (item.amount || 0), 0);

                        return (
                          <>
                            {displayedItems.map((item: any, i: number) => {
                              const paidTimeStr = item.payments && item.payments.length > 0 
                                ? item.payments.map((p: any) => p.date ? dayjs(p.date).format('MMM DD, YYYY HH:mm') : '').filter(Boolean).join(', ') 
                                : (item.status === 'paid' && item.updatedAt ? dayjs(item.updatedAt).format('MMM DD, YYYY HH:mm') : '-');
                                
                              return (
                                <tr key={i} 
                                    onClick={() => setSelectedBill(selectedBill?.id === item.id ? null : item)}
                                    style={{ cursor: 'pointer', transition: 'background-color 0.2s', borderBottom: '1px solid #e5e7eb' }}>
                                  <td style={{ backgroundColor: selectedBill?.id === item.id ? '#eef2ff' : i % 2 === 0 ? '#f9fafb' : '#ffffff', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontSize: '12px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{i + 1}</td>
                                  <td style={{ backgroundColor: selectedBill?.id === item.id ? '#eef2ff' : i % 2 === 0 ? '#f3f4f6' : '#f9fafb', padding: '12px 8px', color: '#374151', fontWeight: 700, textTransform: 'uppercase', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={item.dealerName || 'Unknown'}>{item.dealerName || 'Unknown'}</td>
                                  <td style={{ backgroundColor: selectedBill?.id === item.id ? '#eef2ff' : i % 2 === 0 ? '#f9fafb' : '#ffffff', padding: '12px 8px', color: '#374151', fontWeight: 500, textTransform: 'uppercase', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={item.companyName || '-'}>{item.companyName || '-'}</td>
                                  <td style={{ backgroundColor: selectedBill?.id === item.id ? '#eef2ff' : i % 2 === 0 ? '#f3f4f6' : '#f9fafb', padding: '12px 8px', color: '#111827', fontWeight: 700, fontSize: '14.5px', textAlign: 'left', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>₹{(item.amount || 0).toLocaleString('en-IN')}</td>
                                  <td style={{ backgroundColor: selectedBill?.id === item.id ? '#eef2ff' : i % 2 === 0 ? '#f9fafb' : '#ffffff', textAlign: 'center', padding: '12px 8px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>
                                    <span style={{ 
                                      fontSize: '11px', 
                                      padding: '4px 8px', 
                                      borderRadius: '12px', 
                                      backgroundColor: item.status === 'paid' ? '#dcfce7' : item.status === 'pending' ? '#fef9c3' : '#fee2e2', 
                                      color: item.status === 'paid' ? '#166534' : item.status === 'pending' ? '#854d0e' : '#991b1b',
                                      textTransform: 'capitalize',
                                      fontWeight: 500
                                    }}>
                                      {item.status}
                                    </span>
                                  </td>
                                  <td style={{ backgroundColor: selectedBill?.id === item.id ? '#eef2ff' : i % 2 === 0 ? '#f3f4f6' : '#f9fafb', textAlign: 'center', padding: '12px 8px', color: '#374151', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{item.time ? dayjs(item.time).format('MMM DD, YYYY HH:mm') : '-'}</td>
                                  <td style={{ backgroundColor: selectedBill?.id === item.id ? '#eef2ff' : i % 2 === 0 ? '#f9fafb' : '#ffffff', textAlign: 'center', padding: '12px 8px', color: '#374151', borderBottom: '1px solid #f3f4f6', overflow: 'hidden', textOverflow: 'ellipsis' }} title={paidTimeStr || '-'}>{paidTimeStr || '-'}</td>
                                </tr>
                              );
                            })}
                            <tr style={{ backgroundColor: '#fff', borderTop: '2px solid #e5e7eb' }}>
                              <td style={{ padding: '16px 8px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}></td>
                              <td style={{ backgroundColor: '#f9fafb', padding: '16px 8px', color: '#111827', fontWeight: 700, borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6', textAlign: 'left' }}>Total Amount</td>
                              <td style={{ padding: '16px 8px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}></td>
                              <td style={{ backgroundColor: '#f9fafb', padding: '16px 8px', color: '#111827', fontWeight: 800, fontSize: '15px', textAlign: 'left', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>₹{totalAmount.toLocaleString('en-IN')}</td>
                              <td colSpan={3} style={{ padding: '16px 8px', borderBottom: '1px solid #f3f4f6' }}></td>
                            </tr>
                          </>
                        );
                      })()}
                    </tbody>
                  </table>
                  )}
                </div>
              </div>
              
              {expandedSummaryView === 'dealers' && expandedSelectedDealer && (
                <div style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
                  padding: '20px 16px',
                  flex: 1,
                  minWidth: 0,
                  overflowX: 'auto'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 600, color: '#374151' }}>
                      {expandedSelectedDealer} - Bills
                    </h3>
                    <button onClick={() => setExpandedSelectedDealer(null)} style={{ padding: '4px', cursor: 'pointer', background: 'transparent', border: 'none' }}>
                      <X size={16} className="text-gray-500 hover:text-gray-800" />
                    </button>
                  </div>
                  <div style={{ width: '100%', overflowX: 'auto' }}>
                    <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: '0', fontSize: '13px' }}>
                      <thead>
                        <tr>
                          <th style={{ width: '5%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>S.NO</th>
                          <th style={{ backgroundColor: '#f9fafb', width: '25%', textAlign: 'left', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Company Name</th>
                          <th style={{ width: '20%', textAlign: 'left', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Amount</th>
                          <th style={{ backgroundColor: '#f9fafb', width: '15%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Status</th>
                          <th style={{ width: '17%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Created Time</th>
                          <th style={{ backgroundColor: '#f9fafb', width: '18%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6' }}>Paid Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {expandedDealerBills.length > 0 ? expandedDealerBills.map((bill, i) => {
                           const paidTimeStr = bill.payments && bill.payments.length > 0 ? bill.payments.map((p: any) => p.date ? dayjs(p.date).format('MMM DD, YYYY HH:mm') : '').filter(Boolean).join(', ') : (bill.status === 'paid' && bill.updatedAt ? dayjs(bill.updatedAt).format('MMM DD, YYYY HH:mm') : '');
                           
                           return (
                            <tr key={i} style={{ borderBottom: '1px solid #e5e7eb' }}>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f9fafb' : '#ffffff', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontSize: '12px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{i + 1}</td>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f3f4f6' : '#f9fafb', padding: '12px 8px', color: '#374151', fontWeight: 500, textTransform: 'uppercase', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{bill.companyName || '-'}</td>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f9fafb' : '#ffffff', padding: '12px 8px', color: '#111827', fontWeight: 700, fontSize: '14.5px', textAlign: 'left', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>₹{(bill.amount || bill.matchedAmount || 0).toLocaleString('en-IN')}</td>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f3f4f6' : '#f9fafb', textAlign: 'center', padding: '12px 8px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>
                                <span style={{ fontSize: '11px', padding: '4px 8px', borderRadius: '12px', backgroundColor: bill.status === 'paid' ? '#dcfce7' : bill.status === 'pending' ? '#fef9c3' : '#fee2e2', color: bill.status === 'paid' ? '#166534' : bill.status === 'pending' ? '#854d0e' : '#991b1b', textTransform: 'capitalize', fontWeight: 500 }}>{bill.status}</span>
                              </td>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f9fafb' : '#ffffff', textAlign: 'center', padding: '12px 8px', color: '#374151', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{bill.time ? dayjs(bill.time).format('MMM DD, YYYY HH:mm') : '-'}</td>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f3f4f6' : '#f9fafb', textAlign: 'center', padding: '12px 8px', color: '#374151', borderBottom: '1px solid #f3f4f6', overflow: 'hidden', textOverflow: 'ellipsis' }}>{paidTimeStr || '-'}</td>
                            </tr>
                           )
                        }) : (
                          <tr><td colSpan={6} style={{ textAlign: 'center', padding: '20px' }}>No bills found</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              
              {expandedSummaryView === 'categories' && expandedSelectedCategory && (
                <div style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
                  padding: '20px 16px',
                  flex: expandedCategorySelectedDealer ? '0 0 25%' : 1,
                  minWidth: 0,
                  overflowX: 'auto'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 600, color: '#374151' }}>
                      {expandedSelectedCategory} - Dealers
                    </h3>
                    <button onClick={() => setExpandedSelectedCategory(null)} style={{ padding: '4px', cursor: 'pointer', background: 'transparent', border: 'none' }}>
                      <X size={16} className="text-gray-500 hover:text-gray-800" />
                    </button>
                  </div>
                  <div style={{ width: '100%', overflowX: 'auto' }}>
                    <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: '0', fontSize: '13px' }}>
                      <thead>
                        <tr>
                          <th style={{ width: '10%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>S.NO</th>
                          <th style={{ backgroundColor: '#f9fafb', width: '45%', textAlign: 'left', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Dealer Name</th>
                          <th style={{ width: '30%', textAlign: 'right', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Amount</th>
                          <th style={{ backgroundColor: '#f9fafb', width: '15%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6' }}>Bills</th>
                        </tr>
                      </thead>
                      <tbody>
                        {expandedCategoryDealers.length > 0 ? expandedCategoryDealers.map((dealer, i) => (
                           <tr key={i} onClick={() => setExpandedCategorySelectedDealer(dealer.dealerName)} style={{ borderBottom: '1px solid #e5e7eb', cursor: 'pointer', backgroundColor: expandedCategorySelectedDealer === dealer.dealerName ? '#eef2ff' : 'transparent', outline: expandedCategorySelectedDealer === dealer.dealerName ? '2px solid #6366f1' : 'none', outlineOffset: '-2px' }}>
                             <td style={{ backgroundColor: expandedCategorySelectedDealer === dealer.dealerName ? 'transparent' : i % 2 === 0 ? '#f9fafb' : '#ffffff', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontSize: '12px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{i + 1}</td>
                             <td style={{ backgroundColor: expandedCategorySelectedDealer === dealer.dealerName ? 'transparent' : i % 2 === 0 ? '#f3f4f6' : '#f9fafb', padding: '12px 8px', color: '#374151', fontWeight: 700, textTransform: 'uppercase', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{dealer.dealerName || 'Unknown'}</td>
                             <td style={{ backgroundColor: expandedCategorySelectedDealer === dealer.dealerName ? 'transparent' : i % 2 === 0 ? '#f9fafb' : '#ffffff', padding: '12px 8px', color: '#111827', fontWeight: 700, fontSize: '14.5px', textAlign: 'right', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>₹{Math.round(dealer.amount).toLocaleString('en-IN')}</td>
                             <td style={{ backgroundColor: expandedCategorySelectedDealer === dealer.dealerName ? 'transparent' : i % 2 === 0 ? '#f3f4f6' : '#f9fafb', padding: '12px 8px', color: '#4b5563', fontWeight: 600, textAlign: 'center', borderBottom: '1px solid #f3f4f6' }}>
                               <span style={{ backgroundColor: expandedCategorySelectedDealer === dealer.dealerName ? '#c7d2fe' : '#e5e7eb', padding: '2px 8px', borderRadius: '12px', fontSize: '12px', color: expandedCategorySelectedDealer === dealer.dealerName ? '#3730a3' : 'inherit' }}>{dealer.count}</span>
                             </td>
                           </tr>
                        )) : (
                          <tr><td colSpan={4} style={{ textAlign: 'center', padding: '20px' }}>No dealers found</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {expandedSummaryView === 'categories' && expandedSelectedCategory && expandedCategorySelectedDealer && (
                <div style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
                  padding: '20px 16px',
                  flex: 1,
                  minWidth: 0,
                  overflowX: 'auto'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 600, color: '#374151' }}>
                      {expandedCategorySelectedDealer} - Bills
                    </h3>
                    <button onClick={() => setExpandedCategorySelectedDealer(null)} style={{ padding: '4px', cursor: 'pointer', background: 'transparent', border: 'none' }}>
                      <X size={16} className="text-gray-500 hover:text-gray-800" />
                    </button>
                  </div>
                  <div style={{ width: '100%', overflowX: 'auto' }}>
                    <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: '0', fontSize: '13px' }}>
                      <thead>
                        <tr>
                          <th style={{ width: '5%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>S.NO</th>
                          <th style={{ backgroundColor: '#f9fafb', width: '25%', textAlign: 'left', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Company Name</th>
                          <th style={{ width: '20%', textAlign: 'left', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Amount</th>
                          <th style={{ backgroundColor: '#f9fafb', width: '15%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Status</th>
                          <th style={{ width: '17%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>Created Time</th>
                          <th style={{ backgroundColor: '#f9fafb', width: '18%', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontWeight: 600, borderBottom: '2px solid #f3f4f6' }}>Paid Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {expandedCategoryDealerBills.length > 0 ? expandedCategoryDealerBills.map((bill, i) => {
                           const paidTimeStr = bill.payments && bill.payments.length > 0 ? bill.payments.map((p: any) => p.date ? dayjs(p.date).format('MMM DD, YYYY HH:mm') : '').filter(Boolean).join(', ') : (bill.status === 'paid' && bill.updatedAt ? dayjs(bill.updatedAt).format('MMM DD, YYYY HH:mm') : '');
                           
                           return (
                            <tr key={i} style={{ borderBottom: '1px solid #e5e7eb' }}>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f9fafb' : '#ffffff', textAlign: 'center', padding: '12px 8px', color: '#6b7280', fontSize: '12px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{i + 1}</td>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f3f4f6' : '#f9fafb', padding: '12px 8px', color: '#374151', fontWeight: 500, textTransform: 'uppercase', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{bill.companyName || '-'}</td>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f9fafb' : '#ffffff', padding: '12px 8px', color: '#111827', fontWeight: 700, fontSize: '14.5px', textAlign: 'left', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>₹{(bill.categorySpecificAmount || bill.amount || 0).toLocaleString('en-IN')}</td>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f3f4f6' : '#f9fafb', textAlign: 'center', padding: '12px 8px', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>
                                <span style={{ fontSize: '11px', padding: '4px 8px', borderRadius: '12px', backgroundColor: bill.status === 'paid' ? '#dcfce7' : bill.status === 'pending' ? '#fef9c3' : '#fee2e2', color: bill.status === 'paid' ? '#166534' : bill.status === 'pending' ? '#854d0e' : '#991b1b', textTransform: 'capitalize', fontWeight: 500 }}>{bill.status}</span>
                              </td>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f9fafb' : '#ffffff', textAlign: 'center', padding: '12px 8px', color: '#374151', borderBottom: '1px solid #f3f4f6', borderRight: '1px solid #f3f4f6' }}>{bill.time ? dayjs(bill.time).format('MMM DD, YYYY HH:mm') : '-'}</td>
                              <td style={{ backgroundColor: i % 2 === 0 ? '#f3f4f6' : '#f9fafb', textAlign: 'center', padding: '12px 8px', color: '#374151', borderBottom: '1px solid #f3f4f6', overflow: 'hidden', textOverflow: 'ellipsis' }}>{paidTimeStr || '-'}</td>
                            </tr>
                           )
                        }) : (
                          <tr><td colSpan={6} style={{ textAlign: 'center', padding: '20px' }}>No bills found</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div style={{ flex: (selectedBill || expandedSummaryView === 'none' || (expandedSummaryView === 'dealers') || (expandedSummaryView === 'categories' && !expandedCategorySelectedDealer)) ? `0 0 ${selectedCategory === 'all' ? '360px' : '170px'}` : '0 0 0px', display: (selectedBill || expandedSummaryView === 'none' || (expandedSummaryView === 'dealers') || (expandedSummaryView === 'categories' && !expandedCategorySelectedDealer)) ? 'flex' : 'none', flexDirection: 'column' }}>
                {selectedBill && (
                  <div style={{ flex: 1, backgroundColor: '#ffffff', borderRadius: '12px', boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)', padding: '20px 24px', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                      <h4 style={{ fontSize: '15px', fontWeight: 600, textTransform: 'uppercase' }}>{selectedBill.dealerName || 'Bill Details'}</h4>
                      <button onClick={() => setSelectedBill(null)} style={{ padding: '4px', cursor: 'pointer', background: 'transparent', border: 'none' }}>
                        <X size={16} className="text-gray-500 hover:text-gray-800" />
                      </button>
                    </div>
                    
                    {selectedBill.billCopyUrl ? (
                      <a href={selectedBill.billCopyUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'block', border: '1px solid #e5e7eb', borderRadius: '4px', padding: '4px', backgroundColor: '#f9fafb' }}>
                        <img src={selectedBill.billCopyUrl} alt="Bill Copy" style={{ width: '100%', height: 'auto', maxHeight: '500px', objectFit: 'contain' }} />
                      </a>
                    ) : (
                      <div style={{ padding: '40px 20px', textAlign: 'center', color: '#6b7280', backgroundColor: '#f9fafb', border: '1px dashed #d1d5db', borderRadius: '6px' }}>
                        No bill copy uploaded
                      </div>
                    )}
                    
                    <div style={{ marginTop: '20px', backgroundColor: '#f9fafb', padding: '12px', borderRadius: '6px', border: '1px solid #f3f4f6' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span style={{ fontSize: '13px', color: '#6b7280' }}>Amount:</span>
                        <span style={{ fontSize: '14px', fontWeight: 700, color: '#111827' }}>₹{(selectedBill.amount || 0).toLocaleString('en-IN')}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span style={{ fontSize: '13px', color: '#6b7280' }}>Company:</span>
                        <span style={{ fontSize: '13px', fontWeight: 500, color: '#374151', textTransform: 'uppercase' }}>{selectedBill.companyName || '-'}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span style={{ fontSize: '13px', color: '#6b7280' }}>Status:</span>
                        <span style={{ 
                          fontSize: '11px', 
                          padding: '2px 6px', 
                          borderRadius: '10px', 
                          backgroundColor: selectedBill.status === 'paid' ? '#dcfce7' : selectedBill.status === 'pending' ? '#fef9c3' : '#fee2e2', 
                          color: selectedBill.status === 'paid' ? '#166534' : selectedBill.status === 'pending' ? '#854d0e' : '#991b1b',
                          textTransform: 'capitalize',
                          fontWeight: 500
                        }}>
                          {selectedBill.status}
                        </span>
                      </div>
                      {selectedBill.time && (
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: '13px', color: '#6b7280' }}>Created:</span>
                          <span style={{ fontSize: '13px', color: '#374151' }}>{dayjs(selectedBill.time).format('MMM DD, YYYY HH:mm')}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

    </div>
  )
}
