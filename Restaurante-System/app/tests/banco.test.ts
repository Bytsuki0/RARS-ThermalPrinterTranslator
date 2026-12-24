import { beforeAll, beforeEach, expect, test } from 'vitest'
// @ts-expect-error plain JavaScript helper
import { abrirBanco, rpc as chamar } from '../local/banco.mjs'

let db: any
const rpc = (f: string, a = {}) => chamar(db, f, a)
const item = (extra = {}) => ({
  id: crypto.randomUUID(), tipo: 'Marmita P', quantidade: 2, titulo: '2 - Marmitas P', linhas: ['Frango'],
  extras: [], valor_unitario: 1500, localizacao: null, cozinha: true, ...extra,
})
const externo = () => rpc('abrir_conta', { p_area: 'externo', p_cliente: 'Maria', p_mesa: null, p_localizacao: 'Rua A' })
const mesa = (n: number) => rpc('abrir_conta', { p_area: 'balcao', p_cliente: null, p_mesa: n, p_localizacao: null })
const add = (conta: number, i: object) => rpc('adicionar_item', { p_conta_id: conta, p_item: i })
const enviar = (conta: number) => rpc('enviar_para_cozinha', { p_conta_id: conta })
const pagar = (conta: number, pago = true) => rpc('marcar_pago', { p_conta_id: conta, p_pago: pago })
const fila = () => rpc('tickets_para_imprimir')

// Starting the database takes over a second, so the tests share it, emptied each time.
beforeAll(async () => { db = await abrirBanco() })
beforeEach(() => db.exec('truncate contas, tickets, itens, cardapios restart identity'))

test('the public keys can read and run nothing', async () => {
  for (const papel of ['anon', 'authenticated']) {
    await expect(chamar(db, 'preparo', {}, papel)).rejects.toThrow(/permission denied/)
    await expect(db.transaction(async (tx: any) => {
      await tx.exec(`set local role ${papel}`); await tx.query('select * from contas')
    })).rejects.toThrow(/permission denied/)
  }
})

test('a ticket carries only what is new, then waits until printed', async () => {
  const c = await externo()
  await add(c, item())
  expect(await enviar(c)).toBe(1)
  const [t] = await fila()
  expect(t).toMatchObject({ origem: 'externo', cliente: 'Maria', localizacao: 'Rua A', total: 3000, pago: false,
    itens: [{ titulo: '2 - Marmitas P', linhas: ['Frango'] }] })
  await rpc('marcar_impresso', { p_ticket_id: t.id, p_solicitado_em: t.solicitado_em })
  expect(await fila()).toEqual([])
  await expect(enviar(c)).rejects.toThrow('nada novo')
  await add(c, item({ quantidade: 1, titulo: '1 - Marmita P' }))
  await enviar(c)
  expect((await fila())[0].total).toBe(1500)
  await rpc('imprimir_de_novo', { p_ticket_id: t.id })
  expect(await fila()).toHaveLength(2)
})

test('one ticket per delivery place', async () => {
  const c = await externo()
  await add(c, item()); await add(c, item({ localizacao: 'Rua B' })); await add(c, item({ localizacao: 'Rua A' }))
  expect(await enviar(c)).toBe(2)
  expect((await fila()).map((t: any) => [t.localizacao, t.itens.length])).toEqual([['Rua A', 2], ['Rua B', 1]])
})

test('balcão: no prices, and items not for the kitchen stay off the ticket', async () => {
  const c = await mesa(1)
  await add(c, item({ cozinha: false, titulo: '1 - Coca 2L' }))
  await expect(enviar(c)).rejects.toThrow('nada novo')
  await add(c, item())
  await enviar(c)
  const [t] = await fila()
  expect(t).toMatchObject({ origem: 'balcao', mesa: 1, total: null, pago: null })
  expect(t.itens).toHaveLength(1)
})

test('cancelling: unsent is removed, sent is marked and does not print', async () => {
  const c = await mesa(1), a = item(), b = item()
  await add(c, a)
  await rpc('cancelar_item', { p_item_id: a.id })
  await add(c, b); await enviar(c)
  await rpc('cancelar_item', { p_item_id: b.id })
  expect(await fila()).toEqual([])
  const [conta] = await rpc('contas_do_dia', { p_dia: (await rpc('preparo')).hoje })
  expect(conta.itens.map((i: any) => [i.id, i.cancelado])).toEqual([[b.id, true]])
})

test('a mesa has one open bill, and paying it starts a new one', async () => {
  const c = await mesa(3)
  expect(await mesa(3)).toBe(c)
  const i = item()
  await add(c, i); await add(c, i) // same request twice
  await pagar(c)
  await expect(add(c, item())).rejects.toThrow('já foi paga')
  await expect(rpc('cancelar_item', { p_item_id: i.id })).rejects.toThrow('já foi paga')
  expect(await mesa(3)).not.toBe(c)
  await expect(pagar(c, false)).rejects.toThrow('outro pedido aberto')
  await expect(mesa(8)).rejects.toThrow('não existe')
  const contas = await rpc('contas_do_dia', { p_dia: (await rpc('preparo')).hoje })
  expect(contas[0].itens).toHaveLength(1)
})

test('a ticket from an earlier day prints only when asked for', async () => {
  const c = await externo()
  await add(c, item()); await enviar(c)
  await db.query("update tickets set solicitado_em = now() - interval '1 day'")
  expect(await fila()).toEqual([])
  await rpc('imprimir_de_novo', { p_ticket_id: 1 })
  expect(await fila()).toHaveLength(1)
})
