import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { useBusesQuery, useRoutesQuery, useTripsQuery, useLazyBusTrackingQuery, useLazyRouteTrackingQuery } from '../../services/api'
import { coordinatesText, displayDate, displayId, getApiError } from './adminUtils'

function TrackingSnapshot({ record }) {
  const location = record?.currentLocation
  const bus = record?.bus
  return <article className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words font-black">{bus?.busName || `Bus ${displayId(record?.busId)}`}</h3><p className="mt-1 break-all text-xs text-slate-500">Bus ID: {displayId(record?.busId)}</p>{bus?.busNumber && <p className="mt-1 text-sm text-slate-600">{bus.busNumber}</p>}</div><span className="rounded-full bg-orange-50 px-3 py-1.5 text-xs font-bold capitalize text-orange-900">{location?.freshness || 'Status unavailable'}</span></div>
    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-slate-500">Route ID</dt><dd className="mt-1 break-all font-semibold">{displayId(record?.routeId)}</dd></div><div><dt className="text-xs text-slate-500">Trip started</dt><dd className="mt-1 break-words font-semibold">{displayDate(record?.startTime)}</dd></div><div className="sm:col-span-2"><dt className="text-xs text-slate-500">Current location</dt><dd className="mt-1 break-words font-semibold">{coordinatesText(location)}</dd></div><div><dt className="text-xs text-slate-500">Location timestamp</dt><dd className="mt-1 break-words font-semibold">{displayDate(location?.timestamp)}</dd></div><div><dt className="text-xs text-slate-500">GPS age</dt><dd className="mt-1 font-semibold">{location?.gpsAgeMs == null ? '—' : `${Math.round(location.gpsAgeMs / 1000)} seconds`}</dd></div></dl>
  </article>
}

function RestError({ error }) {
  if (!error) return null
  return <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"><p className="font-bold">{error.status === 403 ? 'Not authorized' : 'Tracking request failed'}</p><p className="mt-1">{getApiError(error)}</p></div>
}

