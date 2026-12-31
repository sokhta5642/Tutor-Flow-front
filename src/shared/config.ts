export const mock =
  import.meta.env.VITE_USE_MOCK === 'true' ||
  ((import.meta.env.DEV || import.meta.env.MODE === 'mock' || import.meta.env.MODE === 'development') &&
    import.meta.env.VITE_USE_MOCK !== 'false')
export const base = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/$/, '')
