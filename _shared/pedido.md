# What the website hands to the printer system

**Status:** the website's side is built. Change this file first, then both systems.

One ticket is created each time someone presses **Enviar para cozinha**. It holds
only the items not sent before. The words are final: the printer system prints them
as they are and never works anything out.

| Field | Meaning |
|---|---|
| `id` | Number of the ticket |
| `solicitado_em` | When printing was asked for. With `id`, identifies one print: asking again changes it |
| `criado_em` | When it was sent to the kitchen: the time written on the ticket |
| `origem` | `balcao` or `externo`; always shown on the ticket |
| `cliente` | Customer name. Always present for `externo` and for balcão by client |
| `mesa` | Table number, for balcão by table |
| `localizacao` | Delivery place, only for `externo` |
| `total` | Amount in centavos (`4200` is R$ 42,00) for the items on this ticket, only for `externo` |
| `pago` | Whether it is already paid, only for `externo` |
| `itens` | List of items, in order |

Each item has:

| Field | Meaning | Example |
|---|---|---|
| `titulo` | Quantity and name, already joined | `3 - Pratos normais` |
| `linhas` | What the kitchen must know, one per line; may be empty | `Sem macarrão` |

Fields that do not apply are `null`. Times are in UTC; print them in Brasília time.

## How the printer system gets them

The website answers these two requests, both with the header
`Authorization: Bearer <IMPRESSORA_TOKEN>`:

| Request | Does |
|---|---|
| `GET /api/impressora/tickets` | Lists the tickets waiting to print, oldest first |
| `POST /api/impressora/tickets/<id>/impresso` with `{"solicitado_em": "..."}` | Marks that print as done. Send `solicitado_em` back exactly as received |

- A ticket stays in the list until it is marked, so tickets wait while the notebook is
  off. If marking fails after the paper came out, remember `id` and `solicitado_em` and
  only mark it again: do not print twice.
- The website already leaves out cancelled items, tickets with nothing left on them, and
  tickets from earlier days. "Imprimir de novo" puts a ticket back in the list.
