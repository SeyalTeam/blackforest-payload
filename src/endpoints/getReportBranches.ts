import type { PayloadHandler, PayloadRequest, Where } from 'payload'
import { resolveReportBranchScope } from './reportScope'

export const getReportBranchesHandler: PayloadHandler = async (
  req: PayloadRequest,
): Promise<Response> => {
  const branchParam = typeof req.query.branch === 'string' ? req.query.branch : null
  const { branchIds, errorResponse } = await resolveReportBranchScope(req, branchParam)
  if (errorResponse) return errorResponse

  const where: Where = {
    status: {
      not_equals: 'inactive',
    },
  }
  if (branchIds) {
    where.id = {
      in: branchIds,
    }
  }

  const result = await req.payload.find({
    collection: 'branches',
    where,
    sort: 'name',
    depth: 1,
    limit: 1000,
    pagination: false,
  })

  return Response.json({
    docs: result.docs,
    totalDocs: result.docs.length,
  })
}
