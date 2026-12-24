# What the website hands to the printer system

**Status: draft.** The database table is not designed yet. Change this file first,
then both systems.

One ticket is created each time someone presses **Enviar para cozinha**. It holds
only the items not sent before. The words are final: the printer system prints them
as they are and never works anything out.

| Field | Meaning |
|---|---|
| `id` | Identifies the ticket, so that it is never printed twice |
| `criado_em` | When it was sent |
| `origem` | `balcao` or `externo`; always shown on the ticket |
| `cliente` | Customer name. Always present for `externo` and for balcão by client |
| `mesa` | Table number, for balcão by table |
| `localizacao` | Delivery place, only for `externo` |
| `total` | Amount in reais for the items on this ticket, only for `externo` |
| `pago` | Whether it is already paid, only for `externo` |
| `itens` | List of items, in order |

Each item has:

| Field | Meaning | Example |
|---|---|---|
| `titulo` | Quantity and name, already joined | `3 - Pratos normais` |
| `linhas` | What the kitchen must know, one per line; may be empty | `Sem macarrão` |

## After the hand-off

- The printer system marks each ticket as printed. The website shows the ones that are
  not, so staff can see when the notebook or the printer is off.
- Unprinted tickets wait and print when the notebook is back.
- The website can ask for any ticket to be printed again.
- A cancelled item prints nothing.

How this is stored is decided with the database design.