function SocketTripTracking() {
  const [tripId, setTripId] = useState('')
  const [subscribedId, setSubscribedId] = useState('')
  const [status, setStatus] = useState('idle')
  const [message, setMessage] = useState('')
  const [location, setLocation] = useState(null)
  const activeTrips = useTripsQuery({ page: 1, limit: 100, status: 'started' })
  const socketRef = useRef(null)

  useEffect(() => () => socketRef.current?.disconnect(), [])

  function startTracking(event) {
    event.preventDefault()
    const requestedId = tripId.trim()
    if (!requestedId) { setMessage('Enter a trip ID to subscribe.'); setStatus('error'); return }
    socketRef.current?.disconnect()
    setLocation(null); setMessage(''); setSubscribedId(requestedId); setStatus('connecting')

    const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'
    let socketOrigin
    try { socketOrigin = new URL(apiBase, window.location.origin).origin }
    catch { setMessage('The configured API URL is invalid.'); setStatus('error'); return }
    const token = localStorage.getItem('opekkha_access_token')
    const socket = io(socketOrigin, {
      autoConnect: false,
      withCredentials: true,
      ...(token ? { auth: { token } } : {}),
    })
    socketRef.current = socket

    socket.on('connect', () => {
      setStatus('subscribing')
      socket.timeout(10000).emit('tracking:subscribe:trip', { tripId: requestedId }, (timeoutError, acknowledgement) => {
        if (timeoutError) {
          setMessage('The tracking subscription did not respond in time.')
          setStatus('error')
          socket.disconnect()
          return
        }
        if (!acknowledgement?.success) {
          setMessage(acknowledgement?.message || 'The backend did not authorize this tracking subscription.')
          setStatus('error')
          socket.disconnect()
          return
        }
        setLocation({ currentLocation: acknowledgement.currentLocation, gpsAgeMs: acknowledgement.gpsAgeMs, freshness: acknowledgement.freshness })
        setMessage('Subscribed to the trip room. Live location updates will appear here.')
        setStatus('live')
      })
    })
    socket.on('tracking:location', (update) => {
      if (String(update?.tripId) !== requestedId) return
      setLocation({ coordinates: update.coordinates, longitude: update.longitude, latitude: update.latitude, timestamp: update.timestamp })
      setStatus((current) => current === 'live' ? current : 'live')
    })
    socket.on('tracking:trip-ended', (endedTrip) => {
      if (String(endedTrip?.tripId) !== requestedId) return
      setStatus('ended')
      setMessage('This trip has ended. Live updates have stopped.')
      socket.disconnect()
    })
    socket.on('connect_error', (error) => {
      setStatus('error')
      setMessage(error?.message || 'Could not connect to the tracking service.')
    })
    socket.connect()
  }

  function stopTracking() {
    const socket = socketRef.current
    if (!socket?.connected || !subscribedId) {
      socket?.disconnect()
      setStatus('idle'); setMessage('Tracking stopped.'); setLocation(null)
      return
    }
    setStatus('stopping')
    socket.timeout(5000).emit('tracking:unsubscribe:trip', { tripId: subscribedId }, (_error, acknowledgement) => {
      socket.disconnect()
      setStatus('idle')
      setLocation(null)
      setMessage(acknowledgement?.success ? 'Unsubscribed from the trip room.' : 'Connection closed; the trip subscription may already have ended.')
    })
  }

  const liveCoordinates = location?.coordinates || location?.currentLocation?.coordinates
  const freshness = location?.freshness
  const timestamp = location?.timestamp || location?.currentLocation?.timestamp
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#c85e00]">Socket.IO</p><h2 className="mt-2 text-lg font-black">Trip live tracking</h2><p className="mt-1 text-sm leading-6 text-slate-600">Administrators are allowed to subscribe to a started trip. Enter its ID; backend authorization remains authoritative.</p></div>
    <form onSubmit={startTracking} className="mt-5 flex flex-col gap-3 sm:flex-row"><label className="min-w-0 flex-1 text-sm font-bold">Started trip<select value={tripId} onChange={(event)=>setTripId(event.target.value)} disabled={['connecting', 'subscribing', 'live', 'stopping'].includes(status)} className="field-input font-normal"><option value="">Choose a started trip or enter its ID below</option>{activeTrips.data?.data?.map(t=><option key={t._id} value={t._id}>{t.busId?.busNumber||t.busId?.busName||t._id} · {t._id}</option>)}</select><input value={tripId} onChange={(event) => setTripId(event.target.value)} disabled={['connecting', 'subscribing', 'live', 'stopping'].includes(status)} className="field-input mt-2 font-normal" placeholder="Trip ObjectId" /></label><button disabled={['connecting', 'subscribing', 'live', 'stopping'].includes(status)} className="primary-button self-end disabled:opacity-50">{status === 'connecting' ? 'Connecting…' : status === 'subscribing' ? 'Subscribing…' : 'Subscribe'}</button></form>
    {message && <p role={status === 'error' ? 'alert' : 'status'} className={`mt-4 rounded-xl p-3 text-sm ${status === 'error' ? 'bg-red-50 text-red-800' : 'bg-slate-50 text-slate-700'}`}>{message}</p>}
    {location && <div className="mt-4 rounded-xl border border-slate-200 bg-[#F7F6F2] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold">Trip {subscribedId}</p><span className="rounded-full bg-white px-3 py-1 text-xs font-bold capitalize">{freshness || status}</span></div><p className="mt-3 break-words text-sm font-semibold">{liveCoordinates ? `${liveCoordinates[0]}, ${liveCoordinates[1]} ([longitude, latitude])` : 'No coordinates in the latest update.'}</p><p className="mt-1 text-xs text-slate-500">Updated {displayDate(timestamp)}{location.gpsAgeMs == null ? '' : ` · GPS age ${Math.round(location.gpsAgeMs / 1000)}s`}</p></div>}
    {['connecting', 'subscribing', 'live', 'stopping'].includes(status) && <button type="button" onClick={stopTracking} disabled={status === 'stopping'} className="mt-4 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold hover:border-[#ff7f11]">{status === 'stopping' ? 'Unsubscribing…' : 'Stop tracking'}</button>}
  </section>
}

