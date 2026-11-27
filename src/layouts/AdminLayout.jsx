import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { clearSession } from '../app/authSlice'
import { useLogoutMutation } from '../services/api'

const navItems = [
  { to: '/admin', label: 'Overview', end: true, mark: 'OV' },
  { to: '/admin/bookings', label: 'Bookings', mark: 'BK' },
  { to: '/admin/tracking', label: 'Live tracking', mark: 'LT' },
  { to: '/admin/users', label: 'Users', mark: 'US' },
  { to: '/admin/companies', label: 'Companies', mark: 'CO' },
  { to: '/admin/buses', label: 'Buses', mark: 'BU' },
  { to: '/admin/drivers', label: 'Drivers', mark: 'DR' },
  { to: '/admin/trips', label: 'Trips', mark: 'TR' },
  { to: '/admin/routes', label: 'Routes & stops', mark: 'RT' },
  { to: '/admin/stop-gps', label: 'Stop GPS review', mark: 'GPS' },
  { to: '/admin/master-stops', label: 'MasterStop verification', mark: 'MS' },
  { to: '/admin/route-master', label: 'Route Master', mark: 'RM' },
]

function Navigation({ mobile = false, onNavigate }) {
  return navItems.map((item) => (
    <NavLink key={item.to} to={item.to} end={item.end} onClick={onNavigate}
      className={({ isActive }) => `flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${isActive ? 'bg-[#ff7f11] text-white' : 'text-[#d7dbe4] hover:bg-white/10'} ${mobile ? 'px-3' : 'w-full'}`}>
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-[10px] font-black tracking-wide">{item.mark}</span>
      <span>{item.label}</span>
    </NavLink>
  ))
}

export default function AdminLayout() {
  const user = useSelector((state) => state.auth.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [logout, { isLoading }] = useLogoutMutation()
  const [logoutError, setLogoutError] = useState('')

  async function signOut() {
    setLogoutError('')
    try { await logout().unwrap() } catch { setLogoutError('The server could not confirm logout. Your local session has been cleared.') }
    dispatch(clearSession())
    navigate('/login', { replace: true })
  }

  return <div className="min-h-screen bg-[#F7F6F2] text-[#1C2333] md:grid md:grid-cols-[228px_minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)]">
    <aside className="sticky top-0 hidden h-screen min-h-0 flex-col bg-[#1C2333] px-4 py-6 text-white md:flex lg:px-5">
      <Link to="/admin" className="flex items-center gap-3 px-2" aria-label="Opekkha admin home">
        <img src="/opekkha-logo.png" alt="" className="size-11 shrink-0 rounded-lg bg-white object-contain" />
        <span className="text-lg font-black">opekkha<span className="text-[#ff7f11]">.</span><span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-300">Admin</span></span>
      </Link>
      <p className="mb-2 mt-10 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Workspace</p>
      <nav aria-label="Admin workspace" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto"><Navigation /></nav>
      <div className="mt-auto rounded-2xl border border-white/10 bg-white/5 p-4"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Signed in as</p><p className="mt-2 break-words text-sm font-semibold">{user?.name || 'Administrator'}</p><p className="mt-1 break-all text-xs text-slate-400">{user?.email}</p></div>
    </aside>
    <div className="min-w-0">
      <header className="border-b border-slate-200 bg-white">
        <div className="flex min-h-16 items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/admin" className="flex min-w-0 items-center gap-2 md:hidden"><img src="/opekkha-logo.png" alt="" className="size-9 shrink-0 rounded-md bg-[#F7F6F2] object-contain" /><span className="truncate text-base font-black">opekkha<span className="text-[#ff7f11]">.</span><span className="ml-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">Admin</span></span></Link>
          <div className="hidden min-w-0 md:block"><p className="text-xs font-bold uppercase tracking-wider text-[#c85e00]">Opekkha administration</p><p className="mt-0.5 truncate text-sm text-slate-500">Manage documented booking and tracking operations</p></div>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3"><span className="hidden max-w-48 truncate text-sm font-semibold text-slate-600 sm:block">{user?.name}</span><button onClick={signOut} disabled={isLoading} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-[#1C2333] hover:border-[#ff7f11] hover:text-[#c85e00] sm:px-4 sm:text-sm">{isLoading ? 'Signing out…' : 'Sign out'}</button></div>
        </div>
        <nav aria-label="Admin navigation" className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-2 md:hidden"><Navigation mobile /></nav>
      </header>
      <main className="mx-auto w-full min-w-0 max-w-[1500px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8 lg:py-9"><Outlet />{logoutError && <p role="alert" className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{logoutError}</p>}</main>
    </div>
  </div>
}
