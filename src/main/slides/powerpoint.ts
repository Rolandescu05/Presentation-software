import { execFile } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * The exact look of a presentation: Microsoft PowerPoint, when it is
 * installed, saves each slide as a 1920 pixel wide picture. Fonts, SmartArt,
 * charts and effects then look exactly as they do in PowerPoint, but the text
 * can no longer be edited in this app.
 */

let available: Promise<boolean> | null = null

/** True on Windows computers with PowerPoint installed. */
export function powerPointAvailable(): Promise<boolean> {
  if (process.platform !== 'win32') return Promise.resolve(false)
  available ??= new Promise((resolve) => {
    execFile('reg', ['query', 'HKCR\\PowerPoint.Application'], { windowsHide: true, timeout: 10_000 }, (error) => resolve(!error))
  })
  return available
}

// Paths come in through environment variables, so no quoting can break the script.
const SCRIPT = `
$ErrorActionPreference = 'Stop'
try { $app = New-Object -ComObject PowerPoint.Application } catch { Write-Output 'NO-POWERPOINT'; exit 3 }
try {
  $pres = $app.Presentations.Open($env:VESPERS_PPTX, -1, 0, 0)
  try {
    $sw = $pres.PageSetup.SlideWidth
    $sh = $pres.PageSetup.SlideHeight
    $w = 1920
    $h = [int][math]::Round(1920 * $sh / $sw)
    if ($h -gt 1080) { $h = 1080; $w = [int][math]::Round(1080 * $sw / $sh) }
    Write-Output ('SIZE {0} {1}' -f $w, $h)
    $i = 0
    foreach ($slide in $pres.Slides) {
      if ($slide.SlideShowTransition.Hidden -eq -1) { continue }
      $i++
      $slide.Export((Join-Path $env:VESPERS_OUT ('slide{0:D4}.png' -f $i)), 'PNG', $w, $h)
    }
  } finally { $pres.Close() }
} finally {
  if ($app.Presentations.Count -eq 0) { $app.Quit() }
  [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($app)
}
`

export interface PowerPointPictures {
  /** PNG files, one per visible slide, in order. */
  pictures: { name: string; bytes: Uint8Array }[]
  width: number
  height: number
}

export async function exportWithPowerPoint(pptxPath: string): Promise<PowerPointPictures> {
  if (!(await powerPointAvailable())) throw new Error('Microsoft PowerPoint is not installed on this computer. Import the slides as editable slides instead.')
  const out = await mkdtemp(join(tmpdir(), 'vespers-pptx-'))
  try {
    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT],
        { windowsHide: true, timeout: 5 * 60_000, maxBuffer: 1024 * 1024, env: { ...process.env, VESPERS_PPTX: pptxPath, VESPERS_OUT: out } },
        (error, stdout, stderr) => {
          if (String(stdout).includes('NO-POWERPOINT')) reject(new Error('Microsoft PowerPoint could not be started on this computer.'))
          else if (error) reject(new Error(`PowerPoint could not open the file. ${String(stderr).split('\n')[0] ?? ''}`.trim()))
          else resolve(String(stdout))
        }
      )
    })
    const size = /SIZE (\d+) (\d+)/.exec(stdout)
    const files = (await readdir(out)).filter((f) => /^slide\d+\.png$/i.test(f)).sort()
    if (files.length === 0) throw new Error('PowerPoint did not save any slides.')
    const pictures = []
    for (const name of files) pictures.push({ name, bytes: new Uint8Array(await readFile(join(out, name))) })
    return { pictures, width: Number(size?.[1] ?? 1920), height: Number(size?.[2] ?? 1080) }
  } finally {
    await rm(out, { recursive: true, force: true })
  }
}