export default function AdminTrackingPage() {
  const [busId, setBusId] = useState('')
  const [routeId, setRouteId] = useState('')
  const buses = useBusesQuery({ page: 1, limit: 100, isActive: true })
  const routes = useRoutesQuery({ page: 1, limit: 100 })
  const [loadBus, busQuery] = useLazyBusTrackingQuery()
  const [loadRoute, routeQuery] = useLazyRouteTrackingQuery()

  async function submitBus(event) { event.preventDefault(); if (busId.trim()) await loadBus(busId.trim()) }
  async function submitRoute(event) { event.preventDefault(); if (routeId.trim()) await loadRoute(routeId.trim()) }
  const busRecord = busQuery.data?.data
  const routeRecords = routeQuery.data?.data || []

  return <div className="space-y-6 sm:space-y-8">
    <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#c85e00]">Operations</p><h1 className="mt-2 text-2xl font-black sm:text-3xl">Live tracking</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">REST snapshots and trip-room subscriptions use the documented administrator permissions. Enter IDs because no admin inventory/list endpoint is documented.</p></div>
    <div className="grid min-w-0 gap-4 xl:grid-cols-2">
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#c85e00]">REST snapshot</p><h2 className="mt-2 text-lg font-black">Track a bus</h2><p className="mt-1 text-sm text-slate-600">Calls <code>GET /tracking/bus/:busId</code>.</p></div><form onSubmit={submitBus} className="mt-4 flex flex-col gap-3 sm:flex-row"><label className="min-w-0 flex-1 text-sm font-bold">Bus ID<select value={busId} onChange={e=>setBusId(e.target.value)} className="field-input font-normal"><option value="">Choose a bus</option>{buses.data?.data?.map(b=><option key={b._id} value={b._id}>{b.busNumber} · {b.busName} · {b._id}</option>)}</select><input value={busId} onChange={(event) => setBusId(event.target.value)} className="field-input mt-2 font-normal" placeholder="Or enter Bus ObjectId" /></label><button disabled={busQuery.isFetching || !busId.trim()} className="primary-button self-end disabled:opacity-50">{busQuery.isFetching ? 'Loading…' : 'Load snapshot'}</button></form><RestError error={busQuery.error||buses.error} />{busRecord && <div className="mt-4"><TrackingSnapshot record={busRecord} /></div>}{!busRecord && !busQuery.error && !busQuery.isFetching && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Choose a bus or enter its ID to request a tracking snapshot.</p>}</section>
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#c85e00]">REST snapshots</p><h2 className="mt-2 text-lg font-black">Track a route</h2><p className="mt-1 text-sm text-slate-600">Calls <code>GET /tracking/route/:routeId</code>.</p></div><form onSubmit={submitRoute} className="mt-4 flex flex-col gap-3 sm:flex-row"><label className="min-w-0 flex-1 text-sm font-bold">Route ID<select value={routeId} onChange={e=>setRouteId(e.target.value)} className="field-input font-normal"><option value="">Choose a route</option>{routes.data?.data?.map(r=><option key={r._id||r.id} value={r._id||r.id}>{r.routeNo} · {r.routeName}</option>)}</select><input value={routeId} onChange={(event) => setRouteId(event.target.value)} className="field-input mt-2 font-normal" placeholder="Or enter Route ObjectId" /></label><button disabled={routeQuery.isFetching || !routeId.trim()} className="primary-button self-end disabled:opacity-50">{routeQuery.isFetching ? 'Loading…' : 'Load route'}</button></form><RestError error={routeQuery.error||routes.error} />{routeQuery.data && !routeQuery.error && routeRecords.length === 0 && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">No authorized started trips are visible for this route.</p>}{routeRecords.length > 0 && <div className="mt-4 grid gap-3">{routeRecords.map((record, index) => <TrackingSnapshot key={record._id || record.busId || index} record={record} />)}</div>}{!routeQuery.data && !routeQuery.error && !routeQuery.isFetching && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Choose a route or enter its ID to request visible started trips.</p>}</section>
    </div>
    <SocketTripTracking />
  </div>
}
