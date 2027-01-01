// Light or dark: follows the device until you pick the other one. index.html applies a saved pick before the first paint.
const root = document.documentElement
const system = matchMedia('(prefers-color-scheme: dark)')
const deviceTheme = () => (system.matches ? 'dark' : 'light')

export function switchTheme() {
  const next = (root.dataset.theme ?? deviceTheme()) === 'dark' ? 'light' : 'dark'
  if (next === deviceTheme()) { // back to following the device
    delete root.dataset.theme
    localStorage.removeItem('theme')
  } else {
    root.dataset.theme = next
    localStorage.setItem('theme', next)
  }
}
