import { useState } from 'react'
import { useBookingsQuery, useBookingQuery } from '../../services/api'
import { displayDate, displayId, formatMoney, getApiError } from './adminUtils'

const pageSize = 20
const statusOptions = [
  { value: '', label: 'All statuses' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'completed', label: 'Completed' },
]

function BookingCard({ booking }) {
  const reference = booking.bookingReference || displayId(booking._id)
  return <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="break-all text-xs font-bold uppercase tracking-wider text-slate-500">{reference}</p><h2 className="mt-1 break-words text-base font-black">{booking.origin || 'Origin unavailable'} <span className="text-[#ff7f11]">→</span> {booking.destination || 'Destination unavailable'}</h2></div><span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold capitalize text-slate-700">{booking.status || 'Unknown status'}</span></div>
    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-4"><div><dt className="text-xs text-slate-500">Passenger</dt><dd className="mt-1 break-all font-semibold">{displayId(booking.passengerId)}</dd></div><div><dt className="text-xs text-slate-500">Trip</dt><dd className="mt-1 break-all font-semibold">{displayId(booking.tripId)}</dd></div><div><dt className="text-xs text-slate-500">Seats</dt><dd className="mt-1 font-semibold">{booking.seatCount ?? '—'}</dd></div><div><dt className="text-xs text-slate-500">Fare per seat</dt><dd className="mt-1 font-semibold">{formatMoney(booking.farePerSeat)}</dd></div><div><dt className="text-xs text-slate-500">Total fare</dt><dd className="mt-1 font-semibold">{formatMoney(booking.totalFare)}</dd></div><div><dt className="text-xs text-slate-500">Distance</dt><dd className="mt-1 font-semibold">{booking.distanceKm == null ? '—' : `${booking.distanceKm} km`}{booking.isEstimated ? ' (estimated)' : ''}</dd></div><div className="col-span-2 sm:col-span-1 lg:col-span-2"><dt className="text-xs text-slate-500">Created</dt><dd className="mt-1 break-words font-semibold">{displayDate(booking.createdAt)}</dd></div></dl>
  </article>
}

export default function AdminBookingsPage() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const query = useBookingsQuery({ page, limit: pageSize, ...(status ? { status } : {}) })
  const detail = useBookingQuery(selectedId, { skip: !selectedId })
  const { data, error, isLoading, isFetching, refetch } = query
  const bookings = data?.data || []
  const pagination = data?.pagination

  function changeStatus(event) { setStatus(event.target.value); setPage(1) }

  return <div className="space-y-5 sm:space-y-7">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#c85e00]">Operations</p><h1 className="mt-2 text-2xl font-black sm:text-3xl">Booking management</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Authenticated administrators can view all bookings. The documented admin contract is read-only.</p></div><button onClick={refetch} disabled={isFetching} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold hover:border-[#ff7f11]">{isFetching ? 'Refreshing…' : 'Refresh'}</button></div>
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"><label className="flex flex-col gap-2 text-sm font-bold sm:flex-row sm:items-center">Filter by status<select value={status} onChange={changeStatus} className="min-w-44 rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-medium"><option value="">All statuses</option>{statusOptions.filter((option) => option.value).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label><p className="text-sm text-slate-500">{pagination ? `${pagination.total} booking${pagination.total === 1 ? '' : 's'} total` : 'Booking total unavailable'}</p></div>
    {error && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><p className="font-bold">Could not load bookings</p><p className="mt-1">{getApiError(error)}</p></div>}
    {isLoading && <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-600">Loading bookings…</div>}
    {!isLoading && !error && bookings.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center sm:p-12"><p className="font-bold">No bookings found</p><p className="mt-2 text-sm text-slate-500">There are no records for this status and page.</p></div>}
    {!isLoading && bookings.length > 0 && <><div className="grid gap-3 sm:gap-4">{bookings.map((booking) => <article key={booking._id || booking.bookingReference}><BookingCard booking={booking} /><button className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold" onClick={() => setSelectedId(booking._id)}>View full details</button></article>)}</div><div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-600">Page {pagination?.page ?? page} of {pagination?.pages ?? 1}</p><div className="flex gap-2"><button onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || isFetching} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold disabled:opacity-40">Previous</button><button onClick={() => setPage((current) => current + 1)} disabled={isFetching || page >= (pagination?.pages ?? 1)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold disabled:opacity-40">Next</button></div></div></>}
    {selectedId && <div role="dialog" aria-modal="true" aria-label="Booking details" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" onClick={() => setSelectedId('')}><section className="max-h-[85vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-5" onClick={(event) => event.stopPropagation()}><div className="flex justify-between gap-3"><h2 className="font-black">Booking details</h2><button className="rounded-lg border px-3 py-1" onClick={() => setSelectedId('')}>Close</button></div>{detail.isLoading?<p className="mt-4">Loading…</p>:detail.error?<p role="alert" className="mt-4 text-sm text-red-700">{getApiError(detail.error)}</p>:<pre className="mt-4 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-[#F7F6F2] p-3 text-xs">{JSON.stringify(detail.data?.data,null,2)}</pre>}</section></div>}
    {isFetching && !isLoading && <p role="status" className="text-right text-xs font-semibold text-slate-500">Updating booking list…</p>}
  </div>
}
