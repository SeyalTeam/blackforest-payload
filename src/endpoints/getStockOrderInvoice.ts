import fs from 'fs'
import path from 'path'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'
import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'
import type { PayloadHandler } from 'payload'
import {
  getStockOrderInvoiceData,
  type StockOrderInvoiceData,
} from '../services/reports/stockOrderInvoice'

dayjs.extend(utc)
dayjs.extend(timezone)

const formatMoney = (value: number): string =>
  value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

const formatDateTimeIST = (iso?: string): string => {
  if (!iso) return '-'
  const d = dayjs(iso).tz('Asia/Kolkata')
  return d.isValid() ? d.format('DD/MM/YYYY HH:mm') : '-'
}

const qtyBasisLabel = (basis: string): string => {
  switch (basis) {
    case 'confirmed':
      return 'Supervisor Confirmed'
    case 'picked':
      return 'Driver Picked'
    case 'received':
      return 'Branch Received'
    case 'ordered':
      return 'Branch Ordered'
    case 'sending':
    default:
      return 'Chef Approved / Sent'
  }
}

const isValidTtfOrOtf = (filePath: string): boolean => {
  try {
    if (!fs.existsSync(filePath)) return false
    const fd = fs.openSync(filePath, 'r')
    const header = Buffer.alloc(4)
    const bytesRead = fs.readSync(fd, header, 0, 4, 0)
    fs.closeSync(fd)
    if (bytesRead < 4) return false
    const tag = header.toString('ascii')
    const isSfnt =
      (header[0] === 0x00 && header[1] === 0x01 && header[2] === 0x00 && header[3] === 0x00) ||
      tag === 'OTTO' ||
      tag === 'true' ||
      tag === 'ttcf'
    return isSfnt
  } catch {
    return false
  }
}

