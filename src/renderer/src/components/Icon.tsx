import type { ReactNode } from 'react'

const paths: Record<string, ReactNode> = {
  present: (
    <>
      <rect x="3" y="4.5" width="18" height="12" rx="1.5" />
      <path d="M9 20h6M12 16.5V20" />
    </>
  ),
  songs: (
    <>
      <path d="M9 18V6l10-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
    </>
  ),
  bible: (
    <>
      <path d="M5 4.5h11a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z" />
      <path d="M5 17a3 3 0 0 1 3-3h11M12 7.5v5M9.5 10h5" />
    </>
  ),
  slides: (
    <>
      <rect x="3" y="6" width="14" height="10" rx="1.5" />
      <path d="M7 19.5h13a1 1 0 0 0 1-1V9" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2 1.2M17.8 15.3l2 1.2M4.2 16.5l2-1.2M17.8 8.7l2-1.2" />
    </>
  ),
  folder: <path d="M3.5 7a1.5 1.5 0 0 1 1.5-1.5h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 18.5H5A1.5 1.5 0 0 1 3.5 17z" />,
  song: (
    <>
      <path d="M10 17V6.5l8-1.5v10" />
      <circle cx="7.8" cy="17" r="2.2" />
      <circle cx="15.8" cy="15" r="2.2" />
    </>
  ),
  identify: (
    <>
      <rect x="3" y="5" width="18" height="13" rx="1.5" />
      <path d="M11 9.5l1.5-1v6" />
    </>
  )
}

export function Icon({ name, size = 20 }: { name: keyof typeof paths | string; size?: number }): ReactNode {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}
