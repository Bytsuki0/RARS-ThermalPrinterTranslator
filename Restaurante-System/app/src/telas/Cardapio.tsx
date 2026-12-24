import { useState } from 'react'
import { api } from '../api'
import { ir } from '../rotas'
import { Botao, Erro, useAcao, useDados } from '../ui'

export function PrimeiraAbertura() {
  return (
    <section className="cartao centro">
      <h1>Bom dia!</h1>
      <p>Adicione as carnes e os acompanhamentos de hoje para começar os pedidos.</p>
      <button className="principal" onClick={() => ir('cardapio')}>Adicionar</button>
    </section>
  )
}

const juntar = (itens: string[], novo: string) => {
  const n = novo.trim()
  return n && !itens.some((i) => i.toLowerCase() === n.toLowerCase()) ? [...itens, n] : itens
}

function Lista(p: { titulo: string; itens: string[]; texto: string; setTexto: (t: string) => void; mudar: (l: string[]) => void }) {
  const adicionar = () => { p.mudar(juntar(p.itens, p.texto)); p.setTexto('') }
  return (
    <section className="cartao">
      <h2>{p.titulo}</h2>
      <form className="adicionar" onSubmit={(e) => { e.preventDefault(); adicionar() }}>
        <input aria-label={`Novo item em ${p.titulo}`} value={p.texto} maxLength={60} onChange={(e) => p.setTexto(e.target.value)} />
        <button aria-label={`Adicionar em ${p.titulo}`}>+</button>
      </form>
      {p.itens.map((i) => (
        <div className="linha" key={i}>
          <span>{i}</span>
          <button aria-label={`Tirar ${i}`} onClick={() => p.mudar(p.itens.filter((x) => x !== i))}>−</button>
        </div>
      ))}
    </section>
  )
}

export function CardapioTela() {
  const { hoje } = useDados()
  const { ocupado, erro, fazer } = useAcao()
  const [acomp, setAcomp] = useState(hoje.cardapio?.acompanhamentos ?? [])
  const [carnes, setCarnes] = useState(hoje.cardapio?.carnes ?? [])
  const [textoA, setTextoA] = useState('')
  const [textoC, setTextoC] = useState('')
  const anterior = hoje.cardapio_anterior

  // Text typed but not added with + still counts.
  const final = { acompanhamentos: juntar(acomp, textoA), carnes: juntar(carnes, textoC) }
  const falta = !final.carnes.length || !final.acompanhamentos.length

  return (
    <>
      <h1>Cardápio de hoje</h1>
      {anterior && !acomp.length && !carnes.length && (
        <button className="largo" onClick={() => { setAcomp(anterior.acompanhamentos); setCarnes(anterior.carnes) }}>Copiar o último cardápio</button>
      )}
      <Lista titulo="Acompanhamentos" itens={acomp} texto={textoA} setTexto={setTextoA} mudar={setAcomp} />
      <Lista titulo="Carnes" itens={carnes} texto={textoC} setTexto={setTextoC} mudar={setCarnes} />
      <p className="nota">Arroz e feijão já vêm em todos os pedidos. Pedidos já feitos não mudam.</p>
      <Erro>{erro}</Erro>
      <div className="rodape">
        {falta && <p className="nota">Adicione pelo menos 1 acompanhamento e 1 carne.</p>}
        <Botao className="principal" ocupado={ocupado} disabled={falta} onClick={() => void fazer(() => api.mudar('/cardapio', final), () => ir('balcao/clientes'))}>Finalizar</Botao>
      </div>
    </>
  )
}