export const buildStockOrderInvoicePDF = async (invoice: StockOrderInvoiceData): Promise<Buffer> => {
  let qrBuffer: Buffer | null = null
  if (invoice.verificationUrl) {
    try {
      qrBuffer = await QRCode.toBuffer(invoice.verificationUrl, {
        type: 'png',
        width: 140,
        margin: 1,
      })
    } catch (_) {
      qrBuffer = null
    }
  }

  return new Promise((resolve, reject) => {
    const fontsDir = path.join(process.cwd(), 'src/assets/fonts')
    const regularPath = path.join(fontsDir, 'Inter-Regular.ttf')
    const boldPath = path.join(fontsDir, 'Inter-Bold.ttf')
    const hasRegular = isValidTtfOrOtf(regularPath)
    const hasBold = isValidTtfOrOtf(boldPath)

    const doc = new PDFDocument({
      size: 'A4',
      margin: 32,
      bufferPages: true,
    })

    const chunks: Buffer[] = []
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    if (hasRegular) doc.registerFont('Regular', regularPath)
    if (hasBold) doc.registerFont('Bold', boldPath)
    const fontRegular = hasRegular ? 'Regular' : 'Helvetica'
    const fontBold = hasBold ? 'Bold' : 'Helvetica-Bold'
    const currencyPrefix = hasRegular ? '₹ ' : 'Rs. '

    const pageLeft = 32
    const pageRight = doc.page.width - 32
    const contentWidth = pageRight - pageLeft
    const pageBottom = doc.page.height - 42

    // Header banner
    doc
      .rect(pageLeft, 32, contentWidth, 24)
      .fill('#0f172a')
    doc
      .font(fontBold)
      .fontSize(11)
      .fillColor('#ffffff')
      .text('TAX INVOICE - FACTORY STOCK SUPPLY', pageLeft + 10, 38, {
        width: contentWidth - 20,
        align: 'center',
      })

    let y = 64
    doc.fillColor('#0f172a')

    // Seller & Invoice Meta 2-column block (full width, QR moved to bottom-left)
    const leftColW = contentWidth * 0.54
    const rightColX = pageLeft + leftColW + 12
    const rightColW = contentWidth - leftColW - 12

    const sellerDisplayName = invoice.seller.name.toLowerCase().includes('factory')
      ? invoice.seller.name
      : `${invoice.seller.name} (Factory)`

    doc.font(fontBold).fontSize(8.5).fillColor('#475569').text('SUPPLIER', pageLeft, y, {
      width: leftColW,
    })
    let leftY = doc.y + 2
    doc.font(fontBold).fontSize(12).fillColor('#0f172a').text(sellerDisplayName, pageLeft, leftY, {
      width: leftColW,
    })
    leftY = doc.y + 2
    doc.font(fontRegular).fontSize(8.5).fillColor('#334155')
    if (invoice.seller.address) {
      doc.text(invoice.seller.address, pageLeft, leftY, { width: leftColW })
      leftY = doc.y + 2
    }
    const sellerContactLine = [
      invoice.seller.phone ? `Ph: ${invoice.seller.phone}` : '',
      invoice.seller.email ? `Email: ${invoice.seller.email}` : '',
    ]
      .filter(Boolean)
      .join('  |  ')
    if (sellerContactLine) {
      doc.text(sellerContactLine, pageLeft, leftY, { width: leftColW })
      leftY = doc.y + 2
    }
    const sellerTaxLine = [
      invoice.seller.gstin ? `GSTIN: ${invoice.seller.gstin}` : '',
      invoice.seller.fssaiNumber ? `FSSAI: ${invoice.seller.fssaiNumber}` : '',
    ]
      .filter(Boolean)
      .join('  |  ')
    if (sellerTaxLine) {
      doc.font(fontBold).text(sellerTaxLine, pageLeft, leftY, { width: leftColW })
      leftY = doc.y + 2
    }

    doc.font(fontRegular).fontSize(8.5).fillColor('#0f172a')
    let rightY = y
    const metaRows: [string, string][] = [
      ['Invoice No:', invoice.invoiceNumber],
      ['Order Date:', formatDateTimeIST(invoice.orderDate)],
      ['Delivery Date:', formatDateTimeIST(invoice.deliveryDate)],
      ['Qty Basis:', qtyBasisLabel(invoice.qtyBasis)],
      ['GST Mode:', invoice.gstMode === 'exclusive' ? 'Exclusive (+ GST)' : 'Inclusive'],
    ]
    for (const [label, val] of metaRows) {
      doc.font(fontBold).text(label, rightColX, rightY, { width: 78 })
      doc.font(fontRegular).text(val, rightColX + 80, rightY, { width: rightColW - 80 })
      rightY = Math.max(rightY + 13, doc.y + 1)
    }

    y = Math.max(leftY, rightY) + 8
    doc
      .moveTo(pageLeft, y)
      .lineTo(pageRight, y)
      .strokeColor('#cbd5e1')
      .lineWidth(0.8)
      .stroke()
    y += 8

    // Buyer (Bill To Branch) box
    doc.font(fontBold).fontSize(9).fillColor('#475569').text('BILL TO / SHIP TO (BRANCH)', pageLeft, y)
    y = doc.y + 2
    doc.font(fontBold).fontSize(10.5).fillColor('#0f172a').text(invoice.buyer.name, pageLeft, y)
    y = doc.y + 2
    doc.font(fontRegular).fontSize(8.5).fillColor('#334155')
    const buyerDetails = [
      invoice.buyer.address,
      [
        invoice.buyer.phone ? `Ph: ${invoice.buyer.phone}` : '',
        invoice.buyer.email ? `Email: ${invoice.buyer.email}` : '',
      ]
        .filter(Boolean)
        .join('  |  '),
      invoice.buyer.gstin ? `Branch GSTIN: ${invoice.buyer.gstin}` : '',
    ].filter(Boolean)
    for (const line of buyerDetails) {
      doc.text(line, pageLeft, y, { width: contentWidth })
      y = doc.y + 1.5
    }

    y += 8

    // Table columns (sum = 531pt for A4 width 595 - 64)
    const cols = [
      { key: 'sno', label: '#', width: 22, align: 'center' as const },
      { key: 'name', label: 'Item', width: 172, align: 'left' as const },
      { key: 'hsn', label: 'HSN', width: 42, align: 'center' as const },
      { key: 'qty', label: 'Qty', width: 34, align: 'right' as const },
      { key: 'mrp', label: 'MRP', width: 42, align: 'right' as const },
      { key: 'rate', label: 'Rate', width: 46, align: 'right' as const },
      { key: 'taxable', label: 'Taxable', width: 52, align: 'right' as const },
      { key: 'gstPct', label: 'GST%', width: 31, align: 'right' as const },
      { key: 'gstAmt', label: 'GST Amt', width: 42, align: 'right' as const },
      { key: 'total', label: 'Total', width: 48, align: 'right' as const },
    ]

    const drawTableHeader = (headerY: number): number => {
      doc.rect(pageLeft, headerY, contentWidth, 20).fill('#f1f5f9')
      doc.fillColor('#0f172a').font(fontBold).fontSize(7.5)
      let x = pageLeft
      for (const col of cols) {
        doc.text(col.label, x + 2, headerY + 6, {
          width: col.width - 4,
          align: col.align,
        })
        x += col.width
      }
      doc
        .moveTo(pageLeft, headerY + 20)
        .lineTo(pageRight, headerY + 20)
        .strokeColor('#94a3b8')
        .lineWidth(0.75)
        .stroke()
      return headerY + 24
    }

    y = drawTableHeader(y)

    if (invoice.items.length === 0) {
      doc
        .font(fontRegular)
        .fontSize(9)
        .fillColor('#64748b')
        .text('No approved/dispatched items found for this invoice.', pageLeft, y + 6, {
          width: contentWidth,
          align: 'center',
        })
      y += 28
    } else {
      invoice.items.forEach((item, index) => {
        const nameText = item.productName
        const nameHeight = doc
          .font(fontRegular)
          .fontSize(7.8)
          .heightOfString(nameText, { width: cols[1].width - 4 })
        const rowHeight = Math.max(17, nameHeight + 6)

        if (y + rowHeight > pageBottom - 120) {
          doc.addPage()
          y = drawTableHeader(32)
        }

        if (index % 2 === 1) {
          doc.rect(pageLeft, y - 2, contentWidth, rowHeight).fill('#f8fafc')
        }

        doc.fillColor('#0f172a').font(fontRegular).fontSize(7.8)
        const cells = [
          String(index + 1),
          nameText,
          item.hsnCode || '-',
          String(item.qty),
          formatMoney(item.mrpUnitPrice),
          formatMoney(item.discountedUnitPrice),
          formatMoney(item.taxableAmount),
          `${item.gstRate}%`,
          formatMoney(item.gstAmount),
          formatMoney(item.lineTotal),
        ]

        let x = pageLeft
        cols.forEach((col, colIdx) => {
          doc
            .font(colIdx === 9 ? fontBold : fontRegular)
            .text(cells[colIdx], x + 2, y + 2, {
              width: col.width - 4,
              align: col.align,
            })
          x += col.width
        })

        doc
          .moveTo(pageLeft, y + rowHeight - 2)
          .lineTo(pageRight, y + rowHeight - 2)
          .strokeColor('#e2e8f0')
          .lineWidth(0.5)
          .stroke()

        y += rowHeight
      })
    }

    y += 10
    const neededSummarySpace = 150 + invoice.gstSummary.length * 16
    if (y + neededSummarySpace > pageBottom) {
      doc.addPage()
      y = 32
    }

    // Bottom split: Left = GST Slab Summary, Right = Invoice Totals
    const slabW = 285
    const totalsX = pageLeft + slabW + 16
    const totalsW = contentWidth - slabW - 16

    // GST Slab Table
    let slabY = y
    doc.font(fontBold).fontSize(8.5).fillColor('#0f172a').text('GST SUMMARY', pageLeft, slabY)
    slabY += 13
    doc.rect(pageLeft, slabY, slabW, 18).fill('#f1f5f9')
    doc.font(fontBold).fontSize(7.5).fillColor('#0f172a')
    const slabCols = [
      { label: 'GST %', width: 45, align: 'left' as const },
      { label: 'Taxable', width: 65, align: 'right' as const },
      { label: 'CGST', width: 58, align: 'right' as const },
      { label: 'SGST', width: 58, align: 'right' as const },
      { label: 'Total GST', width: 59, align: 'right' as const },
    ]
    let sx = pageLeft
    for (const sc of slabCols) {
      doc.text(sc.label, sx + 3, slabY + 5, { width: sc.width - 6, align: sc.align })
      sx += sc.width
    }
    slabY += 18

    for (const row of invoice.gstSummary) {
      doc.font(fontRegular).fontSize(7.8).fillColor('#0f172a')
      const vals = [
        `${row.gstRate}%`,
        formatMoney(row.taxableAmount),
        formatMoney(row.cgstAmount),
        formatMoney(row.sgstAmount),
        formatMoney(row.gstAmount),
      ]
      sx = pageLeft
      slabCols.forEach((sc, i) => {
        doc.text(vals[i], sx + 3, slabY + 3, { width: sc.width - 6, align: sc.align })
        sx += sc.width
      })
      doc
        .moveTo(pageLeft, slabY + 16)
        .lineTo(pageLeft + slabW, slabY + 16)
        .strokeColor('#e2e8f0')
        .lineWidth(0.5)
        .stroke()
      slabY += 16
    }

    // Totals Box
    let totY = y
    const summaryLines: Array<[string, string, boolean?]> = [
      ['Total Qty', String(invoice.totals.totalQty)],
      ['MRP Value', `${currencyPrefix}${formatMoney(invoice.totals.totalMrpAmount)}`],
      [
        `Branch Discount (${invoice.discountPercentage}%)`,
        `- ${currencyPrefix}${formatMoney(invoice.totals.totalDiscountAmount)}`,
      ],
      ['Taxable Value', `${currencyPrefix}${formatMoney(invoice.totals.totalTaxableAmount)}`],
      ['CGST', `${currencyPrefix}${formatMoney(invoice.totals.totalCgstAmount)}`],
      ['SGST', `${currencyPrefix}${formatMoney(invoice.totals.totalSgstAmount)}`],
      ['Total GST', `${currencyPrefix}${formatMoney(invoice.totals.totalGstAmount)}`],
      [
        'Round Off',
        `${invoice.totals.roundOffAmount >= 0 ? '+' : '-'}${currencyPrefix}${formatMoney(Math.abs(invoice.totals.roundOffAmount))}`,
      ],
      ['GRAND TOTAL', `${currencyPrefix}${invoice.totals.grandTotal.toLocaleString('en-IN')}`, true],
    ]

    for (const [label, val, isBold] of summaryLines) {
      if (isBold) {
        doc.rect(totalsX, totY - 2, totalsW, 20).fill('#0f172a')
        doc.fillColor('#ffffff').font(fontBold).fontSize(9.5)
      } else {
        doc.fillColor('#0f172a').font(fontRegular).fontSize(8.2)
      }
      doc.text(label, totalsX + 6, totY + 3, { width: totalsW * 0.56 })
      doc.text(val, totalsX + totalsW * 0.56, totY + 3, {
        width: totalsW * 0.44 - 6,
        align: 'right',
      })
      totY += isBold ? 24 : 15
    }

    if (qrBuffer) {
      const qrSize = 58
      const grandTotalBottomY = totY - 6
      const qrY = Math.max(slabY + 14, grandTotalBottomY - qrSize - 8)
      doc.image(qrBuffer, pageLeft, qrY, { width: qrSize, height: qrSize })
      doc
        .font(fontRegular)
        .fontSize(6.5)
        .fillColor('#64748b')
        .text('Scan to Verify', pageLeft, qrY + qrSize + 2, { width: qrSize, align: 'center' })
    }

    doc.end()
  })
}

