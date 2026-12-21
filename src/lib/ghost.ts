// iOS can replay a tap after the menu closes. A fresh pointerdown or keyboard
// activation always represents a new action, even inside the 450 ms window.
export function swallowNextClick() {
  const controller = new AbortController()
  const options = { capture: true, signal: controller.signal }
  const clear = () => controller.abort()
  document.addEventListener('pointerdown', clear, options)
  document.addEventListener('click', e => {
    clear()
    if (e.detail === 0) return
    e.preventDefault()
    e.stopPropagation()
  }, options)
  setTimeout(clear, 450)
}
