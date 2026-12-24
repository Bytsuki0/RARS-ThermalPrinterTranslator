import { useSyncExternalStore } from 'react'

// The address after # says which screen is open, so the phone's back button works.
const assinar = (f: () => void) => {
  addEventListener('hashchange', f)
  return () => removeEventListener('hashchange', f)
}
export const useRota = () => useSyncExternalStore(assinar, () => location.hash.replace(/^#\/?/, '')).split('/')
export const ir = (rota: string) => { location.hash = `/${rota}` }
/** Goes to a screen without leaving the current one in the history. */
export const trocar = (rota: string) => { location.replace(`#/${rota}`) }
