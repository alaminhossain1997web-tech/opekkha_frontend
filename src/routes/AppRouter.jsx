import { useEffect } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import PassengerLayout from '../layouts/PassengerLayout'
import HomePage from '../pages/HomePage'
import LoginPage from '../pages/LoginPage'
import RegisterPage from '../pages/RegisterPage'
import AdminLayout from '../layouts/AdminLayout'
import AdminOverviewPage from '../pages/admin/AdminOverviewPage'
import AdminBookingsPage from '../pages/admin/AdminBookingsPage'
import AdminTrackingPage from '../pages/admin/AdminTrackingPage'
import PassengerTripTrackingPage from '../pages/PassengerTripTrackingPage'
import { AdminUsersPage, AdminCompaniesPage, AdminBusesPage, AdminTripsPage, AdminRoutesPage, AdminStopGpsPage } from '../pages/admin/AdminManagementPages'
import AdminDriversPage from '../pages/admin/AdminDriversPage'
import AdminMasterStopsPage from '../pages/admin/AdminMasterStopsPage'
import AdminRouteMasterPanel from '../pages/admin/AdminRouteMasterPanel'
import { clearSession, finishRestore, setSession } from '../app/authSlice'
import { useMeQuery } from '../services/api'

function HomeRedirect() {
  const user = useSelector((state) => state.auth.user)
  return user?.role === 'admin' ? <Navigate to="/admin" replace /> : <HomePage />
}

function RoleRoute({ role }) {
  const user = useSelector((state) => state.auth.user)
  const location = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace />
  return <Outlet />
}

function AuthEntry({ children }) {
  const user = useSelector((state) => state.auth.user)
  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace />
  return children
}

function SessionGate() {
  const dispatch = useDispatch()
  const initialized = useSelector((state) => state.auth.initialized)
  const { data, error, isFetching } = useMeQuery()

  useEffect(() => {
    if (data?.user) dispatch(setSession(data))
    if (error?.status === 401) dispatch(clearSession())
    if (!isFetching) dispatch(finishRestore())
  }, [data, error, isFetching, dispatch])

  if (!initialized || isFetching) return <div className="grid min-h-screen place-items-center bg-[#F7F6F2] text-[#1C2333]">Restoring your session…</div>
  return <BrowserRouter><Routes>
    <Route element={<PassengerLayout />}><Route path="/" element={<HomeRedirect />} /></Route>
    <Route element={<RoleRoute role="user" />}><Route element={<PassengerLayout />}><Route path="/tracking/:tripId/:busId" element={<PassengerTripTrackingPage />} /></Route></Route>
    <Route path="/login" element={<AuthEntry><LoginPage /></AuthEntry>} />
    <Route path="/register" element={<AuthEntry><RegisterPage /></AuthEntry>} />
    <Route element={<RoleRoute role="admin" />}>
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminOverviewPage />} />
        <Route path="bookings" element={<AdminBookingsPage />} />
        <Route path="tracking" element={<AdminTrackingPage />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="companies" element={<AdminCompaniesPage />} />
        <Route path="buses" element={<AdminBusesPage />} />
        <Route path="drivers" element={<AdminDriversPage />} />
        <Route path="trips" element={<AdminTripsPage />} />
        <Route path="routes" element={<AdminRoutesPage />} />
        <Route path="stop-gps" element={<AdminStopGpsPage />} />
        <Route path="master-stops" element={<AdminMasterStopsPage />} />
        <Route path="route-master" element={<AdminRouteMasterPanel />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></BrowserRouter>
}

export default SessionGate