export const getStockOrderInvoiceHandler: PayloadHandler = async (req): Promise<Response> => {
  if (!req.user) {
    return Response.json({ message: 'Unauthorized' }, { status: 401 })
  }

  if (!req.url) {
    return Response.json({ message: 'Invalid URL' }, { status: 400 })
  }

  const url = new URL(req.url)
  const format = url.searchParams.get('format') || 'json'
  const billNumber = (url.searchParams.get('billNumber') || '').trim() || null
  const finalizeParam = url.searchParams.get('finalize')
  const finalize =
    !billNumber &&
    (req.method === 'POST' ||
      finalizeParam === 'true' ||
      finalizeParam === '1' ||
      format === 'pdf')

  try {
    const data = await getStockOrderInvoiceData(req, {
      invoice: url.searchParams.get('invoice'),
      billNumber,
      finalize,
      branch: url.searchParams.get('branch'),
      startDate: url.searchParams.get('startDate'),
      endDate: url.searchParams.get('endDate'),
      kitchen: url.searchParams.get('kitchen'),
      department: url.searchParams.get('department'),
      category: url.searchParams.get('category'),
      product: url.searchParams.get('product'),
      chef: url.searchParams.get('chef'),
      orderType: url.searchParams.get('orderType'),
      qtyBasis: url.searchParams.get('qtyBasis'),
      gstMode: url.searchParams.get('gstMode'),
    })

    if (format === 'pdf') {
      const pdfBuffer = await buildStockOrderInvoicePDF(data)
      const safeFileName = data.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')
      return new Response(new Uint8Array(pdfBuffer), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${safeFileName}_factory_invoice.pdf"`,
        },
      })
    }

    return Response.json(data)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error generating stock order invoice'
    req.payload.logger.error(error)
    return Response.json({ message }, { status: 400 })
  }
}

