import { create } from 'zustand'
import type { AudioTrack } from '@shared/deck'
import { mediaUrl } from '@shared/slides'
import { toast } from '../components/Dialogs'

/**
 * One audio player for the whole app, for backing tracks (playbacks). It
 * plays in the control window, so the sound goes to the computer's speakers
 * or the sound desk, and keeps playing while the operator changes tabs.
 */

interface AudioState {
  track: AudioTrack | null
  playing: boolean
  /** Seconds. */
  time: number
  duration: number
  /** 0..1. */
  volume: number
  loop: boolean
  fading: boolean
  /** Audio output device; '' is the Windows default. */
  sinkId: string
  outputs: { id: string; label: string }[]

  load(track: AudioTrack, autoplay?: boolean): void
  toggle(): void
  play(): void
  pause(): void
  stop(): void
  seek(seconds: number): void
  setVolume(volume: number): void
  setLoop(loop: boolean): void
  /** Lower the volume over a few seconds, then stop. */
  fadeOut(ms?: number): void
  setSink(id: string): Promise<void>
  refreshOutputs(): Promise<void>
  /** Take the track out of the player, e.g. when it was deleted. */
  unload(trackId: string): void
}

const PREFS_KEY = 'vespers.audioPlayer'

function readPrefs(): { volume: number; sinkId: string } {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as { volume?: unknown; sinkId?: unknown }
    const volume = typeof raw.volume === 'number' && raw.volume >= 0 && raw.volume <= 1 ? raw.volume : 1
    return { volume, sinkId: typeof raw.sinkId === 'string' ? raw.sinkId : '' }
  } catch {
    return { volume: 1, sinkId: '' }
  }
}

function writePrefs(prefs: { volume: number; sinkId: string }): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Only a convenience.
  }
}

const audio = new Audio()
audio.preload = 'auto'
let fadeTimer: ReturnType<typeof setInterval> | undefined

export const useAudio = create<AudioState>((set, get) => {
  const prefs = readPrefs()
  audio.volume = prefs.volume

  const cancelFade = (): void => {
    clearInterval(fadeTimer)
    fadeTimer = undefined
    if (get().fading) {
      audio.volume = get().volume
      set({ fading: false })
    }
  }

  audio.addEventListener('timeupdate', () => set({ time: audio.currentTime }))
  audio.addEventListener('durationchange', () => {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0
    set({ duration })
    const track = get().track
    // Remember the length, so the library can show it.
    if (track && duration > 0 && Math.abs(track.duration - duration) > 0.5) {
      void window.slides.setAudioDuration(track.id, duration)
      set({ track: { ...track, duration } })
    }
  })
  audio.addEventListener('play', () => set({ playing: true }))
  audio.addEventListener('pause', () => set({ playing: false }))
  audio.addEventListener('ended', () => set({ playing: false, time: 0 }))
  audio.addEventListener('error', () => {
    if (!get().track) return
    set({ playing: false })
    toast(`“${get().track?.name}” could not be played. The file may be damaged or in a format Windows cannot play.`)
  })

  if (prefs.sinkId && 'setSinkId' in audio) {
    // The chosen speakers may be unplugged; then the default ones play.
    void (audio as HTMLAudioElement & { setSinkId(id: string): Promise<void> }).setSinkId(prefs.sinkId).catch(() => set({ sinkId: '' }))
  }

  return {
    track: null,
    playing: false,
    time: 0,
    duration: 0,
    volume: prefs.volume,
    loop: false,
    fading: false,
    sinkId: prefs.sinkId,
    outputs: [],

    load(track, autoplay = false) {
      cancelFade()
      if (get().track?.id !== track.id || get().track?.file !== track.file) {
        audio.src = mediaUrl(track.file)
        audio.loop = get().loop
        set({ track, time: 0, duration: track.duration, playing: false })
      } else set({ track })
      if (autoplay) get().play()
    },

    toggle() {
      if (get().playing) get().pause()
      else get().play()
    },

    play() {
      if (!get().track) return
      cancelFade()
      void audio.play().catch(() => undefined)
    },

    pause() {
      cancelFade()
      audio.pause()
    },

    stop() {
      cancelFade()
      audio.pause()
      audio.currentTime = 0
      set({ time: 0 })
    },

    seek(seconds) {
      if (!get().track) return
      audio.currentTime = Math.max(0, Math.min(seconds, get().duration || seconds))
      set({ time: audio.currentTime })
    },

    setVolume(volume) {
      const v = Math.max(0, Math.min(1, volume))
      cancelFade()
      audio.volume = v
      set({ volume: v })
      writePrefs({ volume: v, sinkId: get().sinkId })
    },

    setLoop(loop) {
      audio.loop = loop
      set({ loop })
    },

    fadeOut(ms = 4000) {
      if (!get().playing || get().fading) return
      const start = audio.volume
      const began = Date.now()
      set({ fading: true })
      fadeTimer = setInterval(() => {
        const t = Math.min(1, (Date.now() - began) / ms)
        audio.volume = start * (1 - t)
        if (t >= 1) {
          clearInterval(fadeTimer)
          fadeTimer = undefined
          audio.pause()
          audio.currentTime = 0
          audio.volume = get().volume
          set({ fading: false, time: 0 })
        }
      }, 50)
    },

    async setSink(id) {
      const el = audio as HTMLAudioElement & { setSinkId?(id: string): Promise<void> }
      if (!el.setSinkId) return
      try {
        await el.setSinkId(id)
        set({ sinkId: id })
        writePrefs({ volume: get().volume, sinkId: id })
      } catch {
        toast('Those speakers are not available. Check that they are plugged in.')
      }
    },

    async refreshOutputs() {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        const outputs = devices
          .filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications')
          .map((d, i) => ({ id: d.deviceId, label: d.label || `Speakers ${i + 1}` }))
        set({ outputs })
      } catch {
        set({ outputs: [] })
      }
    },

    unload(trackId) {
      if (get().track?.id !== trackId) return
      cancelFade()
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      set({ track: null, playing: false, time: 0, duration: 0 })
    }
  }
})
