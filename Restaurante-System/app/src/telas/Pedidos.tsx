import { useState } from 'react'
import { totalDaConta } from '../../compartilhado/regras'
import type { Area, Conta } from '../../compartilhado/tipos'
import { api } from '../api'
import { ir, trocar } from '../rotas'
import { Erro, Opcoes, reais, useAcao, useDados } from '../ui'

export const paraEnviar = (c: Conta) => c.itens.filter((i) => i.cozinha && i.ticket_id === null)
export const nomeDaConta = (c: Conta) => (c.mesa === null ? c.cliente! : `Mesa ${c.mesa}`)

function Areas({ area, mesas }: { area: Area; mesas: boolean }) {
  return (
    <>
      <Opcoes rotulo="Área" valor={area} opcoes={[['balcao', 'Balcão'], ['externo', 'Externo']]} mudar={(a) => ir(a === 'externo' ? 'externo' : 'balcao/clientes')} />
      {area === 'balcao' && (
        <Opcoes rotulo="Pedido por" valor={mesas ? 'mesas' : 'clientes'} opcoes={[['clientes', 'Cliente'], ['mesas', 'Mesa']]} mudar={(m) => ir(`balcao/${m}`)} />
      )}
    </>
  )
}

function Linha({ nome, conta, abrir, ocupado }: { nome: string; conta?: Conta; abrir: () => void; ocupado?: boolean }) {
  const pendentes = conta ? paraEnviar(conta).length : 0
  return (
    <div className="linha pessoa">
      <span>
        <b>{nome}</b>
        {conta?.localizacao && <small>{conta.localizacao}</small>}
        {conta && conta.itens.length > 0 && <small>{reais(totalDaConta(conta))}</small>}
        {pendentes > 0 && <small className="falta">Falta enviar para a cozinha</small>}
      </span>
      <button aria-label={`Itens de ${nome}`} disabled={ocupado} onClick={abrir}>+ Itens</button>
    </div>
  )
}

export function Pedidos({ area, mesas }: { area: Area; mesas: boolean }) {
  const { hoje } = useDados()
  const { ocupado, erro, fazer } = useAcao()
  // Paid bills leave the list, unless something still has to reach the kitchen.
  const abertas = hoje.contas.filter((c) => c.area === area && (!c.pago || paraEnviar(c).length > 0))
  const clientes = abertas.filter((c) => c.mesa === null)

  return (
    <>
      <Areas area={area} mesas={mesas} />
      <Erro>{erro}</Erro>
      {mesas ? (
        <section className="cartao" aria-label="Mesas">
          {Array.from({ length: hoje.mesas }, (_, i) => i + 1).map((n) => {
            const conta = abertas.find((c) => c.mesa === n && !c.pago)
            return (
              <Linha key={n} nome={`Mesa ${n}`} conta={conta} ocupado={ocupado} abrir={() => conta
                ? ir(`conta/${conta.id}`)
                : void fazer(async () => {
                    const { id } = await api.criar<{ id: number }>('/contas', { area: 'balcao', mesa: n })
                    ir(`conta/${id}`)
                  })} />
            )
          })}
        </section>
      ) : (
        <>
          <section className="cartao" aria-label="Clientes">
            {clientes.length === 0 && <p className="nota">Nenhum cliente com pedido aberto.</p>}
            {clientes.map((c) => <Linha key={c.id} nome={nomeDaConta(c)} conta={c} abrir={() => ir(`conta/${c.id}`)} />)}
          </section>
          <div className="rodape"><button className="principal" onClick={() => ir(`${area}/novo`)}>Adicionar cliente</button></div>
        </>
      )}
    </>
  )
}

export function NovoCliente({ area }: { area: Area }) {
  const { ocupado, erro, fazer } = useAcao()
  const [cliente, setCliente] = useState('')
  const [localizacao, setLocalizacao] = useState('')
  const externo = area === 'externo'
  return (
    <form onSubmit={(e) => {
      e.preventDefault()
      void fazer(async () => {
        const { id } = await api.criar<{ id: number }>('/contas', externo ? { area, cliente, localizacao } : { area, cliente })
        trocar(`conta/${id}`)
      })
    }}>
      <h1>{externo ? 'Novo cliente externo' : 'Novo cliente no balcão'}</h1>
      <section className="cartao">
        <label>Nome<input value={cliente} maxLength={60} required autoFocus onChange={(e) => setCliente(e.target.value)} /></label>
        {externo && <label>Localização<input value={localizacao} maxLength={200} required onChange={(e) => setLocalizacao(e.target.value)} /></label>}
      </section>
      <Erro>{erro}</Erro>
      <div className="rodape dois">
        <button type="button" onClick={() => history.back()}>Voltar</button>
        <button className="principal" disabled={ocupado || !cliente.trim() || (externo && !localizacao.trim())}>Continuar</button>
      </div>
    </form>
  )
}