const escapeHtml = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

export const verifyStockOrderInvoiceHandler: PayloadHandler = async (req): Promise<Response> => {
  if (!req.url) {
    return new Response('Invalid URL', { status: 400 })
  }
  const url = new URL(req.url)
  const bill = (url.searchParams.get('bill') || '').trim()
  const format = (url.searchParams.get('format') || 'html').trim().toLowerCase()

  if (!bill) {
    if (format === 'json') {
      return Response.json({ found: false, verified: false, message: 'Missing invoice number' }, { status: 400 })
    }
    return new Response('Missing invoice number', { status: 400 })
  }

  try {
    const invRes = await req.payload.find({
      collection: 'stock-order-invoices',
      where: { invoiceNumber: { equals: bill } },
      limit: 1,
      depth: 1,
      overrideAccess: true,
    })
    const invDoc = invRes?.docs?.[0] as any
    if (!invDoc) {
      if (format === 'json') {
        return Response.json({
          found: false,
          verified: false,
          invoiceNumber: bill,
          message: `Invoice ${bill} not found in factory bill book.`,
        })
      }
      const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invoice Not Found</title></head><body style="font-family:system-ui,sans-serif;background:#f8fafc;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;padding:16px;"><div style="max-width:420px;width:100%;background:#fff;border-radius:16px;padding:28px;text-align:center;box-shadow:0 10px 30px rgba(15,23,42,.08);"><div style="font-size:48px;">❌</div><h2 style="margin:12px 0 6px;color:#b91c1c;">NOT VERIFIED</h2><p style="color:#475569;margin:0;">Invoice <strong>${escapeHtml(bill)}</strong> was not found in the factory bill book.</p></div></body></html>`
      return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    }

    const orderIds: string[] = Array.isArray(invDoc.stockOrders)
      ? invDoc.stockOrders
          .map((o: any) =>
            typeof o === 'object' && o !== null ? String(o.id || o._id || '') : String(o || ''),
          )
          .filter(Boolean)
      : []

    const ordersRes =
      orderIds.length > 0
        ? await req.payload.find({
            collection: 'stock-orders',
            where: { id: { in: orderIds } },
            limit: 100,
            depth: 0,
            overrideAccess: true,
          })
        : { docs: [] as any[] }

    const orders = ordersRes?.docs || []
    const stepStatus = (step: 'supervisor' | 'watcher' | 'manager') => {
      const invStep = invDoc?.verification?.[step]
      if (invStep?.status === 'verified') {
        return {
          ok: true,
          label: 'Verified',
          by: String(invStep?.verifiedByName || '').trim(),
        }
      }
      if (invStep?.status === 'rejected') {
        return {
          ok: false,
          label: 'Rejected',
          by: String(invStep?.verifiedByName || '').trim(),
        }
      }
      if (orders.length > 0 && (!invStep?.status || invStep?.status === 'pending')) {
        const allOrderVerified = orders.every(
          (o: any) => o?.verification?.[step]?.status === 'verified',
        )
        if (allOrderVerified) {
          const names = Array.from(
            new Set(
              orders
                .map((o: any) => String(o?.verification?.[step]?.verifiedByName || '').trim())
                .filter(Boolean),
            ),
          )
          return { ok: true, label: 'Verified', by: names.join(', ') }
        }
      }
      return { ok: false, label: 'Not Verified', by: '' }
    }

    const sup = stepStatus('supervisor')
    const wat = stepStatus('watcher')
    const mgr = stepStatus('manager')
    const allThreeVerified = sup.ok && wat.ok && mgr.ok
    const snap = invDoc.invoiceSnapshot || {}
    const buyerName = snap?.buyer?.name || 'Branch'
    const totalQty = snap?.totals?.totalQty ?? 0
    const grandTotal = snap?.totals?.grandTotal ?? 0

    if (format === 'json') {
      return Response.json({
        found: true,
        verified: allThreeVerified,
        invoiceNumber: bill,
        branchId: snap?.buyer?.branchId || '',
        branchName: buyerName,
        totalQty,
        grandTotal,
        steps: {
          supervisor: sup,
          watcher: wat,
          manager: mgr,
        },
      })
    }

    const badgeSvg = allThreeVerified
      ? `<svg width="72" height="72" viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="36" cy="36" r="34" fill="#DCFCE7" stroke="#16A34A" stroke-width="3"/><path d="M22 36.5L31.5 46L50 27.5" stroke="#16A34A" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
      : `<svg width="72" height="72" viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="36" cy="36" r="34" fill="#FEE2E2" stroke="#DC2626" stroke-width="3"/><path d="M25 25L47 47M47 25L25 47" stroke="#DC2626" stroke-width="5" stroke-linecap="round"/></svg>`

    const row = (title: string, s: { ok: boolean; label: string; by: string }) =>
      `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;margin-bottom:8px;"><div><div style="font-weight:600;color:#0f172a;font-size:14px;">${title}</div>${s.by ? `<div style="font-size:12px;color:#64748b;">By: ${escapeHtml(s.by)}</div>` : ''}</div><span style="font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;background:${s.ok ? '#dcfce7' : '#fee2e2'};color:${s.ok ? '#15803d' : '#b91c1c'};">${s.ok ? '✓ Verified' : '✕ Pending'}</span></div>`

    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(bill)} — Verification</title></head><body style="font-family:system-ui,-apple-system,sans-serif;background:#f1f5f9;margin:0;padding:20px;display:flex;justify-content:center;align-items:flex-start;min-height:100vh;"><div style="max-width:440px;width:100%;background:#fff;border-radius:18px;padding:24px;box-shadow:0 12px 32px rgba(15,23,42,.1);"><div style="text-align:center;">${badgeSvg}<h2 style="margin:12px 0 4px;color:${allThreeVerified ? '#15803d' : '#b91c1c'};font-size:22px;">${allThreeVerified ? 'VERIFIED INVOICE' : 'NOT VERIFIED'}</h2><div style="font-size:14px;color:#475569;margin-bottom:16px;">${allThreeVerified ? 'All 3-step verifications completed' : '3-step verification is incomplete'}</div></div><div style="background:#0f172a;color:#fff;border-radius:12px;padding:14px;margin-bottom:16px;font-size:13px;"><div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span style="color:#94a3b8;">Invoice No:</span><strong>${escapeHtml(bill)}</strong></div><div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span style="color:#94a3b8;">Branch:</span><span>${escapeHtml(buyerName)}</span></div><div style="display:flex;justify-content:space-between;"><span style="color:#94a3b8;">Qty / Total:</span><strong>${escapeHtml(totalQty)} pcs • ₹${escapeHtml(Number(grandTotal).toLocaleString('en-IN'))}</strong></div></div><div style="font-size:12px;font-weight:700;color:#64748b;letter-spacing:.5px;margin-bottom:8px;">3-STEP VERIFICATION</div>${row('1. Accountant Verification', sup)}${row('2. Watcher Verification', wat)}${row('3. Manager Verification', mgr)}</div></body></html>`

    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
  } catch (err: any) {
    return new Response(`Error: ${escapeHtml(err?.message || 'Verification failed')}`, {
      status: 500,
    })
  }
}

export const getStockOrderInvoiceSummaryHandler: PayloadHandler = async (
  req,
): Promise<Response> => {
  if (!req.user) {
    return Response.json({ message: 'Unauthorized' }, { status: 401 })
  }
  if (!req.url) {
    return Response.json({ message: 'Invalid URL' }, { status: 400 })
  }

  const url = new URL(req.url)
  const startParam = url.searchParams.get('startDate')
  const endParam = url.searchParams.get('endDate')
  const start = startParam
    ? dayjs.tz(startParam, 'Asia/Kolkata').startOf('day')
    : dayjs().tz('Asia/Kolkata').startOf('day')
  const end = endParam
    ? dayjs.tz(endParam, 'Asia/Kolkata').endOf('day')
    : dayjs().tz('Asia/Kolkata').endOf('day')

  try {
    const ordersRes = await req.payload.find({
      collection: 'stock-orders',
      where: {
        deliveryDate: {
          greater_than_equal: start.toISOString(),
          less_than_equal: end.toISOString(),
        },
      },
      depth: 1,
      limit: 2000,
      pagination: false,
      sort: 'createdAt',
      overrideAccess: true,
    })

    const orders = ordersRes?.docs || []
    const orderIds = orders
      .map((o: any) => String(o?.id || o?._id || ''))
      .filter(Boolean)

    const invoicesRes =
      orderIds.length > 0
        ? await req.payload.find({
            collection: 'stock-order-invoices',
            where: { stockOrders: { in: orderIds } },
            depth: 1,
            limit: 500,
            sort: '-sequenceNumber',
            overrideAccess: true,
          })
        : { docs: [] as any[] }

    const lockedByOrderProduct = new Map<string, number>()
    const invoiceCountByBranch = new Map<string, number>()
    const generatedInvoices: any[] = []

    for (const invDoc of invoicesRes?.docs || []) {
      const bId =
        typeof invDoc.branch === 'object' && invDoc.branch !== null
          ? String(invDoc.branch.id || invDoc.branch._id || '')
          : String(invDoc.branch || '')
      const bName =
        typeof invDoc.branch === 'object' && invDoc.branch !== null
          ? String(invDoc.branch.name || invDoc.invoiceSnapshot?.buyer?.name || 'Branch')
          : String(invDoc.invoiceSnapshot?.buyer?.name || 'Branch')

      if (bId) {
        invoiceCountByBranch.set(bId, (invoiceCountByBranch.get(bId) ?? 0) + 1)
      }

      generatedInvoices.push({
        id: String(invDoc.id),
        invoiceNumber: String(invDoc.invoiceNumber || ''),
        branchId: bId,
        branchName: bName,
        totalQty: Number(invDoc.invoiceSnapshot?.totals?.totalQty ?? 0),
        grandTotal: Number(invDoc.invoiceSnapshot?.totals?.grandTotal ?? 0),
        generatedAt: String(invDoc.generatedAt || invDoc.createdAt || ''),
        generatedByName:
          typeof invDoc.generatedBy === 'object' && invDoc.generatedBy !== null
            ? String(invDoc.generatedBy.name || invDoc.generatedBy.email || '')
            : '',
        includedOrderNumbers: Array.isArray(invDoc.includedOrderNumbers)
          ? invDoc.includedOrderNumbers.map((n: unknown) => String(n))
          : [],
      })

      if (Array.isArray(invDoc.lockedItems)) {
        for (const li of invDoc.lockedItems) {
          const key = `${String(li.stockOrderId || '')}:${String(li.productId || '')}`
          lockedByOrderProduct.set(
            key,
            (lockedByOrderProduct.get(key) ?? 0) + Number(li.qty || 0),
          )
        }
      }
    }

    const branchMap = new Map<
      string,
      {
        branchId: string
        branchName: string
        orderCount: number
        preparedQty: number
        preparedAmount: number
        confirmedQty: number
        confirmedAmount: number
        lockedQty: number
        remainingToBillQty: number
        generatedInvoiceCount: number
      }
    >()

    for (const order of orders as any[]) {
      const bObj = order.branch
      const bId =
        typeof bObj === 'object' && bObj !== null
          ? String(bObj.id || bObj._id || '')
          : String(bObj || '')
      if (!bId) continue
      const bName =
        typeof bObj === 'object' && bObj !== null
          ? String(bObj.name || 'Branch')
          : 'Branch'
      const rawDiscount =
        typeof bObj === 'object' && bObj !== null
          ? Number(bObj.factoryDiscountPercentage || 0)
          : 0
      const discountPct = Number.isFinite(rawDiscount)
        ? Math.min(100, Math.max(0, rawDiscount))
        : 0
      const discountFactor = 1 - discountPct / 100

      const entry = branchMap.get(bId) || {
        branchId: bId,
        branchName: bName,
        discountPercentage: discountPct,
        orderCount: 0,
        preparedQty: 0,
        preparedAmount: 0,
        confirmedQty: 0,
        confirmedAmount: 0,
        lockedQty: 0,
        remainingToBillQty: 0,
        generatedInvoiceCount: invoiceCountByBranch.get(bId) ?? 0,
      }
      entry.orderCount += 1

      const orderIdStr = String(order.id || order._id || '')
      const items = Array.isArray(order.items) ? order.items : []
      for (const item of items) {
        const pid =
          typeof item.product === 'object' && item.product !== null
            ? String(item.product.id || item.product._id || '')
            : String(item.product || '')
        const sendingQty = Number(item.sendingQty || 0)
        const sendingAmt = Number((Number(item.sendingAmount || 0) * discountFactor).toFixed(2))
        const confirmedQty = Number(item.confirmedQty || 0)
        const confirmedAmt = Number((Number(item.confirmedAmount || 0) * discountFactor).toFixed(2))
        const lockedQty = pid ? (lockedByOrderProduct.get(`${orderIdStr}:${pid}`) ?? 0) : 0
        const remQty = Math.max(0, confirmedQty - lockedQty)

        entry.preparedQty += sendingQty
        entry.preparedAmount += sendingAmt
        entry.confirmedQty += confirmedQty
        entry.confirmedAmount += confirmedAmt
        entry.lockedQty += Math.min(confirmedQty, lockedQty)
        entry.remainingToBillQty += remQty
      }
      branchMap.set(bId, entry)
    }

    const branches = Array.from(branchMap.values()).sort((a, b) =>
      a.branchName.localeCompare(b.branchName),
    )

    return Response.json({
      branches,
      generatedInvoices,
    })
  } catch (err: any) {
    return Response.json(
      { message: err?.message || 'Failed to load invoice summary' },
      { status: 400 },
    )
  }
}

export const getStockOrderInvoiceReportHandler: PayloadHandler = async (
  req,
): Promise<Response> => {
  if (!req.user) {
    return Response.json({ message: 'Unauthorized' }, { status: 401 })
  }
  if (!req.url) {
    return Response.json({ message: 'Invalid URL' }, { status: 400 })
  }

  const url = new URL(req.url)
  const startParam = url.searchParams.get('startDate')
  const endParam = url.searchParams.get('endDate')
  const branchParam = (url.searchParams.get('branch') || '').trim()
  const statusParam = (url.searchParams.get('status') || '').trim()
  const searchParam = (url.searchParams.get('search') || '').trim().toLowerCase()

  const where: any = {}
  if (startParam || endParam) {
    const start = startParam
      ? dayjs.tz(startParam, 'Asia/Kolkata').startOf('day')
      : dayjs().tz('Asia/Kolkata').startOf('day')
    const end = endParam
      ? dayjs.tz(endParam, 'Asia/Kolkata').endOf('day')
      : dayjs().tz('Asia/Kolkata').endOf('day')
    where.generatedAt = {
      greater_than_equal: start.toISOString(),
      less_than_equal: end.toISOString(),
    }
  }
  if (branchParam && branchParam !== 'all') {
    where.branch = { equals: branchParam }
  }
  if (statusParam && statusParam !== 'all') {
    where['verification.overallStatus'] = { equals: statusParam }
  }

  try {
    const [branchesRes, invRes] = await Promise.all([
      req.payload.find({
        collection: 'branches',
        limit: 500,
        depth: 0,
        sort: 'name',
        overrideAccess: true,
      }),
      req.payload.find({
        collection: 'stock-order-invoices',
        where,
        sort: '-sequenceNumber',
        limit: 500,
        depth: 1,
        overrideAccess: true,
      }),
    ])

    const branches = (branchesRes?.docs || []).map((b: any) => ({
      id: String(b.id),
      name: String(b.name || 'Branch'),
    }))

    const rows = (invRes?.docs || [])
      .map((doc: any) => {
        const snap = doc.invoiceSnapshot || {}
        const bObj = doc.branch
        const branchId =
          typeof bObj === 'object' && bObj !== null
            ? String(bObj.id || bObj._id || '')
            : String(bObj || '')
        const branchName =
          typeof bObj === 'object' && bObj !== null
            ? String(bObj.name || snap?.buyer?.name || 'Branch')
            : String(snap?.buyer?.name || 'Branch')

        const sup = doc.verification?.supervisor || {}
        const wat = doc.verification?.watcher || {}
        const mgr = doc.verification?.manager || {}
        const overallStatus = String(doc.verification?.overallStatus || 'pending')

        const unitRateByProd = new Map<string, number>()
        const productNameByProd = new Map<string, string>()
        const snapItems = Array.isArray(snap?.items) ? snap.items : []
        for (const si of snapItems) {
          const pid = String(si?.productId || '').trim()
          if (!pid) continue
          const q = Number(si?.qty || 0)
          const lt = Number(si?.lineTotal || 0)
          const fallbackUnit = Number(si?.discountedUnitPrice || si?.mrpUnitPrice || 0)
          unitRateByProd.set(pid, q > 0 ? lt / q : fallbackUnit)
          if (si?.productName) {
            productNameByProd.set(pid, String(si.productName))
          }
        }

        let orderedQty = 0
        let orderedAmount = 0
        let pickedQty = 0
        let pickedAmount = 0
        let receivedQty = 0
        let receivedAmount = 0
        const orderBreakdowns: Array<{
          orderId: string
          orderNumber: string
          confirmedQty: number
          confirmedAmount: number
          pickedQty: number
          pickedAmount: number
          receivedQty: number
          receivedAmount: number
          items: Array<{
            productId: string
            productName: string
            confirmedQty: number
            pickedQty: number
            receivedQty: number
          }>
        }> = []
        const linkedOrders = Array.isArray(doc.stockOrders) ? doc.stockOrders : []
        for (const ord of linkedOrders) {
          if (!ord || typeof ord !== 'object') continue
          const ordItems = Array.isArray(ord.items) ? ord.items : []
          let ordConfQ = 0
          let ordConfAmt = 0
          let ordPickQ = 0
          let ordPickAmt = 0
          let ordRecQ = 0
          let ordRecAmt = 0
          const breakdownItems: Array<{
            productId: string
            productName: string
            confirmedQty: number
            pickedQty: number
            receivedQty: number
          }> = []
          for (const oi of ordItems) {
            const rawProd = oi?.product
            const pid =
              typeof rawProd === 'object' && rawProd !== null
                ? String(rawProd.id || rawProd._id || '')
                : String(rawProd || '')
            if (!pid || (unitRateByProd.size > 0 && !unitRateByProd.has(pid))) continue
            const pName =
              productNameByProd.get(pid) ||
              (typeof rawProd === 'object' && rawProd !== null ? String(rawProd.name || '') : '') ||
              String(oi?.name || pid)
            const rate = unitRateByProd.get(pid) ?? Number(oi?.unitPrice || 0)
            const reqQ = Number(oi?.requiredQty || 0)
            const cQ = Number(oi?.confirmedQty || 0)
            const pQ = Number(oi?.pickedQty || 0)
            const rQ = Number(oi?.receivedQty || 0)
            if (reqQ > 0) {
              orderedQty += reqQ
              orderedAmount += reqQ * rate
            }
            if (cQ > 0 || pQ > 0 || rQ > 0) {
              breakdownItems.push({
                productId: pid,
                productName: pName,
                confirmedQty: Math.round(cQ * 100) / 100,
                pickedQty: Math.round(pQ * 100) / 100,
                receivedQty: Math.round(rQ * 100) / 100,
              })
            }
            if (cQ > 0) {
              ordConfQ += cQ
              ordConfAmt += cQ * rate
            }
            if (pQ > 0) {
              pickedQty += pQ
              pickedAmount += pQ * rate
              ordPickQ += pQ
              ordPickAmt += pQ * rate
            }
            if (rQ > 0) {
              receivedQty += rQ
              receivedAmount += rQ * rate
              ordRecQ += rQ
              ordRecAmt += rQ * rate
            }
          }
          orderBreakdowns.push({
            orderId: String(ord.id || ord._id || ''),
            orderNumber: String(ord.invoiceNumber || ord.id || '-'),
            confirmedQty: Math.round(ordConfQ * 100) / 100,
            confirmedAmount: Math.round(ordConfAmt),
            pickedQty: Math.round(ordPickQ * 100) / 100,
            pickedAmount: Math.round(ordPickAmt),
            receivedQty: Math.round(ordRecQ * 100) / 100,
            receivedAmount: Math.round(ordRecAmt),
            items: breakdownItems,
          })
        }

        return {
          id: String(doc.id),
          invoiceNumber: String(doc.invoiceNumber || ''),
          branchId,
          branchName,
          includedOrderNumbers: Array.isArray(doc.includedOrderNumbers)
            ? doc.includedOrderNumbers.map((n: unknown) => String(n))
            : [],
          orderBreakdowns,
          qtyBasis: String(doc.qtyBasis || 'confirmed'),
          totalLines: Number(snap?.totals?.totalLines ?? 0),
          totalQty: Number(snap?.totals?.totalQty ?? 0),
          grandTotal: Number(snap?.totals?.grandTotal ?? 0),
          orderedQty: Math.round(orderedQty * 100) / 100,
          orderedAmount: Math.round(orderedAmount),
          pickedQty: Math.round(pickedQty * 100) / 100,
          pickedAmount: Math.round(pickedAmount),
          receivedQty: Math.round(receivedQty * 100) / 100,
          receivedAmount: Math.round(receivedAmount),
          generatedAt: String(doc.generatedAt || doc.createdAt || ''),
          generatedByName:
            typeof doc.generatedBy === 'object' && doc.generatedBy !== null
              ? String(doc.generatedBy.name || doc.generatedBy.email || '')
              : '',
          verificationUrl: `https://blackforest-api.vseyal.com/api/reports/stock-order/invoice/verify?bill=${encodeURIComponent(String(doc.invoiceNumber || ''))}`,
          verification: {
            overallStatus,
            supervisor: {
              status: String(sup.status || 'pending'),
              verifiedByName: String(sup.verifiedByName || ''),
              verifiedAt: String(sup.verifiedAt || ''),
              notes: String(sup.notes || ''),
            },
            watcher: {
              status: String(wat.status || 'pending'),
              verifiedByName: String(wat.verifiedByName || ''),
              verifiedAt: String(wat.verifiedAt || ''),
              notes: String(wat.notes || ''),
            },
            manager: {
              status: String(mgr.status || 'pending'),
              verifiedByName: String(mgr.verifiedByName || ''),
              verifiedAt: String(mgr.verifiedAt || ''),
              notes: String(mgr.notes || ''),
            },
          },
        }
      })
      .filter((r: any) => {
        if (!searchParam) return true
        return (
          r.invoiceNumber.toLowerCase().includes(searchParam) ||
          r.branchName.toLowerCase().includes(searchParam) ||
          r.includedOrderNumbers.some((o: string) => o.toLowerCase().includes(searchParam))
        )
      })

    return Response.json({
      branches,
      invoices: rows,
    })
  } catch (err: any) {
    return Response.json(
      { message: err?.message || 'Failed to load stock order invoice report' },
      { status: 400 },
    )
  }
}

