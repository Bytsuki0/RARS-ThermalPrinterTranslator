import { useSyncExternalStore } from 'react'

// The address after # says which screen is open, so the phone's back button works.
const assinar = (f: () => void) => {
  addEventListener('hashchange', f)
  return () => removeEventListener('hashchange', f)
}
export const useRota = () => useSyncExternalStore(assinar, () => location.hash.replace(/^#\/?/, '')).split('/')

// Where each screen was scrolled to, so that going back to a list finds the same place.
const posicoes = new Map<string, number>()
const guardar = () => { posicoes.set(location.hash, scrollY) }
export const posicao = () => (/^#\/(balcao|externo)\/?(clientes|mesas)?$/.test(location.hash) ? posicoes.get(location.hash) ?? 0 : 0)

export const ir = (rota: string) => { guardar(); location.hash = `/${rota}` }
/** Goes to a screen without leaving the current one in the history. */
export const trocar = (rota: string) => { guardar(); location.replace(`#/${rota}`) }
