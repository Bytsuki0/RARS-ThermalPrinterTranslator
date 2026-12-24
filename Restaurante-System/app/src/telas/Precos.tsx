import { useState } from 'react'
import type { Produto } from '../../compartilhado/tipos'
import { api } from '../api'
import { Botao, Confirmar, Erro, lerReais, useAcao, useDados } from '../ui'

const escrever = (p: number | null) => (p === null ? '' : (p / 100).toFixed(2).replace('.', ','))

function Preco({ p }: { p: Produto }) {
  const { ocupado, erro, fazer } = useAcao()
  const [texto, setTexto] = useState(escrever(p.preco))
  const [tirando, setTirando] = useState(false)
  const novo = lerReais(texto)
  return (
    <form className="preco-linha" onSubmit={(e) => { e.preventDefault(); void fazer(async () => { await api.mudar(`/produtos/${p.id}`, { preco: novo }); setTexto(escrever(novo)) }) }}>
      <label>{p.nome}<input inputMode="decimal" value={texto} placeholder="Sem preço" onChange={(e) => setTexto(e.target.value)} /></label>
      <Botao ocupado={ocupado} disabled={novo === null || novo === p.preco}>Salvar</Botao>
      {p.chave === null && <button type="button" aria-label={`Tirar ${p.nome}`} onClick={() => setTirando(true)}>−</button>}
      <Erro>{erro}</Erro>
      {tirando && <Confirmar pergunta={`Tirar "${p.nome}" da lista? Os pedidos já feitos não mudam.`} sim="Tirar" aoNao={() => setTirando(false)}
        aoSim={() => { setTirando(false); void fazer(() => api.apagar(`/produtos/${p.id}`)) }} />}
    </form>
  )
}

function NovoItem() {
  const { ocupado, erro, fazer } = useAcao()
  const [nome, setNome] = useState('')
  const [preco, setPreco] = useState('')
  const valor = lerReais(preco)
  return (
    <form onSubmit={(e) => { e.preventDefault(); void fazer(async () => { await api.criar('/produtos', { nome, preco: valor }); setNome(''); setPreco('') }) }}>
      <label>Nome do novo item<input value={nome} maxLength={60} placeholder="Coca 2L" onChange={(e) => setNome(e.target.value)} /></label>
      <label>Preço<input inputMode="decimal" value={preco} placeholder="0,00" onChange={(e) => setPreco(e.target.value)} /></label>
      <Erro>{erro}</Erro>
      <Botao className="principal" ocupado={ocupado} disabled={!nome.trim() || valor === null}>Adicionar item</Botao>
    </form>
  )
}

function Mesas() {
  const { hoje } = useDados()
  const { ocupado, erro, fazer } = useAcao()
  const [texto, setTexto] = useState(String(hoje.mesas))
  const n = Number(texto)
  return (
    <form className="preco-linha" onSubmit={(e) => { e.preventDefault(); void fazer(() => api.mudar('/mesas', { mesas: n })) }}>
      <label>Número de mesas<input inputMode="numeric" value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
      <Botao ocupado={ocupado} disabled={!Number.isInteger(n) || n < 1 || n > 200 || n === hoje.mesas}>Salvar</Botao>
      <Erro>{erro}</Erro>
    </form>
  )
}

export function Precos() {
  const { hoje } = useDados()
  return (
    <>
      <h1>Preços e itens</h1>
      <p className="nota">Mudar um preço não muda os pedidos já feitos.</p>
      <section className="cartao"><h2>Preços fixos</h2>{hoje.produtos.filter((p) => p.chave !== null).map((p) => <Preco key={p.id} p={p} />)}</section>
      <section className="cartao"><h2>Bebidas etc</h2>{hoje.produtos.filter((p) => p.chave === null).map((p) => <Preco key={p.id} p={p} />)}<NovoItem /></section>
      <section className="cartao"><h2>Mesas</h2><Mesas /></section>
    </>
  )
}