export const verifyStockOrderInvoiceStepHandler: PayloadHandler = async (
  req,
): Promise<Response> => {
  if (!req.user) {
    return Response.json({ message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await (req as any).json?.()) || {}
    const invoiceId = String(body.invoiceId || '').trim()
    const rawStep = String(body.step || '').trim()
    const step = (rawStep === 'accountant' ? 'supervisor' : rawStep) as
      | 'supervisor'
      | 'watcher'
      | 'manager'
    const status = String(body.status || 'verified').trim() as 'verified' | 'rejected' | 'pending'
    const notes = typeof body.notes === 'string' ? body.notes.trim() : ''

    if (!invoiceId || !['supervisor', 'watcher', 'manager'].includes(step)) {
      return Response.json({ message: 'Invalid invoiceId or step' }, { status: 400 })
    }
    if (!['verified', 'rejected', 'pending'].includes(status)) {
      return Response.json({ message: 'Invalid verification status' }, { status: 400 })
    }

    const userRole = String((req.user as any)?.role || '').trim()
    const isAdmin = userRole === 'superadmin' || userRole === 'admin'
    if (!isAdmin) {
      if (step === 'supervisor' && userRole !== 'account') {
        return Response.json(
          { message: 'Only Accountant or Admin can verify Step 1' },
          { status: 403 },
        )
      }
      if (step === 'watcher' && userRole !== 'watcher') {
        return Response.json(
          { message: 'Only Watcher or Admin can verify Step 2' },
          { status: 403 },
        )
      }
      if (step === 'manager' && userRole !== 'manager') {
        return Response.json(
          { message: 'Only Manager or Admin can verify Step 3' },
          { status: 403 },
        )
      }
    }

    let updated: any = null
    let finalVerification: any = null

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const existing = (await req.payload.findByID({
          collection: 'stock-order-invoices',
          id: invoiceId,
          depth: 0,
          overrideAccess: true,
        })) as any

        if (!existing) {
          return Response.json({ message: 'Invoice not found' }, { status: 404 })
        }

        const prevVerification = existing.verification || {}
        const nextVerification: any = {
          ...prevVerification,
          [step]: {
            status,
            notes,
            verifiedBy: req.user.id,
            verifiedByName: String((req.user as any)?.name || (req.user as any)?.email || ''),
            verifiedAt: new Date().toISOString(),
          },
        }

        const s1 = nextVerification.supervisor?.status || 'pending'
        const s2 = nextVerification.watcher?.status || 'pending'
        const s3 = nextVerification.manager?.status || 'pending'
        if (s1 === 'rejected' || s2 === 'rejected' || s3 === 'rejected') {
          nextVerification.overallStatus = 'rejected'
        } else if (s1 === 'verified' && s2 === 'verified' && s3 === 'verified') {
          nextVerification.overallStatus = 'verified'
        } else {
          nextVerification.overallStatus = 'pending'
        }

        finalVerification = nextVerification
        const db = (req.payload as any)?.db
        const mongooseConn = db?.connection || db?.mongoose?.connection
        const rawCol = mongooseConn?.db?.collection('stock-order-invoices')
        if (rawCol) {
          const { ObjectId } = await import('mongodb')
          const filter = ObjectId.isValid(invoiceId)
            ? { _id: new ObjectId(invoiceId) }
            : { _id: invoiceId as any }
          await rawCol.updateOne(filter, {
            $set: {
              [`verification.${step}`]: nextVerification[step],
              'verification.overallStatus': nextVerification.overallStatus,
              updatedAt: new Date(),
            },
          })
          updated = { id: invoiceId, verification: nextVerification }
        } else {
          updated = (await (req.payload as any).update({
            collection: 'stock-order-invoices',
            id: invoiceId,
            data: {
              verification: nextVerification,
            },
            overrideAccess: true,
          })) as any
        }
        break
      } catch (retryErr: any) {
        const msg = String(retryErr?.message || '')
        const isConflict =
          retryErr?.code === 112 ||
          msg.includes('Write conflict') ||
          msg.includes('WriteConflict') ||
          msg.includes('TransientTransactionError')
        if (!isConflict || attempt === 4) {
          throw retryErr
        }
        await new Promise((r) => setTimeout(r, 80 * (attempt + 1)))
      }
    }

    return Response.json({
      id: String(updated?.id || invoiceId),
      verification: updated?.verification || finalVerification,
    })
  } catch (err: any) {
    return Response.json(
      { message: err?.message || 'Failed to update verification' },
      { status: 400 },
    )
  }
}
