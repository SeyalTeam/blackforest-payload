'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, FileText, RefreshCw, Search, Settings, ShieldCheck, X, XCircle } from 'lucide-react'
import { StockOrderInvoiceModal } from '../StockOrderReport/StockOrderInvoiceModal'
import '../StockOrderReport/index.scss'

type StepInfo = {
  status: 'pending' | 'verified' | 'rejected'
  verifiedByName: string
  verifiedAt: string
  notes: string
}

type InvoiceReportRow = {
  id: string
  invoiceNumber: string
  branchId: string
  branchName: string
  includedOrderNumbers: string[]
  orderBreakdowns?: Array<{
    orderId: string
    orderNumber: string
    confirmedQty: number
    confirmedAmount: number
    pickedQty: number
    pickedAmount: number
    receivedQty: number
    receivedAmount: number
    items?: Array<{
      productId: string
      productName: string
      confirmedQty: number
      pickedQty: number
      receivedQty: number
    }>
  }>
  qtyBasis: string
  totalLines: number
  totalQty: number
  grandTotal: number
  orderedQty?: number
  orderedAmount?: number
  pickedQty?: number
  pickedAmount?: number
  receivedQty?: number
  receivedAmount?: number
  generatedAt: string
  generatedByName: string
  verificationUrl: string
  verification: {
    overallStatus: 'pending' | 'verified' | 'rejected'
    supervisor: StepInfo
    watcher: StepInfo
    manager: StepInfo
  }
}

const todayISO = () => {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const formatDateTime = (iso?: string) => {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  })
}

