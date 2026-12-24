# RARS prototype: restaurant order printer

Started on a Windows PC; since 2026-12-24 the work is on the Ubuntu 24.04 notebook,
which has the printer connected over USB.

## What we are building

Restaurant orders are typed into a website on a phone or tablet, and each order
comes out as a paper ticket on a thermal printer.

```
phone/tablet -> website -> database -> notebook (bridge) -> CUPS + driver -> USB -> printer
```

| Module | Runs on | Job | State |
|---|---|---|---|
| 1. Website | Cloudflare Worker, database in Supabase | Order entry | Not started. The user will describe the order fields when we get to it: ask, do not invent them |
| 2. Bridge | Ubuntu notebook | Receives each new entry, turns it into a ticket in the right layout, prints it | Not started |
| 3. Printer setup | Ubuntu notebook | CUPS queue `thermal` with the GoldenSky driver | **Working.** User confirmed the printed test ticket on 2026-12-24 |

The user's original notes are in `Initial rough skecht.txt`. Where they differ from
the table above, the table is newer. The main difference: the notes have the
browser printing with `window.print()` in kiosk mode; the user later decided that
the notebook translates each entry and prints it.

## Decisions by the user

- Website on a Cloudflare Worker, database in Supabase.
- Notebook runs Ubuntu and connects to the printer by USB cable.
- First asked for a container with a printer stub. On 2026-12-24 changed to
  **testing on the real printer; the stub is no longer needed**.

## Next step

Module 1, the website. Ask the user for the order fields before designing anything.

Module 3 is done: `sudo sh notebook/setup-and-test.sh` (from `printer-env/`) set up
the queue and printed a ticket the user called perfect. It is safe to run again; it
needs the user's sudo password, so the user has to type it.

Ubuntu also made a queue of its own, `POS-80`, with an **HP Designjet** driver.
Never print to it: it would send PostScript that this printer cannot read. Ask the
user before removing it.

## The printer

- GoldenSky **GS-T80C-WF**, 80mm, USB + Wi-Fi, cutter, buzzer, cash drawer port.
  Identified from the self-test page (firmware 3.015PR6M) against GoldenSky's site
  and their Wi-Fi guide. Not yet confirmed on the printer's label. All their 80mm
  models use the same Linux driver, so the driver is right either way.
- Print area 72mm = 576 dots at 203 dpi.
- Driver: `printer-env/driver/POS-80`, downloaded from the official page
  (<https://www.goldensky.com.br/drivers>, "Driver Linux 80mm"). It holds one CUPS
  filter (`pos`), one PPD, and two USB quirk lines. Intel/AMD only, so not for a
  Raspberry Pi.

## What the driver does

From reading the PPD, disassembling the filter, and running it on Ubuntu 24.04:

- **Never cuts by default.** Needs `DocCutType=2FullCutDoc` (or `1PartialCutDoc`).
  The names look swapped: `2FullCutDoc` sends `GS V 1`, which is normally the
  partial cut, and `1PartialCutDoc` sends `GS V 0`.
- **Its PPD is malformed** (`PageRegion` is never closed), so CUPS ignores custom
  page sizes and falls back to US Letter. `install-driver.sh` adds the missing line.
- **Prints a line of random dots at the end** when the last 24-dot band with ink is
  incomplete. Leave at least 24 blank dots at the bottom of every ticket.
- **Default page is 210mm.** A longer order would be split with a gap. Print each
  ticket on a page of its own height: `-o PageSize=Custom.204x<height in points>`.
  The PPD allows heights from 72 to 9282 points.
- Draw tickets in 1-bit black and white: grey images saved by Pillow become JPEG,
  which leaves specks around the text.
- Skips blank space at the end of a page, then always feeds 255 dots (32mm).
- Sends everything as images, so accents depend on the font used to draw the
  ticket, not on the printer's code pages.
- Passes the image through without checking it. A wrong conversion could print
  metres of garbage, which is why `notebook/print_ticket.py` decodes the job
  before printing.
- Bytes it can send: 64 NULs, then `ESC @`, `ESC $`, `GS v 0` image bands of 24
  lines each followed by `ESC J <band height>`, `ESC d`, `GS V 0/1` (cut), `ESC B`
  (buzzer), `ESC p` (drawer), `FS p` (stored logo).

## Not confirmed

- Which kind of cut each `DocCutType` really makes on this printer. The user was
  happy with the ticket but did not say whether the cut was full or partial.
- If the driver ever stops working (CUPS warns that PPD drivers are deprecated), the
  fallback is <https://github.com/klirichek/zj-58>, an open-source driver for the
  same family of printers.

## What has been tested

On the notebook: the decoder's unit tests; tickets of 1 to 29, 60 and 120 items (56
to 560mm) converted through the real driver and decoded, without printing; and the
full setup script, which printed one short ticket. The user confirmed the paper, so
`ESC J` after a band does mean "print the band", as `stub/printer_stub.py` assumes. CUPS gives the filter
the expected 1-bit image, 72 bytes per line. The container has never been built.

## Files

- `printer-env/notebook/`: setup and test on the real printer. **Use this.**
- `printer-env/driver/`: vendor driver, its guides, and our install script.
- `printer-env/stub/printer_stub.py`: its `decode()` is used by the pre-print
  check, so keep it even though the stub itself is not needed.
- `printer-env/tests/`: `test_stub.py` (unit tests); `smoke.py` also holds the
  sample ticket used by the real test.
- `printer-env/Dockerfile`, `compose.yaml`, `printhost/`: the container version.
  Never built. Could be useful later for working on the bridge without the printer.
- `Thermal Printer info/`: the user's scans of the manual, self-test and driver disc.
