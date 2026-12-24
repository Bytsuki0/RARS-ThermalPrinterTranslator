# The website's code

| Folder | What it holds |
|---|---|
| `compartilhado/` | `regras.ts`: prices and the words on the ticket. `tipos.ts`: the shape of the data |
| `worker/` | The API under `/api`: login, checks, and calls to the database |
| `src/` | The screens, one file each in `src/telas/` |
| `supabase/migrations/` | The database: tables, and one function for each change |
| `local/` | Stand-in for Supabase, to run everything on this computer |
| `tests/` | The rules, and the database functions on a real Postgres (PGlite) |

## Run on this computer

```
npm install
cp .dev.vars.example .dev.vars
npm run supabase-local
npm run dev
```

The last two each need their own terminal. The local account is in
`.dev.vars.example`. The data is in `.local/`; delete that folder to start over.

Before finishing a change: `npm run check` and `npm test`, which can run together.

## Publish

Not done yet. Needs the user's Supabase and Cloudflare accounts:

1. Create the Supabase project and run the file in `supabase/migrations/`.
2. In Supabase, create the one user under Authentication, and turn off sign-ups.
3. Set the four secrets listed in `.dev.vars.example` on the Worker.
4. `npm run deploy`

## Worth knowing

- The browser never talks to Supabase, and never sees its keys. Even with the public
  key, nobody can read or change anything: only the Worker's secret key can.
- Only the account in `RESTAURANTE_EMAIL` may enter, even if others exist in Supabase.
- Database errors raised with `raise exception` are messages for the user, in Portuguese.
- Open screens refresh every 5 seconds.
- The config is `cloudflare.config.ts`, used by the `cf` tool, which replaced Wrangler.
