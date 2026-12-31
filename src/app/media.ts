import { ref, onUnmounted } from 'vue'
export function useMedia(query: string) {
  const media = window.matchMedia(query),
    matches = ref(media.matches)
  function update() {
    matches.value = media.matches
  }
  media.addEventListener('change', update)
  onUnmounted(() => media.removeEventListener('change', update))
  return matches
}
