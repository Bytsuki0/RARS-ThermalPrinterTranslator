// A real Postgres inside Node (PGlite) with our migrations, for tests and local use.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'

const pasta = new URL('../supabase/migrations/', import.meta.url)

/** Opens the database. Without a folder it lives in memory only. */
export async function abrirBanco(onde) {
  const db = await PGlite.create(onde)
  const pronto = await db.query("select to_regclass('public.contas') as t")
  if (!pronto.rows[0].t) {
    // The roles that a Supabase project already has.
    await db.exec(`
      create role anon nologin; create role authenticated nologin;
      create role service_role nologin bypassrls;
      grant usage on schema public to anon, authenticated, service_role;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`)
    for (const arquivo of readdirSync(pasta).sort()) await db.exec(readFileSync(new URL(arquivo, pasta), 'utf8'))
  }
  return db
}

/** Calls a database function by name, the way Supabase's API does. */
export async function rpc(db, funcao, args = {}, papel = 'service_role') {
  if (!/^[a-z_]+$/.test(funcao)) throw new Error('nome inválido')
  const nomes = Object.keys(args)
  if (!nomes.every((n) => /^[a-z_]+$/.test(n))) throw new Error('nome inválido')
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${papel}`)
    const lista = nomes.map((n, i) => `${n} => $${i + 1}`).join(', ')
    const r = await tx.query(`select public.${funcao}(${lista}) as r`, nomes.map((n) => args[n]))
    return r.rows[0]?.r ?? null
  })
}
