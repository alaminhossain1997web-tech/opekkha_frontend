import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { setSession } from '../app/authSlice'
import { getApiError, useLoginMutation } from '../services/api'

export default function LoginPage() {
  const [login, { isLoading }] = useLoginMutation()
  const [error, setError] = useState('')
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const user = useSelector((state) => state.auth.user)
  if (user) return <Navigate to="/" replace />

  async function submit(event) {
    event.preventDefault(); setError('')
    const form = new FormData(event.currentTarget)
    try {
      const result = await login({ email: form.get('email'), password: form.get('password') }).unwrap()
      dispatch(setSession(result)); navigate(result.user?.role === 'admin' ? '/admin' : '/')
    } catch (cause) { setError(getApiError(cause)) }
  }

  return <main className="grid min-h-screen place-items-center bg-[#F7F6F2] p-4 sm:p-6"><section className="auth-card w-full max-w-md rounded-3xl bg-white p-6 shadow-xl sm:p-9">
    <Link to="/" aria-label="Opekkha home" className="inline-flex max-w-full items-center gap-2"><img src="/opekkha-logo.png" alt="" className="h-9 w-12 shrink-0 rounded bg-[#F7F6F2] object-contain sm:h-10 sm:w-14" /><span className="text-lg font-black text-[#1C2333]">opekkha<span className="text-[#ff7f11]">.</span></span></Link><h1 className="mt-7 text-2xl font-black sm:mt-8 sm:text-3xl">Welcome back</h1><p className="mt-2 text-slate-500">Sign in to find a bus going your way.</p>
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <form className="mt-7 space-y-4" onSubmit={submit}><label className="field-label">Email<input required name="email" type="email" autoComplete="email" className="field-input" /></label><label className="field-label">Password<input required name="password" type="password" autoComplete="current-password" className="field-input" /></label><button disabled={isLoading} className="primary-button w-full">{isLoading ? 'Signing in…' : 'Log in'}</button></form>
    <p className="mt-5 text-sm text-slate-600">New to Opekkha? <Link className="font-bold text-[#c85e00]" to="/register">Create an account</Link></p>
  </section></main>
}
