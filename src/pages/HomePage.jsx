import { useEffect, useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { clearSession } from '../app/authSlice'
import {
  getApiError,
  useLazyActiveTripsQuery,
  useLazyAutocompleteQuery,
  useLazyPlaceDetailsQuery,
  useLazyScheduledTripSearchQuery,
  useLazyCalculateFareQuery,
  useLazyMasterStopsQuery,
  useLazyRoutesQuery,
  useLazyPassengerTripDetailsQuery,
  useLogoutMutation,
  useRoutesQuery,
  useBookingsQuery,
  useCreateBookingMutation,
  useCancelBookingMutation,
  useBookingQuery,
} from '../services/api'

const stopLabel = (stop) => stop?.nameEn || stop?.name || stop?.stopCode || 'Unnamed Stop'
const money = (value) => `BDT ${Number(value).toLocaleString()}`
const EMPTY_LIST = []

function StopPicker({ label, value, onChange, onSearch, stops, loading, disabledStopCode }) {
  const [searchText, setSearchText] = useState('')
  const [open, setOpen] = useState(false)
  const text = value ? stopLabel(value) : searchText
  const filtered = stops.filter((stop) => `${stop.stopCode} ${stop.name} ${stop.nameEn || ''}`.toLocaleLowerCase().includes(text.toLocaleLowerCase()))
  return <div className="relative">
    <label className="text-sm font-bold">{label}</label>
    <input value={text} onFocus={() => setOpen(true)} onChange={(e) => { setSearchText(e.target.value); onSearch(e.target.value); onChange(null); setOpen(true) }} placeholder="Search master Stops" className="field-input mt-2" autoComplete="off" />
    {open && <div className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border bg-white p-1 shadow-xl">
      {loading && <p className="p-3 text-sm text-slate-500">Searching Stops…</p>}
      {!loading && filtered.length === 0 && <p className="p-3 text-sm text-slate-500">No matching Stops.</p>}
        {filtered.map((stop) => {
        const pending = stop.verificationStatus !== 'verified'
        const same = stop.stopCode === disabledStopCode
        return <button type="button" key={stop.stopCode} disabled={pending || same} onClick={() => { onChange(stop); setOpen(false) }} className="block w-full rounded-lg px-3 py-2 text-left enabled:hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-50">
          <span className="block font-semibold">{stopLabel(stop)} <span className="text-xs text-slate-500">{stop.stopCode}</span></span>
          {pending && <span className="text-xs text-amber-800">Pending Stop verification</span>}
          {same && <span className="text-xs text-slate-500">Already selected as the origin</span>}
        </button>
      })}
    </div>}
  </div>
}

function TripCard({ item, fare, onTrack, onBook }) {
  const bus = item.bus || {}
  const company = item.company || bus.companyId || {}
  return <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="font-extrabold">{bus.busName || 'Bus details unavailable'} <span className="font-medium text-slate-500">{bus.busNumber || ''}</span></h3><p className="text-sm text-slate-600">{company.name || 'Company unavailable'} · {item.route?.routeName || 'Route unavailable'}{item.route?.routeNo ? ` (${item.route.routeNo})` : ''}</p></div>
      <div className="text-right">{fare ? <><p className="text-xl font-black">{money(fare.farePerSeat)}</p><p className="text-xs text-slate-500">per seat</p></> : <p className="text-sm font-semibold text-amber-800">Fare unavailable</p>}</div>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-2 text-sm"><span className="rounded-full bg-orange-50 px-3 py-1">{item.availableSeats ?? 0} seats available</span><span className="rounded-full bg-slate-100 px-3 py-1">{item.trip?.scheduledAt ? new Date(item.trip.scheduledAt).toLocaleString() : 'Schedule unavailable'}</span>{onBook && <button type="button" onClick={onBook} className="rounded-xl bg-[#ff7f11] px-4 py-2 font-bold text-white">Review booking</button>}{onTrack && <button type="button" onClick={onTrack} className="rounded-xl bg-[#1C2333] px-4 py-2 font-bold text-white">Track this Bus</button>}</div>
  </article>
}

export default function HomePage() {
  const user = useSelector((state) => state.auth.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [logout, logoutState] = useLogoutMutation()
  const [masterSearch, setMasterSearch] = useState('')
  const [debouncedMasterSearch, setDebouncedMasterSearch] = useState('')
  const [origin, setOrigin] = useState(null)
  const [destination, setDestination] = useState(null)
  const [gpsMode, setGpsMode] = useState(false)
  const [position, setPosition] = useState(null)
  const [gpsStatus, setGpsStatus] = useState('idle')
  const [gpsError, setGpsError] = useState('')
  const [query, setQuery] = useState('')
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [placeDestination, setPlaceDestination] = useState(null)
  const [message, setMessage] = useState('')
  const [activeResults, setActiveResults] = useState(null)
  const [scheduledResults, setScheduledResults] = useState(null)
  const [fares, setFares] = useState({})
  const [booking, setBooking] = useState(null)
  const [bookingDetails, setBookingDetails] = useState(null)
  const [bookingMessage, setBookingMessage] = useState('')
  const [bookingDetailsId, setBookingDetailsId] = useState('')
  const [allRoutes, setAllRoutes] = useState(null)
  const [autocomplete, autocompleteState] = useLazyAutocompleteQuery()
  const [details, detailsState] = useLazyPlaceDetailsQuery()
  const [activeTrips, activeState] = useLazyActiveTripsQuery()
  const [scheduledSearch, scheduledState] = useLazyScheduledTripSearchQuery()
  const [calculateFare] = useLazyCalculateFareQuery()
  const [searchStops, stopState] = useLazyMasterStopsQuery()
  const [fetchRoutes] = useLazyRoutesQuery()
  const [loadPassengerTrip] = useLazyPassengerTripDetailsQuery()
  const [createBooking, createBookingState] = useCreateBookingMutation()
  const [cancelBooking, cancelBookingState] = useCancelBookingMutation()
  const passengerBookings = useBookingsQuery({ page: 1, limit: 10 }, { skip: !user })
  const selectedBookingDetails = useBookingQuery(bookingDetailsId, { skip: !user || !bookingDetailsId })
  const { data: routesResponse, isFetching: routesLoading, error: routesError } = useRoutesQuery({ limit: 100 })
  const routes = allRoutes || routesResponse?.data || EMPTY_LIST

  useEffect(() => { const timer = window.setTimeout(() => setDebouncedMasterSearch(masterSearch.trim()), 250); return () => window.clearTimeout(timer) }, [masterSearch])
  useEffect(() => { if (user && debouncedMasterSearch.length >= 1) searchStops({ search: debouncedMasterSearch, limit: 100 }) }, [user, debouncedMasterSearch, searchStops])
  useEffect(() => {
    const pages = routesResponse?.pagination?.pages || 1
    if (pages <= 1) return
    Promise.all(Array.from({ length: pages - 1 }, (_, index) => fetchRoutes({ page: index + 2, limit: 100 }).unwrap()))
      .then((responses) => setAllRoutes([...(routesResponse?.data || []), ...responses.flatMap((response) => response.data || [])]))
      .catch(() => setAllRoutes(routesResponse?.data || []))
  }, [routesResponse, fetchRoutes])
  useEffect(() => { if (user && query.trim().length >= 2) autocomplete({ q: query.trim() }) }, [user, query, autocomplete])
  const masterStops = stopState.currentData?.data || []

  const matchingRoutes = useMemo(() => {
    if (!origin || !destination) return []
    return routes.filter((route) => {
      const ordered = [...(route.stops || [])].sort((a, b) => a.order - b.order)
      const from = ordered.findIndex((stop) => stop.stopCode === origin.stopCode)
      const to = ordered.findIndex((stop) => stop.stopCode === destination.stopCode)
      return from >= 0 && to > from
    })
  }, [routes, origin, destination])

  async function choosePlace(place) {
    setSuggestionsOpen(false); setPlaceDestination(null); setMessage('')
    try {
      if (!place.placeCode) throw new Error('The selected result has no provider place code.')
      const result = await details({ placeCode: place.placeCode, sessionId: place.sessionId }).unwrap()
      const selected = result?.data?.place
      const coordinates = selected?.location?.coordinates
      if (!Array.isArray(coordinates) || coordinates.length < 2) throw new Error('The selected place has no usable coordinates.')
      setPlaceDestination({ name: selected.name || selected.address || place.name, latitude: Number(coordinates[1]), longitude: Number(coordinates[0]) })
    } catch (error) { setMessage(error.message || getApiError(error)) }
  }

  function requestGps() {
    setGpsStatus('loading'); setGpsError(''); setActiveResults(null)
    if (!navigator.geolocation) { setGpsStatus('error'); setGpsError('This browser does not support location services.'); return }
    navigator.geolocation.getCurrentPosition(({ coords }) => { setPosition({ latitude: coords.latitude, longitude: coords.longitude }); setGpsStatus('ready') }, (error) => { setGpsStatus('error'); setGpsError(error.code === error.PERMISSION_DENIED ? 'Location permission was denied. Enable browser location access and retry.' : 'Your current location is unavailable. Check device location services and retry.') }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
  }

  async function findScheduledTrips() {
    setMessage(''); setScheduledResults(null); setFares({})
    if (!origin || !destination) { setMessage('Choose both verified Stops first.'); return }
    if (origin.stopCode === destination.stopCode) { setMessage('Origin and destination must be different Stops.'); return }
    if (!matchingRoutes.length) { setMessage('No active Route contains both Stops in that order. Check the selected direction.'); return }
    const matchingCodes = new Set(matchingRoutes.map((route) => route.routeNo))
    try {
      const result = await scheduledSearch({ origin: origin.stopCode, destination: destination.stopCode, limit: 100 }).unwrap()
      const trips = result.data || []
      setScheduledResults(trips)
      const fareEntries = await Promise.all(matchingRoutes.map(async (route) => {
        if (!(Number.isFinite(Number(route.perKmRate)) && Number(route.perKmRate) > 0 && Number.isFinite(Number(route.minFare)) && Number(route.minFare) >= 0)) return [route._id, null]
        const from = (route.stops || []).find((stop) => stop.stopCode === origin.stopCode)
        const to = (route.stops || []).find((stop) => stop.stopCode === destination.stopCode)
        try {
          const response = await calculateFare({ routeNo: route.routeNo, fromSlug: from.slug, toSlug: to.slug }).unwrap()
          return [route._id, response?.data?.fare != null ? { farePerSeat: response.data.fare, distanceKm: response.data.distanceKm } : null]
        } catch { return [route._id, null] }
      }))
      setFares(Object.fromEntries(fareEntries))
      if (trips.length === 0) setMessage('No scheduled trips with an active Bus, verified assigned Driver and available seats were found. Eligibility and GPS rules are enforced by the backend.')
      else if (!matchingCodes.size) setMessage('No matching Route found.')
    } catch (error) { setMessage(getApiError(error)) }
  }

  async function openBooking(item) {
    setBookingMessage('')
    setBookingDetails(null)
    setBooking(item)
    try {
      const result = await loadPassengerTrip({ tripId: item.trip._id, origin: origin.stopCode, destination: destination.stopCode }).unwrap()
      setBookingDetails(result?.data || null)
    } catch (error) {
      setBookingMessage(getApiError(error))
    }
  }

  async function submitBooking(event) {
    event.preventDefault()
    if (!booking || !bookingDetails || !origin || !destination) return
    const form = new FormData(event.currentTarget)
    const seatCount = Number(form.get('seatCount'))
    if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > 20 || seatCount > bookingDetails.availableSeats) {
      setBookingMessage(`Choose between 1 and ${Math.min(20, bookingDetails.availableSeats || 0)} available seats.`)
      return
    }
    setBookingMessage('')
    try {
      const result = await createBooking({ tripId: booking.trip._id, seatCount, origin: origin.stopCode, destination: destination.stopCode }).unwrap()
      setBookingMessage(`Booking confirmed: ${result?.data?.bookingReference || result?.data?._id || 'reference unavailable'}. Payment is not part of this booking API.`)
      setBooking(null)
      await passengerBookings.refetch()
      await scheduledSearch({ origin: origin.stopCode, destination: destination.stopCode, limit: 100 })
    } catch (error) {
      setBookingMessage(getApiError(error))
    }
  }

  async function cancelPassengerBooking(record) {
    if (!window.confirm(`Cancel booking ${record.bookingReference || record._id}?`)) return
    setBookingMessage('')
    try {
      await cancelBooking(record._id).unwrap()
      setBookingMessage('Booking cancelled.')
      await passengerBookings.refetch()
    } catch (error) { setBookingMessage(getApiError(error)) }
  }

  async function findActiveTrips() {
    setMessage(''); setActiveResults(null)
    if (!position || !placeDestination) { setMessage('Share your current location and select a destination from location results.'); return }
    try {
      const result = await activeTrips({ latitude: position.latitude, longitude: position.longitude, destinationLatitude: placeDestination.latitude, destinationLongitude: placeDestination.longitude }).unwrap()
      setActiveResults(result.data || [])
      if (!result.data?.length) setMessage('No buses matched this journey. The backend excludes buses with stale GPS, unavailable geometry, unverified Drivers, or no seats.')
    } catch (error) {
      setMessage(error?.status === 422 && error?.data?.matchStatus === 'unavailable_route_geometry' ? 'Active Trips exist, but verified route geometry is unavailable for reliable matching.' : getApiError(error))
    }
  }

  async function signOut() { try { await logout().unwrap() } catch { /* Clear local authentication even when the server is unavailable. */ } dispatch(clearSession()); navigate('/') }

  if (!user) return <section className="mx-auto grid w-full min-w-0 max-w-7xl items-center gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-12"><div className="min-w-0"><p className="text-sm font-bold uppercase text-[#c85e00]">Passenger journey</p><h1 className="mt-3 text-4xl font-black">Find a bus going your way.</h1><p className="mt-4 text-slate-600">Sign in to search verified Stops and eligible bus trips.</p><button onClick={() => navigate('/login')} className="primary-button mt-6">Log in to find a bus</button></div><div className="min-w-0"><img src="/opekkha_home.jpg" alt="Opekkha bus journey" className="h-auto max-h-64 w-full rounded-3xl object-contain shadow-lg sm:max-h-80 lg:max-h-[500px]" /></div></section>

  return <main className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6 sm:py-10">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-bold uppercase tracking-wider text-[#c85e00]">Passenger search</p><h1 className="mt-2 text-3xl font-black">Plan your trip, {user.name?.split(' ')[0] || 'there'}.</h1><p className="mt-2 text-slate-600">Choose master Stops to find scheduled Routes, Companies, Buses and Trips.</p></div><button onClick={signOut} disabled={logoutState.isLoading} className="rounded-xl border bg-white px-4 py-2.5 text-sm font-bold">{logoutState.isLoading ? 'Logging out…' : 'Log out'}</button></header>
    <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="grid gap-4 sm:grid-cols-2"><StopPicker label="Origin" value={origin} onSearch={setMasterSearch} onChange={(stop) => { setOrigin(stop); setScheduledResults(null); setMessage('') }} stops={masterStops} loading={stopState.isFetching} /><StopPicker label="Destination" value={destination} onSearch={setMasterSearch} onChange={(stop) => { setDestination(stop); setScheduledResults(null); setMessage('') }} stops={masterStops} loading={stopState.isFetching} disabledStopCode={origin?.stopCode} /></div>
      <button onClick={findScheduledTrips} disabled={scheduledState.isFetching || !origin || !destination} className="primary-button mt-5">{scheduledState.isFetching ? 'Searching trips…' : 'Search scheduled trips'}</button>
      {stopState.error && <p role="alert" className="mt-3 text-sm text-red-700">{getApiError(stopState.error)}</p>}{routesError && <p role="alert" className="mt-3 text-sm text-red-700">Route sequences could not be loaded: {getApiError(routesError)}</p>}
      {origin?.verificationStatus !== 'verified' && origin && <p className="mt-3 text-sm text-amber-800">Origin Stop verification is pending; it cannot be selected for search.</p>}
      {destination?.verificationStatus !== 'verified' && destination && <p className="mt-3 text-sm text-amber-800">Destination Stop verification is pending; it cannot be selected for search.</p>}
      {origin && destination && matchingRoutes.length > 0 && <div className="mt-5"><h2 className="font-bold">Routes in this direction ({matchingRoutes.length})</h2><div className="mt-2 flex flex-wrap gap-2">{matchingRoutes.map((route) => <span key={route._id} className="rounded-full bg-slate-100 px-3 py-1.5 text-sm">{route.routeNo} · {route.routeName}{route.geometryStatus !== 'complete' ? ' · geometry unavailable/incomplete' : ''}</span>)}</div>{matchingRoutes.some((route) => route.geometryStatus !== 'complete') && <p className="mt-2 text-sm text-amber-800">Some Routes lack complete road geometry. Scheduled search can still list trips; coordinate based active matching may not be available.</p>}</div>}
      {routesLoading && <p className="mt-3 text-sm text-slate-500">Loading Route sequences…</p>}
    </section>
    {message && <p role="status" className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">{message}</p>}
    {bookingMessage && <p role="status" className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">{bookingMessage}</p>}
    {scheduledResults && <section className="mt-7"><h2 className="mb-3 text-2xl font-black">Available trips</h2>{scheduledResults.length ? <div className="grid gap-3">{scheduledResults.map((item) => <TripCard key={item.trip?._id} item={item} fare={fares[item.route?._id] || (item.fare && !item.fare.isEstimated ? item.fare : null)} onBook={() => openBooking(item)} />)}</div> : <div className="rounded-2xl border border-dashed p-6"><p className="font-bold">No eligible Buses or Trips right now</p><p className="mt-1 text-sm text-slate-600">The backend only returns active Companies and Buses, verified assigned Drivers, future scheduled Trips and available seats. A fare is shown only when configured.</p></div>}</section>}
    {booking && <section className="mt-6 rounded-2xl border border-orange-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-[#c85e00]">Booking review</p><h2 className="mt-1 text-xl font-black">{booking.bus?.busName || 'Selected Bus'} · {booking.route?.routeName || booking.route?.routeNo}</h2></div><button type="button" className="rounded-xl border px-3 py-2 text-sm font-bold" onClick={() => setBooking(null)}>Close</button></div>{!bookingDetails && !bookingMessage && <p role="status" className="mt-3 text-sm text-slate-600">Loading authoritative trip availability and fare…</p>}{bookingMessage && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{bookingMessage}</p>}{bookingDetails && <><p className="mt-3 text-sm text-slate-600">{bookingDetails.availableSeats} seats available · {bookingDetails.fare ? `${money(bookingDetails.fare.farePerSeat)} per seat` : 'Fare unavailable; this trip cannot be booked until the backend provides a configured fare.'}</p><form onSubmit={submitBooking} className="mt-4 flex flex-wrap items-end gap-3"><label className="text-sm font-bold">Seats<input name="seatCount" type="number" min="1" max={Math.min(20, bookingDetails.availableSeats)} defaultValue="1" required className="field-input mt-1 w-32" /></label><button className="primary-button" disabled={createBookingState.isLoading || !bookingDetails.fare || bookingDetails.availableSeats < 1}>{createBookingState.isLoading ? 'Booking…' : 'Confirm booking'}</button></form><p className="mt-3 text-xs text-slate-500">The backend validates route order, fare, capacity, duplicate bookings and MongoDB transaction support. This confirms a booking only; no payment is collected.</p></>}</section>}
    <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div className="flex items-center justify-between gap-3"><h2 className="text-xl font-bold">My bookings</h2><button type="button" className="rounded-xl border px-3 py-2 text-sm font-bold" onClick={passengerBookings.refetch} disabled={passengerBookings.isFetching}>{passengerBookings.isFetching ? 'Refreshing…' : 'Refresh'}</button></div>{passengerBookings.error && <p role="alert" className="mt-3 text-sm text-red-700">{getApiError(passengerBookings.error)}</p>}{passengerBookings.isLoading ? <p className="mt-3 text-sm text-slate-500">Loading bookings…</p> : !passengerBookings.data?.data?.length ? <p className="mt-3 text-sm text-slate-500">No bookings found.</p> : <div className="mt-4 space-y-3">{passengerBookings.data.data.map((record) => <article key={record._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F7F6F2] p-3"><div className="min-w-0"><p className="break-all font-bold">{record.bookingReference} · {record.status}</p><p className="text-sm text-slate-600">{record.origin} → {record.destination} · {record.seatCount} seat(s) · {money(record.totalFare)}</p><p className="break-all text-xs text-slate-500">Trip {record.tripId?._id || record.tripId} · {record.tripId?.busId?.busNumber || 'Bus unavailable'} · {record.tripId?.routeId?.routeNo || 'Route unavailable'}</p></div><div className="flex gap-2"><button type="button" className="rounded-xl border px-3 py-2 text-sm font-bold" onClick={() => setBookingDetailsId(record._id)}>Details</button>{record.status === 'confirmed' && <button type="button" className="rounded-xl border border-red-200 px-3 py-2 text-sm font-bold text-red-800 disabled:opacity-50" disabled={cancelBookingState.isLoading} onClick={() => cancelPassengerBooking(record)}>Cancel booking</button>}</div></article>)}</div>}{bookingDetailsId && <div className="mt-4 rounded-xl border border-slate-200 p-4"><div className="flex items-center justify-between gap-2"><h3 className="font-bold">Booking details</h3><button type="button" className="rounded-lg border px-3 py-1.5 text-xs font-bold" onClick={() => setBookingDetailsId('')}>Close</button></div>{selectedBookingDetails.isFetching ? <p role="status" className="mt-2 text-sm">Loading booking details…</p> : selectedBookingDetails.error ? <p role="alert" className="mt-2 text-sm text-red-700">{getApiError(selectedBookingDetails.error)}</p> : (() => { const detail = selectedBookingDetails.data?.data; return detail && <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm"><dt className="font-bold text-slate-500">Reference</dt><dd className="break-all">{detail.bookingReference}</dd><dt className="font-bold text-slate-500">Status</dt><dd className="capitalize">{detail.status}</dd><dt className="font-bold text-slate-500">Journey</dt><dd>{detail.origin} → {detail.destination}</dd><dt className="font-bold text-slate-500">Fare</dt><dd>{detail.seatCount} seat(s) · {money(detail.totalFare)} total{detail.isEstimated ? ' · estimated' : ''}</dd><dt className="font-bold text-slate-500">Trip</dt><dd>{detail.tripId?.status || 'Trip unavailable'} · {detail.tripId?.busId?.busNumber || 'Bus unavailable'} · {detail.tripId?.routeId?.routeNo || 'Route unavailable'}</dd><dt className="font-bold text-slate-500">Schedule</dt><dd>{detail.tripId?.scheduledAt ? new Date(detail.tripId.scheduledAt).toLocaleString() : 'Not scheduled'}</dd></dl> })()}</div>}<p className="mt-3 text-xs text-slate-500">Bookings record reservation and fare details. The backend does not expose payment processing.</p></section>
    <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-bold">Optional: coordinate based active bus search</h2><p className="mt-1 text-sm text-slate-600">Uses your current GPS, a provider destination, complete Route geometry and fresh bus GPS.</p></div><button className="rounded-xl border px-3 py-2 text-sm font-bold" onClick={() => setGpsMode((v) => !v)}>{gpsMode ? 'Hide' : 'Show search'}</button></div>
      {gpsMode && <><div className="mt-4 flex flex-wrap items-center gap-3"><button onClick={requestGps} disabled={gpsStatus === 'loading'} className="rounded-xl bg-[#1C2333] px-4 py-3 font-bold text-white">{gpsStatus === 'loading' ? 'Locating…' : position ? 'Refresh GPS' : 'Share current location'}</button><span className="text-sm text-slate-600">{position ? `${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}` : 'Location has not been shared.'}</span></div>{gpsError && <p role="alert" className="mt-2 text-sm text-amber-800">{gpsError}</p>}
      <div className="relative mt-4"><label className="text-sm font-bold">Destination place</label><input value={query} onFocus={() => setSuggestionsOpen(true)} onChange={(e) => { setQuery(e.target.value); setPlaceDestination(null); setSuggestionsOpen(true) }} className="field-input mt-2" placeholder="Search a place" autoComplete="off" />{suggestionsOpen && (autocompleteState.currentData?.data?.places || []).length > 0 && <div className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-xl border bg-white p-2 shadow-xl">{autocompleteState.currentData.data.places.map((place, i) => <button type="button" key={place.placeCode || i} onClick={() => choosePlace({ ...place, sessionId: autocompleteState.currentData?.data?.sessionId })} className="block w-full rounded-lg p-2 text-left hover:bg-orange-50">{place.name || place.address || 'Place'} <span className="text-xs text-slate-500">{place.address || ''}</span></button>)}</div>}{detailsState.isFetching && <p className="mt-2 text-sm text-slate-500">Confirming place coordinates…</p>}{placeDestination && <p className="mt-2 text-sm text-green-800">Selected: {placeDestination.name}</p>}</div>
      <button onClick={findActiveTrips} disabled={activeState.isFetching || !position || !placeDestination} className="primary-button mt-4">{activeState.isFetching ? 'Finding active buses…' : 'Find active buses'}</button>{activeResults && <div className="mt-4"><p className="mb-2 font-bold">{activeResults.length ? `${activeResults.length} active options` : 'No eligible active buses found'}</p>{activeResults.map((item) => <TripCard key={item.trip?._id} item={{ ...item, trip: { ...item.trip, scheduledAt: item.trip?.startTime }, route: item.route }} fare={item.fare && !item.fare.isEstimated ? item.fare : null} onTrack={() => { if (item.trip?._id && item.bus?._id) navigate(`/tracking/${encodeURIComponent(item.trip._id)}/${encodeURIComponent(item.bus._id)}`, { state: { trip: item } }) }} />)}</div>}</>}
    </section>
  </main>
}




