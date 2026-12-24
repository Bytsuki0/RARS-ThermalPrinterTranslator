import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ticketEsperando } from '../compartilhado/regras'
import type { Hoje } from '../compartilhado/tipos'
import { api, SemLogin } from './api'
import { ir, useRota } from './rotas'
import { Caderneta, Relatorio } from './telas/Caderneta'
import { CardapioTela, PrimeiraAbertura } from './telas/Cardapio'
import { ContaTela } from './telas/Conta'
import { NovoCliente, Pedidos } from './telas/Pedidos'
import { Precos } from './telas/Precos'
import { DadosContexto, Erro } from './ui'

const ATUALIZAR_A_CADA = 5000
const MENU = [
  ['balcao/clientes', 'Fazer pedidos'], ['cardapio', 'Cardápio do dia'], ['precos', 'Preços e itens'],
  ['caderneta', 'Caderneta'], ['relatorio', 'Relatório diário'],
] as const

function Login({ aoEntrar }: { aoEntrar: () => void }) {
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setOcupado(true)
    try {
      await api.criar('/entrar', { email: f.get('email'), senha: f.get('senha') })
      aoEntrar()
    } catch (x) {
      setErro((x as Error).message)
      setOcupado(false)
    }
  }
  return (
    <main className="login">
      <h1>Pedidos</h1>
      <form onSubmit={enviar}>
        <label>E-mail<input name="email" type="email" autoComplete="username" required /></label>
        <label>Senha<input name="senha" type="password" autoComplete="current-password" required /></label>
        <Erro>{erro}</Erro>
        <button className="principal" disabled={ocupado}>Entrar</button>
      </form>
    </main>
  )
}

function Tela({ hoje }: { hoje: Hoje }) {
  const [a = '', b = '', c = ''] = useRota()
  if (a === 'precos') return <Precos />
  if (a === 'caderneta') return <Caderneta />
  if (a === 'relatorio') return <Relatorio />
  if (a === 'cardapio') return <CardapioTela key={hoje.hoje} />
  if (!hoje.cardapio) return <PrimeiraAbertura />
  if (a === 'conta') return <ContaTela id={Number(b)} item={c} />
  const area = a === 'externo' ? 'externo' : 'balcao'
  if (b === 'novo') return <NovoCliente key={area} area={area} />
  return <Pedidos area={area} mesas={b === 'mesas'} />
}

export function App() {
  const [hoje, setHoje] = useState<Hoje | null>(null)
  const [estado, setEstado] = useState<'abrindo' | 'login' | 'dentro'>('abrindo')
  const [falha, setFalha] = useState('')
  const [menu, setMenu] = useState(false)
  const [rota = ''] = useRota()

  const aoSair = useCallback(() => { setHoje(null); setEstado('login') }, [])
  const atualizar = useCallback(async () => {
    try {
      setHoje(await api.ler<Hoje>('/hoje'))
      setEstado('dentro')
      setFalha('')
    } catch (e) {
      if (e instanceof SemLogin) aoSair()
      else setFalha((e as Error).message)
    }
  }, [aoSair])

  useEffect(() => { void atualizar() }, [atualizar])
  useEffect(() => {
    if (estado !== 'dentro') return
    const t = setInterval(() => { if (!document.hidden) void atualizar() }, ATUALIZAR_A_CADA)
    return () => clearInterval(t)
  }, [estado, atualizar])

  if (estado === 'login') return <Login aoEntrar={() => void atualizar()} />
  if (!hoje) return <main className="login"><p>{falha || 'Abrindo…'}</p>{falha && <button className="principal" onClick={() => void atualizar()}>Tentar de novo</button>}</main>

  const esperando = hoje.contas.reduce((n, c) => n + c.tickets.filter((t) => ticketEsperando(c, t.id)).length, 0)
  const naPagina = (r: string) => r.split('/')[0] === (rota === 'externo' || rota === 'conta' || rota === '' ? 'balcao' : rota)

  return (
    <DadosContexto value={{ hoje, atualizar, aoSair }}>
      <header className="topo">
        <button className="menu" aria-expanded={menu} aria-controls="lateral" onClick={() => setMenu(!menu)}>Menu</button>
        <strong>{MENU.find(([r]) => naPagina(r))?.[1]}</strong>
      </header>
      {menu && <div className="fundo" onClick={() => setMenu(false)} />}
      <nav id="lateral" className={menu ? 'aberto' : ''}>
        {MENU.map(([r, nome]) => (
          <button key={r} aria-current={naPagina(r) ? 'page' : undefined} onClick={() => { ir(r); setMenu(false) }}>{nome}</button>
        ))}
        <button className="sair" onClick={() => void api.criar('/sair').then(aoSair, (e: Error) => setFalha(e.message))}>Sair</button>
      </nav>
      <main>
        {falha && <Erro>{falha} O que aparece aqui pode estar desatualizado.</Erro>}
        {esperando > 0 && <p className="aviso" role="status">{esperando === 1 ? '1 ticket esperando' : `${esperando} tickets esperando`} a impressora.</p>}
        <Tela hoje={hoje} />
      </main>
    </DadosContexto>
  )
}
