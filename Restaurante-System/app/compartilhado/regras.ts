// The rules of the pedido: ../../regras-do-pedido.md
// The Worker's result is the one that counts. The browser runs the same code only
// to show the price while the item is being put together.
import type { Area, Conta, Extra, ItemEntrada, Preparo, TipoPrato } from './tipos'

/** A rule was broken. The message is shown to the user. */
export class ErroDeRegra extends Error {}

export const PRATOS: Record<TipoPrato, { um: string; varios: string; marmita: boolean; salada: boolean }> = {
  prato_pequeno: { um: 'Prato pequeno', varios: 'Pratos pequenos', marmita: false, salada: false },
  prato_normal: { um: 'Prato normal', varios: 'Pratos normais', marmita: false, salada: true },
  marmita_p: { um: 'Marmita P', varios: 'Marmitas P', marmita: true, salada: false },
  marmita_g: { um: 'Marmita G', varios: 'Marmitas G', marmita: true, salada: false },
}

export interface ItemPronto {
  id: string
  tipo: string
  quantidade: number
  titulo: string
  linhas: string[]
  extras: Extra[]
  valor_unitario: number
  localizacao: string | null
  cozinha: boolean
}

const sem = (nome: string) => `Sem ${nome.charAt(0).toLowerCase()}${nome.slice(1)}`
const linhasDe = (texto: string) => texto.split('\n').map((l) => l.trim()).filter(Boolean)

function precoDe(preparo: Preparo, chave: string): number {
  const p = preparo.produtos.find((x) => x.chave === chave)
  if (p?.preco == null) throw new ErroDeRegra(`Falta o preço de "${p?.nome ?? chave}". Preencha na aba Preços.`)
  return p.preco
}

/** Turns what was chosen on the screen into the words and the price of an item. */
export function montarItem(e: ItemEntrada, area: Area, preparo: Preparo): ItemPronto {
  if (e.localizacao && area !== 'externo') throw new ErroDeRegra('Só pedidos externos têm localização.')
  const base = { id: e.id, quantidade: e.quantidade, localizacao: e.localizacao }

  if (e.modo === 'produto') {
    const p = preparo.produtos.find((x) => x.id === e.produto_id && x.chave === null)
    if (p?.preco == null) throw new ErroDeRegra('Este item não está mais na lista.')
    return {
      ...base, tipo: p.nome, titulo: `${e.quantidade} - ${p.nome}`, linhas: [], extras: [],
      valor_unitario: p.preco, cozinha: area === 'externo',
    }
  }

  const prato = PRATOS[e.prato]
  if (area === 'externo' && !prato.marmita) throw new ErroDeRegra('Pratos são só para o balcão.')
  const titulo = `${e.quantidade} - ${e.quantidade === 1 ? prato.um : prato.varios}`
  const pronto = { ...base, tipo: prato.um, titulo, cozinha: true }

  if (e.modo === 'descricao') {
    return { ...pronto, linhas: linhasDe(e.descricao), extras: [], valor_unitario: e.valor ?? precoDe(preparo, e.prato) }
  }

  const cardapio = preparo.cardapio
  if (!cardapio) throw new ErroDeRegra('Preencha o cardápio de hoje primeiro.')
  for (const [escolhidos, opcoes] of [[e.carnes.map((c) => c.nome), cardapio.carnes], [e.sem, cardapio.acompanhamentos]] as const) {
    if (new Set(escolhidos).size !== escolhidos.length) throw new ErroDeRegra('Item repetido no pedido.')
    const fora = escolhidos.find((n) => !opcoes.includes(n))
    if (fora) throw new ErroDeRegra(`"${fora}" não está mais no cardápio de hoje.`)
  }

  const linhas = e.carnes.map((c) => (c.quantidade > 1 ? `${c.nome} x${c.quantidade}` : c.nome))
  if (!e.carnes.length) linhas.push('Sem carne')
  if (!e.arroz) linhas.push('Sem arroz')
  if (!e.feijao) linhas.push('Sem feijão')
  linhas.push(...cardapio.acompanhamentos.filter((a) => e.sem.includes(a)).map(sem))
  if (e.ovos) linhas.push(e.ovos === 1 ? '1 ovo' : `${e.ovos} ovos`)
  if (e.salada !== prato.salada) linhas.push(e.salada ? 'Com salada' : 'Sem salada')
  linhas.push(...linhasDe(e.descricao))

  const extras: Extra[] = []
  const cobrar = (chave: string, nome: string, quantidade: number) => {
    if (quantidade > 0) extras.push({ nome, quantidade, valor: precoDe(preparo, chave) })
  }
  cobrar('carne_extra', 'carne a mais', e.carnes.reduce((s, c) => s + c.quantidade, 0) - 1)
  cobrar('ovo', 'ovo', e.ovos)
  cobrar('salada', 'salada à parte', e.salada && !prato.salada ? 1 : 0)

  return {
    ...pronto, linhas, extras,
    valor_unitario: precoDe(preparo, e.prato) + extras.reduce((s, x) => s + x.quantidade * x.valor, 0),
  }
}

const PLURAIS: Record<string, string> = {
  ...Object.fromEntries(Object.values(PRATOS).map((p) => [p.um, p.varios])),
  ovo: 'ovos', 'carne a mais': 'carnes a mais', 'salada à parte': 'saladas à parte',
}
/** `2 Pratos pequenos`. Items typed by the user, such as `Coca 2L`, stay as typed. */
export const contar = (nome: string, n: number) => `${n} ${n === 1 ? nome : (PLURAIS[nome] ?? nome)}`

export const totalDaConta = (c: Conta) => c.itens.reduce((s, i) => s + (i.cancelado ? 0 : i.total), 0)

/** Adds up quantities by name, keeping the order in which the names first appear. */
function somar(pares: Iterable<[string, number]>) {
  const m = new Map<string, number>()
  for (const [nome, n] of pares) m.set(nome, (m.get(nome) ?? 0) + n)
  return [...m].map(([nome, quantidade]) => ({ nome, quantidade }))
}

/** What a mesa or cliente consumed, for the Caderneta: items first, then extras. */
export function consumo(contas: Conta[]) {
  const itens = contas.flatMap((c) => c.itens).filter((i) => !i.cancelado)
  return {
    itens: somar(itens.map((i) => [i.tipo, i.quantidade])),
    extras: somar(itens.flatMap((i) => i.extras.map((x): [string, number] => [x.nome, x.quantidade * i.quantidade]))),
  }
}

export function relatorio(contas: Conta[]) {
  const soma = (l: Conta[]) => l.reduce((s, c) => s + totalDaConta(c), 0)
  return { vendido: soma(contas), pago: soma(contas.filter((c) => c.pago)), aberto: soma(contas.filter((c) => !c.pago)), ...consumo(contas) }
}

/** A ticket whose items were all cancelled will never print, so it is not waiting. */
export const ticketEsperando = (c: Conta, id: number) =>
  c.tickets.some((t) => t.id === id && !t.impresso) && c.itens.some((i) => i.ticket_id === id && !i.cancelado)
