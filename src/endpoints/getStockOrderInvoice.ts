import fs from 'fs'
import path from 'path'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'
import PDFDocument from 'pdfkit'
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

export const buildStockOrderInvoicePDF = (invoice: StockOrderInvoiceData): Promise<Buffer> => {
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

    // Seller & Invoice Meta 2-column block
    const leftColW = contentWidth * 0.54
    const rightColX = pageLeft + leftColW + 12
    const rightColW = contentWidth - leftColW - 12

    doc.font(fontBold).fontSize(8.5).fillColor('#475569').text('SUPPLIER (FACTORY)', pageLeft, y, {
      width: leftColW,
    })
    let leftY = doc.y + 2
    doc.font(fontBold).fontSize(12).fillColor('#0f172a').text(invoice.seller.name, pageLeft, leftY, {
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

    let afterSlabY = slabY
    const hasBankDetails = Boolean(
      invoice.seller.bankName ||
        invoice.seller.accountNumber ||
        invoice.seller.ifscCode ||
        invoice.seller.upiId,
    )
    if (hasBankDetails) {
      afterSlabY += 12
      doc.font(fontBold).fontSize(8).fillColor('#0f172a').text('FACTORY BANK DETAILS', pageLeft, afterSlabY)
      afterSlabY += 11
      doc.font(fontRegular).fontSize(7.8).fillColor('#334155')
      const bankLines = [
        [
          invoice.seller.bankName ? `Bank: ${invoice.seller.bankName}` : '',
          invoice.seller.ifscCode ? `IFSC: ${invoice.seller.ifscCode}` : '',
        ]
          .filter(Boolean)
          .join('  |  '),
        [
          invoice.seller.accountNumber ? `A/C: ${invoice.seller.accountNumber}` : '',
          invoice.seller.upiId ? `UPI: ${invoice.seller.upiId}` : '',
        ]
          .filter(Boolean)
          .join('  |  '),
      ].filter(Boolean)
      for (const line of bankLines) {
        doc.text(line, pageLeft, afterSlabY, { width: slabW })
        afterSlabY = doc.y + 2
      }
    }

    const sigY = Math.max(afterSlabY, totY) + 28
    const sigWidth = contentWidth / 3
    doc.font(fontRegular).fontSize(8).fillColor('#475569')
    doc.text('Prepared By (Factory / Chef)', pageLeft, sigY, { width: sigWidth, align: 'left' })
    doc.text('Checked By (Supervisor)', pageLeft + sigWidth, sigY, {
      width: sigWidth,
      align: 'center',
    })
    doc.text('Received By (Branch)', pageLeft + sigWidth * 2, sigY, {
      width: sigWidth,
      align: 'right',
    })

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

  try {
    const data = await getStockOrderInvoiceData(req, {
      invoice: url.searchParams.get('invoice'),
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
