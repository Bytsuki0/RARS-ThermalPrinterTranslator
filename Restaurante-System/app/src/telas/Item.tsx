import { useState } from 'react'
import { montarItem, PRATOS } from '../../compartilhado/regras'
import type { Conta, ItemEntrada, TipoPrato } from '../../compartilhado/tipos'
import { api } from '../api'
import { ir } from '../rotas'
import { Contador, Erro, lerReais, Opcoes, reais, useAcao, useDados } from '../ui'

interface Props { conta: Conta; pronto: () => void }
const TAMANHOS = {
  prato: [['prato_pequeno', 'Pequeno'], ['prato_normal', 'Normal']],
  marmita: [['marmita_p', 'P'], ['marmita_g', 'G']],
} as const

/** Where to deliver: the place given for the cliente, or another one for this item. */
function useLocal(conta: Conta) {
  const [outra, setOutra] = useState(false)
  const [texto, setTexto] = useState('')
  const campo = conta.area === 'externo' && (
    <section className="cartao">
      <h2>Localização</h2>
      <Opcoes rotulo="Localização" valor={outra ? 'outra' : 'mesma'} opcoes={[['mesma', conta.localizacao!], ['outra', 'Outra']]} mudar={(v) => setOutra(v === 'outra')} />
      {outra && <label>Onde entregar<input value={texto} maxLength={200} onChange={(e) => setTexto(e.target.value)} /></label>}
    </section>
  )
  return { campo, local: outra ? texto.trim() : null, falta: outra && !texto.trim() }
}

export function Refeicao({ tipo, conta, pronto }: Props & { tipo: 'prato' | 'marmita' }) {
  const { hoje } = useDados()
  const { ocupado, erro, fazer } = useAcao()
  const cardapio = hoje.cardapio!
  const [id] = useState(() => crypto.randomUUID())
  const [prato, setPrato] = useState<TipoPrato | null>(null)
  const [modo, setModo] = useState<'fixo' | 'descricao'>('fixo')
  const [quantidade, setQuantidade] = useState(1)
  const [salada, setSalada] = useState(false)
  const [sem, setSem] = useState<string[]>([])
  const [base, setBase] = useState({ arroz: true, feijao: true })
  const [carnes, setCarnes] = useState<Record<string, number>>({})
  const [ovos, setOvos] = useState(0)
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const { campo, local, falta } = useLocal(conta)

  const tamanho = <Opcoes rotulo="Tamanho" valor={prato} opcoes={TAMANHOS[tipo]} mudar={(p: TipoPrato) => { setPrato(p); setSalada(PRATOS[p].salada) }} />
  if (!prato) return <><h2>{tipo === 'prato' ? 'Tamanho do prato' : 'Tamanho da marmita'}</h2>{tamanho}</>

  const escolhidas = cardapio.carnes.filter((c) => carnes[c]).map((nome) => ({ nome, quantidade: carnes[nome]! }))
  const comum = { id, prato, quantidade, localizacao: local }
  const valorLido = lerReais(valor)
  const entrada: ItemEntrada = modo === 'fixo'
    ? { ...comum, modo, salada, ...base, sem: sem.filter((s) => cardapio.acompanhamentos.includes(s)), carnes: escolhidas, ovos, descricao }
    : { ...comum, modo, descricao, valor: valorLido }

  let total: number | null = null
  let problema = ''
  try { total = montarItem(entrada, conta.area, hoje).valor_unitario * quantidade } catch (e) { problema = (e as Error).message }
  if (modo === 'descricao' && valor.trim() && valorLido === null) problema = 'Confira o valor, por exemplo 18,50.'
  if (falta) problema = 'Escreva a localização.'
  if (modo === 'descricao' && !descricao.trim()) problema = 'Escreva a descrição.'

  const marcar = (nome: string, marcado: boolean, mudar: (m: boolean) => void) => (
    <label className="linha marcar" key={nome}><span>{nome}</span><input type="checkbox" checked={marcado} onChange={(e) => mudar(e.target.checked)} /></label>
  )

  return (
    <form onSubmit={(e) => { e.preventDefault(); void fazer(async () => { await api.criar(`/contas/${conta.id}/itens`, entrada); pronto() }) }}>
      {tamanho}
      <section className="cartao"><Contador nome={tipo === 'prato' ? 'Número de pratos' : 'Número de marmitas'} valor={quantidade} min={1} max={99} mudar={setQuantidade} /></section>
      <Opcoes rotulo="Modo" valor={modo} opcoes={[['fixo', 'Fixo'], ['descricao', 'Descrição']]} mudar={setModo} />

      {modo === 'fixo' ? (
        <>
          <section className="cartao">
            <h2>Carnes</h2>
            {cardapio.carnes.map((c) => <Contador key={c} nome={c} valor={carnes[c] ?? 0} mudar={(n) => setCarnes({ ...carnes, [c]: n })} />)}
          </section>
          <section className="cartao">
            <h2>Acompanhamentos</h2>
            {marcar('Arroz', base.arroz, (arroz) => setBase({ ...base, arroz }))}
            {marcar('Feijão', base.feijao, (feijao) => setBase({ ...base, feijao }))}
            {cardapio.acompanhamentos.map((a) => marcar(a, !sem.includes(a), (m) => setSem(m ? sem.filter((s) => s !== a) : [...sem, a])))}
          </section>
          <section className="cartao">
            <h2>Salada</h2>
            <Opcoes rotulo="Salada" valor={salada ? 'sim' : 'nao'} opcoes={[['nao', 'Não'], ['sim', 'Sim']]} mudar={(v) => setSalada(v === 'sim')} />
          </section>
          <section className="cartao"><Contador nome="Ovos" valor={ovos} mudar={setOvos} /></section>
          <section className="cartao"><label>Descrição extra<textarea value={descricao} maxLength={500} rows={3} onChange={(e) => setDescricao(e.target.value)} /></label></section>
        </>
      ) : (
        <section className="cartao">
          <label>Descrição<textarea value={descricao} maxLength={500} rows={5} onChange={(e) => setDescricao(e.target.value)} /></label>
          <label>Valor de cada um<input inputMode="decimal" value={valor} placeholder="Preço normal" onChange={(e) => setValor(e.target.value)} /></label>
        </section>
      )}
      {campo}
      <Erro>{erro}</Erro>
      <div className="rodape">
        <p className={problema ? 'falta' : 'preco'}>{problema || reais(total!)}</p>
        <button className="principal" disabled={ocupado || !!problema}>{modo === 'fixo' && !escolhidas.length ? 'Confirmar sem carne' : 'Confirmar pedido'}</button>
      </div>
    </form>
  )
}

