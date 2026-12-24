export class SemLogin extends Error {}

async function pedir<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api${caminho}`, {
      method: metodo,
      headers: corpo === undefined ? {} : { 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new Error('Sem conexão. Confira a internet e tente de novo.')
  }
  if (r.status === 204) return undefined as T
  const dados = await r.json().catch(() => ({ erro: 'Algo deu errado. Tente de novo.' }))
  if (r.status === 401) throw new SemLogin(dados.erro)
  if (!r.ok) throw new Error(dados.erro)
  return dados
}

export const api = {
  ler: <T,>(caminho: string) => pedir<T>('GET', caminho),
  criar: <T = void,>(caminho: string, corpo?: unknown) => pedir<T>('POST', caminho, corpo ?? {}),
  mudar: (caminho: string, corpo: unknown) => pedir<void>('PUT', caminho, corpo),
  apagar: (caminho: string) => pedir<void>('DELETE', caminho),
}
