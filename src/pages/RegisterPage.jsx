import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { getApiError, useRegisterMutation, useSendOtpMutation, useVerifyOtpMutation } from '../services/api'

export default function RegisterPage() {
  const user = useSelector((state) => state.auth.user)
  const [stage, setStage] = useState('register')
  const [email, setEmail] = useState('')
  const [register, registration] = useRegisterMutation()
  const [sendOtp, sending] = useSendOtpMutation()
  const [verifyOtp, verifying] = useVerifyOtpMutation()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const navigate = useNavigate()
  if (user) return <Navigate to="/" replace />

  async function createAccount(event) {
    event.preventDefault(); setError(''); setNotice('')
    const form = new FormData(event.currentTarget)
    const submittedEmail = String(form.get('email')).trim().toLowerCase()
    try {
      await register({ name: form.get('name'), email: submittedEmail, password: form.get('password') }).unwrap()
      setEmail(submittedEmail)
      setStage('verify')
      await sendOtp({ email: submittedEmail }).unwrap()
      setNotice('A verification code has been sent to your email. Check your inbox to continue.')
    } catch (cause) { setEmail(submittedEmail); setError(getApiError(cause)); if (cause?.status === 429) setStage('verify') }
  }

  async function verify(event) {
    event.preventDefault(); setError(''); setNotice('')
    const form = new FormData(event.currentTarget)
    try {
      const result = await verifyOtp({ email, otp: form.get('otp') }).unwrap()
      setNotice(result.message || 'Email verified. You can now log in.')
      window.setTimeout(() => navigate('/login', { state: { email } }), 900)
    } catch (cause) { setError(getApiError(cause)) }
  }

  async function resend() {
    setError(''); setNotice('')
    try { await sendOtp({ email }).unwrap(); setNotice('A new verification code has been sent to your email.') }
    catch (cause) { setError(getApiError(cause)) }
  }

  const busy = registration.isLoading || sending.isLoading || verifying.isLoading
  return <main className="grid min-h-screen place-items-center bg-[#F7F6F2] p-4 sm:p-6"><section className="auth-card w-full max-w-md rounded-3xl bg-white p-6 shadow-xl sm:p-9">
    <Link to="/" aria-label="Opekkha home" className="inline-flex max-w-full items-center gap-2"><img src="/opekkha-logo.png" alt="" className="h-9 w-12 shrink-0 rounded bg-[#F7F6F2] object-contain sm:h-10 sm:w-14" /><span className="text-lg font-black text-[#1C2333]">opekkha<span className="text-[#ff7f11]">.</span></span></Link><h1 className="mt-7 text-2xl font-black sm:mt-8 sm:text-3xl">{stage === 'register' ? 'Create your account' : 'Verify your email'}</h1>
    <p className="mt-2 text-slate-500">{stage === 'register' ? 'Start finding active buses for your journey.' : `Enter the six-digit code sent to ${email}.`}</p>
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}{notice && <p role="status" className="mt-5 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{notice}</p>}
    {stage === 'register' ? <form className="mt-7 space-y-4" onSubmit={createAccount}><label className="field-label">Name<input required name="name" autoComplete="name" className="field-input" /></label><label className="field-label">Email<input required name="email" type="email" autoComplete="email" className="field-input" /></label><label className="field-label">Password<input required name="password" minLength="8" type="password" autoComplete="new-password" className="field-input" /><span className="mt-1 block font-normal text-slate-500">Use at least 8 characters.</span></label><button disabled={busy} className="primary-button w-full">{busy ? 'Creating account…' : 'Create account'}</button></form> : <form className="mt-7 space-y-4" onSubmit={verify}><label className="field-label">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field-input" /></label><label className="field-label">Email verification code<input required name="otp" inputMode="numeric" pattern="[0-9]{6}" maxLength="6" autoComplete="one-time-code" className="field-input tracking-[0.35em]" /></label><button disabled={busy} className="primary-button w-full">{verifying.isLoading ? 'Verifying…' : 'Verify email'}</button><button type="button" disabled={busy} onClick={resend} className="w-full rounded-xl border border-slate-200 py-3 font-bold">{sending.isLoading ? 'Sending…' : 'Send a new code'}</button></form>}
    <p className="mt-5 text-sm text-slate-600">Already verified? <Link className="font-bold text-[#c85e00]" to="/login">Log in</Link></p>
  </section></main>
}
