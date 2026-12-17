import { useState, type ReactNode } from 'react'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import { Btn, Estimate, Glass, Pill, Segmented, Spinner, Tile, Toggle } from '../components/ui'
import { useApp } from '../store'

function Block({ n, title, intro, children }: { n: string; title: string; intro: string; children: ReactNode }) {
  return (
    <section className="grid gap-6 border-t border-line py-12 lg:grid-cols-[260px_1fr] lg:gap-12">
      <div>
        <div className="font-mono text-[12px] text-fg3">{n}</div>
        <h2 className="mt-2 text-[26px] font-semibold tracking-tight">{title}</h2>
        <p className="mt-2 text-[14.5px] leading-relaxed text-fg2">{intro}</p>
      </div>
      <div>{children}</div>
    </section>
  )
}

function Swatch({ v, name, role, hex }: { v: string; name: string; role: string; hex: string }) {
  return (
    <div className="overflow-hidden rounded-[22px] ring-1 ring-line">
      <div className="h-20" style={{ background: `var(${v})` }} />
      <div className="bg-fg/[0.03] p-3">
        <div className="text-[14px] font-semibold">{name}</div>
        <div className="mt-0.5 text-[12.5px] text-fg2">{role}</div>
        <div className="mt-1.5 font-mono text-[11px] text-fg3">
          {v} · {hex}
        </div>
      </div>
    </div>
  )
}

