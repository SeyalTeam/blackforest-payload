import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import configPromise from '@payload-config'
import {
  isPointInsideGeofence,
  getDistanceToGeofence,
  computeDispersedGeofencePositions,
  type GeofenceConfig,
} from '@/utilities/geo'

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config: configPromise })

    // 1. Fetch branches
    const branchesResult = await payload.find({
      collection: 'branches',
      limit: 100,
      depth: 1,
    })

    // 2. Fetch Branch Geo Settings
    let geoSettings: any = null
    try {
      geoSettings = await payload.findGlobal({
        slug: 'branch-geo-settings',
        depth: 1,
      })
    } catch (e) {
      console.warn('Could not fetch branch-geo-settings:', e)
    }

    const geoLocations = Array.isArray(geoSettings?.locations) ? geoSettings.locations : []

    // Map geo info by branch ID
    const branchGeoMap = new Map<
      string,
      GeofenceConfig & { ipAddress?: string; printerIp?: string }
    >()

    geoLocations.forEach((loc: any) => {
      const bId = typeof loc.branch === 'object' ? loc.branch?.id : loc.branch
      if (bId && typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
        branchGeoMap.set(String(bId), {
          latitude: Number(loc.latitude),
          longitude: Number(loc.longitude),
          shape: loc.shape || 'circle',
          buildingType: loc.buildingType || 'standalone',
          radius: typeof loc.radius === 'number' && loc.radius > 0 ? Number(loc.radius) : 100,
          squareSize:
            typeof loc.squareSize === 'number' && loc.squareSize > 0 ? Number(loc.squareSize) : 50,
          rectWidth:
            typeof loc.rectWidth === 'number' && loc.rectWidth > 0 ? Number(loc.rectWidth) : 40,
          rectLength:
            typeof loc.rectLength === 'number' && loc.rectLength > 0 ? Number(loc.rectLength) : 60,
          rotation: typeof loc.rotation === 'number' ? Number(loc.rotation) : 0,
          ipAddress: loc.ipAddress || '',
          printerIp: loc.printerIp || '',
        })
      }
    })

    // 3. Determine current IST date string (Asia/Kolkata) & optional requested ?date=YYYY-MM-DD
    const now = new Date()
    const istTime = new Date(now.getTime() + 5.5 * 60 * 60 * 1000)
    const todayStr = istTime.toISOString().slice(0, 10)
    const requestedDate = req.nextUrl.searchParams.get('date')?.trim() || ''
    const selectedDateStr = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : todayStr
    const isTodaySelected = selectedDateStr === todayStr

    // 4. Fetch Attendance records strictly for selected date
    let attendanceDocs: any[] = []
    try {
      const todayAttendance = await payload.find({
        collection: 'attendance',
        where: {
          dateString: { equals: selectedDateStr },
        },
        limit: 500,
        depth: 2,
      })
      attendanceDocs = todayAttendance.docs || []
    } catch (err) {
      console.error('Error fetching attendance in work-gps route:', err)
    }

    // 5. Fetch Users
    let userDocs: any[] = []
    try {
      const usersRes = await payload.find({
        collection: 'users',
        limit: 300,
        depth: 1,
      })
      userDocs = usersRes.docs || []
    } catch (err) {
      console.error('Error fetching users in work-gps route:', err)
    }

    // 6. Fetch Employees
    let employeeDocs: any[] = []
    try {
      const empRes = await payload.find({
        collection: 'employees',
        limit: 300,
        depth: 1,
      })
      employeeDocs = empRes.docs || []
    } catch (err) {
      console.error('Error fetching employees in work-gps route:', err)
    }

    // Map employees by ID
    const employeeMap = new Map<string, any>()
    employeeDocs.forEach((emp: any) => {
      employeeMap.set(String(emp.id), emp)
    })

    // Map users by ID
    const userMap = new Map<string, any>()
    userDocs.forEach((u: any) => {
      userMap.set(String(u.id), u)
    })

    // Process branch presence
    const branches = branchesResult.docs.map((branchDoc: any) => {
      const bId = String(branchDoc.id)
      const geo = branchGeoMap.get(bId)
      const hasGps = !!(geo && Number.isFinite(geo.latitude) && Number.isFinite(geo.longitude))

      const branchLat = geo?.latitude ?? 8.7642
      const branchLng = geo?.longitude ?? 78.1348
      const branchRadius = geo?.radius ?? 100

      // Find people who are currently live working (active punchin) at this branch today
      const persons: any[] = []
      const processedPersonIds = new Set<string>()

      // Check attendance records strictly for people currently live working (punched in today)
      for (const att of attendanceDocs) {
        const u = typeof att.user === 'object' ? att.user : userMap.get(String(att.user))
        const emp =
          typeof att.employee === 'object'
            ? att.employee
            : att.employee
            ? employeeMap.get(String(att.employee))
            : null
        const personKey = (u?.id || emp?.id || att.id).toString()
        if (processedPersonIds.has(personKey)) continue

        const activities = Array.isArray(att.activities) ? att.activities : []

        // Find current live active session (status: 'active' and NO punchOut)
        const liveSession = activities
          .slice()
          .reverse()
          .find((a: any) => (a.type === 'session' || !a.type) && a.status === 'active' && !a.punchOut)
        // If activities are recorded, strictly require an active open session. Otherwise check root status
        const isLiveActive =
          activities.length > 0 ? !!liveSession : att.status === 'active' && !att.punchOut

        // STRICT: Only show staff who are currently live working (punched in right now)
        if (!isLiveActive) {
          continue
        }

        // Determine user branch association
        const userBranchId = typeof u?.branch === 'object' ? u?.branch?.id : u?.branch
        const userLastBranchId =
          typeof u?.lastLoginBranch === 'object' ? u?.lastLoginBranch?.id : u?.lastLoginBranch
        const userKitchenBranches = Array.isArray(u?.kitchenBranches)
          ? u.kitchenBranches.map((kb: any) => String(typeof kb === 'object' ? kb.id : kb))
          : []
        const isAssignedToThisBranch =
          String(userBranchId) === bId ||
          String(userLastBranchId) === bId ||
          userKitchenBranches.includes(bId)

        const personLat =
          typeof liveSession?.latitude === 'number'
            ? liveSession.latitude
            : typeof att.location?.latitude === 'number'
            ? att.location.latitude
            : null

        const personLng =
          typeof liveSession?.longitude === 'number'
            ? liveSession.longitude
            : typeof att.location?.longitude === 'number'
            ? att.location.longitude
            : null

        const hasPersonCoords = personLat !== null && personLng !== null
        let distanceMeters: number | null = null
        let isPhysicallyInside = false

        if (hasGps && hasPersonCoords && geo) {
          isPhysicallyInside = isPointInsideGeofence(personLat, personLng, geo)
          distanceMeters = getDistanceToGeofence(personLat, personLng, geo)
        }

        // STRICT: Person belongs to this branch's GPS geofence if:
        // 1. Both branch and person have GPS coords -> MUST be physically inside the geofence!
        // 2. If person has no GPS coords (e.g. desktop/POS punchin) -> MUST be assigned to this branch
        const isBelongingToThisBranch =
          hasGps && hasPersonCoords ? isPhysicallyInside : isAssignedToThisBranch

        if (!isBelongingToThisBranch) {
          continue
        }

        processedPersonIds.add(personKey)

        const photoUrl =
          typeof liveSession?.capturedImage === 'object' && liveSession.capturedImage?.url
            ? liveSession.capturedImage.url
            : typeof emp?.photo === 'object'
            ? emp.photo?.url
            : typeof u?.photo === 'object'
            ? u.photo?.url
            : null

        persons.push({
          id: personKey,
          userId: u?.id || null,
          employeeId: emp?.employeeId || null,
          name: emp?.name || u?.name || 'Staff Member',
          role: emp?.team || u?.role || 'Staff',
          phoneNumber: emp?.phoneNumber || u?.phoneNumber || '',
          email: emp?.email || u?.email || '',
          photoUrl: photoUrl || null,
          status: 'active',
          isInside: hasGps && hasPersonCoords ? isPhysicallyInside : true,
          punchIn: liveSession?.punchIn || att.firstPunchIn || att.createdAt,
          punchOut: null,
          latitude: personLat,
          longitude: personLng,
          distanceMeters:
            distanceMeters !== null
              ? Math.round(distanceMeters)
              : Math.round(branchRadius * 0.3),
          ipAddress: liveSession?.ipAddress || att.ipAddress || '',
          device: liveSession?.device || att.device || 'Android Device',
        })
      }

      // Assign visual coordinates within geofence footprint for rendering markers on the map
      const dispersedCoords = geo
        ? computeDispersedGeofencePositions(geo, persons.length)
        : [[branchLat, branchLng]]

      const mappedPersons = persons.map((p, idx) => {
        if (p.latitude && p.longitude) {
          return p
        }
        const coords = dispersedCoords[idx] || [branchLat, branchLng]
        return {
          ...p,
          latitude: coords[0],
          longitude: coords[1],
        }
      })

      return {
        id: bId,
        name: branchDoc.name,
        address: branchDoc.address || '',
        phone: branchDoc.phone || '',
        email: branchDoc.email || '',
        branchPin: branchDoc.branchPin || '',
        hasGps,
        latitude: branchLat,
        longitude: branchLng,
        shape: geo?.shape || 'circle',
        buildingType: geo?.buildingType || 'standalone',
        radius: branchRadius,
        squareSize: geo?.squareSize ?? 50,
        rectWidth: geo?.rectWidth ?? 40,
        rectLength: geo?.rectLength ?? 60,
        rotation: geo?.rotation ?? 0,
        ipAddress: geo?.ipAddress || branchDoc.ipAddress || '',
        printerIp: geo?.printerIp || branchDoc.printerIp || '',
        personsInsideCount: mappedPersons.filter((p) => p.isInside).length,
        persons: mappedPersons,
      }
    })

    // 6.5 Fetch Driver Routes for selected date
    let driverRouteDocs: any[] = []
    try {
      const routesRes = await payload.find({
        collection: 'driver-routes' as any,
        where: {
          dateString: { equals: selectedDateStr },
        },
        limit: 100,
        depth: 1,
        overrideAccess: true,
      })
      driverRouteDocs = routesRes.docs || []
    } catch (err) {
      console.error('Error fetching driver-routes in work-gps route:', err)
    }

    // Build map of active punched-in attendance docs by userId today
    const activeUserIds = new Set<string>()
    const activeAttendanceByUser = new Map<string, { att: any; liveSess: any }>()
    for (const att of attendanceDocs) {
      const attUserId = String(typeof att.user === 'object' ? att.user?.id : att.user || '')
      if (!attUserId) continue
      const acts = Array.isArray(att.activities) ? att.activities : []
      const liveSess = acts
        .slice()
        .reverse()
        .find((a: any) => (a.type === 'session' || !a.type) && a.status === 'active' && !a.punchOut)
      const isLiveActive = acts.length > 0 ? !!liveSess : att.status === 'active' && !att.punchOut
      if (isLiveActive) {
        activeUserIds.add(attUserId)
        activeAttendanceByUser.set(attUserId, { att, liveSess })
      }
    }

    const userHasDriverRole = (u: any, emp: any): boolean => {
      const primary = String(u?.role || emp?.team || '').trim().toLowerCase()
      if (primary === 'driver') return true
      const extra = Array.isArray(u?.additionalRoles) ? u.additionalRoles : []
      return extra.some((r: unknown) => String(r || '').trim().toLowerCase() === 'driver')
    }

    const seenDriverUserIds = new Set<string>()

    const driversFromRoutes = driverRouteDocs
      .map((routeDoc: any) => {
        const u =
          typeof routeDoc.user === 'object' ? routeDoc.user : userMap.get(String(routeDoc.user || ''))
        const emp =
          typeof routeDoc.employee === 'object'
            ? routeDoc.employee
            : routeDoc.employee
            ? employeeMap.get(String(routeDoc.employee))
            : null
        const userId = String(u?.id || routeDoc.user || '')
        if (userId) seenDriverUserIds.add(userId)

        const photoUrl =
          typeof emp?.photo === 'object' && emp.photo?.url
            ? emp.photo.url
            : typeof u?.photo === 'object' && u.photo?.url
            ? u.photo.url
            : null
        const rawPoints = Array.isArray(routeDoc.points) ? routeDoc.points : []
        const cleanPoints = rawPoints
          .filter((p: any) => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)))
          .map((p: any) => ({
            lat: Number(p.lat),
            lng: Number(p.lng),
            ts: p.ts || routeDoc.lastUpdatedAt || '',
            acc: typeof p.acc === 'number' ? p.acc : undefined,
            spd: typeof p.spd === 'number' ? p.spd : undefined,
          }))

        const lat = Number.isFinite(Number(routeDoc.lastLatitude))
          ? Number(routeDoc.lastLatitude)
          : cleanPoints.length > 0
          ? cleanPoints[cleanPoints.length - 1].lat
          : null
        const lng = Number.isFinite(Number(routeDoc.lastLongitude))
          ? Number(routeDoc.lastLongitude)
          : cleanPoints.length > 0
          ? cleanPoints[cleanPoints.length - 1].lng
          : null

        return {
          id: String(routeDoc.id),
          userId,
          employeeId: emp?.employeeId || null,
          name: emp?.name || u?.name || 'Driver',
          phoneNumber: emp?.phoneNumber || u?.phoneNumber || '',
          photoUrl,
          isLive: isTodaySelected && Boolean(routeDoc.isLive) && activeUserIds.has(userId),
          isPunchedIn: isTodaySelected && activeUserIds.has(userId),
          latitude: lat,
          longitude: lng,
          speed: typeof routeDoc.lastSpeed === 'number' ? routeDoc.lastSpeed : null,
          lastUpdatedAt: routeDoc.lastUpdatedAt || null,
          pointCount: cleanPoints.length,
          points: cleanPoints,
        }
      })
      .filter((d: any) => d.latitude !== null && d.longitude !== null)

    // Fallback: include active clocked-in drivers who don't have a driver-routes doc yet (today only)
    const driversFromActiveAttendance: any[] = []
    if (isTodaySelected) {
      for (const [attUserId, { att, liveSess }] of activeAttendanceByUser.entries()) {
        if (seenDriverUserIds.has(attUserId)) continue
        const u = typeof att.user === 'object' ? att.user : userMap.get(attUserId)
        const emp =
          typeof att.employee === 'object'
            ? att.employee
            : att.employee
            ? employeeMap.get(String(att.employee))
            : null
        if (!userHasDriverRole(u, emp)) continue

        const sessionLat =
          typeof liveSess?.latitude === 'number'
            ? liveSess.latitude
            : typeof att.location?.latitude === 'number'
            ? att.location.latitude
            : null
        const sessionLng =
          typeof liveSess?.longitude === 'number'
            ? liveSess.longitude
            : typeof att.location?.longitude === 'number'
            ? att.location.longitude
            : null

        const loginBranchId = String(
          (typeof att.loginBranch === 'object' ? att.loginBranch?.id : att.loginBranch) ||
            (typeof u?.lastLoginBranch === 'object' ? u.lastLoginBranch?.id : u?.lastLoginBranch) ||
            (typeof u?.branch === 'object' ? u.branch?.id : u?.branch) ||
            '',
        )
        const branchGeo = loginBranchId ? branchGeoMap.get(loginBranchId) : undefined

        const lat = sessionLat ?? branchGeo?.latitude ?? null
        const lng = sessionLng ?? branchGeo?.longitude ?? null
        if (lat === null || lng === null) continue

        const punchInTs = liveSess?.punchIn || att.firstPunchIn || att.createdAt || null
        const photoUrl =
          typeof liveSess?.capturedImage === 'object' && liveSess.capturedImage?.url
            ? liveSess.capturedImage.url
            : typeof emp?.photo === 'object' && emp.photo?.url
            ? emp.photo.url
            : typeof u?.photo === 'object' && u.photo?.url
            ? u.photo.url
            : null

        driversFromActiveAttendance.push({
          id: `att-${attUserId}`,
          userId: attUserId,
          employeeId: emp?.employeeId || null,
          name: emp?.name || u?.name || 'Driver',
          phoneNumber: emp?.phoneNumber || u?.phoneNumber || '',
          photoUrl,
          isLive: true,
          isPunchedIn: true,
          latitude: lat,
          longitude: lng,
          speed: null,
          lastUpdatedAt: punchInTs,
          pointCount: 1,
          points: [{ lat, lng, ts: punchInTs || '' }],
        })
      }
    }

    const drivers = [...driversFromRoutes, ...driversFromActiveAttendance]

    // Calculate aggregate summary
    const totalBranches = branches.length
    const branchesWithGps = branches.filter((b) => b.hasGps).length
    const totalPersonsInside = branches.reduce((acc, b) => acc + b.personsInsideCount, 0)
    const totalActiveClockedIn = branches.reduce(
      (acc, b) => acc + b.persons.filter((p: any) => p.status === 'active').length,
      0,
    )
    const totalDriversTracking = drivers.filter((d: any) => d.isLive).length

    return NextResponse.json({
      branches,
      drivers,
      stats: {
        totalBranches,
        branchesWithGps,
        totalPersonsInside,
        totalActiveClockedIn,
        totalDriversTracking,
        today: todayStr,
        selectedDate: selectedDateStr,
      },
    })
  } catch (error: any) {
    console.error('Error in /api/work-gps:', error)
    return NextResponse.json({ error: error?.message || 'Server error' }, { status: 500 })
  }
}
