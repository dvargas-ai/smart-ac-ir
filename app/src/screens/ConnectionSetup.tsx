import { useState } from 'react'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import { Btn, Glass, Spinner } from '../components/ui'
import { useApp } from '../store'
import { cloud } from '../lib/cloud'

export default function ConnectionSetup({ onContinue, onBack }: {
  onContinue: () => void
  onBack?: () => void
}) {
  const { connection, snapshot, canCommand, refreshConnection } = useApp()
  const [checking, setChecking] = useState(false)
  const serverOnline = connection === 'online'
  const simulated = snapshot?.device.adapter === 'simulated'
  const deviceOnline = serverOnline && snapshot?.device.online
  const waiting = checking || connection === 'loading'
  const title = canCommand ? (simulated ? 'Simulador disponible' : 'Tu aire está listo para controlar') : 'Conecta Brisa'
  const description = canCommand ? (simulated
    ? 'Esta instalación está en modo de demostración. El control real se activa al vincular el ESP32 en la PC.'
    : 'El ESP32 está en línea. Ya puedes enviar órdenes de encendido, temperatura, modo y ventilador.')
    : !serverOnline
      ? cloud ? 'Comprueba tu conexión a Internet y que tu cuenta tenga un ESP32 vinculado.'
        : 'Conecta este teléfono al mismo Wi‑Fi que la PC y comprueba que Brisa esté abierta allí.'
      : !deviceOnline
        ? cloud ? 'Comprueba que el ESP32 esté alimentado y que tenga Internet en casa.'
          : 'Brisa responde. Enchufa el ESP32 o usa «Brisa · Vincular ESP32» en la PC si aún falta configurarle el Wi‑Fi.'
        : 'El ESP32 está en línea y está sincronizando los límites de control.'

  async function check() {
    setChecking(true)
    try { await refreshConnection() }
    catch { /* El estado de conexión muestra qué revisar. */ }
    finally { setChecking(false) }
  }

  return (
    <div className="absolute inset-0 z-10 overflow-y-auto px-6 pb-[max(env(safe-area-inset-bottom),28px)] pt-[max(env(safe-area-inset-top),24px)]">
      <div className="mx-auto flex min-h-full max-w-sm flex-col justify-center gap-5">
        {onBack && <Btn icon="chevL" size="sm" className="self-start" onClick={onBack}>Volver</Btn>}
        <Logo size={58} />
        <div>
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.035em]">{title}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-fg2">{description}</p>
        </div>
        <Glass className="space-y-3 p-4">
          <div role="status" aria-live="polite" className="space-y-3 text-sm">
            <ConnectionRow label={cloud ? 'Supabase' : 'Servidor Brisa'} value={serverOnline ? 'Conectado' : waiting ? 'Comprobando' : 'Sin conexión'} ready={serverOnline} />
            <ConnectionRow label={simulated ? 'Simulador' : 'ESP32'} value={deviceOnline ? (canCommand ? 'En línea' : 'Sincronizando') : 'Sin confirmar'} ready={!!deviceOnline} />
          </div>
        </Glass>
        {cloud && <Btn variant="ghost" onClick={() => { void cloud?.auth.signOut() }}>Cerrar sesión</Btn>}
        {canCommand ? <Btn variant="primary" size="lg" className="w-full" onClick={onContinue}>Ir a Control</Btn>
          : <Btn variant="primary" size="lg" className="w-full" disabled={waiting} icon={waiting ? undefined : 'refresh'} onClick={() => void check()}>
              {waiting ? <><Spinner /> Comprobando conexión…</> : 'Comprobar conexión'}
            </Btn>}
      </div>
    </div>
  )
}

function ConnectionRow({ label, value, ready }: { label: string; value: string; ready: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-fg">{label}</span>
      <span className={`flex items-center gap-1.5 ${ready ? 'text-ok' : 'text-fg2'}`}>
        <Icon name={ready ? 'check' : 'wifiOff'} size={15} />{value}
      </span>
    </div>
  )
}
