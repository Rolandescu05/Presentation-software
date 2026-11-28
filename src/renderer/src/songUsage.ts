import { useService } from './serviceStore'
import { useApp } from './store'

/**
 * Records "last used" for songs: whenever a library song becomes the live
 * item, the main process logs it (repeats within a few hours count once) and
 * the library shows the new date straight away.
 */
let lastLiveId: string | null = null

useApp.subscribe((state) => {
  const item = state.liveItem
  const id = item?.id ?? null
  if (id === lastLiveId) return
  lastLiveId = id
  if (!item || !state.library?.songs.some((s) => s.id === item.id)) return
  const serviceId = item.serviceItemId ? (useService.getState().service?.id ?? null) : null
  void window.api.recordSongUse(item.id, serviceId).then((added) => {
    if (!added) return
    const library = useApp.getState().library
    if (!library) return
    const now = new Date().toISOString()
    useApp.setState({
      library: {
        ...library,
        songs: library.songs.map((s) => (s.id === item.id ? { ...s, lastUsed: now, usesThisYear: s.usesThisYear + 1 } : s))
      }
    })
  })
})
