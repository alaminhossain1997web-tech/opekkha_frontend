import { useState } from 'react'
import {
  useDriversQuery, useAdminUsersQuery, useAdminCompaniesQuery, useBusesQuery,
  useCreateDriverMutation, useUpdateDriverMutation, useDeactivateDriverMutation,
  useAssignDriverBusMutation, useUnassignDriverBusMutation, getApiError,
} from '../../services/api'
import { displayId } from './adminUtils'

const inputClass = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#ff7f11] focus:ring-2 focus:ring-orange-100'
const buttonClass = 'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold hover:border-[#ff7f11] disabled:opacity-50'
const primaryClass = 'rounded-xl bg-[#ff7f11] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#e96f05] disabled:opacity-50'

function Modal({ title, children, onClose }) {
  return <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/55 p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
    <section role="dialog" aria-modal="true" aria-labelledby="driver-action-title" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-[#c85e00]">Driver management</p><h2 id="driver-action-title" className="mt-1 text-xl font-black">{title}</h2></div><button type="button" className={buttonClass} onClick={onClose}>Close</button></div>
      {children}
    </section>
  </div>
}

export default function AdminDriversPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState(null)
  const [feedback, setFeedback] = useState('')
  const [dialogError, setDialogError] = useState('')
  const drivers = useDriversQuery({ page, limit: 20, ...(search ? { search } : {}) })
  const users = useAdminUsersQuery({ page: 1, limit: 100, role: 'user' })
  const companies = useAdminCompaniesQuery({ page: 1, limit: 100 })
  const buses = useBusesQuery({ page: 1, limit: 100 })
  const [create, createState] = useCreateDriverMutation()
  const [update, updateState] = useUpdateDriverMutation()
  const [deactivate, deactivateState] = useDeactivateDriverMutation()
  const [assign, assignState] = useAssignDriverBusMutation()
  const [unassign, unassignState] = useUnassignDriverBusMutation()
  const busy = updateState.isLoading || deactivateState.isLoading || assignState.isLoading || unassignState.isLoading

  async function run(operation, successText) {
    setDialogError('')
    try { await operation.unwrap(); setFeedback(successText); setDialog(null) }
    catch (error) { setDialogError(getApiError(error)) }
  }

  async function createDriver(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = { userId: form.get('userId'), companyId: form.get('companyId'), licenseNumber: form.get('licenseNumber'), phone: form.get('phone') }
    try { await create(body).unwrap(); setFeedback('Driver profile created.'); event.currentTarget.reset() }
    catch (error) { setFeedback(getApiError(error)) }
  }

  async function submitDialog(event) {
    event.preventDefault()
    const driver = dialog.driver
    const form = new FormData(event.currentTarget)
    if (dialog.type === 'verification') return run(update({ id: driver._id, body: { verificationStatus: form.get('verificationStatus') } }), 'Driver verification status updated.')
    if (dialog.type === 'edit') return run(update({ id: driver._id, body: { licenseNumber: form.get('licenseNumber'), phone: form.get('phone') } }), 'Driver details updated.')
    if (dialog.type === 'assign') return run(assign({ id: driver._id, busId: form.get('busId') }), 'Bus assigned to driver.')
    if (dialog.type === 'unassign') return run(unassign(driver._id), 'Bus unassigned from driver.')
    if (dialog.type === 'deactivate') return run(deactivate(driver._id), 'Driver profile deactivated.')
    if (dialog.type === 'reactivate') return run(update({ id: driver._id, body: { isActive: true } }), 'Driver profile reactivated.')
  }

  function open(type, driver) { setDialogError(''); setDialog({ type, driver }) }
  const activeCompanies = companies.data?.data?.filter(company => company.isActive) || []
  const availableBuses = buses.data?.data?.filter(bus => bus.isActive && String(bus.companyId?._id || bus.companyId) === String(dialog?.driver?.companyId?._id || dialog?.driver?.companyId)) || []
  const modalTitles = { verification: 'Change verification status', edit: 'Edit driver details', assign: 'Assign a bus', unassign: 'Unassign bus', deactivate: 'Deactivate driver', reactivate: 'Reactivate driver' }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#c85e00]">Administration</p><h1 className="mt-2 text-2xl font-black sm:text-3xl">Driver management</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Manage driver profiles, verification, and bus assignments using the backend-supported admin operations.</p></div><button className={buttonClass} onClick={drivers.refetch} disabled={drivers.isFetching}>{drivers.isFetching ? 'Refreshing…' : 'Refresh'}</button></header>
    {feedback && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{feedback}</p>}
    {(drivers.error || users.error || companies.error || buses.error) && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{getApiError(drivers.error || users.error || companies.error || buses.error)}</p>}
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><h2 className="font-black">Create driver profile</h2><p className="mt-1 text-sm text-slate-600">Select an existing user and active company. New driver profiles start with backend defaults, including pending verification.</p><form onSubmit={createDriver} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm font-bold">Existing verified user<select name="userId" required className={inputClass}><option value="">Choose user</option>{users.data?.data?.filter(user => user.emailVerified).map(user => <option key={user._id} value={user._id}>{user.name} · {user.email}</option>)}</select></label>
      <label className="text-sm font-bold">Active company<select name="companyId" required className={inputClass}><option value="">Choose company</option>{activeCompanies.map(company => <option key={company._id} value={company._id}>{company.name}</option>)}</select></label>
      <label className="text-sm font-bold">License number<input name="licenseNumber" required className={inputClass}/></label><label className="text-sm font-bold">Phone<input name="phone" required className={inputClass}/></label>
      <button className={primaryClass} disabled={createState.isLoading}>{createState.isLoading ? 'Creating…' : 'Create profile'}</button>
    </form>{createState.error && <p role="alert" className="mt-3 text-sm text-red-700">{getApiError(createState.error)}</p>}</section>
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><label className="block text-sm font-bold">Search driver profiles<input className={inputClass} value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Name, email, license or phone"/></label>
      {drivers.isLoading && <p className="mt-4 text-sm text-slate-500">Loading driver records…</p>}
      {!drivers.isLoading && !drivers.error && !drivers.data?.data?.length && <p className="mt-4 rounded-xl bg-[#F7F6F2] p-4 text-sm text-slate-600">No driver profiles match this search.</p>}
      <div className="mt-4 space-y-3">{drivers.data?.data?.map(driver => <article key={driver._id} className="flex min-w-0 flex-col gap-3 rounded-xl bg-[#F7F6F2] p-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="break-words font-bold">{driver.userId?.name || displayId(driver.userId)} · {driver.phone}</p><p className="break-all text-sm text-slate-600">{driver.userId?.email || 'Email unavailable'} · license {driver.licenseNumber}</p><p className="mt-1 break-words text-xs text-slate-500">{driver.companyId?.name || displayId(driver.companyId)} · {driver.isActive ? 'Active' : 'Inactive'} · {driver.isAvailable ? 'Available' : 'Assigned'} · verification: {driver.verificationStatus}</p><p className="mt-1 break-all text-[11px] text-slate-400">Driver ID: {driver._id}</p></div>
        <div className="flex flex-wrap gap-2"><button className={buttonClass} onClick={() => open('verification', driver)}>Verification</button><button className={buttonClass} onClick={() => open('edit', driver)}>Edit details</button>{driver.assignedBus ? <button className={buttonClass} onClick={() => open('unassign', driver)}>Unassign bus</button> : <button className={buttonClass} disabled={!driver.isActive || driver.verificationStatus !== 'verified'} onClick={() => open('assign', driver)}>Assign bus</button>}{driver.isActive ? <button className={buttonClass} onClick={() => open('deactivate', driver)}>Deactivate</button> : <button className={buttonClass} onClick={() => open('reactivate', driver)}>Reactivate</button>}</div>
      </article>)}</div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm"><span>Page {drivers.data?.pagination?.page || page} of {drivers.data?.pagination?.pages || 1} · {drivers.data?.pagination?.total ?? 0} drivers</span><div className="flex gap-2"><button className={buttonClass} disabled={page <= 1 || drivers.isFetching} onClick={() => setPage(page - 1)}>Previous</button><button className={buttonClass} disabled={drivers.isFetching || page >= (drivers.data?.pagination?.pages || 1)} onClick={() => setPage(page + 1)}>Next</button></div></div>
    </section>
    {dialog && <Modal title={modalTitles[dialog.type]} onClose={() => { if (!busy) { setDialog(null); setDialogError('') } }}>
      <p className="mt-3 break-words text-sm text-slate-600">{dialog.driver.userId?.name || dialog.driver.userId?.email || displayId(dialog.driver.userId)}</p>
      {dialogError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{dialogError}</p>}
      <form onSubmit={submitDialog} className="mt-4 space-y-4">
        {dialog.type === 'verification' && <><p className="text-sm text-slate-600">Choose one of the backend-supported verification statuses.</p><label className="block text-sm font-bold">Verification status<select name="verificationStatus" defaultValue={dialog.driver.verificationStatus || 'pending'} className={inputClass}><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select></label></>}
        {dialog.type === 'edit' && <><label className="block text-sm font-bold">License number<input name="licenseNumber" required defaultValue={dialog.driver.licenseNumber} className={inputClass}/></label><label className="block text-sm font-bold">Phone<input name="phone" required defaultValue={dialog.driver.phone} className={inputClass}/></label></>}
        {dialog.type === 'assign' && <><p className="text-sm leading-6 text-slate-600">Only active buses belonging to this driver’s company are listed. Backend still checks company, active status, verification, and current assignments.</p><label className="block text-sm font-bold">Company bus<select name="busId" required className={inputClass}><option value="">Choose bus</option>{availableBuses.map(bus => <option key={bus._id} value={bus._id}>{bus.busNumber} · {bus.busName}</option>)}</select></label>{availableBuses.length === 0 && <p className="text-sm text-amber-800">No active company buses are available in the loaded list.</p>}</>}
        {dialog.type === 'unassign' && <p className="text-sm leading-6 text-slate-600">Unassign bus {dialog.driver.assignedBus?.busNumber || displayId(dialog.driver.assignedBus)} from this driver? The backend will reject this if the driver has a started trip.</p>}
        {dialog.type === 'deactivate' && <p className="text-sm leading-6 text-slate-600">Deactivate this driver profile? Backend clears the bus assignment and availability. A driver with a started trip cannot be deactivated.</p>}
        {dialog.type === 'reactivate' && <p className="text-sm leading-6 text-slate-600">Reactivate this driver profile? Backend validation and assignment rules still apply.</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" className={buttonClass} disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className={dialog.type === 'deactivate' ? 'rounded-xl bg-red-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50' : primaryClass} disabled={busy || (dialog.type === 'assign' && availableBuses.length === 0)}>{busy ? 'Saving…' : dialog.type === 'deactivate' ? 'Confirm deactivation' : dialog.type === 'unassign' ? 'Confirm unassignment' : 'Save changes'}</button></div>
      </form>
    </Modal>}
  </div>
}
