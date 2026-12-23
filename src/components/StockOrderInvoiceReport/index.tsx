'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, ExternalLink, FileText, RefreshCw, Search, ShieldCheck, XCircle } from 'lucide-react'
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
  const [startDate, setStartDate] = useState(todayISO)
  const [endDate, setEndDate] = useState(todayISO)
  const [branchFilter, setBranchFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([])
  const [invoices, setInvoices] = useState<InvoiceReportRow[]>([])
  const [busyKey, setBusyKey] = useState('')
  const [modalBill, setModalBill] = useState<{ invoice: string; branchId: string } | null>(null)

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
    label: string,
  ) => {
    const s = row.verification[step]
    const isBusy = busyKey === `${row.id}:${step}`
    const badgeColor =
      s.status === 'verified'
        ? { bg: '#dcfce7', text: '#15803d', border: '#86efac' }
        : s.status === 'rejected'
          ? { bg: '#fee2e2', text: '#b91c1c', border: '#fca5a5' }
          : { bg: '#fef3c7', text: '#b45309', border: '#fcd34d' }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '2px 8px',
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 700,
            background: badgeColor.bg,
            color: badgeColor.text,
            border: `1px solid ${badgeColor.border}`,
            width: 'fit-content',
          }}
        >
          {s.status === 'verified' ? (
            <CheckCircle2 size={12} />
          ) : s.status === 'rejected' ? (
            <XCircle size={12} />
          ) : null}
          {s.status === 'verified'
            ? `${label}: Verified`
            : s.status === 'rejected'
              ? `${label}: Rejected`
              : `${label}: Pending`}
        </span>
        {s.verifiedByName && (
          <span style={{ fontSize: 11, color: '#64748b' }}>By {s.verifiedByName}</span>
        )}
        <div style={{ display: 'flex', gap: 4 }}>
          {s.status !== 'verified' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleVerifyStep(row.id, step, 'verified')}
              style={{
                padding: '2px 8px',
                fontSize: 11,
                fontWeight: 600,
                borderRadius: 6,
                border: '1px solid #16a34a',
                background: '#16a34a',
                color: '#fff',
                cursor: 'pointer',
              }}
            >
              {isBusy ? '...' : 'Verify'}
            </button>
          )}
          {s.status !== 'rejected' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleVerifyStep(row.id, step, 'rejected')}
              style={{
                padding: '2px 8px',
                fontSize: 11,
                fontWeight: 600,
                borderRadius: 6,
                border: '1px solid #dc2626',
                background: 'transparent',
                color: '#dc2626',
                cursor: 'pointer',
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
          <span>From Date</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          <span>To Date</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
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
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                          Orders: {row.includedOrderNumbers.join(', ')}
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
                      {renderStepCell(row, 'supervisor', 'Supervisor')}
                    </td>
                    <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                      {renderStepCell(row, 'watcher', 'Watcher')}
                    </td>
                    <td style={{ padding: '12px 14px', verticalAlign: 'top' }}>
                      {renderStepCell(row, 'manager', 'Manager')}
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
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            onClick={() =>
                              setModalBill({
                                invoice: row.invoiceNumber,
                                branchId: row.branchId,
                              })
                            }
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '5px 10px',
                              fontSize: 12,
                              fontWeight: 600,
                              borderRadius: 6,
                              border: '1px solid #0f172a',
                              background: '#0f172a',
                              color: '#fff',
                              cursor: 'pointer',
                            }}
                          >
                            <FileText size={13} />
                            View PDF
                          </button>
                          <a
                            href={row.verificationUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '5px 10px',
                              fontSize: 12,
                              fontWeight: 600,
                              borderRadius: 6,
                              border: '1px solid #cbd5e1',
                              color: '#0f172a',
                              textDecoration: 'none',
                            }}
                          >
                            <ExternalLink size={13} />
                            Verify Page
                          </a>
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
    </div>
  )
}

export default StockOrderInvoiceReport
