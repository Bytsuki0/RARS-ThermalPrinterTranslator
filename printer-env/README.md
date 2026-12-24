# Printer setup

Gets the GoldenSky thermal printer working on Ubuntu through CUPS with the
official driver.

> **Status:** set up on Ubuntu 24.04 on 2026-12-24; the real printer's test ticket came out right. The container has never been built.

## Set up the real printer

On the Ubuntu notebook, with the printer on, paper loaded and USB connected:

```
sudo sh notebook/setup-and-test.sh
```

It installs CUPS and the driver, creates the queue `thermal`, and prints one test
ticket. The output is saved to `printer-report.txt`.

Check on the paper: it was cut, there are no blank stripes between lines, the
accents are right, and nothing is missing at the edges.

## Where this fits

| Module | Runs on | Job |
|---|---|---|
| 1. Website | Cloudflare Worker + Supabase | Order entry on a phone or tablet, stored in the database |
| 2. Bridge | Ubuntu notebook | Picks up new orders, turns each into a ticket, sends it to CUPS |
| 3. Printer (this folder) | Ubuntu notebook, printer on USB | CUPS queue `thermal` with the real driver |

The bridge only needs to know "print this PDF on queue `thermal`".

## The printer

| | |
|---|---|
| Model | GoldenSky **GS-T80C-WF** |
| How it was identified | Only 80mm model GoldenSky lists with USB + Wi-Fi alone. Its Wi-Fi guide shows the same self-test page as ours (firmware 3.013PR6M there, 3.015PR6M here) |
| Driver | `POS-80`, from "Driver Linux 80mm" on <https://www.goldensky.com.br/drivers>. All their 80mm models link to the same file |
| Print width | 72mm, 576 dots, 203 dpi, 48 or 64 characters per line |
| Has | Automatic cutter, buzzer, cash drawer port |
| Wi-Fi | Ships as an open access point named `Printer`, IP 10.10.100.254 |

The model is not printed on the documents we have. Confirm it on the label under
the printer; the driver is the same either way.

## Without the printer (optional)

A container with Ubuntu, CUPS and the same driver, plus a stub that plays the
printer and saves each ticket as a picture. Never built so far. Needs Docker with
Compose.

```
docker compose up --build -d --wait
docker compose exec printhost python3 /opt/tests/smoke.py
```

The smoke test prints a short and a long order and checks each comes out as one
piece, cut once, at the right length. The tickets appear in `output/`:

- `.png`: the paper, one picture per cut piece
- `.json`: cuts, beeps, length in mm, and errors
- `.bin`: the exact bytes the printer would receive

The CUPS page is at <http://localhost:6310>. To simulate the printer being off,
run `docker compose stop printer-stub`: orders wait and print once it is back.

Stub tests alone, no Docker: `python -m unittest discover -s tests`

## How the driver behaves

Read from the driver's own files, and important for the bridge:

- **It does not cut by default.** The queue sets `DocCutType=2FullCutDoc`; change
  `CUT` in `compose.yaml` for a partial cut.
- **The default page is 210mm long.** A longer order would be split, with a 32mm
  gap at the split. Print each ticket on a page of its own height:
  `lp -d thermal -o PageSize=Custom.204x<height in points> ticket.pdf`
- **Blank space at the end of a page is not printed**, but every page ends with a
  32mm feed.
- **Text is sent as an image**, so accents (ç, ã, é) depend on the font used to
  draw the ticket, not on the printer's code pages.
- **Intel/AMD only.** It will not run on a Raspberry Pi.
