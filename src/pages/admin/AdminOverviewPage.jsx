import { Link } from 'react-router-dom'
import { useAdminUsersQuery, useAdminCompaniesQuery, useBusesQuery, useDriversQuery, useTripsQuery, useBookingsQuery, getApiError } from '../../services/api'

const modules = [
  ['Bookings','/admin/bookings','Read all bookings; filter by status and paginate.'],
  ['Users','/admin/users','Search accounts and change roles.'],
  ['Companies','/admin/companies','Create, edit, assign owners and deactivate.'],
  ['Buses','/admin/buses','Create, edit and deactivate fleet records.'],
  ['Drivers','/admin/drivers','Create profiles, verify, assign buses and deactivate.'],
  ['Trips','/admin/trips','Schedule, inspect, complete and cancel trips.'],
  ['Routes & stops','/admin/routes','Browse route data, ordered stops and geometry.'],
  ['Stop GPS review','/admin/stop-gps','Verify stop coordinates on the backend configured route.'],
  ['Live tracking','/admin/tracking','REST tracking snapshots and Socket.IO subscriptions.'],
]

export default function AdminOverviewPage() {
  const queries = [useBookingsQuery({page:1,limit:1}),useAdminUsersQuery({page:1,limit:1}),useAdminCompaniesQuery({page:1,limit:1,includeInactive:true}),useBusesQuery({page:1,limit:1}),useDriversQuery({page:1,limit:1}),useTripsQuery({page:1,limit:1})]
  const labels=['Bookings','Users','Companies','Buses','Drivers','Trips']
  const unavailable=queries.find(x=>x.error)
  return <div className="space-y-6 sm:space-y-8"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#c85e00]">Overview</p><h1 className="mt-2 text-2xl font-black sm:text-3xl">Admin dashboard</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Counts below come from each backend list’s pagination metadata. The backend does not expose an aggregate admin statistics endpoint.</p></div>
    {unavailable&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">Some dashboard counts could not load: {getApiError(unavailable.error)}</div>}
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{queries.map((q,i)=><article key={labels[i]} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-sm font-semibold text-slate-500">{labels[i]}</p><p className="mt-2 text-3xl font-black">{q.isLoading?'…':q.error?'—':q.data?.pagination?.total??'—'}</p><p className="mt-1 text-xs text-slate-500">Live count from backend list endpoint</p></article>)}</section>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{modules.map(([name,to,description])=><Link key={to} to={to} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#ff7f11]"><h2 className="font-black">{name}<span className="ml-2 text-[#ff7f11]">→</span></h2><p className="mt-2 text-sm leading-6 text-slate-600">{description}</p></Link>)}</section>
  </div>
}
