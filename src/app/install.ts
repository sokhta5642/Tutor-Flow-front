import { shallowRef } from 'vue'
interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>
}
export const install = shallowRef<InstallPrompt>()
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  install.value = e as InstallPrompt
})
window.addEventListener('appinstalled', () => {
  install.value = undefined
})
export async function installApp() {
  const prompt = install.value
  install.value = undefined
  await prompt?.prompt()
}