export function Bebidas({ conta, pronto }: Props) {
  const { hoje } = useDados()
  const { ocupado, erro, fazer } = useAcao()
  const [quantos, setQuantos] = useState<Record<number, number>>({})
  // One id per product, so that trying again after a failure repeats nothing.
  const [ids] = useState(() => new Map<number, string>())
  const { campo, local, falta } = useLocal(conta)
  const produtos = hoje.produtos.filter((p) => p.chave === null)
  const escolhidos = produtos.filter((p) => quantos[p.id])
  const total = escolhidos.reduce((s, p) => s + p.preco! * quantos[p.id]!, 0)

  if (!produtos.length) return <section className="cartao centro"><p>Nenhum item cadastrado.</p><button className="principal" onClick={() => ir('precos')}>Cadastrar em Preços e itens</button></section>
  return (
    <form onSubmit={(e) => {
      e.preventDefault()
      void fazer(async () => {
        for (const p of escolhidos) {
          const id = ids.get(p.id) ?? crypto.randomUUID()
          ids.set(p.id, id)
          await api.criar(`/contas/${conta.id}/itens`, { modo: 'produto', id, produto_id: p.id, quantidade: quantos[p.id]!, localizacao: local } satisfies ItemEntrada)
        }
        pronto()
      })
    }}>
      <section className="cartao">
        <h2>Bebidas etc</h2>
        {produtos.map((p) => <Contador key={p.id} nome={`${p.nome}, ${reais(p.preco!)}`} valor={quantos[p.id] ?? 0} max={99} mudar={(n) => setQuantos({ ...quantos, [p.id]: n })} />)}
      </section>
      {campo}
      <Erro>{erro}</Erro>
      <div className="rodape">
        <p className={falta ? 'falta' : 'preco'}>{falta ? 'Escreva a localização.' : reais(total)}</p>
        <button className="principal" disabled={ocupado || !escolhidos.length || falta}>Confirmar pedido</button>
      </div>
    </form>
  )
}
