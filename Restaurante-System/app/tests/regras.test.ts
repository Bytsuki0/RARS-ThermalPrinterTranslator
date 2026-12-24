import { expect, test } from 'vitest'
import { consumo, montarItem, relatorio } from '../compartilhado/regras'
import type { Conta, ItemEntrada, Preparo } from '../compartilhado/tipos'

const preparo: Preparo = {
  hoje: '2026-12-24', mesas: 7, cardapio_anterior: null,
  cardapio: { carnes: ['Frango', 'Carne de panela'], acompanhamentos: ['Macarrão', 'Farofa'] },
  produtos: [
    ['prato_pequeno', 'Prato pequeno', 1800], ['prato_normal', 'Prato normal', 2800], ['marmita_p', 'Marmita P', 1500],
    ['marmita_g', 'Marmita G', null], ['ovo', 'Ovo', 200], ['salada', 'Salada', 300], ['carne_extra', 'Carne a mais', 500],
    [null, 'Coca 2L', 1200],
  ].map(([chave, nome, preco], id) => ({ id, chave, nome, preco }) as Preparo['produtos'][number]),
}
type Fixo = Extract<ItemEntrada, { modo: 'fixo' }>
const fixo = (extra: Partial<Fixo> = {}): Fixo => ({
  id: 'x', modo: 'fixo', prato: 'prato_pequeno', quantidade: 1, localizacao: null, salada: false, arroz: true, feijao: true,
  sem: [], carnes: [{ nome: 'Frango', quantidade: 1 }], ovos: 0, descricao: '', ...extra,
})

test('defaults add nothing but the carne', () => {
  expect(montarItem(fixo(), 'balcao', preparo)).toMatchObject({ titulo: '1 - Prato pequeno', linhas: ['Frango'], valor_unitario: 1800 })
  expect(montarItem(fixo({ prato: 'prato_normal', salada: true, quantidade: 3 }), 'balcao', preparo))
    .toMatchObject({ titulo: '3 - Pratos normais', linhas: ['Frango'], valor_unitario: 2800 })
})

test('differences are written, and extras are charged per unit', () => {
  const i = montarItem(fixo({
    quantidade: 3, salada: true, feijao: false, sem: ['Macarrão'], ovos: 2, descricao: 'bem passado\n\n sem sal ',
    carnes: [{ nome: 'Frango', quantidade: 1 }, { nome: 'Carne de panela', quantidade: 2 }],
  }), 'balcao', preparo)
  expect(i.linhas).toEqual(['Frango', 'Carne de panela x2', 'Sem feijão', 'Sem macarrão', '2 ovos', 'Com salada', 'bem passado', 'sem sal'])
  expect(i.valor_unitario).toBe(1800 + 2 * 500 + 2 * 200 + 300)
})

test('removing the salad or the carne gives no discount', () => {
  expect(montarItem(fixo({ prato: 'prato_normal', salada: false, carnes: [] }), 'balcao', preparo))
    .toMatchObject({ linhas: ['Sem carne', 'Sem salada'], valor_unitario: 2800 })
})

test('marmita can have salad, at the salad price', () => {
  expect(montarItem(fixo({ prato: 'marmita_p', salada: true }), 'externo', preparo))
    .toMatchObject({ linhas: ['Frango', 'Com salada'], valor_unitario: 1800 })
})

test('descrição uses the price of the prato unless one is typed', () => {
  const d = { id: 'x', modo: 'descricao', prato: 'marmita_p', quantidade: 2, localizacao: null, descricao: 'só frango' } as const
  expect(montarItem({ ...d, valor: null }, 'externo', preparo)).toMatchObject({ titulo: '2 - Marmitas P', linhas: ['só frango'], valor_unitario: 1500 })
  expect(montarItem({ ...d, valor: 990 }, 'externo', preparo).valor_unitario).toBe(990)
})

test('bebidas go to the kitchen only from externo', () => {
  const p = { id: 'x', modo: 'produto', produto_id: 7, quantidade: 2, localizacao: null } as const
  expect(montarItem(p, 'balcao', preparo)).toMatchObject({ titulo: '2 - Coca 2L', cozinha: false, valor_unitario: 1200 })
  expect(montarItem(p, 'externo', preparo).cozinha).toBe(true)
})

test('what is not allowed is refused', () => {
  expect(() => montarItem(fixo(), 'externo', preparo)).toThrow('só para o balcão')
  expect(() => montarItem(fixo({ prato: 'marmita_g' }), 'balcao', preparo)).toThrow('Falta o preço de "Marmita G"')
  expect(() => montarItem(fixo({ carnes: [{ nome: 'Peixe', quantidade: 1 }] }), 'balcao', preparo)).toThrow('não está mais no cardápio')
  expect(() => montarItem(fixo({ localizacao: 'Rua A' }), 'balcao', preparo)).toThrow('localização')
  expect(() => montarItem(fixo(), 'balcao', { ...preparo, cardapio: null })).toThrow('cardápio de hoje')
})

test('Caderneta and Relatório leave cancelled items out', () => {
  const item = (tipo: string, quantidade: number, total: number, cancelado = false) =>
    ({ tipo, quantidade, total, cancelado, extras: tipo === 'Coca 2L' ? [] : [{ nome: 'carne a mais', quantidade: 1, valor: 500 }] })
  const contas = [
    { pago: true, itens: [item('Prato pequeno', 2, 4600), item('Coca 2L', 1, 1200)] },
    { pago: false, itens: [item('Prato pequeno', 1, 2300), item('Marmita P', 9, 9999, true)] },
  ] as unknown as Conta[]
  expect(relatorio(contas)).toEqual({
    vendido: 8100, pago: 5800, aberto: 2300,
    itens: [{ nome: 'Prato pequeno', quantidade: 3 }, { nome: 'Coca 2L', quantidade: 1 }], extras: [{ nome: 'carne a mais', quantidade: 3 }],
  })
  expect(consumo([contas[0]!]).extras).toEqual([{ nome: 'carne a mais', quantidade: 2 }])
})
