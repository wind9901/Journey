/* 觸控點選選單項目後，選單關閉，iOS 會把同一下點擊再送到下面的元素（ghost click）。
   選單項目被選時呼叫，吞掉接下來 450ms 內的一次 click。 */
export function swallowNextClick() {
  const until = Date.now() + 450
  const h = (e: Event) => { if (Date.now() < until) { e.preventDefault(); e.stopPropagation() } ; document.removeEventListener('click', h, true) }
  document.addEventListener('click', h, true)
  setTimeout(() => document.removeEventListener('click', h, true), 500)
}
