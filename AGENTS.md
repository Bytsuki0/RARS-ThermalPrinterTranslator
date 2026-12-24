# RARS prototype: restaurant order printer

Pedidos are typed into a website on phones or tablets, and come out as paper
tickets on a thermal printer.

```
phone/tablet -> website (Cloudflare Worker) -> Supabase -> notebook (bridge) -> CUPS -> USB -> printer
|-------------- Restaurante-System ---------------|     |------------ Printer-System -------------|
```

## Work in one system at a time

| Task | Open | State |
|---|---|---|
| The website: screens, menu, prices, Caderneta, Relatório, database, login | [Restaurante-System/CONTEXT.md](Restaurante-System/CONTEXT.md) | Built and tested on this notebook; ready to publish with `app/publicar.sh` |
| The tickets: receiving, layout, printing, CUPS, the printer itself | [Printer-System/CONTEXT.md](Printer-System/CONTEXT.md) | Prints orders from the local site; starts with the notebook once the site is published |
| What one system hands to the other | [_shared/pedido.md](_shared/pedido.md) | In use by both |

Do not load the other system's files. If a task seems to need them, what is missing
belongs in `_shared/pedido.md`.

## Who decides what

The website, through its Worker, applies every rule and writes the words of the
ticket. The printer system only does layout and printing, and knows no menu rules.

## Working with the user

- Ask, do not invent business rules. Record each answer in the file that owns it.
- The site and the tickets are in Portuguese.

`Initial rough skecht.txt` is the original plan, kept as history. Where it differs
from these files, these files are newer.
