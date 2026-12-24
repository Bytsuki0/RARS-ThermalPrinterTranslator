import { Hono, type Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import { ErroDeRegra, montarItem } from '../compartilhado/regras'
import {
  CardapioEntrada, ContaEntrada, ImpressoEntrada, ItemEntrada, LoginEntrada, MesasEntrada, PagoEntrada, PrecoEntrada, ProdutoEntrada,
  type Area, type Conta, type Hoje, type Preparo,
} from '../compartilhado/tipos'
import { entrar, exigirImpressora, exigirLogin, sair } from './sessao'
import { rpc } from './supabase'

const app = new Hono<{ Bindings: Env }>().basePath('/api')

const ler = async <T extends z.ZodType>(c: Context, formato: T): Promise<z.infer<T>> =>
  formato.parse(await c.req.json().catch(() => null))
const numero = (c: Context, nome = 'id') => z.coerce.number().int().positive().parse(c.req.param(nome))

app.onError((erro, c) => {
  if (erro instanceof ErroDeRegra) return c.json({ erro: erro.message }, 409)
  if (erro instanceof z.ZodError) {
    // Only our own messages are in Portuguese.
    const nossa = erro.issues.find((i) => i.code === 'custom' || i.message === 'Escreva a descrição.')
    return c.json({ erro: nossa?.message ?? 'Confira os dados preenchidos.' }, 400)
  }
  if (erro instanceof HTTPException) return erro.getResponse()
  console.error(JSON.stringify({ rota: c.req.path, erro: erro.message }))
  return c.json({ erro: 'Algo deu errado. Tente de novo.' }, 500)
})
app.notFound((c) => c.json({ erro: 'Não encontrado.' }, 404))

app.post('/entrar', async (c) => {
  const { email, senha } = await ler(c, LoginEntrada)
  return (await entrar(c, email, senha)) ? c.body(null, 204) : c.json({ erro: 'E-mail ou senha errados.' }, 401)
})
app.post('/sair', (c) => {
  sair(c)
  return c.body(null, 204)
})

// The notebook that prints -----------------------------------------------------
// The format of a ticket: ../../../_shared/pedido.md

app.use('/impressora/*', exigirImpressora)
app.get('/impressora/tickets', async (c) => c.json(await rpc(c.env, 'tickets_para_imprimir')))
app.post('/impressora/tickets/:id/impresso', async (c) => {
  const { solicitado_em } = await ler(c, ImpressoEntrada)
  await rpc(c.env, 'marcar_impresso', { p_ticket_id: numero(c), p_solicitado_em: solicitado_em })
  return c.body(null, 204)
})

// The website ------------------------------------------------------------------

app.use('*', exigirLogin)

app.get('/hoje', async (c) => {
  const preparo = await rpc<Preparo>(c.env, 'preparo')
  const contas = await rpc<Conta[]>(c.env, 'contas_do_dia', { p_dia: preparo.hoje })
  return c.json({ ...preparo, contas } satisfies Hoje)
})
app.get('/relatorio/:dia', async (c) =>
  c.json(await rpc<Conta[]>(c.env, 'contas_do_dia', { p_dia: z.iso.date().parse(c.req.param('dia')) })))

app.put('/cardapio', async (c) => {
  const { carnes, acompanhamentos } = await ler(c, CardapioEntrada)
  await rpc(c.env, 'salvar_cardapio', { p_carnes: carnes, p_acompanhamentos: acompanhamentos })
  return c.body(null, 204)
})
app.put('/mesas', async (c) => {
  await rpc(c.env, 'salvar_mesas', { p_mesas: (await ler(c, MesasEntrada)).mesas })
  return c.body(null, 204)
})
app.post('/produtos', async (c) => {
  const { nome, preco } = await ler(c, ProdutoEntrada)
  await rpc(c.env, 'criar_produto', { p_nome: nome, p_preco: preco })
  return c.body(null, 204)
})
app.put('/produtos/:id', async (c) => {
  await rpc(c.env, 'salvar_preco', { p_id: numero(c), p_preco: (await ler(c, PrecoEntrada)).preco })
  return c.body(null, 204)
})
app.delete('/produtos/:id', async (c) => {
  await rpc(c.env, 'remover_produto', { p_id: numero(c) })
  return c.body(null, 204)
})

app.post('/contas', async (c) => {
  const e = await ler(c, ContaEntrada)
  const id = await rpc<number>(c.env, 'abrir_conta', {
    p_area: e.area,
    p_cliente: 'cliente' in e ? e.cliente : null,
    p_mesa: 'mesa' in e ? e.mesa : null,
    p_localizacao: 'localizacao' in e ? e.localizacao : null,
  })
  return c.json({ id }, 201)
})
app.delete('/contas/:id', async (c) => {
  await rpc(c.env, 'remover_conta', { p_conta_id: numero(c) })
  return c.body(null, 204)
})
app.post('/contas/:id/itens', async (c) => {
  const id = numero(c)
  const entrada = await ler(c, ItemEntrada)
  const [preparo, area] = await Promise.all([rpc<Preparo>(c.env, 'preparo'), rpc<Area | null>(c.env, 'area_da_conta', { p_conta_id: id })])
  if (!area) throw new ErroDeRegra('Pedido não encontrado.')
  await rpc(c.env, 'adicionar_item', { p_conta_id: id, p_item: montarItem(entrada, area, preparo) })
  return c.body(null, 204)
})
app.post('/contas/:id/enviar', async (c) =>
  c.json({ tickets: await rpc<number>(c.env, 'enviar_para_cozinha', { p_conta_id: numero(c) }) }))
app.put('/contas/:id/pago', async (c) => {
  await rpc(c.env, 'marcar_pago', { p_conta_id: numero(c), p_pago: (await ler(c, PagoEntrada)).pago })
  return c.body(null, 204)
})
app.delete('/itens/:id', async (c) => {
  await rpc(c.env, 'cancelar_item', { p_item_id: z.uuid().parse(c.req.param('id')) })
  return c.body(null, 204)
})
app.post('/tickets/:id/imprimir', async (c) => {
  await rpc(c.env, 'imprimir_de_novo', { p_ticket_id: numero(c) })
  return c.body(null, 204)
})

export default app
