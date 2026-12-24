import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import type { Hoje } from '../compartilhado/tipos'
import { SemLogin } from './api'

export const reais = (centavos: number) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })

/** "18", "18,5" or "1.018,50" in centavos. null when it is not a price. */
export function lerReais(texto: string): number | null {
  const t = texto.replace(/[R$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null
}

export interface Dados { hoje: Hoje; atualizar: () => Promise<void>; aoSair: () => void }
export const DadosContexto = createContext<Dados | null>(null)
export function useDados() {
  const d = useContext(DadosContexto)
  if (!d) throw new Error('fora do contexto')
  return d
}

/** Runs one action at a time, so that a double tap does nothing, and keeps its error.
 *  `depois` runs once the new data is here: change screen there, not in the action. */
export function useAcao() {
  const { atualizar, aoSair } = useDados()
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const rodando = useRef(false)
  async function fazer<T>(acao: () => Promise<T>, depois?: (r: T) => void) {
    if (rodando.current) return
    rodando.current = true
    setOcupado(true)
    setErro('')
    try {
      const r = await acao()
      await atualizar()
      depois?.(r)
    } catch (e) {
      if (e instanceof SemLogin) aoSair()
      else setErro(e instanceof Error ? e.message : String(e))
    } finally {
      rodando.current = false
      setOcupado(false)
    }
  }
  return { ocupado, erro, fazer }
}

/** A button that shows it is working, but only the one that was tapped. */
export function Botao({ ocupado, disabled, onClick, ...p }: ComponentProps<'button'> & { ocupado: boolean }) {
  const [tocado, setTocado] = useState(false)
  useEffect(() => { if (!ocupado) setTocado(false) }, [ocupado])
  return <button {...p} disabled={ocupado || disabled} aria-busy={(ocupado && tocado) || undefined} onClick={(e) => { setTocado(true); onClick?.(e) }} />
}

/** The whole screen while the site opens. index.html shows the same before the code arrives. */
export const Carregando = () => <div className="carregando" role="status"><span className="girando" /><p>Abrindo…</p></div>

/** The shape of what is coming, while it loads. */
export const Esqueleto = ({ blocos }: { blocos: number }) => (
  <div className="esqueleto" role="status" aria-label="Carregando">{Array.from({ length: blocos }, (_, i) => <span key={i} />)}</div>
)

export const Erro = ({ children }: { children: ReactNode }) => (children ? <p className="erro" role="alert">{children}</p> : null)

export function Opcoes<T extends string>(p: { rotulo: string; valor: T | null; opcoes: readonly (readonly [T, string])[]; mudar: (v: T) => void }) {
  return (
    <div className="opcoes" role="group" aria-label={p.rotulo}>
      {p.opcoes.map(([v, texto]) => (
        <button key={v} type="button" aria-pressed={p.valor === v} onClick={() => p.mudar(v)}>{texto}</button>
      ))}
    </div>
  )
}

export function Contador(p: { nome: string; valor: number; min?: number; max?: number; mudar: (n: number) => void }) {
  const { min = 0, max = 20 } = p
  return (
    <div className={`linha contador ${p.valor > 0 ? 'tem' : ''}`}>
      <span>{p.nome}</span>
      <div>
        <button type="button" aria-label={`Tirar ${p.nome}`} disabled={p.valor <= min} onClick={() => p.mudar(p.valor - 1)}>−</button>
        <output aria-label={`${p.nome}: quantidade`}>{p.valor}</output>
        <button type="button" aria-label={`Adicionar ${p.nome}`} disabled={p.valor >= max} onClick={() => p.mudar(p.valor + 1)}>+</button>
      </div>
    </div>
  )
}

/** Asks in the page before doing something that cannot be undone. */
export function Confirmar(p: { pergunta: string; sim: string; aoSim: () => void; aoNao: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog ref={ref} onCancel={p.aoNao}>
      <p>{p.pergunta}</p>
      <div className="dois">
        <button type="button" onClick={p.aoNao}>Voltar</button>
        <button type="button" className="perigo" onClick={p.aoSim}>{p.sim}</button>
      </div>
    </dialog>
  )
}