export default function StyleGuide() {
  const s = useApp()
  const [seg, setSeg] = useState<'a' | 'b' | 'c'>('a')
  const [tg, setTg] = useState(true)
  const [tile, setTile] = useState(true)
  const dark = s.dark

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div aria-hidden className="pointer-events-none fixed inset-0">
        <div className="anim-drift absolute -right-40 -top-40 h-[620px] w-[620px] rounded-full opacity-30 blur-[120px]" style={{ background: 'var(--atmo-warm)' }} />
        <div className="anim-drift2 absolute -left-40 top-1/3 h-[560px] w-[560px] rounded-full opacity-25 blur-[120px]" style={{ background: 'var(--atmo-cool)' }} />
      </div>
      <div className="relative mx-auto max-w-6xl px-6 pb-24 lg:px-10">
        <header className="sticky top-0 z-20 -mx-6 flex items-center justify-between px-6 py-4 backdrop-blur-xl lg:-mx-10 lg:px-10">
          <button type="button" onClick={() => s.setView('app')} className="flex h-11 items-center gap-1 text-[15px] text-ice">
            <Icon name="chevL" size={20} /> Volver a la app
          </button>
          <div className="w-[220px]">
            <Segmented
              label="Tema"
              size="sm"
              value={s.settings.theme === 'system' ? (dark ? 'dark' : 'light') : s.settings.theme}
              onChange={(v) => s.setSettings({ theme: v })}
              options={[
                { value: 'dark', label: 'Noche' },
                { value: 'light', label: 'Día' },
              ]}
            />
          </div>
        </header>

        <div className="py-12 lg:py-20">
          <div className="flex items-center gap-4">
            <Logo size={64} />
            <div className="font-mono text-[12px] text-fg3">BRISA · SISTEMA VISUAL 1.0</div>
          </div>
          <h1 className="mt-8 max-w-3xl text-[44px] font-semibold leading-[1.02] tracking-[-0.035em] lg:text-[64px]">
            Vidrio sobre una atmósfera que respira con tu habitación.
          </h1>
          <p className="mt-6 max-w-2xl text-[17px] leading-relaxed text-fg2">
            La interfaz es una lámina de vidrio líquido flotando sobre un fondo vivo: cálido ámbar cuando la habitación está lejos del objetivo, hielo cian cuando se acerca. Sobre ella, una regla inquebrantable: cada número dice de dónde viene.
          </p>
        </div>

        <Block n="01" title="Principios" intro="Tres decisiones que guían cada pantalla.">
          <div className="grid gap-3 md:grid-cols-3">
            {[
              ['eye', 'Procedencia visible', 'Pedido, enviado, medido y estimado nunca comparten color ni forma. Una estimación siempre lleva «≈» y su rango.'],
              ['moon', 'Noche primero', 'Fondo casi negro, sin blancos puros en áreas grandes, números finos y grandes. Legible a 30 cm con el brillo al mínimo.'],
              ['phone', 'Una mano, en la cama', 'Lo crítico vive en el tercio central e inferior. Botones ±, encendido y pestañas de 56–68 px. Mínimo absoluto 44 px.'],
            ].map(([i, t, d]) => (
              <Glass key={t} className="p-5">
                <Icon name={i} size={22} className="text-ice" />
                <div className="mt-4 text-[17px] font-semibold">{t}</div>
                <p className="mt-1.5 text-[14px] leading-relaxed text-fg2">{d}</p>
              </Glass>
            ))}
          </div>
        </Block>

        <Block n="02" title="Lenguaje de procedencia" intro="El corazón del sistema. Resuelve que el infrarrojo sea de una sola vía y que el compresor se infiera.">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Pedido', 'text-fg', <span className="h-3.5 w-3.5 rounded-full border-2 border-dashed border-current" />, '24°', 'Blanco + contorno discontinuo. Intención del usuario, aún sin emitir.'],
              ['Enviado', 'text-ice', <Icon name="ir" size={16} stroke={2} />, '24°', 'Hielo. Lo que el dispositivo emitió o escuchó del control remoto.'],
              ['Medido', 'text-warm', <span className="h-3.5 w-3.5 rounded-full bg-current" />, '27,1°', 'Ámbar (habitación) y azul (salida). Datos de sensores.'],
              ['Estimado', 'text-est', <span className="font-mono text-[16px]">≈</span>, '≈ 52 min', 'Lavanda + «≈» + rango p10–p90 + trama diagonal en gráficos.'],
            ].map(([t, c, g, v, d]) => (
              <Glass key={t as string} className="p-5">
                <div className={`flex items-center gap-2 ${c}`}>
                  {g}
                  <span className="label !text-current">{t}</span>
                </div>
                <div className={`tnum mt-4 text-[38px] font-light leading-none tracking-tight ${c}`}>{v}</div>
                <p className="mt-3 text-[13px] leading-relaxed text-fg2">{d}</p>
              </Glass>
            ))}
          </div>
          <Glass className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 p-5 text-[13.5px]">
            <span className="label">Estados de envío</span>
            <span className="text-fg2">Pendiente</span>
            <span className="flex items-center gap-2 text-ice">
              <Spinner /> Enviando
            </span>
            <span className="flex items-center gap-1.5 text-fg2">
              <Icon name="check" size={15} className="text-ice" stroke={2.2} /> Enviado
            </span>
            <span className="flex items-center gap-1.5 text-fg2">
              <Icon name="check" size={15} className="text-ok" stroke={2.2} /> Efecto detectado
            </span>
            <span className="flex items-center gap-1.5 text-warn">
              <Icon name="alert" size={15} /> Sin efecto
            </span>
            <span className="flex items-center gap-1.5 text-bad">
              <Icon name="cloudOff" size={15} /> No enviado
            </span>
          </Glass>
        </Block>

        <Block n="03" title="Color" intro="Tokens semánticos con variantes noche y día. Todos los textos cumplen WCAG AA (≥ 4,5:1) sobre su superficie.">
          <div className="label mb-3">Superficies</div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Swatch v="--bg" name="Fondo" role="Base de la atmósfera" hex={dark ? '#05080F' : '#E8ECF3'} />
            <Swatch v="--fg" name="Tinta" role="Texto principal" hex={dark ? '#EEF2FA' : '#0A1120'} />
            <Swatch v="--fg2" name="Tinta 2" role="Texto secundario · 10:1" hex={dark ? '#B6BFD2' : '#39465C'} />
            <Swatch v="--fg3" name="Tinta 3" role="Etiquetas · 5,6:1" hex={dark ? '#8691A8' : '#56627A'} />
          </div>
          <div className="label mb-3 mt-8">Datos y estado</div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Swatch v="--ice" name="Hielo" role="Enviado · acción · frío" hex={dark ? '#7FE3F0' : '#0A7486'} />
            <Swatch v="--warm" name="Ámbar" role="Medido · habitación" hex={dark ? '#FFB46B' : '#B04F0A'} />
            <Swatch v="--cold" name="Azul salida" role="Medido · salida de aire" hex={dark ? '#74A9FF' : '#2357D6'} />
            <Swatch v="--est" name="Lavanda" role="Estimado por modelo" hex={dark ? '#BBA8FF' : '#5F43CF'} />
            <Swatch v="--ok" name="Verde" role="Correcto · ahorro" hex={dark ? '#6EE7A8' : '#0C7A4B'} />
            <Swatch v="--warn" name="Miel" role="Atención · desactualizado" hex={dark ? '#FFD166' : '#8A5F00'} />
            <Swatch v="--bad" name="Coral" role="Error · sin conexión" hex={dark ? '#FF8A80' : '#C0352B'} />
            <div className="flex flex-col justify-end overflow-hidden rounded-[22px] p-3 ring-1 ring-line" style={{ background: 'linear-gradient(135deg, var(--atmo-warm), var(--atmo-deep) 55%, var(--atmo-cool))' }}>
              <div className="text-[14px] font-semibold text-white">Atmósfera</div>
              <div className="text-[12px] text-white/80">Mezcla según Δ habitación − objetivo</div>
            </div>
          </div>
        </Block>

        <Block n="04" title="Tipografía" intro="Geist para la interfaz, Geist Mono para etiquetas y valores técnicos. Números siempre tabulares.">
          <Glass className="divide-y divide-line overflow-hidden">
            {[
              ['Display', 'Geist 200 · 108/0.9 · −6 %', <span className="tnum text-[88px] font-[200] leading-[0.9] tracking-[-0.06em]">24°</span>],
              ['Lectura', 'Geist 200 · 72 · −5 %', <span className="tnum text-[56px] font-[200] leading-none tracking-[-0.05em] text-warm">27,1°</span>],
              ['Título', 'Geist 600 · 32 · −2,5 %', <span className="text-[32px] font-semibold tracking-[-0.025em]">Historial</span>],
              ['Encabezado', 'Geist 600 · 17', <span className="text-[17px] font-semibold">Enfría más lento de lo normal</span>],
              ['Cuerpo', 'Geist 400 · 15/1.45', <span className="text-[15px] text-fg2">La salida está 13,3° por debajo de la habitación.</span>],
              ['Etiqueta', 'Geist Mono 500 · 11 · +8 % · MAYÚS', <span className="label">Compresor · estimado</span>],
              ['Dato', 'Geist Mono 500 · 11', <span className="font-mono text-[11px] text-fg3">rango 39–72 min · intervalo 80 %</span>],
            ].map(([n, spec, ex]) => (
              <div key={n as string} className="grid items-center gap-2 p-5 md:grid-cols-[180px_1fr]">
                <div>
                  <div className="text-[14px] font-semibold">{n}</div>
                  <div className="font-mono text-[11px] text-fg3">{spec}</div>
                </div>
                <div className="min-w-0 truncate">{ex}</div>
              </div>
            ))}
          </Glass>
        </Block>

        <Block n="05" title="Vidrio y forma" intro="Una sola receta de vidrio: desenfoque 26 px, saturación 170 %, borde especular en degradado y sombra difusa. Radios concéntricos.">
          <div className="grid gap-3 md:grid-cols-3">
            <Glass className="flex h-40 flex-col justify-end p-5">
              <div className="text-[15px] font-semibold">Tarjeta · 28 px</div>
              <div className="font-mono text-[11px] text-fg3">.glass · rounded-[28px]</div>
            </Glass>
            <div className="glass flex h-40 flex-col justify-end rounded-[22px] p-5">
              <div className="text-[15px] font-semibold">Mosaico · 22 px</div>
              <div className="font-mono text-[11px] text-fg3">extras, escenas</div>
            </div>
            <div className="glass glass-strong flex h-40 flex-col justify-end rounded-t-[34px] p-5">
              <div className="text-[15px] font-semibold">Hoja · 34 px</div>
              <div className="font-mono text-[11px] text-fg3">.glass-strong · opaco 78 %</div>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-3 font-mono text-[11px] text-fg3 md:grid-cols-8">
            {[4, 8, 12, 16, 20, 24, 32, 48].map((n) => (
              <div key={n} className="text-center">
                <div className="mx-auto mb-2 rounded bg-ice/50" style={{ width: n, height: n }} />
                {n}
              </div>
            ))}
          </div>
          <p className="mt-3 text-[13px] text-fg3">Retícula de 4 px. Márgenes laterales 20 px; separación entre secciones 24 px; dentro de tarjetas 16–20 px.</p>
        </Block>

        <Block n="06" title="Componentes" intro="Piezas reales de la app, interactivas.">
          <div className="grid gap-3 md:grid-cols-2">
            <Glass className="space-y-4 p-5">
              <div className="label">Botones</div>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary">Principal</Btn>
                <Btn variant="ice" icon="ir">
                  Acción
                </Btn>
                <Btn>Vidrio</Btn>
                <Btn variant="danger" icon="trash">
                  Peligro
                </Btn>
              </div>
              <div className="flex items-center gap-3">
                <button type="button" className="flex h-14 w-14 items-center justify-center rounded-full bg-ice text-onfg shadow-[0_0_0_6px_color-mix(in_oklab,var(--ice)_16%,transparent)]">
                  <Icon name="power" size={24} stroke={2.1} />
                </button>
                <button type="button" className="glass flex h-14 w-14 items-center justify-center rounded-full">
                  <Icon name="plus" size={24} stroke={2} />
                </button>
                <span className="text-[13px] text-fg3">Encendido 56 px · ± 56 px</span>
              </div>
            </Glass>
            <Glass className="space-y-4 p-5">
              <div className="label">Control segmentado e interruptor</div>
              <Segmented
                label="Ejemplo"
                value={seg}
                onChange={setSeg}
                options={[
                  { value: 'a', label: 'Frío', icon: 'snow' },
                  { value: 'b', label: 'Seco', icon: 'drop' },
                  { value: 'c', label: 'Ventilador', icon: 'fan' },
                ]}
              />
              <div className="flex items-center justify-between">
                <span className="text-[15px]">Interruptor</span>
                <Toggle label="Ejemplo" checked={tg} onChange={setTg} />
              </div>
            </Glass>
            <Glass className="space-y-4 p-5">
              <div className="label">Mosaicos y píldoras</div>
              <div className="grid grid-cols-3 gap-2.5">
                <Tile icon="leaf" label="Eco" sub="Menos consumo" tone="ok" active={tile} onClick={() => setTile(!tile)} />
                <Tile icon="bolt" label="Turbo" sub="Máx. potencia" tone="warm" active={!tile} onClick={() => setTile(!tile)} />
                <Tile icon="moon" label="Sueño" sub="+1° / 2 h" tone="est" active={false} onClick={() => {}} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Pill tone="ok" dot pulse>
                  En línea
                </Pill>
                <Pill tone="warn" dot>
                  Desactualizado
                </Pill>
                <Pill tone="bad" dot>
                  Sin conexión
                </Pill>
                <Pill tone="est">94 %</Pill>
              </div>
            </Glass>
            <Glass className="space-y-4 p-5">
              <div className="label">Valor estimado</div>
              <div className="flex gap-8">
                <Estimate big value="2,4 kWh" lo="2,1" hi="2,8 kWh" />
                <Estimate big value="$0,24" lo="$0,21" hi="$0,28" />
              </div>
              <p className="text-[13px] leading-relaxed text-fg2">Regla: nunca un número de modelo sin «≈» y rango. Si no hay datos suficientes, se dice «Aprendiendo» con fecha estimada, no se inventa.</p>
            </Glass>
          </div>
        </Block>

        <Block n="07" title="Movimiento" intro="Física suave y con propósito. Respeta «reducir movimiento».">
          <div className="grid gap-3 md:grid-cols-3">
            {[
              ['Resorte', 'cubic-bezier(.3,1.25,.5,1) · 400 ms', 'Segmentados, interruptores, selección.'],
              ['Hoja', 'cubic-bezier(.2,.9,.25,1) · 420 ms', 'Paneles inferiores y entradas de tarjetas.'],
              ['Atmósfera', '22–28 s · ease-in-out', 'Deriva lenta del fondo; nunca distrae.'],
            ].map(([t, c, d]) => (
              <Glass key={t} className="p-5">
                <div className="text-[16px] font-semibold">{t}</div>
                <div className="mt-1 font-mono text-[11px] text-fg3">{c}</div>
                <p className="mt-2 text-[13.5px] text-fg2">{d}</p>
              </Glass>
            ))}
          </div>
        </Block>

        <Block n="08" title="Iconografía y voz" intro="Iconos lineales propios de 1,7 px sobre 24 px, extremos redondeados. Textos en español de Ecuador, tuteo, frases cortas y honestas.">
          <Glass className="p-5">
            <div className="grid grid-cols-6 gap-4 text-fg2 sm:grid-cols-9 md:grid-cols-12">
              {['power', 'snow', 'drop', 'fan', 'swingV', 'swingH', 'leaf', 'bolt', 'moon', 'timer', 'ir', 'remote', 'compressor', 'thermo', 'wind', 'sun', 'filter', 'shield', 'wifi', 'wifiOff', 'sparkle', 'alert', 'calendar', 'chart'].map((i) => (
                <div key={i} className="flex h-12 items-center justify-center rounded-[14px] bg-fg/[0.04]">
                  <Icon name={i} size={22} />
                </div>
              ))}
            </div>
            <div className="mt-6 grid gap-3 text-[14px] md:grid-cols-2">
              <div className="rounded-[18px] bg-ok/10 p-4">
                <div className="label !text-ok">Sí</div>
                <p className="mt-2 text-fg">«Enviado. Verificando con la salida de aire…»</p>
                <p className="mt-1 text-fg">«≈ 52 min (39–72)»</p>
              </div>
              <div className="rounded-[18px] bg-bad/10 p-4">
                <div className="label !text-bad">No</div>
                <p className="mt-2 text-fg">«¡Listo! El aire está en 24 °C»</p>
                <p className="mt-1 text-fg">«Llegará en 52 minutos»</p>
              </div>
            </div>
          </Glass>
        </Block>
      </div>
    </div>
  )
}
