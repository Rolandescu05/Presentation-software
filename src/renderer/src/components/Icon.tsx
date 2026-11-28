import type { ReactNode } from 'react'
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Ellipsis,
  Eye,
  EyeOff,
  Folder,
  GalleryHorizontalEnd,
  Heading,
  Image,
  ImageOff,
  Minus,
  Monitor,
  MonitorOff,
  MonitorPlay,
  Music2,
  Pause,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  Send,
  Settings,
  Square,
  Sparkles,
  Timer,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ArrowUp,
  ArrowDown,
  MessageSquare,
  Hourglass,
  Presentation,
  Palette,
  ListMusic,
  type LucideIcon
} from 'lucide-react'

/** The one icon set the app uses (Lucide), by name, so call sites don't import icons one by one. */
const icons = {
  // Workspaces
  present: MonitorPlay,
  songs: ListMusic,
  bible: BookOpen,
  slides: GalleryHorizontalEnd,
  settings: Settings,
  // Library and service
  folder: Folder,
  song: Music2,
  heading: Heading,
  text: Type,
  identify: Monitor,
  // Actions
  add: Plus,
  more: Ellipsis,
  undo: Undo2,
  redo: Redo2,
  close: X,
  check: Check,
  copy: Copy,
  trash: Trash2,
  up: ArrowUp,
  down: ArrowDown,
  minus: Minus,
  search: Search,
  send: Send,
  upload: Upload,
  play: Play,
  pause: Pause,
  stop: Square,
  reset: RotateCcw,
  show: Eye,
  hide: EyeOff,
  // Disclosure
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'panel-close': PanelRightClose,
  'panel-open': PanelRightOpen,
  // Output layers and panels
  'clear-text': Type,
  'clear-background': ImageOff,
  image: Image,
  logo: Sparkles,
  black: MonitorOff,
  timer: Timer,
  countdown: Hourglass,
  message: MessageSquare,
  presentation: Presentation,
  look: Palette
} satisfies Record<string, LucideIcon>

export type IconName = keyof typeof icons

export function Icon({ name, size = 16, className }: { name: IconName | string; size?: number; className?: string }): ReactNode {
  const Glyph = (icons as Record<string, LucideIcon>)[name]
  if (!Glyph) return null
  return <Glyph size={size} strokeWidth={1.75} className={className} aria-hidden="true" />
}
