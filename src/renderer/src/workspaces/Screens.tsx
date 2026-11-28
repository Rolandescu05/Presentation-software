import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { AppInfo } from '@shared/ipc'
import type { DisplayInfo, OutputConfig, OutputRole, OutputTarget } from '@shared/types'
import { Icon } from '../components/Icon'
import { useApp } from '../store'
import { LookSettings } from './LookSettings'

const ROLE_COPY: Record<OutputRole, { name: string; help: string }> = {
  audience: {
    name: 'Audience output',
    help: 'Lyrics only, no chords. Today all three TVs show this signal.'
  },
  stage: {
    name: 'Stage output',
    help: 'Chords, next slide, clock and messages for singers and musicians. Give the back TV its own cable from a second video port, then pick it here.'
  }
}

function targetValue(target: OutputTarget): string {
  return target.kind === 'display' ? `display:${target.displayId}` : target.kind
}

function parseTarget(value: string, displays: DisplayInfo[]): OutputTarget {
  if (value === 'window') return { kind: 'window' }
  if (value.startsWith('display:')) {
    const id = Number(value.slice('display:'.length))
    const display = displays.find((d) => d.id === id)
    if (display) return { kind: 'display', displayId: id, label: display.label }
  }
  return { kind: 'off' }
}

const SECTIONS: { group: string; items: { id: string; label: string; icon: string }[] }[] = [
  {
    group: 'Screens',
    items: [
      { id: 'monitors', label: 'Monitors', icon: 'identify' },
      { id: 'audience', label: 'Audience output', icon: 'present' },
      { id: 'stage', label: 'Stage output', icon: 'song' }
    ]
  },
  {
    group: 'Look',
    items: [
      { id: 'logo', label: 'Logo screen', icon: 'logo' },
      { id: 'transitions', label: 'Transitions', icon: 'slides' },
      { id: 'bible-references', label: 'Bible references', icon: 'bible' },
      { id: 'stage-messages', label: 'Stage messages', icon: 'message' }
    ]
  }
]

/** The section list on the left of Settings; it follows the scroll and jumps to a section on click. */
function SettingsNav({ scroller }: { scroller: React.RefObject<HTMLDivElement | null> }): ReactNode {
  const [current, setCurrent] = useState('monitors')
  useEffect(() => {
    const root = scroller.current
    if (!root) return
    const onScroll = (): void => {
      const top = root.getBoundingClientRect().top
      let found = 'monitors'
      for (const el of root.querySelectorAll<HTMLElement>('[id^="settings-"]')) {
        if (el.getBoundingClientRect().top - top <= 80) found = el.id.slice('settings-'.length)
      }
      // At the very bottom, the last section is the one being read.
      if (root.scrollTop + root.clientHeight >= root.scrollHeight - 4) {
        const all = root.querySelectorAll<HTMLElement>('[id^="settings-"]')
        if (all.length) found = all[all.length - 1].id.slice('settings-'.length)
      }
      setCurrent(found)
    }
    onScroll()
    root.addEventListener('scroll', onScroll, { passive: true })
    return () => root.removeEventListener('scroll', onScroll)
  }, [scroller])

  return (
    <nav className="settings-nav" aria-label="Settings sections">
      <div className="settings-nav-title">Settings</div>
      {SECTIONS.map((g) => (
        <div key={g.group} role="group" aria-label={g.group}>
          <div className="settings-nav-group">{g.group}</div>
          {g.items.map((item) => (
            <button
              key={item.id}
              className={`settings-nav-link ${current === item.id ? 'on' : ''}`}
              aria-current={current === item.id ? 'true' : undefined}
              onClick={() => {
                const el = document.getElementById(`settings-${item.id}`)
                el?.scrollIntoView({ block: 'start' })
              }}
            >
              <Icon name={item.icon} size={15} />
              {item.label}
            </button>
          ))}
        </div>
      ))}
    </nav>
  )
}

