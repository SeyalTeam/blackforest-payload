'use client'

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import {
  MapPin,
  Users,
  Navigation,
  RefreshCw,
  Search,
  Phone,
  Mail,
  Clock,
  Radio,
  ChevronRight,
  ShieldCheck,
  Smartphone,
  Eye,
  Crosshair,
  Building2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Square,
  RectangleHorizontal,
  Circle,
  Truck,
} from 'lucide-react'
import {
  getGeofencePolygonCorners,
  getGeofenceFrontEdgeCenter,
  computeDispersedGeofencePositions,
  type GeofenceConfig,
} from '../../utilities/geo'
import './index.scss'

export type PersonPresence = {
  id: string
  userId?: string | null
  employeeId?: string | null
  name: string
  role: string
  phoneNumber?: string
  email?: string
  photoUrl?: string | null
  status: 'active' | 'on_break' | 'closed' | 'assigned'
  isInside: boolean
  punchIn?: string | null
  punchOut?: string | null
  latitude?: number | null
  longitude?: number | null
  distanceMeters: number
  ipAddress?: string
  device?: string
}

export type BranchGPSData = {
  id: string
  name: string
  address?: string
  phone?: string
  email?: string
  branchPin?: string
  hasGps: boolean
  latitude: number
  longitude: number
  shape?: 'circle' | 'square' | 'rectangle' | string
  buildingType?: string
  radius: number
  squareSize?: number
  rectWidth?: number
  rectLength?: number
  rotation?: number
  ipAddress?: string
  printerIp?: string
  personsInsideCount: number
  persons: PersonPresence[]
}

export type DriverRoutePoint = {
  lat: number
  lng: number
  ts: string
  acc?: number
  spd?: number
}

export type DriverLiveRoute = {
  id: string
  userId: string
  employeeId?: string | null
  name: string
  phoneNumber?: string
  photoUrl?: string | null
  isLive: boolean
  isPunchedIn: boolean
  latitude: number
  longitude: number
  speed?: number | null
  lastUpdatedAt?: string | null
  pointCount: number
  points: DriverRoutePoint[]
}

export type GPSResponse = {
  branches: BranchGPSData[]
  drivers?: DriverLiveRoute[]
  stats: {
    totalBranches: number
    branchesWithGps: number
    totalPersonsInside: number
    totalActiveClockedIn: number
    totalDriversTracking?: number
    today: string
  }
}

const ROLE_EMOJIS: Record<string, string> = {
  chef: '👨‍🍳',
  waiter: '🛎️',
  manager: '👔',
  cashier: '💰',
  supervisor: '📋',
  delivery: '🛵',
  driver: '🚚',
  kitchen: '🍳',
  store_keeper: '📦',
  account: '📊',
  watcher: '👁️',
  admin: '🛡️',
}

// Computes non-overlapping radial dispersion positions around a building center
function computeDispersedPositions(
  center: [number, number],
  count: number,
  maxRadiusMeters: number = 45,
): [number, number][] {
  if (count <= 1) {
    return [center]
  }

  const positions: [number, number][] = []
  const [baseLat, baseLng] = center
  const latToMeters = 111320
  const lngToMeters = 111320 * Math.cos((baseLat * Math.PI) / 180)

  if (count <= 6) {
    // Single ring around the center
    const r = Math.max(16, Math.min(maxRadiusMeters * 0.45, 15 + count * 2.5))
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (i / count) * 2 * Math.PI
      const dLat = (r * Math.sin(angle)) / latToMeters
      const dLng = (r * Math.cos(angle)) / lngToMeters
      positions.push([baseLat + dLat, baseLng + dLng])
    }
  } else {
    // Concentric rings (inner & outer) for large teams in one building
    const innerCount = Math.floor(count * 0.38)
    const outerCount = count - innerCount
    const rInner = Math.max(15, maxRadiusMeters * 0.3)
    const rOuter = Math.max(28, maxRadiusMeters * 0.6)

    for (let i = 0; i < innerCount; i++) {
      const angle = -Math.PI / 2 + (i / innerCount) * 2 * Math.PI
      const dLat = (rInner * Math.sin(angle)) / latToMeters
      const dLng = (rInner * Math.cos(angle)) / lngToMeters
      positions.push([baseLat + dLat, baseLng + dLng])
    }
    for (let i = 0; i < outerCount; i++) {
      const angle = -Math.PI / 2 + ((i + 0.5) / outerCount) * 2 * Math.PI
      const dLat = (rOuter * Math.sin(angle)) / latToMeters
      const dLng = (rOuter * Math.cos(angle)) / lngToMeters
      positions.push([baseLat + dLat, baseLng + dLng])
    }
  }

  return positions
}

