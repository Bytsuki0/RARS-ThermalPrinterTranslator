# Rules of the pedido

From the user's text and wireframe, corrected by the user's answers on 2026-12-24.
Where this differs from the original text or the wireframe, this is newer.

## Menu of the day
- Holds 1 to X carnes and 1 to X acompanhamentos, stored in the database.
- On the first opening of the day it must be filled in before any pedido.
- The first screen can copy the previous day's menu.
- It can be changed at any time from the sidebar. Pedidos already made do not change.

## Areas
| Area | Made for | What can be ordered | Printed by "Enviar para cozinha" |
|---|---|---|---|
| Balcão (opens first) | Cliente (default) or Mesa | Prato, marmita, bebidas etc | Pratos and marmitas only |
| Externo | Cliente | Marmita, bebidas etc. **No pratos** | Everything |

- Balcão by cliente: name required. By mesa: fixed numbers, 7 tables for now. The
  number of tables must be easy to change.
- Externo: name and location required. Every delivery starts here; the wireframe's
  "Pra entregar?" inside Balcão is dropped.
- An externo cliente can have items for different locations.
- There is no delivery fee.
- Once a mesa is paid, the next pedido there starts a new bill.
- A cliente or mesa can have any number of items, each with its own details.

## Pratos and marmitas
| | Sizes | Salad by default |
|---|---|---|
| Prato | Pequeno, Normal | Pequeno: no. Normal: yes |
| Marmita | P, G | No |

- **Quantity**: 1 to X identical units, chosen at the start.
- **Salad**: can be switched on or off. Adding it to a prato pequeno or a marmita costs
  the salad price. Removing it from a prato normal gives no discount.
- **Arroz and feijão**: on every prato and marmita, checked by default. They are not
  part of the menu of the day.
- **Acompanhamentos**: all checked by default.
- **Carnes**: `-` and `+` for each one. The same carne can be chosen more than once.
  Every carne after the first is charged as extra. None at all is allowed, at the
  same price.
- **Ovos**: `-` and `+`, starting at 0, always available.
- **Descrição extra**: free text.
- **Fixo / Descrição** switch, starting on Fixo. In Descrição the details are typed by
  hand; type and size are still chosen and set the price, which can be adjusted.

## Words on the ticket
- Item: `3 - Pratos normais`.
- Only differences from the default are written: `Sem macarrão`, `Sem arroz`,
  `Com salada` (prato pequeno, marmita), `Sem salada` (prato normal), `Sem carne`.
- The chosen carnes and any ovos are always written.
- Balcão tickets say so and carry the cliente's name or the mesa's number. Externo
  tickets say so and carry the name and location.
- Externo tickets show the total of the items on that ticket, and whether it is paid.
  Balcão tickets show no prices.

## Sending to the kitchen
"Confirmar pedido" only adds the item to the list. "Enviar para cozinha" prints every
item not sent yet, on one ticket. An externo cliente with more than one location gets
one ticket per location.

- **Printer or notebook off**: tickets wait and print when it is back. The site shows
  which ones have not printed yet.
  Tickets still waiting from an earlier day do not print by themselves; the button
  below can print them.
- **Print again**: a button prints any ticket again.
- **Cancelling**: an item already sent can be cancelled. Nothing is printed; whoever
  cancels tells the kitchen in person. If its ticket is still waiting, it will not print. The item stays in the system marked as
  cancelled and leaves the total. To change an item, cancel it and add a new one.

## Preços (sidebar)
- Prato pequeno, prato normal, marmita P, marmita G, ovo, salada, carne a mais.
- Any other item can be added with its own price, such as `Coca 2L`. These are what
  "Bebidas etc" lists.
- Extras are charged per unit: 3 marmitas with 1 extra carne each are 3 extras.
- Changing a price does not change pedidos already made.

## Caderneta and Relatório (sidebar)
- **Caderneta**: today only; it starts empty each day. Shows each mesa or cliente with
  its items, extras (`1 carne a mais`, `1 salada a parte`) and total. Marking it as
  paid turns it green. The whole bill is paid at once; how it was paid is not recorded.
- **Relatório**: every pedido of a day, paid or not, with total sold, total paid, total
  unpaid, and how many of each item were sold. Any past day can be opened, and its
  unpaid pedidos can be marked as paid there.

## The day
The day changes at midnight, Brasília time.

## Access
Several devices at once, all using one account that is created in Supabase. The site
has no sign-up.
