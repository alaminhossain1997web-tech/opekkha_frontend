import { useEffect, useMemo, useState } from 'react'
import {
  getApiError,
  useAdminLegacyRouteReferencesQuery,
  useGenerateRouteGeometryMutation,
  useMapLegacyBusRouteMutation,
  useLazyTripsQuery,
  useRoutesQuery,
  useTripsQuery,
} from '../../services/api'

const inputClass = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#ff7f11] focus:ring-2 focus:ring-orange-100'
const primaryClass = 'rounded-xl bg-[#ff7f11] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50'
const idOf = (value) => String(value?._id || value || '')
const EMPTY_ROUTES = []

function Message({ error, success }) {
  const errorText = typeof error === 'string' ? error : error ? getApiError(error) : ''
  return <>{errorText && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{errorText}</p>}{success && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>}</>
}

export default function AdminRouteMasterPanel() {
  const legacy = useAdminLegacyRouteReferencesQuery()
  const routes = useRoutesQuery({ page: 1, limit: 100 })
  const [mapRoute, mapState] = useMapLegacyBusRouteMutation()
  const [generate, geometryState] = useGenerateRouteGeometryMutation()
  const [loadTripPage] = useLazyTripsQuery()
  const [busId, setBusId] = useState('')
  const [targetRouteCode, setTargetRouteCode] = useState('')
  const [geometryRouteId, setGeometryRouteId] = useState('')
  const [additionalTripsState, setAdditionalTripsState] = useState({ busId: '', trips: [] })
  const [tripPagesError, setTripPagesError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [feedbackIsError, setFeedbackIsError] = useState(false)

  const legacyRoutes = legacy.data?.data?.routes || []
  const targetRoutes = routes.data?.data || EMPTY_ROUTES
  const routeChoices = useMemo(() => targetRoutes.filter((route) => route.routeCode && route.isActive !== false), [targetRoutes])
  const busChoices = legacyRoutes.flatMap((route) => (route.buses || []).map((bus) => ({ ...bus, legacyRoute: route })))
  const selectedBus = busChoices.find((bus) => idOf(bus._id) === busId)
  const tripsQuery = useTripsQuery({ busId, page: 1, limit: 100 }, { skip: !busId })
  const tripList = tripsQuery.currentData
  const pageOneTrips = tripList?.data || []
  const additionalTrips = additionalTripsState.busId === busId ? additionalTripsState.trips : []
  const associatedTrips = [...pageOneTrips, ...additionalTrips]
  const tripsTotal = tripList?.pagination?.total ?? pageOneTrips.length
  const tripPagesLoading = Boolean(busId && (tripList?.pagination?.pages || 1) > 1 && !tripPagesError && associatedTrips.length < tripsTotal)
  const tripsComplete = !busId || (!tripsQuery.isFetching && !tripPagesLoading && !tripPagesError && associatedTrips.length >= tripsTotal)
  const targetRoute = routeChoices.find((route) => route.routeCode === targetRouteCode)
  const companyChanged = Boolean(selectedBus && targetRoute && idOf(selectedBus.companyId) !== idOf(targetRoute.companyId))
  const geometryRoute = targetRoutes.find((route) => idOf(route._id || route.id) === geometryRouteId)

  useEffect(() => {
    let cancelled = false
    const pages = tripList?.pagination?.pages || 1
    if (!busId || pages <= 1) return () => { cancelled = true }
    Promise.all(Array.from({ length: pages - 1 }, (_, index) => loadTripPage({ busId, page: index + 2, limit: 100 }).unwrap()))
      .then((responses) => { if (!cancelled) setAdditionalTripsState({ busId, trips: responses.flatMap((response) => response.data || []) }) })
      .catch((error) => { if (!cancelled) setTripPagesError(getApiError(error)) })
    return () => { cancelled = true }
  }, [busId, tripList, loadTripPage])

  async function submitMapping(event) {
    event.preventDefault()
    if (!selectedBus || !targetRoute) return
    if (!tripsComplete) {
      setFeedback(tripPagesError || 'Load the full Trip history for this Bus before mapping it.')
      setFeedbackIsError(true)
      return
    }
    const blockedTrips = associatedTrips.filter((trip) => trip.status !== 'scheduled')
    if (blockedTrips.length) {
      setFeedback('This Bus has started or historical Trips. The backend prohibits mapping it through this workflow.')
      setFeedbackIsError(true)
      return
    }
    const confirmed = window.confirm(`Map Bus ${selectedBus.busNumber || selectedBus.busName} to Route ${targetRoute.routeCode}? ${associatedTrips.length} scheduled Trip(s) will also be mapped.${companyChanged ? ' The Company will change; explicitly confirm this change.' : ''}`)
    if (!confirmed) return
    setFeedback('')
    setFeedbackIsError(false)
    const body = {
      currentRouteId: idOf(selectedBus.routeId),
      targetRouteCode: targetRoute.routeCode,
      confirm: true,
      ...(companyChanged ? { confirmCompanyChange: true } : {}),
      tripMappings: associatedTrips.map((trip) => ({ tripId: idOf(trip._id), currentRouteId: idOf(trip.routeId), targetRouteCode: targetRoute.routeCode, confirm: true })),
    }
    try {
      await mapRoute({ busId, body }).unwrap()
      setFeedback('Bus and scheduled Trip mapping saved. Route mapping audit was recorded by the backend.')
      setFeedbackIsError(false)
      setBusId('')
      setTargetRouteCode('')
      await legacy.refetch()
    } catch (error) { setFeedback(getApiError(error)); setFeedbackIsError(true) }
  }

  async function submitGeometry(event) {
    event.preventDefault()
    if (!geometryRouteId || !geometryRoute?.routeCode) return
    const form = new FormData(event.currentTarget)
    const rateText = String(form.get('perKmRate') || '').trim()
    const minText = String(form.get('minFare') || '').trim()
    if (Boolean(rateText) !== Boolean(minText)) {
      setFeedback('Enter both fare values or leave both empty. The backend requires an explicitly approved pair.')
      setFeedbackIsError(true)
      return
    }
    const fare = rateText ? { perKmRate: Number(rateText), minFare: Number(minText), confirmFarePolicy: true } : {}
    if (rateText && (!Number.isFinite(fare.perKmRate) || fare.perKmRate <= 0 || !Number.isFinite(fare.minFare) || fare.minFare < 0)) {
      setFeedback('Fare rate must be greater than zero and minimum fare cannot be negative.')
      setFeedbackIsError(true)
      return
    }
    const confirmed = window.confirm(`Generate and save Barikoi road geometry for ${geometryRoute.routeCode}? This calls the routing provider and updates verified route distances.${rateText ? ' The submitted fare values will also be saved as the approved fare policy.' : ''}`)
    if (!confirmed) return
    setFeedback('')
    setFeedbackIsError(false)
    try {
      const result = await generate({ routeId: geometryRouteId, body: { confirmRoadGeometry: true, ...fare } }).unwrap()
      setFeedback(`Geometry saved for ${geometryRoute.routeCode}. Fare status: ${result?.data?.fareStatus || 'not returned'}.`)
      setFeedbackIsError(false)
    } catch (error) { setFeedback(getApiError(error)); setFeedbackIsError(true) }
  }

  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#c85e00]">Admin Route Master</p><h2 className="mt-1 text-xl font-black">Legacy mapping and road geometry</h2><p className="mt-2 text-sm leading-6 text-slate-600">Mapping and geometry generation are high impact operations. The backend records mappings and rejects historical Trip changes or unverified Stop coordinates.</p></div>
    <Message error={feedbackIsError ? feedback : tripPagesError || legacy.error || routes.error || tripsQuery.error || mapState.error || geometryState.error} success={!feedbackIsError ? feedback : ''} />
    <div className="grid min-w-0 gap-4 xl:grid-cols-2">
      <form onSubmit={submitMapping} className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-4">
        <h3 className="font-bold">Map a legacy Bus and its scheduled Trips</h3>
        {legacy.isLoading || routes.isLoading ? <p role="status" className="text-sm text-slate-500">Loading legacy references and Routes…</p> : <>
          <label className="block text-sm font-bold">Legacy Bus<select className={inputClass} value={busId} onChange={(event) => { const nextBusId = event.target.value; setBusId(nextBusId); setAdditionalTripsState({ busId: nextBusId, trips: [] }); setTripPagesError(''); setFeedback(''); setFeedbackIsError(false) }} required><option value="">Choose Bus</option>{busChoices.map((bus) => <option key={idOf(bus._id)} value={idOf(bus._id)}>{bus.busNumber || bus.busName} · {bus.legacyRoute.routeNo} · {idOf(bus._id)}</option>)}</select></label>
          <label className="block text-sm font-bold">Target Route<select className={inputClass} value={targetRouteCode} onChange={(event) => setTargetRouteCode(event.target.value)} required><option value="">Choose active imported Route</option>{routeChoices.map((route) => <option key={route.routeCode} value={route.routeCode}>{route.routeCode} · {route.routeNo} · {route.routeName}</option>)}</select></label>
          {selectedBus && <div className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600"><p>Current Route Mongo ID: {idOf(selectedBus.routeId)}</p><p>Associated Trips: {tripsQuery.isLoading || tripPagesLoading ? 'Loading complete Trip history…' : associatedTrips.length}</p>{associatedTrips.map((trip) => <p key={idOf(trip._id)} className={trip.status === 'scheduled' ? '' : 'font-bold text-red-700'}>Trip {idOf(trip._id)} · {trip.status} · current Route {idOf(trip.routeId)}</p>)}{associatedTrips.some((trip) => trip.status !== 'scheduled') && <p className="mt-2 font-bold text-red-700">Mapping unavailable: started or historical Trips must not be remapped.</p>}{companyChanged && <p className="mt-2 font-bold text-amber-800">Target Route belongs to a different Company; confirmation is required.</p>}</div>}
          <button className={primaryClass} disabled={mapState.isLoading || legacy.isFetching || routes.isFetching || tripsQuery.isLoading || !tripsComplete || !selectedBus || !targetRoute || associatedTrips.some((trip) => trip.status !== 'scheduled')}>{mapState.isLoading ? 'Saving mapping…' : 'Review and map'}</button>
        </>}
        {!legacy.isLoading && !legacy.error && busChoices.length === 0 && <p className="text-sm text-slate-500">No legacy Buses are currently listed.</p>}
      </form>

      <form onSubmit={submitGeometry} className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-4">
        <h3 className="font-bold">Generate verified Route geometry</h3>
        <label className="block text-sm font-bold">Imported Route<select className={inputClass} value={geometryRouteId} onChange={(event) => setGeometryRouteId(event.target.value)} required><option value="">Choose Route by Mongo ID</option>{routeChoices.map((route) => <option key={idOf(route._id || route.id)} value={idOf(route._id || route.id)}>{route.routeCode} · {route.routeNo} · {route.routeName} · {idOf(route._id || route.id)}</option>)}</select></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-bold">Approved fare rate (optional)<input className={inputClass} name="perKmRate" type="number" min="0.01" step="any" placeholder="perKmRate" /></label><label className="block text-sm font-bold">Approved minimum fare (optional)<input className={inputClass} name="minFare" type="number" min="0" step="any" placeholder="minFare" /></label></div>
        <p className="text-xs leading-5 text-slate-500">Leave both fare values blank to generate geometry only. To save a fare policy, supply both explicitly; the backend request includes <code>confirmFarePolicy: true</code>. The backend requires verified Stop coordinates and preserves the stored Stop order.</p>
        <button className={primaryClass} disabled={geometryState.isLoading || !geometryRouteId || !geometryRoute?.routeCode}>{geometryState.isLoading ? 'Requesting Barikoi…' : 'Review and generate geometry'}</button>
      </form>
    </div>
  </section>
}
