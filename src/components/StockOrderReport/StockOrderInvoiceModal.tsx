'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { Download, Printer, X } from 'lucide-react'
import QRCode from 'qrcode'
import type { StockOrderInvoiceData } from '@/services/reports/stockOrderInvoice'

type BranchOption = {
  id: string
  name: string
  factoryDiscountPercentage?: number
}

type InvoiceOption = {
  invoice: string
  branchId?: string
  branchName?: string
  discountPercentage?: number
}

type StockOrderInvoiceModalProps = {
  isOpen: boolean
  onClose: () => void
  initialInvoice?: string
  initialBillNumber?: string
  initialBranchId?: string
  startDate: string
  endDate: string
  kitchen?: string
  department?: string
  category?: string
  product?: string
  chef?: string
  orderType?: string
  branches: BranchOption[]
  invoiceOptions: InvoiceOption[]
  apiEndpoint?: string
  modalTitle?: string
  showQtyBasis?: boolean
  showInvoiceSelector?: boolean
}

const formatMoney = (val: number) =>
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

const formatDateTime = (iso?: string) => {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export const StockOrderInvoiceModal: React.FC<StockOrderInvoiceModalProps> = ({
  isOpen,
  onClose,
  initialInvoice = '',
  initialBillNumber = '',
  initialBranchId = '',
  startDate,
  endDate,
  kitchen = '',
  department = '',
  category = '',
  product = '',
  chef = '',
  orderType = '',
  branches,
  invoiceOptions,
  apiEndpoint = '/api/reports/stock-order/invoice',
  modalTitle = 'Factory Stock Order Invoice',
  showQtyBasis = true,
  showInvoiceSelector = true,
}) => {
  const [targetInvoice, setTargetInvoice] = useState(initialInvoice)
  const [targetBranchId, setTargetBranchId] = useState(initialBranchId)
  const [modalDatePreset, setModalDatePreset] = useState<
    'today' | 'yesterday' | '7days' | '30days' | 'custom'
  >('custom')
  const [modalStartDate, setModalStartDate] = useState(startDate)
  const [modalEndDate, setModalEndDate] = useState(endDate)

  const applyModalDatePreset = (
    preset: 'today' | 'yesterday' | '7days' | '30days' | 'custom',
  ) => {
    setModalDatePreset(preset)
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
    setModalStartDate(fmt(start))
    setModalEndDate(fmt(end))
  }
  const [qtyBasis, setQtyBasis] = useState<
    'sending' | 'confirmed' | 'picked' | 'received' | 'ordered'
  >('confirmed')
  const [gstMode] = useState<'auto' | 'exclusive' | 'inclusive'>('auto')
  const [loading, setLoading] = useState(false)
  const [finalizing, setFinalizing] = useState(false)
  const [error, setError] = useState('')
  const [invoiceData, setInvoiceData] = useState<StockOrderInvoiceData | null>(null)
  const [selectedBillNumber, setSelectedBillNumber] = useState(initialBillNumber)
  const [qrDataUrl, setQrDataUrl] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setSelectedBillNumber(initialBillNumber)
    setTargetInvoice(initialInvoice)
    setModalStartDate(startDate)
    setModalEndDate(endDate)
    if (initialBranchId) {
      setTargetBranchId(initialBranchId)
    } else if (!initialInvoice && branches.length === 1) {
      setTargetBranchId(branches[0].id)
    } else if (!initialInvoice && invoiceOptions.length > 0 && invoiceOptions[0].branchId) {
      setTargetBranchId(invoiceOptions[0].branchId)
    } else {
      setTargetBranchId('')
    }
  }, [isOpen, initialInvoice, initialBranchId, branches, invoiceOptions])

  const queryParamsString = useMemo(() => {
    const params = new URLSearchParams()
    if (targetInvoice) {
      params.set('invoice', targetInvoice)
    } else {
      if (targetBranchId) params.set('branch', targetBranchId)
      if (modalStartDate) params.set('startDate', modalStartDate)
      if (modalEndDate) params.set('endDate', modalEndDate)
    }
    if (kitchen) params.set('kitchen', kitchen)
    if (department) params.set('department', department)
    if (category) params.set('category', category)
    if (product) params.set('product', product)
    if (chef) params.set('chef', chef)
    if (orderType) params.set('orderType', orderType)
    if (showQtyBasis) params.set('qtyBasis', qtyBasis)
    if (gstMode !== 'auto') params.set('gstMode', gstMode)
    if (selectedBillNumber) params.set('billNumber', selectedBillNumber)
    return params.toString()
  }, [
    targetInvoice,
    targetBranchId,
    modalStartDate,
    modalEndDate,
    kitchen,
    department,
    category,
    product,
    chef,
    orderType,
    qtyBasis,
    showQtyBasis,
    gstMode,
    selectedBillNumber,
  ])

  useEffect(() => {
    if (!isOpen) return
    if (!targetInvoice && !targetBranchId) {
      setInvoiceData(null)
      setError('Select a branch or stock order invoice to generate the Factory Tax Invoice.')
      return
    }

    let cancelled = false
    const fetchInvoice = async () => {
      setLoading(true)
      setError('')
      try {
        const res = await fetch(`${apiEndpoint}?${queryParamsString}`)
        const json = await res.json()
        if (!res.ok) {
          throw new Error(json?.message || 'Failed to load stock order invoice')
        }
        if (!cancelled) {
          setInvoiceData(json)
        }
      } catch (err) {
        if (!cancelled) {
          setInvoiceData(null)
          setError(err instanceof Error ? err.message : 'Failed to load stock order invoice')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    fetchInvoice()
    return () => {
      cancelled = true
    }
  }, [isOpen, queryParamsString, targetInvoice, targetBranchId, apiEndpoint])

  useEffect(() => {
    const vUrl = invoiceData?.verificationUrl
    if (!vUrl) {
      setQrDataUrl('')
      return
    }
    QRCode.toDataURL(vUrl, { width: 120, margin: 1 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''))
  }, [invoiceData?.verificationUrl])

  if (!isOpen) return null

  const ensureFinalizedAndGetBillNumber = async (): Promise<StockOrderInvoiceData | null> => {
    if (!invoiceData) return null
    if (!invoiceData.isPreview) return invoiceData
    if (invoiceData.items.length === 0) {
      setError('All confirmed quantities for this selection are already locked into generated invoices.')
      return null
    }
    setFinalizing(true)
    setError('')
    try {
      const res = await fetch(`${apiEndpoint}?${queryParamsString}&finalize=true`, {
        method: 'POST',
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.message || 'Failed to lock and generate invoice number')
      }
      setInvoiceData(json)
      setSelectedBillNumber(json.invoiceNumber || '')
      return json
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to finalize invoice')
      return null
    } finally {
      setFinalizing(false)
    }
  }

  const handlePrintClick = async () => {
    if (!invoiceData || loading || finalizing) return
    const finalized = await ensureFinalizedAndGetBillNumber()
    if (!finalized) return
    setTimeout(() => window.print(), 120)
  }

  const handleDownloadPdfClick = async (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault()
    if (!invoiceData || loading || finalizing) return
    const finalized = await ensureFinalizedAndGetBillNumber()
    if (!finalized) return
    const params = new URLSearchParams(queryParamsString)
    params.set('billNumber', finalized.invoiceNumber)
    params.set('format', 'pdf')
    window.open(`${apiEndpoint}?${params.toString()}`, '_blank')
  }

  const pdfDownloadUrl = `${apiEndpoint}?${queryParamsString}&format=pdf`

  return (
    <div className="stock-invoice-overlay" onClick={onClose}>
      <div className="stock-invoice-modal" onClick={(e) => e.stopPropagation()}>
        <div className="stock-invoice-toolbar">
          <div className="stock-invoice-toolbar-left">
            <h2>{modalTitle}</h2>
            <div className="stock-invoice-controls">
              {showInvoiceSelector && (
                <label>
                  <span>Invoice / Mode</span>
                  <select
                    value={targetInvoice}
                    onChange={(e) => setTargetInvoice(e.target.value)}
                  >
                    <option value="">Consolidated (Branch + Date)</option>
                    {invoiceOptions.map((inv) => (
                      <option key={inv.invoice} value={inv.invoice}>
                        {inv.invoice}
                        {inv.branchName ? ` — ${inv.branchName}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {!targetInvoice && (
                <>
                  <label>
                    <span>Branch</span>
                    <select
                      value={targetBranchId}
                      onChange={(e) => setTargetBranchId(e.target.value)}
                    >
                      <option value="">Select Branch...</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                          {b.factoryDiscountPercentage
                            ? ` (${b.factoryDiscountPercentage}% off)`
                            : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Date</span>
                    <select
                      value={modalDatePreset}
                      onChange={(e) => applyModalDatePreset(e.target.value as any)}
                    >
                      <option value="today">Today</option>
                      <option value="yesterday">Yesterday</option>
                      <option value="7days">Last 7 Days</option>
                      <option value="30days">Last 30 Days</option>
                      <option value="custom">Custom</option>
                    </select>
                  </label>
                  <label>
                    <span>From</span>
                    <input
                      type="date"
                      value={modalStartDate}
                      onChange={(e) => {
                        setModalDatePreset('custom')
                        setModalStartDate(e.target.value)
                      }}
                      style={{
                        padding: '5px 8px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        fontSize: 12,
                      }}
                    />
                  </label>
                  <label>
                    <span>To</span>
                    <input
                      type="date"
                      value={modalEndDate}
                      onChange={(e) => {
                        setModalDatePreset('custom')
                        setModalEndDate(e.target.value)
                      }}
                      style={{
                        padding: '5px 8px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        fontSize: 12,
                      }}
                    />
                  </label>
                </>
              )}

              {showQtyBasis && (
                <label>
                  <span>Qty Basis</span>
                  <select
                    value={qtyBasis}
                    onChange={(e) => setQtyBasis(e.target.value as any)}
                  >
                    <option value="sending">Chef Approved (Sent)</option>
                    <option value="confirmed">Supervisor Confirmed</option>
                    <option value="picked">Driver Picked</option>
                    <option value="received">Branch Received</option>
                    <option value="ordered">Branch Ordered</option>
                  </select>
                </label>
              )}

            </div>
          </div>

          <div className="stock-invoice-toolbar-actions">
            {invoiceData?.history && invoiceData.history.length > 0 && (
              <select
                value={selectedBillNumber}
                onChange={(e) => setSelectedBillNumber(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                <option value="">New Challan (Unbilled)</option>
                {invoiceData.history.map((h) => (
                  <option key={h.id} value={h.invoiceNumber}>
                    {h.invoiceNumber} ({h.totalQty} qty)
                  </option>
                ))}
              </select>
            )}
            {invoiceData?.isPreview && invoiceData.items.length > 0 && (
              <button
                type="button"
                className="invoice-action-btn"
                onClick={ensureFinalizedAndGetBillNumber}
                disabled={loading || finalizing}
                style={{ background: '#16a34a', color: '#fff', borderColor: '#16a34a' }}
              >
                <span>{finalizing ? 'Locking...' : 'Generate & Lock'}</span>
              </button>
            )}
            <button
              type="button"
              className="invoice-action-btn"
              onClick={handlePrintClick}
              disabled={!invoiceData || loading || finalizing || (invoiceData.isPreview && invoiceData.items.length === 0)}
            >
              <Printer size={16} />
              <span>{finalizing ? 'Locking...' : 'Print'}</span>
            </button>
            <button
              type="button"
              className={`invoice-action-btn primary${!invoiceData || loading || finalizing || (invoiceData.isPreview && invoiceData.items.length === 0) ? ' disabled' : ''}`}
              onClick={handleDownloadPdfClick}
              disabled={!invoiceData || loading || finalizing || (invoiceData.isPreview && invoiceData.items.length === 0)}
            >
              <span>{finalizing ? 'Locking...' : 'Download PDF'}</span>
              <Download size={16} style={{ flexShrink: 0 }} />
            </button>
            <button
              type="button"
              className="invoice-close-btn"
              onClick={onClose}
              aria-label="Close invoice"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="stock-invoice-body">
          {loading && <div className="stock-invoice-status">Preparing factory tax invoice...</div>}
          {!loading && error && <div className="stock-invoice-error">{error}</div>}
          {!loading && invoiceData && (
            <div className="stock-invoice-sheet" id="stock-order-factory-invoice">
              <div className="sheet-banner">TAX INVOICE — FACTORY STOCK SUPPLY</div>

              <div className="sheet-parties">
                <div className="sheet-party-box">
                  <div className="party-label">SUPPLIER</div>
                  <div className="party-name">
                    {invoiceData.seller.name.toLowerCase().includes('factory')
                      ? invoiceData.seller.name
                      : `${invoiceData.seller.name} (Factory)`}
                  </div>
                  {invoiceData.seller.address && (
                    <div className="party-line">{invoiceData.seller.address}</div>
                  )}
                  {(invoiceData.seller.phone || invoiceData.seller.email) && (
                    <div className="party-line">
                      {invoiceData.seller.phone ? `Ph: ${invoiceData.seller.phone}` : ''}
                      {invoiceData.seller.phone && invoiceData.seller.email ? '  |  ' : ''}
                      {invoiceData.seller.email ? `Email: ${invoiceData.seller.email}` : ''}
                    </div>
                  )}
                  {(invoiceData.seller.gstin || invoiceData.seller.fssaiNumber) && (
                    <div className="party-line bold">
                      {invoiceData.seller.gstin ? `GSTIN: ${invoiceData.seller.gstin}` : ''}
                      {invoiceData.seller.gstin && invoiceData.seller.fssaiNumber ? '  |  ' : ''}
                      {invoiceData.seller.fssaiNumber
                        ? `FSSAI: ${invoiceData.seller.fssaiNumber}`
                        : ''}
                    </div>
                  )}
                </div>

                <div className="sheet-meta-box">
                  <div>
                    <span>Invoice No:</span>
                    <strong>{invoiceData.invoiceNumber}</strong>
                  </div>
                  <div>
                    <span>Order Date:</span>
                    <span>{formatDateTime(invoiceData.orderDate)}</span>
                  </div>
                  <div>
                    <span>Delivery Date:</span>
                    <span>{formatDateTime(invoiceData.deliveryDate)}</span>
                  </div>
                  {invoiceData.approvedDate && (
                    <div>
                      <span>
                        {invoiceData.qtyBasis === 'confirmed'
                          ? 'Supervisor Confirmed:'
                          : invoiceData.qtyBasis === 'picked'
                            ? 'Driver Picked:'
                            : invoiceData.qtyBasis === 'received'
                              ? 'Branch Received:'
                              : 'Chef Approved:'}
                      </span>
                      <span>{formatDateTime(invoiceData.approvedDate)}</span>
                    </div>
                  )}
                  <div>
                    <span>GST Pricing:</span>
                    <span>
                      {invoiceData.gstMode === 'exclusive'
                        ? 'Exclusive (+ GST)'
                        : 'Inclusive'}
                    </span>
                  </div>
                  {invoiceData.isConsolidated && (
                    <div>
                      <span>Orders Included:</span>
                      <span>{invoiceData.orderCount}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="sheet-buyer">
                <div className="party-label">BILL TO / SHIP TO (BRANCH)</div>
                <div className="buyer-row">
                  <div>
                    <div className="party-name">{invoiceData.buyer.name}</div>
                    {invoiceData.buyer.address && (
                      <div className="party-line">{invoiceData.buyer.address}</div>
                    )}
                    <div className="party-line">
                      {invoiceData.buyer.phone ? `Ph: ${invoiceData.buyer.phone}` : ''}
                      {invoiceData.buyer.phone && invoiceData.buyer.email ? '  |  ' : ''}
                      {invoiceData.buyer.email ? `Email: ${invoiceData.buyer.email}` : ''}
                    </div>
                    {invoiceData.buyer.gstin && (
                      <div className="party-line bold">
                        Branch GSTIN: {invoiceData.buyer.gstin}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {invoiceData.items.length === 0 ? (
                <div className="sheet-empty">
                  No approved/dispatched items found for this selection under &ldquo;
                  {qtyBasis}&rdquo; quantity basis.
                </div>
              ) : (
                <>
                  <table className="sheet-items-table">
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'center', width: '36px' }}>#</th>
                        <th style={{ textAlign: 'left' }}>Item Description</th>
                        <th style={{ textAlign: 'center', width: '74px' }}>HSN</th>
                        <th style={{ textAlign: 'right', width: '58px' }}>Qty</th>
                        <th style={{ textAlign: 'right', width: '74px' }}>MRP (₹)</th>
                        <th style={{ textAlign: 'right', width: '80px' }}>Rate (₹)</th>
                        <th style={{ textAlign: 'right', width: '86px' }}>Taxable (₹)</th>
                        <th style={{ textAlign: 'right', width: '54px' }}>GST %</th>
                        <th style={{ textAlign: 'right', width: '78px' }}>GST (₹)</th>
                        <th style={{ textAlign: 'right', width: '88px' }}>Total (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoiceData.items.map((item, idx) => (
                        <tr key={`${item.productId}-${idx}`}>
                          <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                          <td>
                            <div className="item-title">{item.productName}</div>
                          </td>
                          <td style={{ textAlign: 'center' }}>{item.hsnCode || '-'}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{item.qty}</td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(item.mrpUnitPrice)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>
                            {formatMoney(item.discountedUnitPrice)}
                          </td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(item.taxableAmount)}</td>
                          <td style={{ textAlign: 'right' }}>{item.gstRate}%</td>
                          <td style={{ textAlign: 'right' }}>{formatMoney(item.gstAmount)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700 }}>
                            {formatMoney(item.lineTotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="sheet-bottom" style={{ alignItems: 'stretch' }}>
                    <div
                      className="sheet-gst-summary"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        <div className="sub-heading">GST TAX BREAKDOWN</div>
                        <table>
                          <thead>
                            <tr>
                              <th style={{ textAlign: 'left' }}>GST Slab</th>
                              <th style={{ textAlign: 'right' }}>Taxable (₹)</th>
                              <th style={{ textAlign: 'right' }}>CGST (₹)</th>
                              <th style={{ textAlign: 'right' }}>SGST (₹)</th>
                              <th style={{ textAlign: 'right' }}>Total GST (₹)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {invoiceData.gstSummary.map((slab) => (
                              <tr key={slab.gstRate}>
                                <td>{slab.gstRate}%</td>
                                <td style={{ textAlign: 'right' }}>
                                  {formatMoney(slab.taxableAmount)}
                                </td>
                                <td style={{ textAlign: 'right' }}>{formatMoney(slab.cgstAmount)}</td>
                                <td style={{ textAlign: 'right' }}>{formatMoney(slab.sgstAmount)}</td>
                                <td style={{ textAlign: 'right', fontWeight: 600 }}>
                                  {formatMoney(slab.gstAmount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {qrDataUrl && (
                        <div
                          style={{
                            marginTop: 'auto',
                            paddingTop: 16,
                            alignSelf: 'flex-start',
                            textAlign: 'center',
                          }}
                        >
                          <img
                            src={qrDataUrl}
                            alt="Verify Invoice QR"
                            style={{ width: 76, height: 76, display: 'block' }}
                          />
                          <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
                            Scan to Verify
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="sheet-totals">
                      <div>
                        <span>Total Qty</span>
                        <span>{invoiceData.totals.totalQty}</span>
                      </div>
                      <div>
                        <span>Total MRP Value</span>
                        <span>₹ {formatMoney(invoiceData.totals.totalMrpAmount)}</span>
                      </div>
                      <div className="discount-line">
                        <span>Branch Discount ({invoiceData.discountPercentage}%)</span>
                        <span>- ₹ {formatMoney(invoiceData.totals.totalDiscountAmount)}</span>
                      </div>
                      <div>
                        <span>Taxable Value</span>
                        <span>₹ {formatMoney(invoiceData.totals.totalTaxableAmount)}</span>
                      </div>
                      <div>
                        <span>CGST</span>
                        <span>₹ {formatMoney(invoiceData.totals.totalCgstAmount)}</span>
                      </div>
                      <div>
                        <span>SGST</span>
                        <span>₹ {formatMoney(invoiceData.totals.totalSgstAmount)}</span>
                      </div>
                      <div>
                        <span>Total GST</span>
                        <span>₹ {formatMoney(invoiceData.totals.totalGstAmount)}</span>
                      </div>
                      <div>
                        <span>Round Off</span>
                        <span>
                          {invoiceData.totals.roundOffAmount >= 0 ? '+' : ''}₹{' '}
                          {formatMoney(invoiceData.totals.roundOffAmount)}
                        </span>
                      </div>
                      <div className="grand-total-line">
                        <span>GRAND TOTAL</span>
                        <span>
                          ₹ {invoiceData.totals.grandTotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}

            </div>
          )}
        </div>
      </div>
    </div>
  )
}
