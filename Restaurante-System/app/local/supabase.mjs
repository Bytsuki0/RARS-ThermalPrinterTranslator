// Stand-in for Supabase on this computer: the same database functions, and one
// test account. It implements only what the Worker uses. The data is in .local/.
import { createHmac, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { abrirBanco, rpc } from './banco.mjs'

const EMAIL = 'teste@restaurante.test'
const SENHA = 'teste-local'
const CHAVE = 'chave-local'
const PORTA = 54321

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const assinar = (t) => createHmac('sha256', CHAVE).update(t).digest('base64url')
const usuario = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', email: EMAIL }
const renovacoes = new Set()

function sessao() {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const corpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: usuario.id, email: EMAIL, aud: 'authenticated', role: 'authenticated', exp })}`
  const refresh_token = randomUUID()
  renovacoes.add(refresh_token)
  return { access_token: `${corpo}.${assinar(corpo)}`, refresh_token, token_type: 'bearer', expires_in: 3600, expires_at: exp, user: usuario }
}
const valido = (t = '') => {
  const [h, p, a] = t.split('.')
  return !!a && assinar(`${h}.${p}`) === a && JSON.parse(Buffer.from(p, 'base64url')).exp > Date.now() / 1000
}

mkdirSync('.local', { recursive: true })
const db = await abrirBanco('.local/banco')

createServer(async (req, res) => {
  const responder = (status, corpo) => {
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(corpo))
  }
  try {
    let texto = ''
    for await (const parte of req) texto += parte
    const corpo = texto ? JSON.parse(texto) : {}
    const url = new URL(req.url, 'http://local')
    if (req.headers.apikey !== CHAVE) return responder(401, { message: 'Invalid API key' })

    if (url.pathname === '/auth/v1/token') {
      const certo = url.searchParams.get('grant_type') === 'password'
        ? corpo.email === EMAIL && corpo.password === SENHA
        : renovacoes.has(corpo.refresh_token)
      return certo ? responder(200, sessao()) : responder(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
    }
    if (url.pathname === '/auth/v1/user') {
      return valido(req.headers.authorization?.replace('Bearer ', '')) ? responder(200, usuario) : responder(403, { code: 403, error_code: 'bad_jwt', msg: 'invalid JWT' })
    }
    const funcao = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/)?.[1]
    if (funcao) return responder(200, await rpc(db, funcao, corpo))
    responder(404, { message: 'not found' })
  } catch (e) {
    responder(400, { code: e.code ?? 'XX000', message: e.message, details: null, hint: null })
  }
}).listen(PORTA, '127.0.0.1', () => console.log(`Supabase local em http://127.0.0.1:${PORTA}  (${EMAIL})`))
