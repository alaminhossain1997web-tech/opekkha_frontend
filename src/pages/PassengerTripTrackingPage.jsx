import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { io } from 'socket.io-client'
import 'bkoi-gl/style.css'
import { getApiError, useLazyBusTrackingQuery, useLazyRoutePathQuery, useLazyRouteStopsQuery } from '../services/api'

const idOf = (value) => String(value?._id || value || '')
const displayTime = (value) => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleString() : 'Unavailable'
const BARIKOI_OSM_STYLE = 'https://map.barikoi.com/styles/osm_barikoi_v1/style.json'
const validLngLat = (point) => Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]) && point[0] >= -180 && point[0] <= 180 && point[1] >= -90 && point[1] <= 90
const EMPTY_LIST = []

function MarkerElement(label, color, isBus = false) {
  const element = document.createElement('div')
  element.setAttribute('aria-label', label)
  element.setAttribute('role', 'img')
  element.title = label
  element.style.cssText = `display:flex;align-items:center;justify-content:center;min-width:${isBus ? '34px' : '28px'};height:28px;padding:0 8px;border:2px solid white;border-radius:16px;background:${color};color:white;font:700 12px/1 sans-serif;box-shadow:0 1px 5px #0006;white-space:nowrap;${isBus ? 'transition:transform 250ms linear;' : ''}`
  element.textContent = label
  return element
}

