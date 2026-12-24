# Restaurante-System: the website where pedidos are made

One job: let staff enter pedidos, follow who has paid, and send tickets to the
kitchen. React on a Cloudflare Worker, database in Supabase. No code yet.

## Inputs
- Reference: `regras-do-pedido.md` (the rules; read this before anything else)
- Reference: `../_shared/pedido.md` (what is handed to the printer system)
- Reference: `WireFrame/WireFrame.png` (screens; only when working on the interface)

Do NOT load: `../Printer-System/`; the `.excalidraw` and `.svg` files (same drawing
as the PNG, far larger); `o modelo de pedidos do restaurante.txt`, unless a rule is
unclear and the user's own words are needed.

## Process
1. If a rule is missing, or listed as not decided, ask the user.
2. Rules and prices are applied in the Worker, not only in the browser.
3. Prices come from the database. Never write a price in the code.

## Outputs
- Tickets in the shape of `../_shared/pedido.md`

## Check
The user approves the screens and the ticket's words before anything is built on them.