const getTodayIstDate = (): string => {
  const now = new Date()
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000)
  return ist.toISOString().slice(0, 10)
}

export default function BranchGPSView({
  initialTab = 'branches',
}: {
  initialTab?: 'branches' | 'drivers'
} = {}) {
  const todayIst = getTodayIstDate()
  const [data, setData] = useState<GPSResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all')
  const [sideTab, setSideTab] = useState<'branches' | 'drivers'>(initialTab)
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null)
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIstDate())
  const [searchQuery, setSearchQuery] = useState('')
  const [isPanelOpen, setIsPanelOpen] = useState(true)

  // Floating hover details card state
  const [hoveredPerson, setHoveredPerson] = useState<{
    person: PersonPresence
    branchName: string
    radius: number
    shape?: string
    buildingType?: string
    squareSize?: number
    rectWidth?: number
    rectLength?: number
    rotation?: number
  } | null>(null)
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null)

  // Leaflet map refs
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<any>(null)
  const layerGroupRef = useRef<any>(null)
  const [leafletLib, setLeafletLib] = useState<any>(null)

  // 1. Fetch GPS presence data (supports date-wise driver route history)
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      const queryDate = sideTab === 'drivers' ? selectedDate : getTodayIstDate()
      const res = await fetch(`/api/work-gps?date=${encodeURIComponent(queryDate)}`)
      if (res.ok) {
        const json: GPSResponse = await res.json()
        setData(json)
      }
    } catch (err) {
      console.error('Failed to load GPS branch presence:', err)
    } finally {
      setLoading(false)
    }
  }, [sideTab, selectedDate])

  useEffect(() => {
    fetchData()
    const timer = setInterval(() => {
      fetchData()
    }, 20000)
    return () => clearInterval(timer)
  }, [fetchData])

  // 2. Dynamically import Leaflet on client side
  useEffect(() => {
    let mounted = true
    Promise.all([
      import('leaflet'),
      // @ts-expect-error leaflet css import
      import('leaflet/dist/leaflet.css').catch(() => null),
    ]).then(([L]) => {
      if (mounted) {
        setLeafletLib(L.default || L)
      }
    })

    return () => {
      mounted = false
    }
  }, [])

  // 3. Initialize Leaflet map
  useEffect(() => {
    if (!leafletLib || !mapContainerRef.current || mapInstanceRef.current) return

    const L = leafletLib
    // Initialize map centered around standard coordinates (Tamil Nadu / Tuticorin default)
    const map = L.map(mapContainerRef.current, {
      center: [8.7642, 78.1348],
      zoom: 16,
      zoomControl: false,
    })

    L.control.zoom({ position: 'bottomright' }).addTo(map)

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 21,
      maxNativeZoom: 19,
      attribution: '© OpenStreetMap contributors',
    }).addTo(map)

    const layerGroup = L.layerGroup().addTo(map)
    layerGroupRef.current = layerGroup
    mapInstanceRef.current = map

    return () => {
      map.remove()
      mapInstanceRef.current = null
      layerGroupRef.current = null
    }
  }, [leafletLib])

  // Filtered branches
  const filteredBranches = useMemo(() => {
    if (!data?.branches) return []
    return data.branches.filter((b) => {
      if (selectedBranchId !== 'all' && b.id !== selectedBranchId) {
        return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchesBranch = b.name.toLowerCase().includes(q)
        const matchesStaff = b.persons.some(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.role.toLowerCase().includes(q) ||
            (p.employeeId && p.employeeId.toLowerCase().includes(q)),
        )
        if (!matchesBranch && !matchesStaff) return false
      }
      return true
    })
  }, [data, selectedBranchId, searchQuery])

  const filteredDrivers = useMemo(() => {
    const drivers = data?.drivers || []
    if (!searchQuery.trim()) return drivers
    const q = searchQuery.toLowerCase()
    return drivers.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.employeeId && d.employeeId.toLowerCase().includes(q)) ||
        (d.phoneNumber && d.phoneNumber.toLowerCase().includes(q)),
    )
  }, [data, searchQuery])

  // 4. Update Map Circles, Staff & Driver Route Polylines when data or filters change
  useEffect(() => {
    if (!leafletLib || !mapInstanceRef.current || !layerGroupRef.current || !data) return

    const L = leafletLib
    const map = mapInstanceRef.current
    const layerGroup = layerGroupRef.current
    layerGroup.clearLayers()

    const bounds: [number, number][] = []

    // 4A-4C. Branch Geofences & Staff Presence Markers (Branches tab only)
    if (sideTab === 'branches') {
      filteredBranches.forEach((branch) => {
        if (!branch.hasGps && !branch.latitude) return

        const branchPos: [number, number] = [branch.latitude, branch.longitude]
        bounds.push(branchPos)

        // 4A. Draw Branch GPS Geofence (Circle, Square, or Rectangle)
        const currentShape = (branch.shape || 'circle').toLowerCase()
        const geofenceConfig: GeofenceConfig = {
          latitude: branch.latitude,
          longitude: branch.longitude,
          shape: currentShape,
          radius: branch.radius || 100,
          squareSize: branch.squareSize,
          rectWidth: branch.rectWidth,
          rectLength: branch.rectLength,
          rotation: branch.rotation,
        }

        if (currentShape === 'circle') {
          const circle = L.circle(branchPos, {
            radius: branch.radius || 100,
            color: branch.personsInsideCount > 0 ? '#10b981' : '#3b82f6',
            fillColor: branch.personsInsideCount > 0 ? '#10b981' : '#3b82f6',
            fillOpacity: 0.18,
            weight: 2,
            dashArray: '5, 5',
          })
          circle.addTo(layerGroup)
        } else {
          const corners = getGeofencePolygonCorners(geofenceConfig)
          const polygon = L.polygon(corners, {
            color: branch.personsInsideCount > 0 ? '#10b981' : '#3b82f6',
            fillColor: branch.personsInsideCount > 0 ? '#10b981' : '#3b82f6',
            fillOpacity: 0.22,
            weight: 2.5,
            dashArray: '5, 5',
          })
          polygon.addTo(layerGroup)

          const frontCenter = getGeofenceFrontEdgeCenter(geofenceConfig)
          L.polyline([branchPos, frontCenter], {
            color: '#ef4444',
            weight: 2,
            opacity: 0.75,
            dashArray: '2, 3',
          }).addTo(layerGroup)
        }

        // 4B. Branch Center Marker
        const branchHtml = `
          <div class="branch-pin-bubble">
            <div class="branch-badge">
              <span class="branch-name-label">${branch.name}</span>
              <span class="staff-count-tag ${branch.personsInsideCount === 0 ? 'zero' : ''}">
                ${branch.personsInsideCount} Inside
              </span>
            </div>
            <div class="branch-pin-head">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                <polyline points="9 22 9 12 15 12 15 22"></polyline>
              </svg>
            </div>
          </div>
        `

        const branchIcon = L.divIcon({
          className: 'branch-marker-icon',
          html: branchHtml,
          iconSize: [120, 50],
          iconAnchor: [60, 50],
        })

        const branchMarker = L.marker(branchPos, { icon: branchIcon }).addTo(layerGroup)
        branchMarker.on('click', () => {
          map.flyTo(branchPos, 20, { duration: 1.2 })
        })

        // 4C. Disperse Person Markers within geofence footprint
        const dispersedCoords = computeDispersedGeofencePositions(
          geofenceConfig,
          branch.persons.length,
        )

        // Draw subtle dashed spider lines connecting building center to each dispersed staff marker
        if (branch.persons.length > 1) {
          dispersedCoords.forEach((pPos) => {
            L.polyline([branchPos, pPos], {
              color: '#38bdf8',
              weight: 1.5,
              opacity: 0.45,
              dashArray: '3, 4',
            }).addTo(layerGroup)
          })
        }

        branch.persons.forEach((person, idx) => {
          const personPos = dispersedCoords[idx] || branchPos
          bounds.push(personPos)

          const initials = person.name
            .split(' ')
            .map((n) => n[0])
            .slice(0, 2)
            .join('')
            .toUpperCase()

          const statusClass =
            person.status === 'on_break'
              ? 'break'
              : person.status === 'assigned'
              ? 'assigned'
              : person.status === 'active'
              ? 'active'
              : 'closed'

          const avatarInner = person.photoUrl
            ? `<img src="${person.photoUrl}" alt="${person.name}" />`
            : `<span class="initials">${initials || 'ST'}</span>`

          const firstName = person.name.split(' ')[0]

          const personHtml = `
            <div class="person-avatar-pin" data-person-id="${person.id}">
              ${avatarInner}
              <span class="status-indicator ${statusClass}"></span>
              ${person.status === 'active' ? '<div class="radar-ring"></div>' : ''}
              <span class="person-pin-nametag">${firstName}</span>
            </div>
          `

          const personIcon = L.divIcon({
            className: 'person-marker-icon',
            html: personHtml,
            iconSize: [36, 36],
            iconAnchor: [18, 18],
          })

          const personMarker = L.marker(personPos, { icon: personIcon }).addTo(layerGroup)

          personMarker.on('click', () => {
            map.flyTo(personPos, 20.5, { duration: 0.8 })
          })

          // Mouse hover on map marker -> display rich person detail card
          personMarker.on('mouseover', (e: any) => {
            const domEvent = e.originalEvent
            setHoveredPerson({
              person,
              branchName: branch.name,
              radius: branch.radius,
              shape: branch.shape,
              buildingType: branch.buildingType,
              squareSize: branch.squareSize,
              rectWidth: branch.rectWidth,
              rectLength: branch.rectLength,
              rotation: branch.rotation,
            })
            setHoverPos({
              x: domEvent.clientX + 16,
              y: domEvent.clientY - 40,
            })
          })

          personMarker.on('mousemove', (e: any) => {
            const domEvent = e.originalEvent
            setHoverPos({
              x: domEvent.clientX + 16,
              y: domEvent.clientY - 40,
            })
          })

          personMarker.on('mouseout', () => {
            setHoveredPerson(null)
            setHoverPos(null)
          })
        })
      })
    }

    // 4D. Draw Driver Live Locations & Blue Route Path (Drivers tab only)
    if (sideTab === 'drivers') {
      const visibleDrivers = selectedDriverId
        ? filteredDrivers.filter((d) => d.id === selectedDriverId)
        : filteredDrivers

      visibleDrivers.forEach((driver) => {
        const routeLatLngs: [number, number][] = (driver.points || []).map((pt) => [pt.lat, pt.lng])
        if (routeLatLngs.length === 0) {
          routeLatLngs.push([driver.latitude, driver.longitude])
        }

        // Only draw the route path when a specific driver is selected
        if (selectedDriverId === driver.id) {
          routeLatLngs.forEach((pt) => bounds.push(pt))
          if (routeLatLngs.length > 1) {
            L.polyline(routeLatLngs, {
              color: driver.isLive ? '#2563eb' : '#3b82f6',
              weight: 5,
              opacity: driver.isLive ? 0.92 : 0.78,
              dashArray: driver.isLive ? undefined : '6, 6',
            }).addTo(layerGroup)

            L.circleMarker(routeLatLngs[0], {
              radius: 5,
              color: '#ffffff',
              weight: 2,
              fillColor: '#2563eb',
              fillOpacity: 1,
            })
              .bindTooltip(`${driver.name} — Route Start`)
              .addTo(layerGroup)
          }
        }

        const livePos: [number, number] = [driver.latitude, driver.longitude]
        bounds.push(livePos)

        const firstName = driver.name.split(' ')[0]
        const speedKmh =
          typeof driver.speed === 'number' && driver.speed > 0
            ? `${Math.round(driver.speed * 3.6)} km/h`
            : 'Stationary'
        const updatedLabel = driver.lastUpdatedAt
          ? new Date(driver.lastUpdatedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            })
          : ''

        const driverHtml = `
          <div class="driver-pin-wrap ${driver.isLive ? 'live' : 'idle'}">
            ${driver.isLive ? '<div class="driver-radar-ring"></div>' : ''}
            <div class="driver-pin-circle">🚚</div>
            <span class="driver-pin-label">${firstName}</span>
          </div>
        `

        const driverIcon = L.divIcon({
          className: 'driver-marker-icon',
          html: driverHtml,
          iconSize: [40, 40],
          iconAnchor: [20, 20],
        })

        const driverMarker = L.marker(livePos, { icon: driverIcon }).addTo(layerGroup)
        driverMarker.bindPopup(
          `<div style="font-family:sans-serif;min-width:170px">
            <strong>🚚 ${driver.name}</strong>${driver.employeeId ? ` <span style="opacity:.7">#${driver.employeeId}</span>` : ''}<br/>
            <span style="color:${driver.isLive ? '#2563eb' : '#64748b'};font-weight:600">
              ${driver.isLive ? '● Live Route Active' : '○ Shift Ended / Idle'}
            </span><br/>
            <small>Speed: ${speedKmh} · ${driver.pointCount} pts${updatedLabel ? ` · ${updatedLabel}` : ''}</small>
          </div>`,
        )
        driverMarker.on('click', () => {
          handleZoomToDriver(driver)
        })
      })
    }

    // Fit map bounds if markers exist
    if (bounds.length > 0 && !selectedDriverId) {
      if (bounds.length === 1) {
        map.setView(bounds[0], 19)
      } else {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 18.5 })
      }
    }
  }, [leafletLib, filteredBranches, filteredDrivers, data, sideTab, selectedDriverId])

  const handleZoomToDriver = (driver: DriverLiveRoute) => {
    setSelectedDriverId(driver.id)
    if (!mapInstanceRef.current) return
    const pts: [number, number][] = (driver.points || []).map((pt) => [pt.lat, pt.lng])
    if (pts.length > 1 && leafletLib) {
      mapInstanceRef.current.fitBounds(pts, { padding: [60, 60], maxZoom: 17 })
    } else {
      mapInstanceRef.current.flyTo([driver.latitude, driver.longitude], 17, { duration: 1.0 })
    }
  }

  // Center map onto a specific branch (Building Close-Up)
  const handleZoomToBranch = (branch: BranchGPSData) => {
    if (!mapInstanceRef.current || !branch.latitude || !branch.longitude) return
    mapInstanceRef.current.flyTo([branch.latitude, branch.longitude], 20.5, { duration: 1.2 })
  }

  // Center map onto a specific person (Maximum Zoom)
  const handleZoomToPerson = (person: PersonPresence) => {
    if (!mapInstanceRef.current || !person.latitude || !person.longitude) return
    mapInstanceRef.current.flyTo([person.latitude, person.longitude], 21, { duration: 1.2 })
  }

  // Format date / punch times
  const formatTime = (dateStr?: string | null) => {
    if (!dateStr) return 'Not clocked in today'
    try {
      const d = new Date(dateStr)
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })
    } catch {
      return dateStr
    }
  }

  return (
    <div className="branch-gps-container">
      {/* 1. Header Toolbar */}
      <div className="gps-header">
        <div className="gps-title-area">
          <div className="gps-icon-badge">
            <Radio size={20} />
          </div>
          <div>
            <h1>
              {sideTab === 'drivers'
                ? 'Driver Live Routes'
                : 'Branch GPS & Staff Presence'}
            </h1>
            <p>
              {sideTab === 'drivers'
                ? 'Select a driver to view their live location and blue route path'
                : 'Live geofence circles and staff count inside each branch'}
            </p>
          </div>
        </div>

        {/* Aggregate Stats */}
        <div className="gps-stats-strip">
          <div className="stat-pill">
            <Building2 size={14} />
            <span>Branches:</span>
            <span className="stat-val">{data?.stats.totalBranches || 0}</span>
          </div>
          <div className="stat-pill active-pill">
            <Users size={14} />
            <span>Persons Inside Geofence:</span>
            <span className="stat-val">{data?.stats.totalPersonsInside || 0}</span>
          </div>
          <div className="stat-pill">
            <ShieldCheck size={14} />
            <span>Active Clocked In:</span>
            <span className="stat-val">{data?.stats.totalActiveClockedIn || 0}</span>
          </div>
          <div
            className="stat-pill driver-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setSideTab('drivers')
              setIsPanelOpen(true)
            }}
            title="View Live Driver Routes"
          >
            <Truck size={14} />
            <span>Live Drivers:</span>
            <span className="stat-val">{data?.stats.totalDriversTracking || 0}</span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="gps-actions">
          {sideTab === 'branches' && (
            <select
              className="gps-select"
              value={selectedBranchId}
              onChange={(e) => {
                const val = e.target.value
                setSelectedBranchId(val)
                if (val !== 'all') {
                  const b = data?.branches.find((br) => br.id === val)
                  if (b) handleZoomToBranch(b)
                }
              }}
            >
              <option value="all">🌐 All Branches</option>
              {data?.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.personsInsideCount} inside)
                </option>
              ))}
            </select>
          )}
          {sideTab === 'drivers' && (
            <input
              type="date"
              className="gps-select gps-date-input"
              value={selectedDate}
              max={todayIst}
              onChange={(e) => {
                const nextDate = e.target.value
                if (nextDate) {
                  setSelectedDriverId(null)
                  setSelectedDate(nextDate)
                }
              }}
              title="Filter driver routes by date"
            />
          )}
          {sideTab === 'drivers' && selectedDriverId && (
            <button
              type="button"
              className="gps-refresh-btn"
              onClick={() => setSelectedDriverId(null)}
              title="Show all drivers"
            >
              <span>All Drivers</span>
            </button>
          )}

          <button
            className={`gps-refresh-btn ${loading ? 'loading' : ''}`}
            onClick={() => fetchData()}
            title="Refresh Live GPS Data"
          >
            <RefreshCw size={14} />
            <span>Sync</span>
          </button>

          <button
            className="drawer-toggle-btn"
            onClick={() => setIsPanelOpen(!isPanelOpen)}
            title={isPanelOpen ? 'Collapse side panel' : 'Expand side panel'}
          >
            <Eye size={14} />
            <span>{isPanelOpen ? 'Hide Panel' : 'Show Panel'}</span>
          </button>
        </div>
      </div>

      {/* 2. Main Content Area */}
      <div className="gps-content-area">
        {/* Leaflet Map Wrapper */}
        <div className="gps-map-wrapper">
          {/* Quick Zoom Toolbar */}
          <div className="map-zoom-toolbar">
            <button
              type="button"
              className="zoom-tool-btn"
              onClick={() => mapInstanceRef.current?.zoomIn()}
              title="Zoom In"
            >
              <ZoomIn size={14} />
              <span>Zoom In</span>
            </button>
            <button
              type="button"
              className="zoom-tool-btn"
              onClick={() => mapInstanceRef.current?.zoomOut()}
              title="Zoom Out"
            >
              <ZoomOut size={14} />
              <span>Zoom Out</span>
            </button>
            <div className="zoom-divider" />
            <button
              type="button"
              className="zoom-tool-btn"
              onClick={() => {
                if (!mapInstanceRef.current) return
                const activeBranch =
                  filteredBranches.find((b) => b.id === selectedBranchId) || filteredBranches[0]
                if (activeBranch) {
                  mapInstanceRef.current.flyTo(
                    [activeBranch.latitude, activeBranch.longitude],
                    20.5,
                    { duration: 1 },
                  )
                } else {
                  mapInstanceRef.current.setZoom(20.5)
                }
              }}
              title="Building Close-Up (20.5x) - View All Staff in Building"
            >
              <Crosshair size={14} />
              <span>Building View (20.5x)</span>
            </button>
            <button
              type="button"
              className="zoom-tool-btn"
              onClick={() => {
                if (!mapInstanceRef.current) return
                const activeBranch =
                  filteredBranches.find((b) => b.id === selectedBranchId) || filteredBranches[0]
                if (activeBranch) {
                  mapInstanceRef.current.flyTo(
                    [activeBranch.latitude, activeBranch.longitude],
                    18.5,
                    { duration: 1 },
                  )
                } else {
                  mapInstanceRef.current.setZoom(18.5)
                }
              }}
              title="Geofence Circle View (18.5x)"
            >
              <Radio size={14} />
              <span>Geofence (18.5x)</span>
            </button>
            <button
              type="button"
              className="zoom-tool-btn"
              onClick={() => {
                if (!mapInstanceRef.current) return
                mapInstanceRef.current.setZoom(14)
              }}
              title="City Overview (14x)"
            >
              <Maximize2 size={14} />
              <span>Overview</span>
            </button>
          </div>

          <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
        </div>

        {/* 3. Floating Hover Detail Card for Person */}
        {hoveredPerson && hoverPos && (
          <div
            className="person-hover-card"
            style={{
              left: `${Math.min(hoverPos.x, window.innerWidth - 340)}px`,
              top: `${Math.max(10, Math.min(hoverPos.y, window.innerHeight - 340))}px`,
            }}
          >
            {/* Hover Card Header */}
            <div className="hover-card-header">
              <div className="hover-avatar-box">
                {hoveredPerson.person.photoUrl ? (
                  <img
                    src={hoveredPerson.person.photoUrl}
                    alt={hoveredPerson.person.name}
                  />
                ) : (
                  <div className="hover-fallback-avatar">
                    {hoveredPerson.person.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>

              <div className="hover-title-info">
                <h3 className="hover-person-name">{hoveredPerson.person.name}</h3>
                <div>
                  <span className="hover-role-badge">
                    {ROLE_EMOJIS[hoveredPerson.person.role.toLowerCase()] || '👤'}{' '}
                    {hoveredPerson.person.role}
                  </span>
                  {hoveredPerson.person.employeeId && (
                    <span className="hover-empid">#{hoveredPerson.person.employeeId}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Hover Card Body */}
            <div className="hover-card-body">
              {/* Geofence Status Badge */}
              <div className="hover-geofence-alert">
                <span className="inside-dot"></span>
                <span>
                  {hoveredPerson.person.isInside ? 'Inside' : 'Outside'}{' '}
                  {hoveredPerson.branchName}{' '}
                  {hoveredPerson.shape === 'square'
                    ? 'Square Building'
                    : hoveredPerson.shape === 'rectangle'
                    ? 'Rectangle Building'
                    : 'GPS Circle'}{' '}
                  ({hoveredPerson.person.distanceMeters}m from center)
                </span>
              </div>

              <div className="hover-detail-row">
                <span className="detail-label">
                  <MapPin size={13} />
                  <span>Branch:</span>
                </span>
                <span className="detail-value highlight">{hoveredPerson.branchName}</span>
              </div>

              <div className="hover-detail-row">
                <span className="detail-label">
                  <Crosshair size={13} />
                  <span>Boundary:</span>
                </span>
                <span className="detail-value">
                  {hoveredPerson.shape === 'square'
                    ? `Square ${hoveredPerson.squareSize || 50}m × ${hoveredPerson.squareSize || 50}m (${hoveredPerson.rotation || 0}°)`
                    : hoveredPerson.shape === 'rectangle'
                    ? `Rectangle ${hoveredPerson.rectWidth || 40}m × ${hoveredPerson.rectLength || 60}m (${hoveredPerson.rotation || 0}°)`
                    : `Circle ${hoveredPerson.radius}m radius`}
                </span>
              </div>

              <div className="hover-detail-row">
                <span className="detail-label">
                  <Clock size={13} />
                  <span>Punch In:</span>
                </span>
                <span className="detail-value">
                  {formatTime(hoveredPerson.person.punchIn)}
                </span>
              </div>

              {hoveredPerson.person.phoneNumber && (
                <div className="hover-detail-row">
                  <span className="detail-label">
                    <Phone size={13} />
                    <span>Phone:</span>
                  </span>
                  <span className="detail-value">{hoveredPerson.person.phoneNumber}</span>
                </div>
              )}

              {hoveredPerson.person.email && (
                <div className="hover-detail-row">
                  <span className="detail-label">
                    <Mail size={13} />
                    <span>Email:</span>
                  </span>
                  <span className="detail-value">{hoveredPerson.person.email}</span>
                </div>
              )}

              {hoveredPerson.person.device && (
                <div className="hover-detail-row">
                  <span className="detail-label">
                    <Smartphone size={13} />
                    <span>Device:</span>
                  </span>
                  <span className="detail-value">{hoveredPerson.person.device}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 4. Side Panel: Branch List with Staff */}
        <div className={`gps-side-panel ${!isPanelOpen ? 'collapsed' : ''}`}>
          {/* Panel Search */}
          <div className="panel-search-box">
            <div className="panel-tabs-row">
              <button
                type="button"
                className={`panel-tab-btn ${sideTab === 'branches' ? 'active' : ''}`}
                onClick={() => {
                  setSideTab('branches')
                  setSelectedDriverId(null)
                }}
              >
                Branches ({filteredBranches.length})
              </button>
              <button
                type="button"
                className={`panel-tab-btn ${sideTab === 'drivers' ? 'active' : ''}`}
                onClick={() => setSideTab('drivers')}
              >
                🚚 Drivers ({filteredDrivers.length})
              </button>
            </div>
            <div className="search-input-wrap">
              <Search size={14} color="#94a3b8" />
              <input
                type="text"
                placeholder={sideTab === 'drivers' ? 'Search driver...' : 'Search staff or branch...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {/* Branch or Driver Cards */}
          <div className="panel-branch-list">
            {sideTab === 'drivers' ? (
              <>
                {filteredDrivers.map((driver) => {
                  const isSelected = selectedDriverId === driver.id
                  return (
                    <div
                      key={driver.id}
                      className={`branch-card driver-route-card ${isSelected ? 'selected' : ''}`}
                      onClick={() => {
                        if (isSelected) {
                          setSelectedDriverId(null)
                        } else {
                          handleZoomToDriver(driver)
                        }
                      }}
                    >
                      <div className="branch-card-top">
                        <div>
                          <h4 className="branch-name">🚚 {driver.name}</h4>
                          {driver.employeeId && (
                            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                              #{driver.employeeId}
                            </span>
                          )}
                        </div>
                        <span className={`inside-badge ${driver.isLive ? 'driver-live-badge' : 'zero'}`}>
                          <span>{driver.isLive ? 'LIVE' : 'ENDED'}</span>
                        </span>
                      </div>
                    </div>
                  )
                })}
                {filteredDrivers.length === 0 && (
                  <div
                    style={{
                      textAlign: 'center',
                      padding: '30px 15px',
                      color: '#94a3b8',
                      fontSize: '0.9rem',
                    }}
                  >
                    {selectedDate === todayIst
                      ? 'No live driver routes recorded today yet.'
                      : `No driver routes recorded on ${selectedDate}.`}
                  </div>
                )}
              </>
            ) : (
              <>
                {filteredBranches.map((branch) => {
              const isSelected = selectedBranchId === branch.id

              return (
                <div
                  key={branch.id}
                  className={`branch-card ${isSelected ? 'selected' : ''}`}
                  onClick={() => handleZoomToBranch(branch)}
                >
                  <div className="branch-card-top">
                    <h4 className="branch-name">{branch.name}</h4>
                    <span
                      className={`inside-badge ${
                        branch.personsInsideCount === 0 ? 'zero' : ''
                      }`}
                    >
                      <Users size={12} />
                      <span>{branch.personsInsideCount} Inside</span>
                    </span>
                  </div>

                  <div className="branch-meta-line">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      {branch.shape === 'square' ? (
                        <>
                          <Square size={12} color="#38bdf8" />
                          <span>
                            Square {branch.squareSize || 50}m ({branch.rotation || 0}°)
                          </span>
                        </>
                      ) : branch.shape === 'rectangle' ? (
                        <>
                          <RectangleHorizontal size={12} color="#38bdf8" />
                          <span>
                            Rect {branch.rectWidth || 40}×{branch.rectLength || 60}m (
                            {branch.rotation || 0}°)
                          </span>
                        </>
                      ) : (
                        <>
                          <Circle size={12} color="#38bdf8" />
                          <span>Radius: {branch.radius}m</span>
                        </>
                      )}
                    </span>
                    {branch.address && (
                      <span>
                        <MapPin size={12} />
                        {branch.address}
                      </span>
                    )}
                  </div>

                  {/* Staff Avatars Tray */}
                  {branch.persons.length > 0 && (
                    <div className="branch-staff-tray">
                      <div className="staff-tray-title">Staff in Geofence</div>
                      <div className="staff-avatars-row">
                        {branch.persons.map((person) => (
                          <div
                            key={person.id}
                            className="mini-staff-chip"
                            title={`Click to zoom directly to ${person.name}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              handleZoomToPerson(person)
                            }}
                            onMouseEnter={(e) => {
                              setHoveredPerson({
                                person,
                                branchName: branch.name,
                                radius: branch.radius,
                                shape: branch.shape,
                                buildingType: branch.buildingType,
                                squareSize: branch.squareSize,
                                rectWidth: branch.rectWidth,
                                rectLength: branch.rectLength,
                                rotation: branch.rotation,
                              })
                              setHoverPos({
                                x: e.clientX - 330,
                                y: e.clientY - 50,
                              })
                            }}
                            onMouseMove={(e) => {
                              setHoverPos({
                                x: e.clientX - 330,
                                y: e.clientY - 50,
                              })
                            }}
                            onMouseLeave={() => {
                              setHoveredPerson(null)
                              setHoverPos(null)
                            }}
                          >
                            {person.photoUrl ? (
                              <img
                                src={person.photoUrl}
                                alt={person.name}
                                className="chip-avatar"
                              />
                            ) : (
                              <div className="chip-avatar">
                                {person.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <span className="chip-name">{person.name}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            {filteredBranches.length === 0 && (
              <div
                style={{
                  textAlign: 'center',
                  padding: '30px 15px',
                  color: '#94a3b8',
                  fontSize: '0.9rem',
                }}
              >
                No branches match your search criteria.
              </div>
            )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
