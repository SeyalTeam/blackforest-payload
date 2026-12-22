import type { PayloadHandler } from 'payload'

type RoutePoint = {
  lat: number
  lng: number
  ts: string
  acc?: number
  spd?: number
}

const getTodayIstDateString = (): string => {
  const now = new Date()
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000)
  return ist.toISOString().slice(0, 10)
}

const toRadians = (deg: number) => (deg * Math.PI) / 180

const haversineMeters = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
  const R = 6371000
  const dLat = toRadians(lat2 - lat1)
  const dLng = toRadians(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const userHasDriverRole = (user: any): boolean => {
  const primary = String(user?.role ?? '')
    .trim()
    .toLowerCase()
  if (primary === 'driver') return true
  const extra = Array.isArray(user?.additionalRoles) ? user.additionalRoles : []
  return extra.some((r: unknown) => String(r ?? '').trim().toLowerCase() === 'driver')
}

export const pingDriverRouteHandler: PayloadHandler = async (req): Promise<Response> => {
  if (!req.user) {
    return Response.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  if (!userHasDriverRole(req.user)) {
    return Response.json(
      { success: false, message: 'Live route tracking is enabled only for Driver role.' },
      { status: 403 },
    )
  }

  try {
    let body: any = {}
    try {
      body = req.json ? await req.json() : {}
    } catch {
      body = {}
    }

    const userId = String((req.user as any).id)
    const todayStr = getTodayIstDateString()
    const nowIso = new Date().toISOString()

    const empRaw = (req.user as any).employee
    const employeeId =
      typeof empRaw === 'string'
        ? empRaw
        : empRaw && typeof empRaw === 'object'
        ? String(empRaw.id || empRaw._id || '')
        : ''

    const existingRes = await req.payload.find({
      collection: 'driver-routes' as any,
      where: {
        and: [{ user: { equals: userId } }, { dateString: { equals: todayStr } }],
      },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })

    const existingDoc: any = existingRes.docs?.[0] || null

    if (body?.stop === true) {
      if (existingDoc) {
        await req.payload.update({
          collection: 'driver-routes' as any,
          id: existingDoc.id,
          data: {
            isLive: false,
            lastUpdatedAt: nowIso,
          } as any,
          overrideAccess: true,
        })
      }
      return Response.json({ success: true, isLive: false, dateString: todayStr })
    }

    const lat = Number(body?.latitude)
    const lng = Number(body?.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      return Response.json({ success: false, message: 'Valid latitude and longitude required.' }, { status: 400 })
    }

    const accuracy = Number.isFinite(Number(body?.accuracy)) ? Number(body.accuracy) : undefined
    const speed = Number.isFinite(Number(body?.speed)) ? Number(body.speed) : undefined
    const heading = Number.isFinite(Number(body?.heading)) ? Number(body.heading) : undefined

    const rawPoints: RoutePoint[] = Array.isArray(existingDoc?.points)
      ? existingDoc.points.filter((p: any) => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)))
      : []

    const lastPt = rawPoints.length > 0 ? rawPoints[rawPoints.length - 1] : null
    let shouldAppendPoint = true
    if (lastPt) {
      const movedMeters = haversineMeters(Number(lastPt.lat), Number(lastPt.lng), lat, lng)
      const lastTsMs = Date.parse(lastPt.ts || '')
      const elapsedSecs = Number.isFinite(lastTsMs) ? (Date.now() - lastTsMs) / 1000 : 999
      if (movedMeters < 15 && elapsedSecs < 120) {
        shouldAppendPoint = false
      }
    }

    const nextPoints = shouldAppendPoint
      ? [
          ...rawPoints.slice(-1999),
          {
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            ts: nowIso,
            ...(accuracy !== undefined ? { acc: Math.round(accuracy) } : {}),
            ...(speed !== undefined && speed >= 0 ? { spd: Number(speed.toFixed(1)) } : {}),
          },
        ]
      : rawPoints

    const payloadData: Record<string, any> = {
      user: userId,
      ...(employeeId ? { employee: employeeId } : {}),
      dateString: todayStr,
      isLive: true,
      lastLatitude: Number(lat.toFixed(6)),
      lastLongitude: Number(lng.toFixed(6)),
      ...(accuracy !== undefined ? { lastAccuracy: Number(accuracy.toFixed(1)) } : {}),
      ...(speed !== undefined && speed >= 0 ? { lastSpeed: Number(speed.toFixed(2)) } : {}),
      ...(heading !== undefined && heading >= 0 ? { lastHeading: Math.round(heading) } : {}),
      lastUpdatedAt: nowIso,
      pointCount: nextPoints.length,
      points: nextPoints,
    }

    if (existingDoc) {
      await req.payload.update({
        collection: 'driver-routes' as any,
        id: existingDoc.id,
        data: payloadData,
        overrideAccess: true,
      })
      return Response.json({
        success: true,
        docId: existingDoc.id,
        pointCount: nextPoints.length,
        lastUpdatedAt: nowIso,
        appended: shouldAppendPoint,
      })
    } else {
      const created = await req.payload.create({
        collection: 'driver-routes' as any,
        data: payloadData,
        overrideAccess: true,
      })
      return Response.json({
        success: true,
        docId: created.id,
        pointCount: nextPoints.length,
        lastUpdatedAt: nowIso,
        appended: true,
      })
    }
  } catch (error: any) {
    req.payload.logger.error({ err: error, msg: 'Error in pingDriverRouteHandler' })
    return Response.json({ success: false, message: error?.message || 'Server error' }, { status: 500 })
  }
}