function BarikoiRouteMap({ apiKey, geometry, geometryVerified, currentLocation, originStop, destinationStop }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const busMarkerRef = useRef(null)
  const originMarkerRef = useRef(null)
  const destinationMarkerRef = useRef(null)
  const mapLibraryRef = useRef(null)
  const fittedRef = useRef(false)
  const [mapReady, setMapReady] = useState(false)
  const [mapLoading, setMapLoading] = useState(true)
  const [mapError, setMapError] = useState('')

  const routeGeometry = useMemo(() => {
    if (!geometryVerified) return null
    if (geometry?.path?.type === 'LineString' && Array.isArray(geometry.path.coordinates) && geometry.path.coordinates.length >= 2 && geometry.path.coordinates.every(validLngLat)) {
      return { type: 'LineString', coordinates: geometry.path.coordinates }
    }
    const segments = (geometry?.segments || []).filter((segment) => segment?.type === 'LineString' && Array.isArray(segment.coordinates) && segment.coordinates.length >= 2 && segment.coordinates.every(validLngLat)).map((segment) => segment.coordinates)
    return segments.length ? { type: 'MultiLineString', coordinates: segments } : null
  }, [geometry, geometryVerified])
  const busPoint = validLngLat(currentLocation?.coordinates) ? currentLocation.coordinates : null
  const originPoint = originStop?.location?.type === 'Point' && originStop.locationStatus === 'verified' && validLngLat(originStop.location.coordinates) ? originStop.location.coordinates : null
  const destinationPoint = destinationStop?.location?.type === 'Point' && destinationStop.locationStatus === 'verified' && validLngLat(destinationStop.location.coordinates) ? destinationStop.location.coordinates : null

  useEffect(() => {
    if (!apiKey || !containerRef.current) return undefined
    let disposed = false
    let map
    import('bkoi-gl').then(({ Map, Marker, NavigationControl, FullscreenControl, ScaleControl }) => {
      if (disposed || !containerRef.current) return
      try {
        mapLibraryRef.current = { Marker }
        map = new Map({ container: containerRef.current, style: BARIKOI_OSM_STYLE, accessToken: apiKey, center: [90.4125, 23.8103], zoom: 11, attributionControl: true })
        map.addControl(new NavigationControl(), 'top-right')
        map.addControl(new FullscreenControl(), 'top-right')
        map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left')
        map.on('load', () => {
          if (!disposed) { setMapReady(true); setMapLoading(false) }
        })
        map.on('error', (event) => {
          if (!disposed && event?.error) { setMapError(event.error.message || 'Barikoi map or style could not be loaded.'); setMapLoading(false) }
        })
        mapRef.current = map
      } catch (error) {
        setMapLoading(false)
        setMapError(error?.message || 'Barikoi map could not be initialized.')
      }
    }).catch((error) => {
      if (!disposed) { setMapLoading(false); setMapError(error?.message || 'Barikoi GL JS could not be loaded.') }
    })
    return () => {
      disposed = true
      busMarkerRef.current?.remove(); busMarkerRef.current = null
      originMarkerRef.current?.remove(); originMarkerRef.current = null
      destinationMarkerRef.current?.remove(); destinationMarkerRef.current = null
      if (mapRef.current === map) mapRef.current = null
      map?.remove()
    }
  }, [apiKey])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !map.isStyleLoaded()) return
    const source = map.getSource('opekkha-route-geometry')
    if (!routeGeometry) {
      source?.setData({ type: 'FeatureCollection', features: [] })
      return
    }
    const feature = { type: 'Feature', properties: {}, geometry: routeGeometry }
    if (source) source.setData(feature)
    else {
      map.addSource('opekkha-route-geometry', { type: 'geojson', data: feature })
      map.addLayer({ id: 'opekkha-route-line', type: 'line', source: 'opekkha-route-geometry', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#f97316', 'line-width': 5, 'line-opacity': 0.9 } })
    }
  }, [mapReady, routeGeometry])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const MarkerClass = mapLibraryRef.current?.Marker
    if (busPoint && MarkerClass) {
      if (!busMarkerRef.current) busMarkerRef.current = new MarkerClass({ element: MarkerElement('Bus', '#ea580c', true), anchor: 'bottom' }).setLngLat(busPoint).addTo(map)
      else busMarkerRef.current.setLngLat(busPoint)
    }
  }, [mapReady, busPoint])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const MarkerClass = mapLibraryRef.current?.Marker
    if (originPoint && MarkerClass) {
      if (!originMarkerRef.current) originMarkerRef.current = new MarkerClass({ element: MarkerElement('Origin', '#15803d'), anchor: 'bottom' }).setLngLat(originPoint).addTo(map)
      else originMarkerRef.current.setLngLat(originPoint)
    } else { originMarkerRef.current?.remove(); originMarkerRef.current = null }
    if (destinationPoint && MarkerClass) {
      if (!destinationMarkerRef.current) destinationMarkerRef.current = new MarkerClass({ element: MarkerElement('Destination', '#1d4ed8'), anchor: 'bottom' }).setLngLat(destinationPoint).addTo(map)
      else destinationMarkerRef.current.setLngLat(destinationPoint)
    } else { destinationMarkerRef.current?.remove(); destinationMarkerRef.current = null }
  }, [mapReady, originPoint, destinationPoint])

  const fitRouteAndBus = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    const coords = [...(routeGeometry?.type === 'LineString' ? routeGeometry.coordinates : routeGeometry?.coordinates?.flat() || []), ...(busPoint ? [busPoint] : []), ...(originPoint ? [originPoint] : []), ...(destinationPoint ? [destinationPoint] : [])]
    if (!coords.length) return
    if (coords.length === 1) { map.easeTo({ center: coords[0], zoom: Math.max(map.getZoom(), 14), duration: 500 }); return }
    const longitudes = coords.map(([longitude]) => longitude), latitudes = coords.map(([, latitude]) => latitude)
    map.fitBounds([[Math.min(...longitudes), Math.min(...latitudes)], [Math.max(...longitudes), Math.max(...latitudes)]], { padding: { top: 64, bottom: 64, left: 48, right: 48 }, maxZoom: 15, duration: 600 })
    fittedRef.current = true
  }, [routeGeometry, busPoint, originPoint, destinationPoint])

  useEffect(() => {
    if (!mapReady || fittedRef.current || !routeGeometry || !busPoint) return
    fitRouteAndBus()
  }, [mapReady, routeGeometry, busPoint, fitRouteAndBus])

  return <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2"><p className="text-xs text-slate-600">Barikoi OSM street map · coordinates [longitude, latitude]</p><button type="button" onClick={fitRouteAndBus} disabled={!mapReady} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold disabled:opacity-50">Recenter route and Bus</button></div>
    <div className="relative"><div ref={containerRef} className="h-[55vh] min-h-[360px] max-h-[650px] w-full" aria-label="Barikoi live bus map" />
      {apiKey && mapLoading && <div className="absolute inset-0 grid place-items-center bg-white/80 text-sm font-semibold text-slate-700">Loading Barikoi map…</div>}
      {(!apiKey || mapError) && <div role="alert" className="absolute inset-x-3 top-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 shadow">{mapError || 'Barikoi map is not configured. Set VITE_BARIKOI_API_KEY and restart the frontend.'}</div>}
      {geometryVerified && !routeGeometry && <div className="absolute inset-x-3 bottom-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900 shadow">Verified geometry response contained no valid LineString coordinates.</div>}
      {!geometryVerified && <div className="absolute inset-x-3 bottom-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900 shadow">Route geometry is not verified and is not displayed.</div>}
    </div>
  </div>
}

