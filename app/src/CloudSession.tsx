import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { cloud } from './lib/cloud'
import { Btn, Glass } from './components/ui'

export default function CloudSession({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const subscription = cloud?.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription?.data.subscription.unsubscribe()
  }, [])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!cloud || busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const result = await cloud.auth.signInWithPassword({
        email: String(form.get('email')).trim(), password: String(form.get('password')),
      })
      if (result.error) setError('Revisa el correo y la contraseña e inténtalo de nuevo.')
    } catch {
      setError('Comprueba que tienes conexión a Internet.')
    } finally {
      setBusy(false)
    }
  }

  if (session) return <div key={session.user.id}>{children}</div>
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-5 text-fg">
      <Glass className="w-full max-w-sm p-6">
        <h1 className="text-3xl font-semibold">Brisa</h1>
        {!cloud ? <p className="mt-4" role="alert">Falta configurar Supabase.</p>
        : session === undefined ? <p className="mt-4" role="status">Comprobando sesión…</p>
        : <form className="mt-5 grid gap-4" onSubmit={signIn}>
            <label className="grid gap-1.5">Correo
              <input className="rounded-xl border border-line bg-transparent p-3" name="email" type="email" autoComplete="username" required />
            </label>
            <label className="grid gap-1.5">Contraseña
              <input className="rounded-xl border border-line bg-transparent p-3" name="password" type="password" autoComplete="current-password" required />
            </label>
            {error && <p role="alert">{error}</p>}
            <Btn variant="primary" type="submit" disabled={busy}>{busy ? 'Entrando…' : 'Iniciar sesión'}</Btn>
          </form>}
      </Glass>
    </main>
  )
}

