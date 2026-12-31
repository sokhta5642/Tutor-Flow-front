import type { ObjectDirective } from 'vue'

// Одна остановка Tab для сетки. Внутри неё сохраняем нативное поведение кнопок.
function buttons(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('button:enabled')).filter(
    (b) => b.getClientRects().length > 0,
  )
}
function activate(root: HTMLElement, current?: HTMLButtonElement) {
  const all = buttons(root)
  const active =
    current ??
    (root.classList.contains('strip')
      ? all.find((b) => b.classList.contains('selected'))
      : undefined) ??
    all.find((b) => b.tabIndex === 0 && b.hasAttribute('tabindex')) ??
    all.find((b) => b.matches('.today, .selected')) ??
    all[0]
  for (const b of all) b.tabIndex = b === active ? 0 : -1
}
function onFocus(e: FocusEvent) {
  if (e.target instanceof HTMLButtonElement) activate(e.currentTarget as HTMLElement, e.target)
}
function onKey(e: KeyboardEvent) {
  if (!(e.target instanceof HTMLButtonElement) || e.altKey || e.ctrlKey || e.metaKey) return
  const { key, target } = e
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return
  const root = e.currentTarget as HTMLElement
  const all = buttons(root)
  const row = (b: HTMLElement) =>
    Number(b.dataset.minute ?? b.closest<HTMLElement>('.slot')?.dataset.minute ?? -1)
  const date = (b: HTMLElement) => b.closest<HTMLElement>('[data-day]')!.dataset.day!
  const dates = [...new Set(all.map(date))]
  const day = date(target)
  const index = dates.indexOf(day)
  const column = all.filter((b) => date(b) === day).sort((a, b) => row(a) - row(b))
  const step = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1
  let next: HTMLButtonElement | undefined
  if (root.dataset.columns) {
    const days = Number(root.dataset.columns)
    if (key === 'Home' || key === 'End') next = key === 'Home' ? all[0] : all.at(-1)
    else if (e.shiftKey) next = column[column.indexOf(target) + step]
    else {
      const offset = key === 'ArrowUp' || key === 'ArrowDown' ? days : 1
      next = all.find((b) => date(b) === dates[index + step * offset])
    }
  } else if (key === 'Home' || key === 'End') next = key === 'Home' ? column[0] : column.at(-1)
  else if (key === 'ArrowUp' || key === 'ArrowDown') next = column[column.indexOf(target) + step]
  else {
    next = all
      .filter((b) => date(b) === dates[index + step])
      .sort((a, b) => Math.abs(row(a) - row(target)) - Math.abs(row(b) - row(target)))[0]
  }
  e.preventDefault()
  next?.focus()
}
export const vCalendarKeys: ObjectDirective<HTMLElement> = {
  mounted(el) {
    activate(el)
    el.addEventListener('focusin', onFocus)
    el.addEventListener('keydown', onKey)
  },
  updated(el) {
    activate(el)
  },
  beforeUnmount(el) {
    el.removeEventListener('focusin', onFocus)
    el.removeEventListener('keydown', onKey)
  },
}
