# Printer-System: turns each pedido into a paper ticket

One job: receive finished tickets, lay them out, and print them. Runs on the Ubuntu
24.04 notebook, with the printer on USB.

| Part | State |
|---|---|
| Bridge: receives tickets, draws them, prints them | **Live** since 2026-12-24, as the user service `restaurante-bridge` on this notebook. Log: `journalctl --user -u restaurante-bridge` |
| CUPS queue `thermal` with the GoldenSky driver | **Working.** The user confirmed the printed test ticket on 2026-12-24 |

## Inputs
- Reference: `../_shared/pedido.md` (what arrives from the website)
- Reference: `references/printer.md` (read before changing layout, driver or printing)
- Reference: `references/ticket-layout.md` (only when drawing tickets)

Do NOT load: `../Restaurante-System/`; the PDFs and scans, unless a printer fact is
missing from `references/printer.md`.

## Process
1. Print the words exactly as they arrive. Menu rules belong to the website.
2. Check a new layout with `problems_in()` in `bridge/printing.py` before using paper.
3. Print only to `thermal`, never to `POS-80` (see `references/printer.md`).

## Outputs
- Paper tickets

## Check
`python3 -B -m unittest discover -s tests` passes (run it here), and the user looks at the paper.

## Files
- `bridge/`: `bridge.py` asks the website for tickets and prints them, `ticket.py` draws
  one (run it to print the example, or with `--check` to use no paper), `printing.py`
  checks and talks to CUPS. `install-service.sh` keeps it running in the background.
- `notebook/`: `setup-and-test.sh` sets up the queue and prints a test ticket. Safe to
  run again. It needs the user's sudo password, so the user has to type it.
- `driver/`: vendor driver, its guides, and our install script.
- `stub/printer_stub.py`: its `decode()` is used by the check before printing. Keep it.
- `tests/`: `test_stub.py` and `test_bridge.py` (unit tests); `smoke.py` is for the container.
- `Dockerfile`, `compose.yaml`, `printhost/`: container version, never built. See
  [README.md](README.md).
- `Thermal Printer info/`: the user's scans of the manual, self-test and driver disc.
