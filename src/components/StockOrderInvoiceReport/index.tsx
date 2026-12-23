'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, ExternalLink, FileText, RefreshCw, Search, Settings, ShieldCheck, X, XCircle } from 'lucide-react'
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
  qtyBasis: string
  totalLines: number
  totalQty: number
  grandTotal: number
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
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([])
  const [invoices, setInvoices] = useState<InvoiceReportRow[]>([])
  const [busyKey, setBusyKey] = useState('')
  const [modalBill, setModalBill] = useState<{ invoice: string; branchId: string } | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [ordersPopupRow, setOrdersPopupRow] = useState<InvoiceReportRow | null>(null)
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

  const handleVerifyStep = async (
    invoiceId: string,
    step: 'supervisor' | 'watcher' | 'manager',
    status: 'verified' | 'rejected' | 'pending',
  ) => {
    const key = `${invoiceId}:${step}`
    setBusyKey(key)
    try {
      const res = await fetch('/api/reports/stock-order/invoice/verify-step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoiceId, step, status }),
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setBusyKey('')
    }
  }

  const verifiedCount = invoices.filter(
    (r) => r.verification.overallStatus === 'verified',
  ).length
  const totalAmount = invoices.reduce((sum, r) => sum + (r.grandTotal || 0), 0)

  const renderStepCell = (
    row: InvoiceReportRow,
    step: 'supervisor' | 'watcher' | 'manager',
  ) => {
    const s = row.verification[step]
    const isBusy = busyKey === `${row.id}:${step}`

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div
          style={{
            fontSize: 11.5,
            fontWeight: 600,
            color: s.verifiedByName ? '#334155' : '#94a3b8',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            maxWidth: 165,
          }}
          title={s.verifiedByName ? `By ${s.verifiedByName}` : 'Pending'}
        >
          {s.verifiedByName ? `By ${s.verifiedByName}` : 'Pending'}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap', minHeight: 28 }}>
          {s.status === 'verified' ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                height: 24,
                padding: '0 8px',
                borderRadius: 6,
                fontSize: 11,
                fontWeight: 700,
                background: '#dcfce7',
                color: '#15803d',
                border: '1px solid #86efac',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <CheckCircle2 size={12} />
              Verified
            </span>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleVerifyStep(row.id, step, 'verified')}
              style={{
                height: 24,
                padding: '0 8px',
                fontSize: 11,
                fontWeight: 600,
                borderRadius: 6,
                border: '1px solid #16a34a',
                background: '#16a34a',
                color: '#fff',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {isBusy ? '...' : 'Verify'}
            </button>
          )}
          {s.status === 'rejected' ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                height: 24,
                padding: '0 8px',
                borderRadius: 6,
                fontSize: 11,
                fontWeight: 700,
                background: '#fee2e2',
                color: '#b91c1c',
                border: '1px solid #fca5a5',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <XCircle size={12} />
              Rejected
            </span>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleVerifyStep(row.id, step, 'rejected')}
              style={{
                height: 24,
                padding: '0 8px',
                fontSize: 11,
                fontWeight: 600,
                borderRadius: 6,
                border: '1px solid #dc2626',
                background: 'transparent',
                color: '#dc2626',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              Reject
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ padding: '20px 24px', maxWidth: 1440, margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 18,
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
          padding: 14,
          borderRadius: 12,
          background: 'var(--theme-elevation-50, #f8fafc)',
          border: '1px solid var(--theme-elevation-200, #e2e8f0)',
          marginBottom: 16,
          alignItems: 'flex-end',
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
        <div style={{ overflowX: 'auto', borderRadius: 12, border: '1px solid #e2e8f0' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#0f172a', color: '#fff', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px' }}>Invoice No</th>
                <th style={{ padding: '12px 14px' }}>Branch & Orders</th>
                <th style={{ padding: '12px 14px' }}>Qty / Total</th>
                <th style={{ padding: '12px 14px' }}>1. Supervisor</th>
                <th style={{ padding: '12px 14px' }}>2. Watcher</th>
                <th style={{ padding: '12px 14px' }}>3. Manager</th>
                <th style={{ padding: '12px 14px' }}>QR / Actions</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((row) => {
                const isVerified = row.verification.overallStatus === 'verified'
                return (
                  <tr
                    key={row.id}
                    style={{
                      borderBottom: '1px solid #e2e8f0',
                      background: 'var(--theme-elevation-0, #fff)',
                    }}
                  >
                    <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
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
                    <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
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
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 600,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: '#f1f5f9',
                              color: '#334155',
                              border: '1px solid #e2e8f0',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {row.includedOrderNumbers[0]}
                          </span>
                          {row.includedOrderNumbers.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setOrdersPopupRow(row)}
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
                    <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                      <div style={{ fontWeight: 700 }}>{row.totalQty} pcs</div>
                      <div style={{ fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                        ₹ {row.grandTotal.toLocaleString('en-IN')}
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                      {renderStepCell(row, 'supervisor')}
                    </td>
                    <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                      {renderStepCell(row, 'watcher')}
                    </td>
                    <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                      {renderStepCell(row, 'manager')}
                    </td>
                    <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 9px',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 700,
                            background: isVerified ? '#dcfce7' : '#fee2e2',
                            color: isVerified ? '#15803d' : '#b91c1c',
                            width: 'fit-content',
                          }}
                        >
                          <ShieldCheck size={13} />
                          {isVerified ? 'QR: Verified' : 'QR: Not Verified'}
                        </span>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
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
                            title="Open Verify Page"
                            onClick={() =>
                              window.open(
                                `/api/reports/stock-order/invoice/verify?bill=${encodeURIComponent(row.invoiceNumber)}`,
                                '_blank',
                                'noopener,noreferrer',
                              )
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
                              border: '1px solid #cbd5e1',
                              background: '#ffffff',
                              color: '#0f172a',
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                          >
                            <ExternalLink size={12} style={{ flexShrink: 0 }} />
                            <span>Verify</span>
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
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
              maxWidth: 400,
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
                <div style={{ fontSize: 12, color: '#64748b' }}>{ordersPopupRow.branchName}</div>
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
              {ordersPopupRow.includedOrderNumbers.map((ord, idx) => (
                <div
                  key={ord}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#0f172a',
                  }}
                >
                  {idx + 1}. {ord}
                </div>
              ))}
            </div>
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
