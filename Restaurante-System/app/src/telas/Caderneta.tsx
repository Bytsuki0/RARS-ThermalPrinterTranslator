import { useCallback, useEffect, useState } from 'react'
import { consumo, contar, relatorio, totalDaConta } from '../../compartilhado/regras'
import type { Conta } from '../../compartilhado/tipos'
import { api, SemLogin } from '../api'
import { Botao, DadosContexto, Erro, Esqueleto, hora, reais, useAcao, useDados } from '../ui'
import { ItensDaConta, Tickets } from './Conta'
import { nomeDaConta, paraEnviar } from './Pedidos'

const comItens = (contas: Conta[]) => contas.filter((c) => c.itens.length > 0)

function Cartao({ conta }: { conta: Conta }) {
  const { ocupado, erro, fazer } = useAcao()
  const { itens, extras } = consumo([conta])
  const resumo = [...itens, ...extras].map((x) => contar(x.nome, x.quantidade)).join(', ')
  return (
    <details className={`cartao conta ${conta.pago ? 'pago' : ''}`}>
      <summary>
        <span><b>{nomeDaConta(conta)}</b><small>{conta.area === 'externo' ? 'Externo' : 'Balcão'}, {hora(conta.criado_em)}{conta.pago && ', pago'}</small></span>
        <b>{reais(totalDaConta(conta))}</b>
        <span className="resumo">{resumo || 'Tudo cancelado'}</span>
      </summary>
      {!conta.pago && paraEnviar(conta).length > 0 && <p className="falta">Há itens que não foram enviados para a cozinha.</p>}
      <ItensDaConta conta={conta} />
      <Tickets conta={conta} />
      <Erro>{erro}</Erro>
      <Botao className={conta.pago ? 'largo' : 'largo pagar'} ocupado={ocupado} onClick={() => void fazer(() => api.mudar(`/contas/${conta.id}/pago`, { pago: !conta.pago }))}>
        {conta.pago ? 'Desmarcar pago' : `Marcar como pago, ${reais(totalDaConta(conta))}`}
      </Botao>
    </details>
  )
}

export function Caderneta() {
  const contas = comItens(useDados().hoje.contas)
  return (
    <>
      <h1>Caderneta de hoje</h1>
      {contas.length === 0 && <p className="nota">Nenhum pedido ainda hoje.</p>}
      {contas.map((c) => <Cartao key={c.id} conta={c} />)}
    </>
  )
}

export function Relatorio() {
  const dados = useDados()
  const { hoje, atualizar, aoSair } = dados
  const [dia, setDia] = useState(hoje.hoje)
  const [lido, setLido] = useState<{ dia: string; contas: Conta[] } | null>(null)
  const [erro, setErro] = useState('')
  const ehHoje = dia === hoje.hoje

  const lerDia = useCallback(async (d: string) => {
    setErro('')
    try {
      const contas = await api.ler<Conta[]>(`/relatorio/${d}`)
      setLido({ dia: d, contas })
    } catch (e) {
      if (e instanceof SemLogin) aoSair()
      else setErro((e as Error).message)
    }
  }, [aoSair])
  useEffect(() => { if (!ehHoje && dia) void lerDia(dia) }, [dia, ehHoje, lerDia])

  // A slow answer for another day must not show up under this one.
  const contas = ehHoje ? hoje.contas : lido?.dia === dia ? lido.contas : null
  const r = contas && relatorio(contas)
  return (
    <DadosContexto value={{ ...dados, atualizar: async () => { await (ehHoje ? atualizar() : lerDia(dia)) } }}>
      <h1>Relatório diário</h1>
      <label>Dia<input type="date" value={dia} max={hoje.hoje} onChange={(e) => e.target.value && setDia(e.target.value)} /></label>
      <Erro>{erro}</Erro>
      {!r ? (erro ? <button className="principal" onClick={() => void lerDia(dia)}>Tentar de novo</button> : <Esqueleto blocos={5} />) : (
        <>
          <dl className="totais">
            <div><dt>Total vendido</dt><dd>{reais(r.vendido)}</dd></div>
            <div><dt>Pago</dt><dd>{reais(r.pago)}</dd></div>
            <div><dt>Não pago</dt><dd>{reais(r.aberto)}</dd></div>
          </dl>
          <section className="cartao">
            <h2>Vendidos</h2>
            {r.itens.length === 0 && <p className="nota">Nada vendido neste dia.</p>}
            {[...r.itens, ...r.extras].map((x) => <div className="linha" key={x.nome}><span>{x.nome.charAt(0).toUpperCase() + x.nome.slice(1)}</span><b>{x.quantidade}</b></div>)}
          </section>
          <h2>Pedidos</h2>
          {comItens(contas!).map((c) => <Cartao key={c.id} conta={c} />)}
        </>
      )}
    </DadosContexto>
  )
}