export default function PassengerTripTrackingPage() {
  const { tripId = '', busId = '' } = useParams()
  const location = useLocation()
  const selectedTrip = location.state?.trip
  const [loadBusTracking] = useLazyBusTrackingQuery()
  const [loadRoutePath] = useLazyRoutePathQuery()
  const [loadRouteStops] = useLazyRouteStopsQuery()
  const [snapshot, setSnapshot] = useState(null)
  const [geometryResult, setGeometryResult] = useState(null)
  const [routeStopsResult, setRouteStopsResult] = useState(null)
  const [socketStatus, setSocketStatus] = useState('loading')
  const [socketMessage, setSocketMessage] = useState('')
  const [pageError, setPageError] = useState('')
  const [now, setNow] = useState(0)
  const socketRef = useRef(null)
  const endedRef = useRef(false)
  const unauthorizedRef = useRef(false)
  const idsValid = Boolean(tripId && busId && (!idOf(selectedTrip?.trip) || idOf(selectedTrip.trip) === tripId) && (!idOf(selectedTrip?.bus) || idOf(selectedTrip.bus) === busId))

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!idsValid) return undefined

    let disposed = false
    let socket
    let joined = false
    let gpsThresholdMs = null
    let handlers = null
    endedRef.current = false
    unauthorizedRef.current = false

    const acceptSnapshot = (record) => {
      if (disposed) return
      if (idOf(record?._id) !== tripId || idOf(record?.busId) !== busId) {
        setPageError('The Bus tracking response does not match the selected Trip and Bus. Tracking was stopped.')
        setSocketStatus('error')
        return
      }
      setSnapshot(record)
      setPageError('')
      const routeId = idOf(record.routeId)
      if (routeId) {
        loadRoutePath(routeId).unwrap().then((response) => {
          if (!disposed) setGeometryResult({ routeId, data: response?.data || null })
        }).catch((error) => {
          if (!disposed) { setGeometryResult({ routeId, data: null }); setPageError(error?.status === 404 ? 'Route geometry was not found for this active Trip.' : getApiError(error)) }
        })
        loadRouteStops(routeId).unwrap().then((response) => {
          if (!disposed) setRouteStopsResult({ routeId, data: response?.data?.stops || [] })
        }).catch(() => {
          if (!disposed) setRouteStopsResult({ routeId, data: [] })
        })
      }
    }

    async function fetchSnapshot(quiet = false) {
      try {
        const response = await loadBusTracking(busId).unwrap()
        const record = response?.data
        if (idOf(record?._id) !== tripId || idOf(record?.busId) !== busId) {
          if (!disposed) setPageError('This Bus no longer has the selected active Trip. It may have ended; return to passenger search and refresh active results.')
          return null
        }
        if (!disposed) acceptSnapshot(record)
        return record
      } catch (error) {
        if (!disposed) {
          setPageError(error?.status === 404 ? 'There is no active Trip for this Bus. It may have completed; return to search and refresh active results.' : error?.status === 403 ? 'Passenger tracking is no longer eligible. The Trip may have ended, or its GPS, Bus, Company, or assigned Driver may no longer meet the backend live tracking rules.' : getApiError(error))
          if (!quiet && error?.status === 403) setSocketMessage('Access can be denied when GPS is stale or the active Trip no longer meets passenger eligibility rules.')
        }
        return null
      }
    }

    async function connect() {
      setSocketStatus('loading')
      setSocketMessage('')
      const initial = await fetchSnapshot()
      if (disposed || !initial) { if (!disposed) setSocketStatus('error'); return }
      const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'
      let socketOrigin
      try { socketOrigin = new URL(apiBase, window.location.origin).origin }
      catch { setSocketStatus('error'); setSocketMessage('The configured API URL is invalid.'); return }
      const token = localStorage.getItem('opekkha_access_token')
      socket = io(socketOrigin, { autoConnect: false, withCredentials: true, ...(token ? { auth: { token } } : {}) })
      socketRef.current = socket

      const subscribe = () => {
        setSocketStatus('subscribing')
        socket.timeout(10000).emit('tracking:subscribe:trip', { tripId }, (timeoutError, acknowledgement) => {
          if (disposed) return
          if (timeoutError) {
            joined = false
            setSocketStatus('error')
            setSocketMessage('The live tracking subscription did not respond. REST location remains available; reconnect to retry.')
            return
          }
          if (!acknowledgement?.success) {
            joined = false
            unauthorizedRef.current = true
            const denied = /authoriz/i.test(acknowledgement?.message || '')
            setSocketStatus(denied ? 'unauthorized' : 'error')
            setSocketMessage(acknowledgement?.message || 'The backend did not authorize this Trip subscription.')
            socket.disconnect()
            return
          }
          joined = true
          gpsThresholdMs = Number.isFinite(acknowledgement.gpsFreshnessThresholdMs) ? acknowledgement.gpsFreshnessThresholdMs : null
          if (acknowledgement.currentLocation) {
            setSnapshot((current) => current ? { ...current, currentLocation: { ...acknowledgement.currentLocation, gpsAgeMs: acknowledgement.gpsAgeMs, freshness: acknowledgement.freshness, gpsFreshnessThresholdMs: gpsThresholdMs } } : current)
          }
          setSocketStatus('live')
          setSocketMessage('Live updates connected.')
        })
      }
      const onConnect = async () => {
        setSocketStatus('recovering')
        const recovered = await fetchSnapshot(true)
        if (!disposed && recovered && socket?.connected) subscribe()
      }
      const onLocation = (event) => {
        if (String(event?.tripId) !== tripId || !Array.isArray(event.coordinates) || event.coordinates.length !== 2 || !event.coordinates.every(Number.isFinite)) return
        const age = event.timestamp ? Date.now() - new Date(event.timestamp).getTime() : null
        const freshness = gpsThresholdMs == null || age == null ? 'unknown' : age >= -30000 && age <= gpsThresholdMs ? 'fresh' : 'stale'
        setSnapshot((current) => current ? { ...current, currentLocation: { type: 'Point', coordinates: event.coordinates, timestamp: event.timestamp, gpsAgeMs: age, freshness, gpsFreshnessThresholdMs: gpsThresholdMs } } : current)
      }
      const onEnded = (event) => {
        if (String(event?.tripId) !== tripId) return
        joined = false
        endedRef.current = true
        setSocketStatus('ended')
        setSocketMessage(`Trip ${event.status || 'ended'} at ${displayTime(event.endTime)}. Live updates have stopped.`)
        socket.disconnect()
      }
      const onDisconnect = (reason) => {
        if (disposed || endedRef.current || unauthorizedRef.current) return
        joined = false
        setSocketStatus('disconnected')
        setSocketMessage(`Live connection lost (${reason}). Waiting for Socket.IO to reconnect; the last server location remains visible.`)
      }
      const onConnectError = async (error) => {
        if (disposed) return
        const authFailure = error?.message === 'Authentication required' || error?.message === 'Invalid or expired token'
        setSocketStatus(authFailure ? 'unauthorized' : 'disconnected')
        setSocketMessage(authFailure ? error.message : (error?.message || 'Could not connect to live tracking.'))
        if (authFailure) { unauthorizedRef.current = true; socket.disconnect() }
        await fetchSnapshot(true)
      }
      handlers = { onConnect, onLocation, onEnded, onDisconnect, onConnectError }
      socket.on('connect', onConnect)
      socket.on('tracking:location', onLocation)
      socket.on('tracking:trip-ended', onEnded)
      socket.on('disconnect', onDisconnect)
      socket.on('connect_error', onConnectError)
      socket.connect()
    }

    connect()
    return () => {
      disposed = true
      if (!socket) return
      if (handlers) {
        socket.off('connect', handlers.onConnect)
        socket.off('tracking:location', handlers.onLocation)
        socket.off('tracking:trip-ended', handlers.onEnded)
        socket.off('disconnect', handlers.onDisconnect)
        socket.off('connect_error', handlers.onConnectError)
      }
      if (joined && socket.connected) socket.timeout(3000).emit('tracking:unsubscribe:trip', { tripId }, () => socket.disconnect())
      else socket.disconnect()
      if (socketRef.current === socket) socketRef.current = null
    }
    // A mounted page owns exactly one Trip and Bus subscription.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, busId, idsValid])

  const trackingSnapshot = snapshot && idOf(snapshot._id) === tripId && idOf(snapshot.busId) === busId ? snapshot : null
  const currentLocation = trackingSnapshot?.currentLocation
  const routeId = idOf(trackingSnapshot?.routeId)
  const geometry = geometryResult?.routeId === routeId ? geometryResult.data : null
  const routeStops = routeStopsResult?.routeId === routeId ? routeStopsResult.data : EMPTY_LIST
  const originStop = useMemo(() => routeStops.find((stop) => stop.slug === selectedTrip?.boardingStop?.slug && stop.locationStatus === 'verified'), [routeStops, selectedTrip])
  const destinationStop = useMemo(() => routeStops.find((stop) => stop.slug === selectedTrip?.destinationStop?.slug && stop.locationStatus === 'verified'), [routeStops, selectedTrip])
  const timestamp = currentLocation?.timestamp
  const gpsAgeMs = timestamp ? now - new Date(timestamp).getTime() : currentLocation?.gpsAgeMs
  const freshness = currentLocation?.freshness === 'fresh' && currentLocation.gpsFreshnessThresholdMs != null && Number.isFinite(gpsAgeMs) && gpsAgeMs > currentLocation.gpsFreshnessThresholdMs ? 'stale' : currentLocation?.freshness || 'unavailable'
  const visiblePageError = idsValid ? pageError : 'The selected Trip and Bus IDs are missing or do not match this tracking link. Return to passenger search and select an active Trip.'
  const geometryReady = geometry?.geometryStatus === 'complete' && geometry?.verifiedByAdmin === true

  return <main className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6 sm:py-10">
    <Link to="/" className="text-sm font-bold text-[#a64e00] hover:underline">← Back to passenger search</Link>
    <header className="mt-4 flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wider text-[#c85e00]">Passenger live tracking</p><h1 className="mt-2 text-3xl font-black">{trackingSnapshot?.bus?.busName || selectedTrip?.bus?.busName || 'Your selected Bus'}</h1><p className="mt-1 text-sm text-slate-600">Trip ID: {tripId} · Bus ID: {busId}</p></div><span className={`rounded-full px-3 py-2 text-sm font-bold ${socketStatus === 'live' ? 'bg-green-100 text-green-900' : socketStatus === 'ended' ? 'bg-slate-200' : 'bg-amber-100 text-amber-900'}`}>{!idsValid ? 'error' : socketStatus === 'live' ? 'Live' : socketStatus === 'ended' ? 'Trip ended' : socketStatus === 'subscribing' || socketStatus === 'recovering' ? 'Reconnecting' : socketStatus === 'unauthorized' ? 'Not authorized' : socketStatus}</span></header>

    {(visiblePageError || socketMessage) && <div role={visiblePageError || socketStatus === 'unauthorized' ? 'alert' : 'status'} className={`mt-5 rounded-xl p-4 text-sm ${visiblePageError || socketStatus === 'unauthorized' ? 'bg-amber-50 text-amber-950' : 'bg-slate-100 text-slate-700'}`}>{visiblePageError || socketMessage}</div>}
    {selectedTrip?.route && <p className="mt-3 text-sm text-slate-600">{selectedTrip.route.routeName || 'Route'}{selectedTrip.route.routeNo ? ` · ${selectedTrip.route.routeNo}` : ''} · {selectedTrip.company?.name || selectedTrip.bus?.companyId?.name || 'Company unavailable'}</p>}

    <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-black">Route and Bus location</h2><p className="text-sm text-slate-500">Bus marker uses the backend GPS coordinates.</p></div>{geometry && <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{geometry.geometryStatus}</span>}</div>
      <BarikoiRouteMap key={`${tripId}:${busId}:${routeId}`} apiKey={import.meta.env.VITE_BARIKOI_API_KEY || ''} geometry={geometry} geometryVerified={geometryReady} currentLocation={currentLocation} originStop={originStop} destinationStop={destinationStop} />
      {!geometry && !pageError && <p className="mt-2 text-sm text-slate-500">Loading Route geometry…</p>}
      {!originStop && selectedTrip?.boardingStop && <p className="mt-2 text-xs text-amber-800">Verified origin coordinates are unavailable; no Origin marker is shown.</p>}
      {!destinationStop && selectedTrip?.destinationStop && <p className="mt-1 text-xs text-amber-800">Verified destination coordinates are unavailable; no Destination marker is shown.</p>}
      {freshness === 'stale' && <p role="status" className="mt-3 rounded-xl bg-amber-100 p-3 text-sm font-semibold text-amber-950">Bus GPS is stale. The map keeps the last reported Bus position, which may be outdated.</p>}
    </section>

    <section className="mt-5 grid gap-4 sm:grid-cols-2"><article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">GPS freshness</p><p className="mt-2 text-2xl font-black capitalize">{freshness}</p><p className="mt-1 text-sm text-slate-600">{gpsAgeMs == null || !Number.isFinite(gpsAgeMs) ? 'GPS age unavailable' : `GPS age ${Math.max(0, Math.round(gpsAgeMs / 1000))} seconds`}</p></article><article className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Last backend update</p><p className="mt-2 font-bold">{displayTime(timestamp)}</p><p className="mt-1 break-words text-sm text-slate-600">{currentLocation?.coordinates ? `${currentLocation.coordinates[1]}, ${currentLocation.coordinates[0]} (latitude, longitude)` : 'No GPS coordinates have been reported.'}</p></article></section>
    <p className="mt-4 rounded-xl bg-slate-100 p-4 text-sm text-slate-700">The tracking API does not provide a next Stop, remaining distance, or ETA, so those values are not shown.</p>
  </main>
}
