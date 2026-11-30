/* 平台能力：AI（sample）與下載（downloads）。沒有就回傳 null，畫面隱藏對應按鈕。 */
type SampleFn = ((input: string, opts?: { onText?: (e: { text: string }) => void; signal?: AbortSignal; modelTier?: string }) => Promise<{ text: string }>)
type Downloads = { save: (f: { filename: string; data: string | Blob }) => Promise<unknown> }
declare global { interface Window { claude?: { use: (n: string) => Promise<unknown> } } }

const cache = new Map<string, Promise<unknown>>()
function use<T>(name: string): Promise<T | null> {
  if (!cache.has(name)) {
    cache.set(name, (async () => {
      try { return window.claude?.use ? ((await window.claude.use(name)) ?? null) : null } catch { return null }
    })())
  }
  return cache.get(name) as Promise<T | null>
}
export const getAI = () => use<SampleFn>('sample')
export const getDownloads = () => use<Downloads>('downloads')

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { /* 改用 execCommand */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'
    document.body.appendChild(ta); ta.select()
    const ok = document.execCommand('copy'); ta.remove(); return ok
  } catch { return false }
}

export async function saveFile(filename: string, data: string | Blob, mime: string): Promise<'saved' | 'declined' | 'fallback'> {
  const d = await getDownloads()
  if (d) {
    try { await d.save({ filename, data: data instanceof Blob ? data : new Blob([data], { type: mime }) }); return 'saved' } catch { return 'declined' }
  }
  try {
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: mime }))
    const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    return 'saved'
  } catch { return 'fallback' }
}