/** Monitors drawn to scale in the same arrangement as Windows display settings. */
function DisplayMap({ displays, config }: { displays: DisplayInfo[]; config: OutputConfig }): ReactNode {
  if (displays.length === 0) return null
  const minX = Math.min(...displays.map((d) => d.bounds.x))
  const minY = Math.min(...displays.map((d) => d.bounds.y))
  const maxX = Math.max(...displays.map((d) => d.bounds.x + d.bounds.width))
  const maxY = Math.max(...displays.map((d) => d.bounds.y + d.bounds.height))
  const width = maxX - minX
  const height = maxY - minY
  const roleOn = (d: DisplayInfo): string[] =>
    (['audience', 'stage'] as OutputRole[])
      .filter((r) => config[r].kind === 'display' && (config[r] as { displayId: number }).displayId === d.id)
      .map((r) => (r === 'audience' ? 'Audience' : 'Stage'))

  return (
    <div className="display-map" style={{ aspectRatio: `${width} / ${height}` }}>
      {displays.map((d, i) => {
        const roles = roleOn(d)
        return (
          <div
            key={d.id}
            className={`display-tile ${roles.length ? 'assigned' : ''}`}
            style={{
              // A 4px gap keeps neighbouring monitors apart.
              left: `calc(${((d.bounds.x - minX) / width) * 100}% + 4px)`,
              top: `calc(${((d.bounds.y - minY) / height) * 100}% + 4px)`,
              width: `calc(${(d.bounds.width / width) * 100}% - 8px)`,
              height: `calc(${(d.bounds.height / height) * 100}% - 8px)`
            }}
          >
            <span className="display-number">{i + 1}</span>
            <span className="display-label">{d.label}</span>
            <span className="display-size">
              {d.pixelSize.width} × {d.pixelSize.height}
            </span>
            <span className="display-roles">
              {d.hasOperator && <span className="role-tag control">Control window</span>}
              {roles.map((r) => (
                <span key={r} className="role-tag">
                  {r}
                </span>
              ))}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function Screens(): ReactNode {
  const displays = useApp((s) => s.displays)
  const config = useApp((s) => s.outputConfig)
  const status = useApp((s) => s.outputStatus)
  const setOutputConfig = useApp((s) => s.setOutputConfig)
  const [info, setInfo] = useState<AppInfo | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    void window.api.appInfo().then(setInfo)
  }, [])

  if (!config) return null

  const change = (role: OutputRole, value: string): void => {
    void setOutputConfig({ ...config, [role]: parseTarget(value, displays) })
  }

  return (
    <div className="settings-shell">
      <SettingsNav scroller={scroller} />
      <div className="settings" ref={scroller}>
        <div className="settings-page">
          <div className="settings-head" id="settings-monitors">
            <h1>Screens</h1>
            <button className="secondary" onClick={() => void window.api.identifyDisplays()}>
              <Icon name="identify" size={15} />
              Identify monitors
            </button>
          </div>
          <p className="settings-lead">
            {displays.length === 1
              ? 'Windows reports one monitor. Connect the TV (or set Windows to “Extend these displays” with Win+P), or use a test window to try the outputs on this screen.'
              : `Windows reports ${displays.length} monitors. Pick where each output goes. The numbers match “Identify monitors”.`}
          </p>

          <DisplayMap displays={displays} config={config} />

          <div className="settings-card output-rows">
            {(['audience', 'stage'] as OutputRole[]).map((role) => {
              const other = role === 'audience' ? config.stage : config.audience
              const current = status.find((s) => s.role === role)
              return (
                <div className="output-row" key={role} id={`settings-${role}`}>
                  <div>
                    <h2>{ROLE_COPY[role].name}</h2>
                    <p>{ROLE_COPY[role].help}</p>
                  </div>
                  <div className="output-control">
                    <select value={targetValue(config[role])} onChange={(e) => change(role, e.target.value)}>
                      <option value="off">Off</option>
                      <option value="window">Test window on this screen</option>
                      {displays.map((d, i) => {
                        const takenByOther = other.kind === 'display' && other.displayId === d.id
                        return (
                          <option key={d.id} value={`display:${d.id}`} disabled={d.hasOperator || takenByOther}>
                            {i + 1}. {d.label} ({d.pixelSize.width}×{d.pixelSize.height})
                            {d.hasOperator ? ', has the control window' : takenByOther ? ', used by the other output' : ''}
                          </option>
                        )
                      })}
                    </select>
                    <span className={`output-state ${current?.open ? 'open' : ''}`}>{current?.description}</span>
                  </div>
                </div>
              )
            })}
          </div>

          <LookSettings />

          {info && (
            <p className="settings-foot">
              {info.name} {info.version}. Library and settings are saved in {info.dataPath}.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
