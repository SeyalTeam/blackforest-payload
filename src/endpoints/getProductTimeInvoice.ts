import type { PayloadHandler } from 'payload'
import { getProductTimeInvoiceData } from '../services/reports/productTimeInvoice'
import { buildStockOrderInvoicePDF } from './getStockOrderInvoice'

export const getProductTimeInvoiceHandler: PayloadHandler = async (req): Promise<Response> => {
  if (!req.user) {
    return Response.json({ message: 'Unauthorized' }, { status: 401 })
  }

  if (!req.url) {
    return Response.json({ message: 'Invalid URL' }, { status: 400 })
  }

  const url = new URL(req.url)
  const format = url.searchParams.get('format') || 'json'

  try {
    const data = await getProductTimeInvoiceData(req, {
      branch: url.searchParams.get('branch'),
      startDate: url.searchParams.get('startDate'),
      endDate: url.searchParams.get('endDate'),
      kitchen: url.searchParams.get('kitchen'),
      department: url.searchParams.get('department'),
      category: url.searchParams.get('category'),
      product: url.searchParams.get('product'),
      chef: url.searchParams.get('chef'),
      gstMode: url.searchParams.get('gstMode'),
    })

    if (format === 'pdf') {
      const pdfBuffer = await buildStockOrderInvoicePDF(data)
      const safeFileName = data.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')
      return new Response(new Uint8Array(pdfBuffer), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${safeFileName}_kitchen_invoice.pdf"`,
        },
      })
    }

    return Response.json(data)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error generating product time invoice'
    req.payload.logger.error(error)
    return Response.json({ message }, { status: 400 })
  }
}
