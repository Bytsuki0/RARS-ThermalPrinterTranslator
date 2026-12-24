import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { cliente } from './supabase'

type App = { Bindings: Env }
const DIAS_60 = 60 * 24 * 60 * 60

function guardar(c: Context<App>, s: { access_token: string; refresh_token: string }) {
  // Out of reach of scripts, and never sent by a request that another site started.
  const opcoes = { httpOnly: true, sameSite: 'Strict', secure: new URL(c.req.url).protocol === 'https:', path: '/api', maxAge: DIAS_60 } as const
  setCookie(c, 'acesso', s.access_token, opcoes)
  setCookie(c, 'renovacao', s.refresh_token, opcoes)
}

const ehDoRestaurante = (env: Env, email: unknown) =>
  typeof email === 'string' && email.toLowerCase() === env.RESTAURANTE_EMAIL.toLowerCase()

export async function entrar(c: Context<App>, email: string, senha: string): Promise<boolean> {
  if (!ehDoRestaurante(c.env, email)) return false
  const { data } = await cliente(c.env).auth.signInWithPassword({ email, password: senha })
  if (!data.session) return false
  guardar(c, data.session)
  return true
}

export function sair(c: Context<App>) {
  deleteCookie(c, 'acesso', { path: '/api' })
  deleteCookie(c, 'renovacao', { path: '/api' })
}

/** Lets through only the restaurant's account, renewing the session when needed. */
export const exigirLogin: MiddlewareHandler<App> = async (c, next) => {
  const acesso = getCookie(c, 'acesso')
  if (acesso) {
    const { data } = await cliente(c.env).auth.getClaims(acesso).catch(() => ({ data: null }))
    if (ehDoRestaurante(c.env, data?.claims.email)) return next()
  }
  const renovacao = getCookie(c, 'renovacao')
  if (renovacao) {
    const { data } = await cliente(c.env).auth.refreshSession({ refresh_token: renovacao })
    if (data.session && ehDoRestaurante(c.env, data.session.user.email)) {
      guardar(c, data.session)
      return next()
    }
  }
  return c.json({ erro: 'Entre de novo.' }, 401)
}

const resumo = (t: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))

/** The notebook that prints has a token of its own, which opens nothing else. */
export const exigirImpressora: MiddlewareHandler<App> = async (c, next) => {
  const [recebido, certo] = await Promise.all([
    resumo(c.req.header('Authorization') ?? ''), resumo(`Bearer ${c.env.IMPRESSORA_TOKEN}`),
  ])
  if (!c.env.IMPRESSORA_TOKEN || !crypto.subtle.timingSafeEqual(recebido, certo)) return c.json({ erro: 'Token inválido.' }, 401)
  return next()
}
