import { useEffect, useState } from 'react'
import { apiRequest } from '../services/api.js'
import { strengthFor } from '../utils/utils.js'
import '../styles/AuthScreen.css'

export default function AuthScreen({ onLogin }) {
  const [captcha, setCaptcha] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [captchaAnswer, setCaptchaAnswer] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState(new URLSearchParams(location.search).has('reset') ? 'reset' : 'login')
  const [resetPassword, setResetPassword] = useState('')
  const [resetConfirm, setResetConfirm] = useState('')
  const resetToken = new URLSearchParams(location.search).get('reset')
  const strength = strengthFor(resetPassword)

  const refreshCaptcha = async () => {
    try {
      setCaptcha(await apiRequest('/auth/captcha', { method: 'POST' }))
      setCaptchaAnswer('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  useEffect(() => {
    if (mode !== 'login') return
    let active = true
    apiRequest('/auth/captcha', { method: 'POST' })
      .then((challenge) => {
        if (active) {
          setCaptcha(challenge)
          setCaptchaAnswer('')
        }
      })
      .catch((requestError) => { if (active) setError(requestError.message) })
    return () => { active = false }
  }, [mode])

  const submitLogin = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const session = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, captchaId: captcha?.id, captchaAnswer: Number(captchaAnswer) }),
      })
      await onLogin(session)
    } catch (requestError) {
      setError(requestError.message)
      await refreshCaptcha()
    } finally {
      setBusy(false)
    }
  }

  const submitRecovery = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await apiRequest('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) })
      setNotice('Si el correo está registrado, recibirás instrucciones para recuperar tu contraseña.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const submitReset = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    if (strength.level === 'weak') {
      setError('La contraseña debe ser intermedia o fuerte.')
      return
    }
    if (resetPassword !== resetConfirm) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setBusy(true)
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, password: resetPassword }),
      })
      setNotice('Contraseña actualizada. Ya puedes iniciar sesión.')
      setMode('login')
      history.replaceState({}, '', location.pathname)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const title = mode === 'reset' ? 'Crea una nueva contraseña' : mode === 'forgot' ? 'Recuperar acceso' : 'Bienvenido de nuevo'
  const subtitle = mode === 'reset'
    ? 'El enlace de recuperación vence en 15 minutos.'
    : mode === 'forgot'
      ? 'Te enviaremos instrucciones al correo registrado.'
      : 'Ingresa con tu cuenta de la clínica.'

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand"><span className="auth-tooth">✦</span><strong>sonrisa<span>.</span></strong><small>CLÍNICA DENTAL</small></div>
        <div className="eyebrow"><span className="eyebrow-line" />ACCESO SEGURO</div>
        <h1>{title}</h1>
        <p className="auth-subtitle">{subtitle}</p>

        {mode === 'login' && (
          <form onSubmit={submitLogin} className="auth-form">
            <label className="form-field"><span>Correo electrónico</span><input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label className="form-field"><span>Contraseña</span><input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            <div className="captcha-row">
              <label className="form-field"><span>Verificación: {captcha?.question || 'Cargando reto…'}</span><input type="number" inputMode="numeric" required value={captchaAnswer} onChange={(event) => setCaptchaAnswer(event.target.value)} /></label>
              <button type="button" className="icon-button captcha-refresh" aria-label="Cambiar CAPTCHA" onClick={refreshCaptcha}>↻</button>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            {notice && <p className="auth-notice" role="status">{notice}</p>}
            <button type="submit" className="button button-primary auth-submit" disabled={busy || !captcha}>{busy ? 'Ingresando…' : 'Iniciar sesión'}</button>
            <button type="button" className="auth-link" onClick={() => { setError(''); setNotice(''); setMode('forgot') }}>¿Olvidaste tu contraseña?</button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={submitRecovery} className="auth-form">
            <label className="form-field"><span>Correo electrónico</span><input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            {notice && <p className="auth-notice" role="status">{notice}</p>}
            <button type="submit" className="button button-primary auth-submit" disabled={busy}>{busy ? 'Enviando…' : 'Enviar instrucciones'}</button>
            <button type="button" className="auth-link" onClick={() => { setError(''); setNotice(''); setMode('login') }}>Volver al inicio de sesión</button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={submitReset} className="auth-form">
            {!resetToken && <p className="form-error">El enlace de recuperación no contiene un token válido.</p>}
            <label className="form-field"><span>Nueva contraseña</span><input type="password" autoComplete="new-password" minLength="8" required value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} /></label>
            {resetPassword && <div className="password-meter"><div className={`meter ${strength.level}`} /><small>{strength.label}</small></div>}
            <label className="form-field"><span>Confirmar contraseña</span><input type="password" autoComplete="new-password" required value={resetConfirm} onChange={(event) => setResetConfirm(event.target.value)} /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            {notice && <p className="auth-notice" role="status">{notice}</p>}
            <button type="submit" className="button button-primary auth-submit" disabled={busy || !resetToken}>{busy ? 'Guardando…' : 'Actualizar contraseña'}</button>
          </form>
        )}
      </section>
    </main>
  )
}
