import { useState } from 'react'
import { getApiError, useMasterStopsQuery, useVerifyMasterStopMutation } from '../../services/api'

const inputClass = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#ff7f11] focus:ring-2 focus:ring-orange-100'
const buttonClass = 'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold hover:border-[#ff7f11] disabled:cursor-not-allowed disabled:opacity-50'
const EMPTY_STOPS = []

function pointText(location) {
  const point = location?.coordinates
  return Array.isArray(point) && point.length === 2 ? `${point[0]}, ${point[1]}` : null
}

function validPoint(value) {
  const coordinates = value.split(',').map((part) => Number(part.trim()))
  if (coordinates.length !== 2 || !coordinates.every(Number.isFinite)) return null
  const [longitude, latitude] = coordinates
  if (longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) return null
  return coordinates
}

export default function AdminMasterStopsPage() {
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [selectedCode, setSelectedCode] = useState('')
  const [coordinateDrafts, setCoordinateDrafts] = useState({})
  const [sourceDrafts, setSourceDrafts] = useState({})
  const [feedback, setFeedback] = useState(null)
  const query = useMasterStopsQuery({ page, limit: 20, ...(search ? { search } : {}) })
  const [verifyStop, verifyState] = useVerifyMasterStopMutation()
  const stops = query.data?.data || EMPTY_STOPS
  const selected = stops.find((stop) => stop.stopCode === selectedCode) || stops[0] || null
  const coordinates = selected ? (coordinateDrafts[selected.stopCode] ?? pointText(selected.location) ?? '') : ''
  const source = selected ? (sourceDrafts[selected.stopCode] || '') : ''

  async function submitSearch(event) {
    event.preventDefault()
    setPage(1)
    setSelectedCode('')
    setSearch(searchInput.trim())
    setFeedback(null)
  }

  async function verifySelected(event) {
    event.preventDefault()
    if (!selected || selected.verificationStatus !== 'pending') return
    const point = validPoint(coordinates)
    if (!point) {
      setFeedback({ type: 'error', text: 'Enter valid coordinates in [longitude, latitude] order and within geographic ranges.' })
      return
    }
    if (!source.trim()) {
      setFeedback({ type: 'error', text: 'Enter the verification source.' })
      return
    }
    const confirmed = window.confirm(`Verify ${selected.stopCode} (${selected.nameEn}) at [longitude, latitude] ${point.join(', ')}? The backend accepts these coordinates as the verified Stop location. Confirm they match the supplied source data.`)
    if (!confirmed) return
    setFeedback(null)
    try {
      await verifyStop({ stopCode: selected.stopCode, body: { coordinates: point, source: source.trim(), confirm: true } }).unwrap()
      setFeedback({ type: 'success', text: `${selected.stopCode} is now verified.` })
    } catch (error) {
      setFeedback({ type: 'error', text: getApiError(error) })
    }
  }

  const pagination = query.data?.pagination

  return <div className="space-y-5">
    <header>
      <p className="text-xs font-bold uppercase tracking-[.18em] text-[#c85e00]">Administration</p>
      <h1 className="mt-2 text-2xl font-black sm:text-3xl">MasterStop verification</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Review the documented Stop catalog and verify pending records. The list API returns coordinates for verified Stops only; for a pending Stop, enter its existing source coordinates unchanged before submitting.</p>
    </header>

    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end" onSubmit={submitSearch}>
        <label className="text-sm font-bold">Search Stop code or name<input className={inputClass} value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Code, Bangla or English name" /></label>
        <button className="rounded-xl bg-[#ff7f11] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50" type="submit" disabled={query.isFetching}>{query.isFetching ? 'Searching…' : 'Search'}</button>
        <button className={buttonClass} type="button" onClick={() => query.refetch()} disabled={query.isFetching}>{query.isFetching ? 'Refreshing…' : 'Refresh'}</button>
      </form>
    </section>

    {query.error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{getApiError(query.error)}</div>}
    {feedback && <p role={feedback.type === 'error' ? 'alert' : 'status'} className={`rounded-xl p-3 text-sm ${feedback.type === 'error' ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800'}`}>{feedback.text}</p>}

    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)]">
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="MasterStop list">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="font-black">Stops</h2><span className="text-xs text-slate-500">Page {pagination?.page || page} of {pagination?.pages || 1} · {pagination?.total ?? 0} records</span></div>
        {query.isLoading ? <p role="status" className="py-8 text-center text-sm text-slate-600">Loading Stops…</p> : !stops.length ? <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">No Stops match this search.</p> : <div className="space-y-2">{stops.map((stop) => <button key={stop.stopCode} type="button" onClick={() => { setSelectedCode(stop.stopCode); setFeedback(null) }} className={`w-full rounded-xl border p-3 text-left ${selected?.stopCode === stop.stopCode ? 'border-[#ff7f11] bg-orange-50' : 'border-slate-200 bg-slate-50 hover:border-slate-300'}`}>
          <span className="flex flex-wrap items-center justify-between gap-2"><strong className="break-words">{stop.stopCode} · {stop.nameEn}</strong><span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${stop.verificationStatus === 'verified' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>{stop.verificationStatus}</span></span>
          <span className="mt-1 block text-sm text-slate-600">{stop.name}</span>
          {stop.verificationFlags?.length > 0 && <span className="mt-2 block text-xs text-amber-800">Review flags: {stop.verificationFlags.join(', ')}</span>}
        </button>)}</div>}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm"><button className={buttonClass} disabled={page <= 1 || query.isFetching} onClick={() => setPage((value) => value - 1)}>Previous</button><button className={buttonClass} disabled={query.isFetching || page >= (pagination?.pages || 1)} onClick={() => setPage((value) => value + 1)}>Next</button></div>
      </section>

      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Selected Stop details">
        <h2 className="font-black">Stop details</h2>
        {!selected ? <p className="mt-4 text-sm text-slate-600">Select a Stop to review its available details.</p> : <>
          <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm"><dt className="font-bold text-slate-500">Stop code</dt><dd className="break-all">{selected.stopCode}</dd><dt className="font-bold text-slate-500">English name</dt><dd>{selected.nameEn}</dd><dt className="font-bold text-slate-500">Bangla name</dt><dd>{selected.name}</dd><dt className="font-bold text-slate-500">Status</dt><dd className="capitalize">{selected.verificationStatus}</dd><dt className="font-bold text-slate-500">Coordinates</dt><dd className="break-all">{pointText(selected.location) || 'Not returned for pending Stops by the documented API'}</dd></dl>
          {selected.verificationFlags?.length > 0 && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Flags: {selected.verificationFlags.join(', ')}</p>}
          {selected.verificationStatus === 'pending' ? <form className="mt-5 space-y-3 border-t border-slate-100 pt-4" onSubmit={verifySelected}>
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">The API does not return this pending Stop’s existing coordinates. Use the supplied master data as the source and enter the original [longitude, latitude] values unchanged. Verification will save the submitted point.</p>
            <label className="block text-sm font-bold">Existing coordinates [longitude, latitude]<input className={inputClass} inputMode="decimal" value={coordinates} onChange={(event) => setCoordinateDrafts((current) => ({ ...current, [selected.stopCode]: event.target.value }))} placeholder="90.366, 23.8105" required /></label>
            <label className="block text-sm font-bold">Verification source<input className={inputClass} value={source} onChange={(event) => setSourceDrafts((current) => ({ ...current, [selected.stopCode]: event.target.value }))} placeholder="Source used to confirm the supplied coordinates" required /></label>
            <button className="w-full rounded-xl bg-[#ff7f11] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50" disabled={verifyState.isLoading}>{verifyState.isLoading ? 'Verifying…' : 'Verify Stop'}</button>
          </form> : <p className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">This Stop is verified. The documented API does not support editing or re-verifying verified Stop coordinates.</p>}
        </>}
      </section>
    </div>
  </div>
}
