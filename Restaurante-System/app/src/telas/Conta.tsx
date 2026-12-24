import { useEffect, useState } from 'react'
import { ticketEsperando, totalDaConta } from '../../compartilhado/regras'
import type { Conta, Item } from '../../compartilhado/tipos'
import { api } from '../api'
import { ir, trocar } from '../rotas'
import { Botao, Confirmar, Erro, Esqueleto, hora, reais, useAcao, useDados } from '../ui'
import { Bebidas, Refeicao } from './Item'
import { nomeDaConta, paraEnviar } from './Pedidos'

function situacao(c: Conta, i: Item) {
  if (i.cancelado) return 'Cancelado'
  if (!i.cozinha) return 'Não vai para a cozinha'
  if (i.ticket_id === null) return 'Falta enviar'
  return ticketEsperando(c, i.ticket_id) ? 'Esperando a impressora' : 'Impresso'
}

export function ItensDaConta({ conta, cancelar, tirando }: { conta: Conta; cancelar?: (i: Item) => void; tirando?: string | null }) {
  return conta.itens.map((i) => (
    <div key={i.id} className={`item ${i.cancelado ? 'cancelado' : ''}`}>
      <div className="titulo"><b>{i.titulo}</b><span>{reais(i.total)}</span></div>
      {i.linhas.length > 0 && <ul>{i.linhas.map((l, n) => <li key={n}>{l}</li>)}</ul>}
      {i.localizacao && <p className="nota">Entregar em: {i.localizacao}</p>}
      <div className="titulo">
        <small className={i.cozinha && i.ticket_id === null ? 'falta' : ''}>{situacao(conta, i)}</small>
        {cancelar && !i.cancelado && !conta.pago && (
          <button aria-label={`Cancelar ${i.titulo}`} disabled={tirando != null} aria-busy={tirando === i.id || undefined} onClick={() => cancelar(i)}>{i.ticket_id === null ? 'Tirar' : 'Cancelar'}</button>
        )}
      </div>
    </div>
  ))
}

export function Tickets({ conta }: { conta: Conta }) {
  const { ocupado, erro, fazer } = useAcao()
  const vivos = conta.tickets.filter((t) => conta.itens.some((i) => i.ticket_id === t.id && !i.cancelado))
  if (!vivos.length) return null
  return (
    <section>
      <h2>Tickets</h2>
      {vivos.map((t) => (
        <div className="linha" key={t.id}>
          <span>{hora(t.criado_em)}{t.localizacao && `, ${t.localizacao}`}<small className={t.impresso ? '' : 'falta'}>{t.impresso ? 'Impresso' : 'Não impresso'}</small></span>
          <Botao ocupado={ocupado} aria-label={`Imprimir de novo o ticket das ${hora(t.criado_em)}`} onClick={() => void fazer(() => api.criar(`/tickets/${t.id}/imprimir`))}>Imprimir de novo</Botao>
        </div>
      ))}
      <Erro>{erro}</Erro>
    </section>
  )
}

export function ContaTela({ id, item }: { id: number; item: string }) {
  const { hoje, atualizar } = useDados()
  const { ocupado, erro, fazer } = useAcao()
  const [cancelando, setCancelando] = useState<Item | null>(null)
  const [tirando, setTirando] = useState<string | null>(null)
  const conta = hoje.contas.find((c) => c.id === id)
  // It may have been made just now on another device: look once before saying it is not there.
  const [procurando, setProcurando] = useState(!conta)
  useEffect(() => { if (procurando) void atualizar().finally(() => setProcurando(false)) }, [procurando, atualizar])
  const tirar = (i: Item) => { setTirando(i.id); void fazer(() => api.apagar(`/itens/${i.id}`)).finally(() => setTirando(null)) }
  if (!conta && procurando) return <Esqueleto blocos={3} />
  if (!conta) return <section className="cartao centro"><p>Este pedido não está na lista de hoje.</p><button className="principal" onClick={() => trocar('balcao/clientes')}>Ver pedidos</button></section>

  const lista = conta.area === 'externo' ? 'externo' : conta.mesa === null ? 'balcao/clientes' : 'balcao/mesas'
  const voltar = item ? `conta/${id}` : lista
  const enviar = paraEnviar(conta)
  const titulo = (
    <div className="conta-topo">
      <button aria-label="Voltar" onClick={() => trocar(voltar)}>←</button>
      <h1>{nomeDaConta(conta)}<small>{conta.area === 'externo' ? `Externo, ${conta.localizacao}` : 'Balcão'}</small></h1>
    </div>
  )

  if (item && !conta.pago) {
    const pronto = () => trocar(`conta/${id}`)
    if (item === 'bebidas') return <>{titulo}<Bebidas conta={conta} pronto={pronto} /></>
    if (item === 'marmita' || (item === 'prato' && conta.area === 'balcao')) return <>{titulo}<Refeicao key={item} tipo={item} conta={conta} pronto={pronto} /></>
  }

  return (
    <>
      {titulo}
      {conta.pago ? <p className="pago-aviso">Conta paga. Para pedir mais, comece um novo pedido.</p> : (
        <div className="novos">
          <button onClick={() => ir(`conta/${id}/marmita`)}>Marmita</button>
          {conta.area === 'balcao' && <button onClick={() => ir(`conta/${id}/prato`)}>Prato</button>}
          <button className="todo" onClick={() => ir(`conta/${id}/bebidas`)}>Bebidas etc</button>
        </div>
      )}
      <section className="cartao" aria-label="Itens pedidos">
        {conta.itens.length === 0 && (
          <>
            <p className="nota">Nenhum item ainda.</p>
            <Botao ocupado={ocupado} onClick={() => void fazer(async () => { await api.apagar(`/contas/${id}`); trocar(lista) })}>Tirar da lista</Botao>
          </>
        )}
        <ItensDaConta conta={conta} tirando={tirando} cancelar={(i) => (i.ticket_id === null ? tirar(i) : setCancelando(i))} />
        {conta.itens.length > 0 && <div className="titulo total"><b>Total</b><b>{reais(totalDaConta(conta))}</b></div>}
      </section>
      <Tickets conta={conta} />
      <Erro>{erro}</Erro>
      <div className="rodape">
        <Botao className="principal" ocupado={ocupado} disabled={!enviar.length} onClick={() => void fazer(() => api.criar(`/contas/${id}/enviar`))}>
          {enviar.length ? `Enviar para cozinha (${enviar.length})` : 'Nada novo para a cozinha'}
        </Botao>
      </div>
      {cancelando && (
        <Confirmar pergunta={`Cancelar "${cancelando.titulo}"? Nada será impresso: avise a cozinha.`} sim="Cancelar item"
          aoNao={() => setCancelando(null)}
          aoSim={() => { const i = cancelando; setCancelando(null); tirar(i) }} />
      )}
    </>
  )
}