const StockOrderInvoiceReport: React.FC = () => {
  const [datePreset, setDatePreset] = useState<'today' | 'yesterday' | '7days' | '30days' | 'custom'>('today')
  const [startDate, setStartDate] = useState(todayISO)
  const [endDate, setEndDate] = useState(todayISO)

  const applyDatePreset = (preset: 'today' | 'yesterday' | '7days' | '30days' | 'custom') => {
    setDatePreset(preset)
    if (preset === 'custom') return
    const now = new Date()
    const fmt = (d: Date) => {
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${y}-${m}-${day}`
    }
    const end = new Date(now)
    const start = new Date(now)
    if (preset === 'yesterday') {
      start.setDate(start.getDate() - 1)
      end.setDate(end.getDate() - 1)
    } else if (preset === '7days') {
      start.setDate(start.getDate() - 6)
    } else if (preset === '30days') {
      start.setDate(start.getDate() - 29)
    }
    setStartDate(fmt(start))
    setEndDate(fmt(end))
  }
  const [branchFilter, setBranchFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [rowLimit, setRowLimit] = useState<number>(0)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([])
  const [invoices, setInvoices] = useState<InvoiceReportRow[]>([])
  const [busyKey, setBusyKey] = useState('')
  const [userRole, setUserRole] = useState<string>('')
  const [verifyPopupRow, setVerifyPopupRow] = useState<InvoiceReportRow | null>(null)
  const [verifyActiveTab, setVerifyActiveTab] = useState<'accountant' | 'watcher' | 'manager'>('accountant')
  const [verifyNotes, setVerifyNotes] = useState<{ accountant: string; watcher: string; manager: string }>({
    accountant: '',
    watcher: '',
    manager: '',
  })
  const [modalBill, setModalBill] = useState<{ invoice: string; branchId: string } | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [ordersPopupRow, setOrdersPopupRow] = useState<InvoiceReportRow | null>(null)
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string>('')
  const [showFactorySettings, setShowFactorySettings] = useState(false)
  const [factoryLoading, setFactoryLoading] = useState(false)
  const [factorySaving, setFactorySaving] = useState(false)
  const [factoryMsg, setFactoryMsg] = useState('')
  const [factoryForm, setFactoryForm] = useState({
    name: '',
    address: '',
    phone: '',
    email: '',
    gst: '',
    fssaiNumber: '',
    invoicePrefix: 'BLC',
    invoiceDigits: 6,
    nextInvoiceSeq: 1,
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    upiId: '',
  })

  const openFactorySettingsModal = async () => {
    setShowFactorySettings(true)
    setFactoryLoading(true)
    setFactoryMsg('')
    try {
      const res = await fetch('/api/globals/factory-settings?depth=0')
      const json = await res.json()
      if (res.ok && json) {
        setFactoryForm({
          name: String(json.name || ''),
          address: String(json.address || ''),
          phone: String(json.phone || ''),
          email: String(json.email || ''),
          gst: String(json.gst || ''),
          fssaiNumber: String(json.fssaiNumber || ''),
          invoicePrefix: String(json.invoicePrefix || 'BLC'),
          invoiceDigits: Number(json.invoiceDigits || 6),
          nextInvoiceSeq: Number(json.nextInvoiceSeq || 1),
          bankName: String(json.bankName || ''),
          accountNumber: String(json.accountNumber || ''),
          ifscCode: String(json.ifscCode || ''),
          upiId: String(json.upiId || ''),
        })
      }
    } catch (_) {
      setFactoryMsg('Failed to load Factory Settings')
    } finally {
      setFactoryLoading(false)
    }
  }

  const saveFactorySettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setFactorySaving(true)
    setFactoryMsg('')
    try {
      const res = await fetch('/api/globals/factory-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(factoryForm),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j?.message || 'Failed to save Factory Settings')
      }
      setFactoryMsg('Factory Settings saved!')
    } catch (err) {
      setFactoryMsg(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setFactorySaving(false)
    }
  }

  const loadReport = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (startDate) params.set('startDate', startDate)
      if (endDate) params.set('endDate', endDate)
      if (branchFilter !== 'all') params.set('branch', branchFilter)
      if (statusFilter !== 'all') params.set('status', statusFilter)
      if (search.trim()) params.set('search', search.trim())

      const res = await fetch(`/api/reports/stock-order/invoice/report?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.message || 'Failed to load Stock Order Invoice Report')
      }
      setBranches(json.branches || [])
      setInvoices(json.invoices || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report')
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate, branchFilter, statusFilter, search])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  useEffect(() => {
    fetch('/api/users/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const r = String(j?.user?.role || '')
        if (r) {
          setUserRole(r)
          if (r === 'watcher') setVerifyActiveTab('watcher')
          else if (r === 'manager') setVerifyActiveTab('manager')
          else setVerifyActiveTab('accountant')
        }
      })
      .catch(() => {})
  }, [])

  const isAdmin = userRole === 'superadmin' || userRole === 'admin'
  const canVerifyStep = (tab: 'accountant' | 'watcher' | 'manager') => {
    if (isAdmin) return true
    if (tab === 'accountant') return userRole === 'account'
    if (tab === 'watcher') return userRole === 'watcher'
    if (tab === 'manager') return userRole === 'manager'
    return false
  }

  const openVerifyPopup = (row: InvoiceReportRow) => {
    setVerifyPopupRow(row)
    setVerifyNotes({
      accountant: row.verification.supervisor?.notes || '',
      watcher: row.verification.watcher?.notes || '',
      manager: row.verification.manager?.notes || '',
    })
    if (userRole === 'watcher') setVerifyActiveTab('watcher')
    else if (userRole === 'manager') setVerifyActiveTab('manager')
    else setVerifyActiveTab('accountant')
  }

  const handleVerifyStep = async (
    invoiceId: string,
    tab: 'accountant' | 'watcher' | 'manager',
    status: 'verified' | 'rejected' | 'pending',
  ) => {
    const step = tab === 'accountant' ? 'supervisor' : tab
    const key = `${invoiceId}:${tab}`
    setBusyKey(key)
    try {
      const res = await fetch('/api/reports/stock-order/invoice/verify-step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoiceId, step, status, notes: verifyNotes[tab] || '' }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.message || 'Failed to update verification')
      }
      setInvoices((prev) =>
        prev.map((row) =>
          row.id === invoiceId ? { ...row, verification: json.verification } : row,
        ),
      )
      setVerifyPopupRow((prev) =>
        prev && prev.id === invoiceId ? { ...prev, verification: json.verification } : prev,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setBusyKey('')
    }
  }

  const displayedInvoices = rowLimit === 0 ? invoices : invoices.slice(0, rowLimit)
  const verifiedCount = invoices.filter(
    (r) => r.verification.overallStatus === 'verified',
  ).length
  const totalAmount = displayedInvoices.reduce((sum, r) => sum + (r.grandTotal || 0), 0)

  return (
    <div
      style={{
        padding: '12px 20px 16px',
        maxWidth: 1440,
        margin: '0 auto',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 10,
          flexShrink: 0,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
            Stock Order Invoice Report
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            Factory Bill-Book Invoices (BLC) with 3-Step Verification & QR Status
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div
            style={{
              padding: '8px 14px',
              borderRadius: 10,
              background: '#0f172a',
              color: '#fff',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            Invoices: {invoices.length} • Verified: {verifiedCount}/{invoices.length} • ₹
            {totalAmount.toLocaleString('en-IN')}
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            style={{
              display: 'inline-flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid #16a34a',
              background: '#16a34a',
              color: '#fff',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <FileText size={15} />
            <span>+ Factory Invoice</span>
          </button>
          <button
            type="button"
            onClick={openFactorySettingsModal}
            style={{
              display: 'inline-flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid #0f172a',
              background: '#0f172a',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <Settings size={15} />
            <span>Factory Settings</span>
          </button>
          <button
            type="button"
            onClick={loadReport}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              background: '#fff',
              color: '#0f172a',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          padding: '10px 12px',
          borderRadius: 12,
          background: 'var(--theme-elevation-50, #f8fafc)',
          border: '1px solid var(--theme-elevation-200, #e2e8f0)',
          marginBottom: 10,
          alignItems: 'flex-end',
          flexShrink: 0,
        }}
      >
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          <span>Date Preset</span>
          <select
            value={datePreset}
            onChange={(e) => applyDatePreset(e.target.value as any)}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="7days">Last 7 Days</option>
            <option value="30days">Last 30 Days</option>
            <option value="custom">Custom</option>
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          <span>From Date</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setDatePreset('custom')
              setStartDate(e.target.value)
            }}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          <span>To Date</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setDatePreset('custom')
              setEndDate(e.target.value)
            }}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          <span>Branch</span>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
          >
            <option value="all">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          <span>Verification</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
          >
            <option value="all">All Status</option>
            <option value="verified">Verified (3/3)</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          <span>Show</span>
          <select
            value={rowLimit}
            onChange={(e) => setRowLimit(Number(e.target.value))}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
          >
            <option value={0}>All ({invoices.length})</option>
            <option value={10}>10 Bills</option>
            <option value={25}>25 Bills</option>
            <option value={50}>50 Bills</option>
            <option value={100}>100 Bills</option>
          </select>
        </label>
        <label
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            fontSize: 12,
            flex: 1,
            minWidth: 200,
          }}
        >
          <span>Search (BLC No / Branch / Order)</span>
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, top: 10, color: '#64748b' }}
            />
            <input
              type="text"
              placeholder="e.g. BLC-000001"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '7px 10px 7px 30px',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
              }}
            />
          </div>
        </label>
      </div>

      {error && (
        <div
          style={{
            padding: 12,
            borderRadius: 8,
            background: '#fee2e2',
            color: '#b91c1c',
            marginBottom: 14,
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
          Loading Stock Order Invoice Report...
        </div>
      ) : invoices.length === 0 ? (
        <div
          style={{
            padding: 40,
            textAlign: 'center',
            color: '#64748b',
            border: '1px dashed #cbd5e1',
            borderRadius: 12,
          }}
        >
          No generated factory invoices found for the selected filters.
        </div>
      ) : (
        <div
          style={{
            borderRadius: 12,
            border: '1px solid #e2e8f0',
            background: '#ffffff',
            overflow: 'hidden',
          }}
        >
        <div
          style={{
            maxHeight: 'calc(100vh - 220px)',
            overflowX: 'auto',
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            overflowAnchor: 'none',
          }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'separate',
              borderSpacing: 0,
              fontSize: 13,
              margin: 0,
            }}
          >
            <thead
              style={{
                position: 'sticky',
                top: 0,
                zIndex: 4,
                transform: 'translateZ(0)',
                willChange: 'transform',
              }}
            >
              <tr style={{ background: '#0f172a', color: '#fff', textAlign: 'left' }}>
                <th
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 4,
                    padding: '13px 14px',
                    textAlign: 'center',
                    width: 60,
                    minWidth: 60,
                    whiteSpace: 'nowrap',
                    background: '#0f172a',
                    borderRight: '1px solid #1e293b',
                  }}
                >
                  S.No
                </th>
                <th
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    background: '#1e293b',
                    borderRight: '1px solid #334155',
                  }}
                >
                  Invoice No
                </th>
                <th
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    background: '#0f172a',
                    borderRight: '1px solid #1e293b',
                  }}
                >
                  Branch & Orders
                </th>
                <th
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    textAlign: 'center',
                    background: '#1e293b',
                    borderRight: '1px solid #334155',
                  }}
                >
                  Supervisor Confirmed
                </th>
                <th
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    textAlign: 'center',
                    background: '#0f172a',
                    borderRight: '1px solid #1e293b',
                  }}
                >
                  Driver Picked
                </th>
                <th
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    textAlign: 'center',
                    background: '#1e293b',
                    borderRight: '1px solid #334155',
                  }}
                >
                  Branch Received
                </th>
                <th
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    background: '#0f172a',
                  }}
                >
                  QR / Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {displayedInvoices.map((row, idx) => {
                const isVerified = row.verification.overallStatus === 'verified'
                return (
                  <tr
                    key={row.id}
                    style={{
                      borderBottom: '1px solid #e2e8f0',
                      background: '#ffffff',
                    }}
                  >
                    <td
                      style={{
                        padding: '8px 12px',
                        verticalAlign: 'middle',
                        textAlign: 'center',
                        fontWeight: 700,
                        color: '#475569',
                        background: '#ffffff',
                        borderRight: '1px solid #e2e8f0',
                        borderBottom: '1px solid #cbd5e1',
                      }}
                    >
                      {idx + 1}
                    </td>
                    <td
                      style={{
                        padding: '8px 14px',
                        verticalAlign: 'middle',
                        background: '#f8fafc',
                        borderRight: '1px solid #e2e8f0',
                        borderBottom: '1px solid #cbd5e1',
                      }}
                    >
                      <div style={{ fontWeight: 800, color: '#0f172a', fontSize: 14 }}>
                        {row.invoiceNumber}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                        {formatDateTime(row.generatedAt)}
                      </div>
                      {row.generatedByName && (
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          By: {row.generatedByName}
                        </div>
                      )}
                    </td>
                    <td
                      style={{
                        padding: '8px 14px',
                        verticalAlign: 'middle',
                        background: '#ffffff',
                        borderRight: '1px solid #e2e8f0',
                        borderBottom: '1px solid #cbd5e1',
                      }}
                    >
                      <div style={{ fontWeight: 700 }}>{row.branchName}</div>
                      {row.includedOrderNumbers.length > 0 && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            marginTop: 4,
                            flexWrap: 'nowrap',
                          }}
                        >
                          <button
                            type="button"
                            title="View stock order details"
                            onClick={() => {
                              setOrdersPopupRow(row)
                              setSelectedOrderNumber(
                                row.orderBreakdowns?.[0]?.orderNumber ||
                                  row.includedOrderNumbers[0] ||
                                  '',
                              )
                            }}
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: 4,
                              background: '#f1f5f9',
                              color: '#0f172a',
                              border: '1px solid #cbd5e1',
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {row.includedOrderNumbers[0]}
                          </button>
                          {row.includedOrderNumbers.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setOrdersPopupRow(row)
                                setSelectedOrderNumber(
                                  row.orderBreakdowns?.[0]?.orderNumber ||
                                    row.includedOrderNumbers[0] ||
                                    '',
                                )
                              }}
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 4,
                                background: '#e0f2fe',
                                color: '#0369a1',
                                border: '1px solid #bae6fd',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              +{row.includedOrderNumbers.length - 1} more
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td
                      style={{
                        padding: '8px 14px',
                        verticalAlign: 'middle',
                        textAlign: 'center',
                        background: '#f8fafc',
                        borderRight: '1px solid #e2e8f0',
                        borderBottom: '1px solid #cbd5e1',
                      }}
                    >
                      <div style={{ fontSize: 17, fontWeight: 800, color: '#0f172a' }}>
                        ₹ {row.grandTotal.toLocaleString('en-IN')}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b', marginTop: 4 }}>
                        {row.totalQty} pcs
                      </div>
                    </td>
                    <td
                      style={{
                        padding: '8px 14px',
                        verticalAlign: 'middle',
                        textAlign: 'center',
                        background: '#ffffff',
                        borderRight: '1px solid #e2e8f0',
                        borderBottom: '1px solid #cbd5e1',
                      }}
                    >
                      <div
                        style={{
                          fontSize: 17,
                          fontWeight: 800,
                          color: (row.pickedAmount || 0) > 0 ? '#0369a1' : '#94a3b8',
                        }}
                      >
                        ₹ {(row.pickedAmount || 0).toLocaleString('en-IN')}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: (row.pickedQty || 0) > 0 ? '#475569' : '#94a3b8',
                          marginTop: 4,
                        }}
                      >
                        {row.pickedQty || 0} pcs
                      </div>
                    </td>
                    <td
                      style={{
                        padding: '8px 14px',
                        verticalAlign: 'middle',
                        textAlign: 'center',
                        background: '#f8fafc',
                        borderRight: '1px solid #e2e8f0',
                        borderBottom: '1px solid #cbd5e1',
                      }}
                    >
                      <div
                        style={{
                          fontSize: 17,
                          fontWeight: 800,
                          color: (row.receivedAmount || 0) > 0 ? '#15803d' : '#94a3b8',
                        }}
                      >
                        ₹ {(row.receivedAmount || 0).toLocaleString('en-IN')}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: (row.receivedQty || 0) > 0 ? '#475569' : '#94a3b8',
                          marginTop: 4,
                        }}
                      >
                        {row.receivedQty || 0} pcs
                      </div>
                    </td>
                    <td
                      style={{
                        padding: '8px 14px',
                        verticalAlign: 'middle',
                        background: '#ffffff',
                        borderBottom: '1px solid #cbd5e1',
                      }}
                    >
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            title="View PDF"
                            onClick={() =>
                              setModalBill({
                                invoice: row.invoiceNumber,
                                branchId: row.branchId,
                              })
                            }
                            style={{
                              display: 'inline-flex',
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 4,
                              height: 28,
                              padding: '0 8px',
                              fontSize: 11,
                              fontWeight: 600,
                              borderRadius: 6,
                              border: '1px solid #0f172a',
                              background: '#0f172a',
                              color: '#fff',
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                          >
                            <FileText size={12} style={{ flexShrink: 0 }} />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            title="Verify Invoice (3-Step)"
                            onClick={() => openVerifyPopup(row)}
                            style={{
                              display: 'inline-flex',
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 4,
                              height: 28,
                              padding: '0 10px',
                              fontSize: 11,
                              fontWeight: 700,
                              borderRadius: 6,
                              border: isVerified ? '1px solid #16a34a' : '1px solid #2563eb',
                              background: isVerified ? '#dcfce7' : '#2563eb',
                              color: isVerified ? '#15803d' : '#ffffff',
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                          >
                            <ShieldCheck size={12} style={{ flexShrink: 0 }} />
                            <span>{isVerified ? 'Verified' : 'Verify'}</span>
                          </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot
              style={{
                position: 'sticky',
                bottom: 0,
                zIndex: 4,
                transform: 'translateZ(0)',
                willChange: 'transform',
              }}
            >
              <tr style={{ background: '#0f172a', color: '#ffffff' }}>
                <td
                  colSpan={2}
                  style={{
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    fontWeight: 800,
                    fontSize: 14,
                    background: '#1e293b',
                    borderTop: '2px solid #334155',
                    borderRight: '1px solid #334155',
                  }}
                >
                  TOTAL ({displayedInvoices.length}
                  {displayedInvoices.length < invoices.length ? ` of ${invoices.length}` : ''} Bills)
                </td>
                <td
                  style={{
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    background: '#0f172a',
                    borderTop: '2px solid #334155',
                    borderRight: '1px solid #1e293b',
                  }}
                >
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#ffffff', lineHeight: 1.15 }}>
                    ₹ {displayedInvoices.reduce((s, r) => s + (r.orderedAmount || 0), 0).toLocaleString('en-IN')}
                  </div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: '#38bdf8', marginTop: 2 }}>
                    {displayedInvoices.reduce(
                      (s, r) => s + (r.includedOrderNumbers?.length || 0),
                      0,
                    )}{' '}
                    Orders • {displayedInvoices.reduce((s, r) => s + (r.orderedQty || 0), 0)} pcs
                  </div>
                </td>
                <td
                  style={{
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    textAlign: 'center',
                    background: '#1e293b',
                    borderTop: '2px solid #334155',
                    borderRight: '1px solid #334155',
                  }}
                >
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#ffffff', lineHeight: 1.15 }}>
                    ₹ {totalAmount.toLocaleString('en-IN')}
                  </div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: '#cbd5e1', marginTop: 2 }}>
                    {displayedInvoices.reduce((s, r) => s + (r.totalQty || 0), 0)} pcs
                  </div>
                </td>
                <td
                  style={{
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    textAlign: 'center',
                    background: '#0f172a',
                    borderTop: '2px solid #334155',
                    borderRight: '1px solid #1e293b',
                  }}
                >
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#38bdf8', lineHeight: 1.15 }}>
                    ₹ {displayedInvoices.reduce((s, r) => s + (r.pickedAmount || 0), 0).toLocaleString('en-IN')}
                  </div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: '#cbd5e1', marginTop: 2 }}>
                    {displayedInvoices.reduce((s, r) => s + (r.pickedQty || 0), 0)} pcs
                  </div>
                </td>
                <td
                  style={{
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    textAlign: 'center',
                    background: '#1e293b',
                    borderTop: '2px solid #334155',
                    borderRight: '1px solid #334155',
                  }}
                >
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#4ade80', lineHeight: 1.15 }}>
                    ₹ {displayedInvoices.reduce((s, r) => s + (r.receivedAmount || 0), 0).toLocaleString('en-IN')}
                  </div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: '#cbd5e1', marginTop: 2 }}>
                    {displayedInvoices.reduce((s, r) => s + (r.receivedQty || 0), 0)} pcs
                  </div>
                </td>
                <td
                  style={{
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 3,
                    padding: '13px 18px',
                    background: '#0f172a',
                    borderTop: '2px solid #334155',
                  }}
                />
              </tr>
            </tfoot>
          </table>
        </div>
        </div>
      )}

      {modalBill && (
        <StockOrderInvoiceModal
          isOpen={Boolean(modalBill)}
          onClose={() => setModalBill(null)}
          initialBranchId={modalBill.branchId}
          initialBillNumber={modalBill.invoice}
          initialInvoice=""
          startDate={startDate}
          endDate={endDate}
          branches={branches}
          invoiceOptions={[]}
          showQtyBasis={false}
          showInvoiceSelector={false}
        />
      )}

      {showCreateModal && (
        <StockOrderInvoiceModal
          isOpen={showCreateModal}
          onClose={() => {
            setShowCreateModal(false)
            loadReport()
          }}
          initialBranchId={branchFilter !== 'all' ? branchFilter : ''}
          initialInvoice=""
          startDate={startDate}
          endDate={endDate}
          branches={branches}
          invoiceOptions={[]}
          showQtyBasis={true}
          showInvoiceSelector={false}
        />
      )}

      {verifyPopupRow && (
        <div
          onClick={() => setVerifyPopupRow(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 560,
              background: '#fff',
              borderRadius: 14,
              padding: 20,
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
                paddingBottom: 10,
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              <div>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                  {verifyPopupRow.invoiceNumber} — 3-Step Verification
                </div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {verifyPopupRow.branchName} • {verifyPopupRow.totalQty} pcs • ₹
                  {verifyPopupRow.grandTotal.toLocaleString('en-IN')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVerifyPopupRow(null)}
                style={{
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  borderRadius: 6,
                  width: 30,
                  height: 30,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              {(
                [
                  { key: 'accountant', label: '1. Accountant', stepData: verifyPopupRow.verification.supervisor },
                  { key: 'watcher', label: '2. Watcher', stepData: verifyPopupRow.verification.watcher },
                  { key: 'manager', label: '3. Manager', stepData: verifyPopupRow.verification.manager },
                ] as const
              ).map((t) => {
                const active = verifyActiveTab === t.key
                const st = t.stepData?.status || 'pending'
                const badgeBg =
                  st === 'verified' ? '#dcfce7' : st === 'rejected' ? '#fee2e2' : '#f1f5f9'
                const badgeColor =
                  st === 'verified' ? '#15803d' : st === 'rejected' ? '#b91c1c' : '#475569'
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setVerifyActiveTab(t.key)}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: active ? '2px solid #0f172a' : '1px solid #e2e8f0',
                      background: active ? '#f8fafc' : '#fff',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                      {t.label}
                    </div>
                    <span
                      style={{
                        display: 'inline-block',
                        marginTop: 4,
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '1px 7px',
                        borderRadius: 999,
                        background: badgeBg,
                        color: badgeColor,
                        textTransform: 'capitalize',
                      }}
                    >
                      {st}
                    </span>
                  </button>
                )
              })}
            </div>

            {(() => {
              const stepData =
                verifyActiveTab === 'accountant'
                  ? verifyPopupRow.verification.supervisor
                  : verifyActiveTab === 'watcher'
                    ? verifyPopupRow.verification.watcher
                    : verifyPopupRow.verification.manager
              const allowed = canVerifyStep(verifyActiveTab)
              const isBusy = busyKey === `${verifyPopupRow.id}:${verifyActiveTab}`
              const roleLabel =
                verifyActiveTab === 'accountant'
                  ? 'Accountant'
                  : verifyActiveTab === 'watcher'
                    ? 'Watcher'
                    : 'Manager'
              return (
                <div
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 8,
                    }}
                  >
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                      {roleLabel} Verification
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '2px 9px',
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 700,
                        background:
                          stepData.status === 'verified'
                            ? '#dcfce7'
                            : stepData.status === 'rejected'
                              ? '#fee2e2'
                              : '#e2e8f0',
                        color:
                          stepData.status === 'verified'
                            ? '#15803d'
                            : stepData.status === 'rejected'
                              ? '#b91c1c'
                              : '#334155',
                      }}
                    >
                      {stepData.status === 'verified' && <CheckCircle2 size={12} />}
                      {stepData.status === 'rejected' && <XCircle size={12} />}
                      {stepData.status.toUpperCase()}
                    </span>
                  </div>

                  {stepData.verifiedByName && (
                    <div style={{ fontSize: 12, color: '#475569', marginBottom: 8 }}>
                      Updated by <strong>{stepData.verifiedByName}</strong> on{' '}
                      {formatDateTime(stepData.verifiedAt)}
                    </div>
                  )}

                  <textarea
                    rows={3}
                    value={verifyNotes[verifyActiveTab]}
                    onChange={(e) =>
                      setVerifyNotes((prev) => ({
                        ...prev,
                        [verifyActiveTab]: e.target.value,
                      }))
                    }
                    disabled={!allowed}
                    placeholder={`Enter ${roleLabel} remarks / notes...`}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: 12.5,
                      marginBottom: 12,
                      background: allowed ? '#fff' : '#f1f5f9',
                    }}
                  />

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    {allowed ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleVerifyStep(verifyPopupRow.id, verifyActiveTab, 'rejected')
                          }
                          style={{
                            padding: '8px 14px',
                            borderRadius: 8,
                            border: '1px solid #dc2626',
                            background: '#fff',
                            color: '#dc2626',
                            fontWeight: 700,
                            fontSize: 12.5,
                            cursor: 'pointer',
                          }}
                        >
                          {isBusy ? '...' : 'Reject'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleVerifyStep(verifyPopupRow.id, verifyActiveTab, 'verified')
                          }
                          style={{
                            padding: '8px 16px',
                            borderRadius: 8,
                            border: '1px solid #16a34a',
                            background: '#16a34a',
                            color: '#fff',
                            fontWeight: 700,
                            fontSize: 12.5,
                            cursor: 'pointer',
                          }}
                        >
                          {isBusy ? 'Saving...' : `Verify (${roleLabel})`}
                        </button>
                      </>
                    ) : (
                      <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                        Only {roleLabel} or Admin can verify this step.
                      </div>
                    )}
                  </div>
                </div>
              )
            })()}
          </div>
        </div>
      )}

      {ordersPopupRow && (
        <div
          onClick={() => setOrdersPopupRow(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 980,
              background: '#fff',
              borderRadius: 12,
              padding: 18,
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
                paddingBottom: 8,
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              <div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                  {ordersPopupRow.invoiceNumber} — Orders ({ordersPopupRow.includedOrderNumbers.length})
                </div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {ordersPopupRow.branchName} • Click any order bill to view thermal breakdown
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOrdersPopupRow(null)}
                style={{
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  borderRadius: 6,
                  width: 28,
                  height: 28,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={14} />
              </button>
            </div>
            {(() => {
              const list =
                ordersPopupRow.orderBreakdowns && ordersPopupRow.orderBreakdowns.length > 0
                  ? ordersPopupRow.orderBreakdowns
                  : ordersPopupRow.includedOrderNumbers.map((ord) => ({
                      orderId: ord,
                      orderNumber: ord,
                      confirmedQty: 0,
                      confirmedAmount: 0,
                      pickedQty: 0,
                      pickedAmount: 0,
                      receivedQty: 0,
                      receivedAmount: 0,
                      items: [],
                    }))
              const activeOrder =
                list.find((o) => o.orderNumber === selectedOrderNumber) || list[0] || null
              return (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1.35fr) minmax(290px, 0.95fr)',
                    gap: 14,
                    alignItems: 'start',
                  }}
                >
                  <div
                    style={{
                      maxHeight: 420,
                      overflowY: 'auto',
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                      <thead style={{ position: 'sticky', top: 0, zIndex: 2 }}>
                        <tr style={{ background: '#0f172a', color: '#fff' }}>
                          <th
                            style={{
                              padding: '10px 12px',
                              textAlign: 'left',
                              borderRight: '1px solid #1e293b',
                            }}
                          >
                            Order Bill No
                          </th>
                          <th
                            style={{
                              padding: '10px 10px',
                              textAlign: 'center',
                              background: '#1e293b',
                              borderRight: '1px solid #334155',
                            }}
                          >
                            Supervisor Confirmed
                          </th>
                          <th
                            style={{
                              padding: '10px 10px',
                              textAlign: 'center',
                              borderRight: '1px solid #1e293b',
                            }}
                          >
                            Driver Picked
                          </th>
                          <th
                            style={{
                              padding: '10px 10px',
                              textAlign: 'center',
                              background: '#1e293b',
                            }}
                          >
                            Branch Received
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {list.map((ob, idx) => {
                          const isSelected = activeOrder?.orderNumber === ob.orderNumber
                          return (
                            <tr
                              key={`${ob.orderNumber}-${idx}`}
                              onClick={() => setSelectedOrderNumber(ob.orderNumber)}
                              style={{
                                borderBottom: '1px solid #e2e8f0',
                                cursor: 'pointer',
                                outline: isSelected ? '2px solid #2563eb' : 'none',
                                outlineOffset: -2,
                              }}
                            >
                              <td
                                style={{
                                  padding: '10px 12px',
                                  fontWeight: 700,
                                  color: isSelected ? '#1d4ed8' : '#0f172a',
                                  background: isSelected ? '#eff6ff' : '#ffffff',
                                  borderRight: '1px solid #e2e8f0',
                                }}
                              >
                                {idx + 1}. {ob.orderNumber}
                              </td>
                              <td
                                style={{
                                  padding: '10px 10px',
                                  textAlign: 'center',
                                  background: isSelected ? '#eff6ff' : '#f8fafc',
                                  borderRight: '1px solid #e2e8f0',
                                }}
                              >
                                <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                                  ₹ {ob.confirmedAmount.toLocaleString('en-IN')}
                                </div>
                                <div
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: '#64748b',
                                    marginTop: 2,
                                  }}
                                >
                                  {ob.confirmedQty} pcs
                                </div>
                              </td>
                              <td
                                style={{
                                  padding: '10px 10px',
                                  textAlign: 'center',
                                  background: isSelected ? '#eff6ff' : '#ffffff',
                                  borderRight: '1px solid #e2e8f0',
                                }}
                              >
                                <div
                                  style={{
                                    fontSize: 14,
                                    fontWeight: 800,
                                    color: ob.pickedAmount > 0 ? '#0369a1' : '#94a3b8',
                                  }}
                                >
                                  ₹ {ob.pickedAmount.toLocaleString('en-IN')}
                                </div>
                                <div
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: ob.pickedQty > 0 ? '#475569' : '#94a3b8',
                                    marginTop: 2,
                                  }}
                                >
                                  {ob.pickedQty} pcs
                                </div>
                              </td>
                              <td
                                style={{
                                  padding: '10px 10px',
                                  textAlign: 'center',
                                  background: isSelected ? '#eff6ff' : '#f8fafc',
                                }}
                              >
                                <div
                                  style={{
                                    fontSize: 14,
                                    fontWeight: 800,
                                    color: ob.receivedAmount > 0 ? '#15803d' : '#94a3b8',
                                  }}
                                >
                                  ₹ {ob.receivedAmount.toLocaleString('en-IN')}
                                </div>
                                <div
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    color: ob.receivedQty > 0 ? '#475569' : '#94a3b8',
                                    marginTop: 2,
                                  }}
                                >
                                  {ob.receivedQty} pcs
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Right Side: Thermal Print Receipt View for Selected Stock Order */}
                  <div
                    style={{
                      background: '#fffdf7',
                      border: '1px dashed #94a3b8',
                      borderRadius: 8,
                      padding: '14px 14px',
                      fontFamily:
                        'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                      fontSize: 11.5,
                      color: '#0f172a',
                      maxHeight: 420,
                      overflowY: 'auto',
                      boxShadow: 'inset 0 0 0 1px rgba(148,163,184,0.15)',
                    }}
                  >
                    {activeOrder ? (
                      <>
                        <div style={{ textAlign: 'center', marginBottom: 8 }}>
                          <div style={{ fontWeight: 800, fontSize: 13, letterSpacing: 0.4 }}>
                            BLACKFOREST CAKES
                          </div>
                          <div style={{ fontSize: 11, color: '#475569' }}>
                            STOCK ORDER RECEIPT
                          </div>
                          <div style={{ fontWeight: 800, fontSize: 12.5, marginTop: 3 }}>
                            {activeOrder.orderNumber}
                          </div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            Branch: {ordersPopupRow.branchName}
                          </div>
                        </div>

                        <div
                          style={{
                            borderTop: '1px dashed #64748b',
                            borderBottom: '1px dashed #64748b',
                            padding: '6px 0',
                            marginBottom: 6,
                            display: 'grid',
                            gridTemplateColumns: '1fr 42px 42px 42px',
                            gap: 4,
                            fontWeight: 800,
                            fontSize: 10.5,
                          }}
                        >
                          <span>PRODUCT</span>
                          <span style={{ textAlign: 'right' }}>SUP</span>
                          <span style={{ textAlign: 'right' }}>DRV</span>
                          <span style={{ textAlign: 'right' }}>BRC</span>
                        </div>

                        {(activeOrder.items || []).length === 0 ? (
                          <div
                            style={{
                              padding: '14px 0',
                              textAlign: 'center',
                              color: '#64748b',
                              fontSize: 11,
                            }}
                          >
                            No product items recorded
                          </div>
                        ) : (
                          (activeOrder.items || []).map((it, i) => (
                            <div
                              key={`${it.productId}-${i}`}
                              style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 42px 42px 42px',
                                gap: 4,
                                padding: '4px 0',
                                borderBottom: '1px dotted #cbd5e1',
                                alignItems: 'center',
                              }}
                            >
                              <span
                                style={{
                                  fontWeight: 600,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                                title={it.productName}
                              >
                                {i + 1}. {it.productName}
                              </span>
                              <span style={{ textAlign: 'right', fontWeight: 700 }}>
                                {it.confirmedQty}
                              </span>
                              <span
                                style={{
                                  textAlign: 'right',
                                  fontWeight: 700,
                                  color: it.pickedQty > 0 ? '#0369a1' : '#94a3b8',
                                }}
                              >
                                {it.pickedQty}
                              </span>
                              <span
                                style={{
                                  textAlign: 'right',
                                  fontWeight: 700,
                                  color: it.receivedQty > 0 ? '#15803d' : '#94a3b8',
                                }}
                              >
                                {it.receivedQty}
                              </span>
                            </div>
                          ))
                        )}

                        <div
                          style={{
                            borderTop: '1px dashed #64748b',
                            marginTop: 8,
                            paddingTop: 8,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                            fontSize: 11,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>Supervisor Confirmed:</span>
                            <strong>
                              {activeOrder.confirmedQty} pcs • ₹
                              {activeOrder.confirmedAmount.toLocaleString('en-IN')}
                            </strong>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>Driver Picked:</span>
                            <strong style={{ color: '#0369a1' }}>
                              {activeOrder.pickedQty} pcs • ₹
                              {activeOrder.pickedAmount.toLocaleString('en-IN')}
                            </strong>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>Branch Received:</span>
                            <strong style={{ color: '#15803d' }}>
                              {activeOrder.receivedQty} pcs • ₹
                              {activeOrder.receivedAmount.toLocaleString('en-IN')}
                            </strong>
                          </div>
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>
              )
            })()}
          </div>
        </div>
      )}

      {showFactorySettings && (
        <div
          onClick={() => setShowFactorySettings(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 640,
              maxHeight: '90vh',
              overflowY: 'auto',
              background: '#fff',
              borderRadius: 14,
              padding: 20,
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
                paddingBottom: 10,
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                Factory Settings & Bill Book
              </h2>
              <button
                type="button"
                onClick={() => setShowFactorySettings(false)}
                style={{
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  borderRadius: 6,
                  width: 32,
                  height: 32,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>

            {factoryLoading ? (
              <div style={{ padding: 24, textAlign: 'center', color: '#64748b' }}>
                Loading Factory Settings...
              </div>
            ) : (
              <form onSubmit={saveFactorySettings} style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>Factory Name</span>
                    <input
                      type="text"
                      value={factoryForm.name}
                      onChange={(e) => setFactoryForm((f) => ({ ...f, name: e.target.value }))}
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>GSTIN</span>
                    <input
                      type="text"
                      value={factoryForm.gst}
                      onChange={(e) => setFactoryForm((f) => ({ ...f, gst: e.target.value }))}
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                </div>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  <span>Factory Address</span>
                  <input
                    type="text"
                    value={factoryForm.address}
                    onChange={(e) => setFactoryForm((f) => ({ ...f, address: e.target.value }))}
                    style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                  />
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>Phone</span>
                    <input
                      type="text"
                      value={factoryForm.phone}
                      onChange={(e) => setFactoryForm((f) => ({ ...f, phone: e.target.value }))}
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>Email</span>
                    <input
                      type="text"
                      value={factoryForm.email}
                      onChange={(e) => setFactoryForm((f) => ({ ...f, email: e.target.value }))}
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>FSSAI Number</span>
                    <input
                      type="text"
                      value={factoryForm.fssaiNumber}
                      onChange={(e) =>
                        setFactoryForm((f) => ({ ...f, fssaiNumber: e.target.value }))
                      }
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>Invoice Prefix</span>
                    <input
                      type="text"
                      value={factoryForm.invoicePrefix}
                      onChange={(e) =>
                        setFactoryForm((f) => ({ ...f, invoicePrefix: e.target.value }))
                      }
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>Sequence Digits</span>
                    <input
                      type="number"
                      min={4}
                      max={10}
                      value={factoryForm.invoiceDigits}
                      onChange={(e) =>
                        setFactoryForm((f) => ({
                          ...f,
                          invoiceDigits: Number(e.target.value || 6),
                        }))
                      }
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>Next Invoice Seq</span>
                    <input
                      type="number"
                      min={1}
                      value={factoryForm.nextInvoiceSeq}
                      onChange={(e) =>
                        setFactoryForm((f) => ({
                          ...f,
                          nextInvoiceSeq: Number(e.target.value || 1),
                        }))
                      }
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>Bank Name</span>
                    <input
                      type="text"
                      value={factoryForm.bankName}
                      onChange={(e) => setFactoryForm((f) => ({ ...f, bankName: e.target.value }))}
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>Account Number</span>
                    <input
                      type="text"
                      value={factoryForm.accountNumber}
                      onChange={(e) =>
                        setFactoryForm((f) => ({ ...f, accountNumber: e.target.value }))
                      }
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>IFSC Code</span>
                    <input
                      type="text"
                      value={factoryForm.ifscCode}
                      onChange={(e) => setFactoryForm((f) => ({ ...f, ifscCode: e.target.value }))}
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>UPI ID</span>
                    <input
                      type="text"
                      value={factoryForm.upiId}
                      onChange={(e) => setFactoryForm((f) => ({ ...f, upiId: e.target.value }))}
                      style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </label>
                </div>

                {factoryMsg && (
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: factoryMsg.includes('saved') ? '#15803d' : '#b91c1c',
                    }}
                  >
                    {factoryMsg}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                  <button
                    type="button"
                    onClick={() => setShowFactorySettings(false)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      background: '#fff',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={factorySaving}
                    style={{
                      padding: '8px 16px',
                      borderRadius: 8,
                      border: '1px solid #16a34a',
                      background: '#16a34a',
                      color: '#fff',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {factorySaving ? 'Saving...' : 'Save Settings'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default StockOrderInvoiceReport
