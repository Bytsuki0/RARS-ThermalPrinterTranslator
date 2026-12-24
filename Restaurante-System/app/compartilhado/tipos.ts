import { z } from 'zod'

const nome = z.string().trim().min(1).max(60)
const lista = z.array(nome).min(1).max(40)
  .refine((l) => new Set(l.map((n) => n.toLowerCase())).size === l.length, 'Há itens repetidos.')
const centavos = z.number().int().min(0).max(1_000_000)
const local = z.string().trim().min(1).max(200)

export const CardapioEntrada = z.object({ carnes: lista, acompanhamentos: lista })
export const ProdutoEntrada = z.object({ nome, preco: centavos })
export const PrecoEntrada = z.object({ preco: centavos })
export const MesasEntrada = z.object({ mesas: z.number().int().min(1).max(200) })
export const PagoEntrada = z.object({ pago: z.boolean() })
export const LoginEntrada = z.object({ email: z.string().trim().min(1), senha: z.string().min(1) })
export const ImpressoEntrada = z.object({ solicitado_em: z.string().min(1) })

export const ContaEntrada = z.union([
  z.object({ area: z.literal('balcao'), cliente: nome }),
  z.object({ area: z.literal('balcao'), mesa: z.number().int().min(1) }),
  z.object({ area: z.literal('externo'), cliente: nome, localizacao: local }),
])

const comum = {
  id: z.uuid(),
  quantidade: z.number().int().min(1).max(999),
  /** Only for externo, when it is not the conta's own. */
  localizacao: local.nullable(),
}
const prato = z.enum(['prato_pequeno', 'prato_normal', 'marmita_p', 'marmita_g'])

export const ItemEntrada = z.discriminatedUnion('modo', [
  z.object({
    ...comum,
    modo: z.literal('fixo'),
    prato,
    salada: z.boolean(),
    arroz: z.boolean(),
    feijao: z.boolean(),
    /** Acompanhamentos that were unchecked. */
    sem: z.array(nome).max(40),
    carnes: z.array(z.object({ nome, quantidade: z.number().int().min(1).max(20) })).max(40),
    ovos: z.number().int().min(0).max(20),
    descricao: z.string().trim().max(500),
  }),
  z.object({
    ...comum,
    modo: z.literal('descricao'),
    prato,
    descricao: z.string().trim().min(1, 'Escreva a descrição.').max(500),
    /** Per unit. null uses the price of the prato. */
    valor: centavos.nullable(),
  }),
  z.object({ ...comum, modo: z.literal('produto'), produto_id: z.number().int() }),
])

export type ItemEntrada = z.infer<typeof ItemEntrada>
export type ContaEntrada = z.infer<typeof ContaEntrada>
export type TipoPrato = z.infer<typeof prato>
export type Area = 'balcao' | 'externo'

export type Cardapio = z.infer<typeof CardapioEntrada>
export interface Produto { id: number; chave: string | null; nome: string; preco: number | null }
export interface Preparo {
  hoje: string
  mesas: number
  cardapio: Cardapio | null
  cardapio_anterior: Cardapio | null
  produtos: Produto[]
}

export interface Extra { nome: string; quantidade: number; valor: number }
export interface Item {
  id: string
  ticket_id: number | null
  tipo: string
  quantidade: number
  titulo: string
  linhas: string[]
  extras: Extra[]
  total: number
  localizacao: string | null
  cozinha: boolean
  cancelado: boolean
}
export interface Ticket { id: number; localizacao: string | null; criado_em: string; impresso: boolean }
export interface Conta {
  id: number
  dia: string
  area: Area
  cliente: string | null
  mesa: number | null
  localizacao: string | null
  pago: boolean
  criado_em: string
  itens: Item[]
  tickets: Ticket[]
}
export interface Hoje extends Preparo { contas: Conta[] }
