import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { setSession } from '../app/authSlice'
import { getApiError, useGoogleLoginMutation, useLoginMutation } from '../services/api'

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID

export default function LoginPage() {
  const [login, { isLoading }] = useLoginMutation()
  const [googleLogin, { isLoading: isGoogleLoading }] = useGoogleLoginMutation()
  const [error, setError] = useState('')
  const [googleReady, setGoogleReady] = useState(false)
  const [googleLoadError, setGoogleLoadError] = useState(false)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const user = useSelector((state) => state.auth.user)
  const googleButtonRef = useRef(null)

  const handleGoogleCredential = useCallback(async (response) => {
    setError('')
    if (!response?.credential) {
      setError('Google did not return an ID token. Please try again.')
      return
    }

    try {
      const result = await googleLogin(response.credential).unwrap()
      dispatch(setSession(result))
      navigate(result.user?.role === 'admin' ? '/admin' : '/')
    } catch (cause) {
      setError(cause?.status === 409
        ? 'An account with this email already exists. Please log in with your existing email and password.'
        : getApiError(cause))
    }
  }, [dispatch, googleLogin, navigate])

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined

    let cancelled = false
    const initializeGoogleSignIn = () => {
      if (cancelled || !window.google?.accounts?.id || !googleButtonRef.current) return

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredential,
      })
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'rect',
        text: 'continue_with',
        width: Math.min(352, googleButtonRef.current.clientWidth || 352),
      })
      setGoogleReady(true)
    }

    const script = document.querySelector('script[data-google-identity]')
    const handleGoogleScriptError = () => setGoogleLoadError(true)
    if (window.google?.accounts?.id) {
      initializeGoogleSignIn()
    } else if (script) {
      script.addEventListener('load', initializeGoogleSignIn)
      script.addEventListener('error', handleGoogleScriptError)
    }

    return () => {
      cancelled = true
      script?.removeEventListener('load', initializeGoogleSignIn)
      script?.removeEventListener('error', handleGoogleScriptError)
    }
  }, [handleGoogleCredential])

  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace />

  async function submit(event) {
    event.preventDefault()
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      const result = await login({ email: form.get('email'), password: form.get('password') }).unwrap()
      dispatch(setSession(result))
      navigate(result.user?.role === 'admin' ? '/admin' : '/')
    } catch (cause) {
      setError(getApiError(cause))
    }
  }

  return <main className="grid min-h-screen place-items-center bg-[#F7F6F2] p-4 sm:p-6"><section className="auth-card w-full max-w-md rounded-3xl bg-white p-6 shadow-xl sm:p-9">
    <Link to="/" aria-label="Opekkha home" className="inline-flex max-w-full items-center gap-2"><img src="/opekkha-logo.png" alt="" className="h-9 w-12 shrink-0 rounded bg-[#F7F6F2] object-contain sm:h-10 sm:w-14" /><span className="text-lg font-black text-[#1C2333]">opekkha<span className="text-[#ff7f11]">.</span></span></Link><h1 className="mt-7 text-2xl font-black sm:mt-8 sm:text-3xl">Welcome back</h1><p className="mt-2 text-slate-500">Sign in to find a bus going your way.</p>
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <form className="mt-7 space-y-4" onSubmit={submit}><label className="field-label">Email<input required name="email" type="email" autoComplete="email" className="field-input" /></label><label className="field-label">Password<input required name="password" type="password" autoComplete="current-password" className="field-input" /></label><button disabled={isLoading || isGoogleLoading} className="primary-button w-full">{isLoading ? 'Signing in…' : 'Log in'}</button></form>
    <div className="my-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" /></div>
    {!GOOGLE_CLIENT_ID ? <p className="rounded-xl bg-slate-50 p-3 text-center text-sm text-slate-500">Google Sign-In is not configured.</p> : <>
      <div ref={googleButtonRef} className={`flex min-h-10 justify-center ${isGoogleLoading ? 'pointer-events-none opacity-60' : ''}`} />
      {!googleReady && !googleLoadError && <p role="status" className="mt-2 text-center text-xs text-slate-500">Loading Google Sign-In…</p>}
      {googleLoadError && <p role="alert" className="mt-2 text-center text-sm text-red-700">Google Sign-In could not load. Check your connection and try again.</p>}
      {isGoogleLoading && <p role="status" className="mt-2 text-center text-sm text-slate-600">Signing in with Google…</p>}
    </>}
    <p className="mt-5 text-sm text-slate-600">New to Opekkha? <Link className="font-bold text-[#c85e00]" to="/register">Create an account</Link></p>
  </section></main>
}
