import { createClient } from '@supabase/supabase-js'
import { ErroDeRegra } from '../compartilhado/regras'

// A new client each time: signing in changes the client, which would make later
// calls run as that user instead of with the secret key.
export const cliente = (env: Env) =>
  createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })

/** Runs one of the database functions in supabase/migrations. */
export async function rpc<T>(env: Env, funcao: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await cliente(env).rpc(funcao, args)
  // P0001 is `raise exception`: a message written by us for the user.
  if (error?.code === 'P0001') throw new ErroDeRegra(error.message)
  if (error) throw new Error(`${funcao}: ${error.code} ${error.message}`)
  return data as T
}
