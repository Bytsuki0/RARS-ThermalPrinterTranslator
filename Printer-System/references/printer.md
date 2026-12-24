# The printer and its driver: facts and limits

## The printer

- GoldenSky **GS-T80C-WF**, 80mm, USB + Wi-Fi, cutter, buzzer, cash drawer port.
  Identified from the self-test page (firmware 3.015PR6M) against GoldenSky's site
  and their Wi-Fi guide. Not yet confirmed on the printer's label. All their 80mm
  models use the same Linux driver, so the driver is right either way.
- Print area 72mm = 576 dots at 203 dpi.
- Driver: `driver/POS-80`, downloaded from the official page
  (<https://www.goldensky.com.br/drivers>, "Driver Linux 80mm"). It holds one CUPS
  filter (`pos`), one PPD, and two USB quirk lines. Intel/AMD only, so not for a
  Raspberry Pi.
- Fits 48 or 64 characters per line in the printer's own fonts.
- On Wi-Fi it ships as an open access point named `Printer`, IP 10.10.100.254.

## Queues

- `thermal` is ours: the real driver, set to cut after each job.
- `POS-80` was made by Ubuntu with an **HP Designjet** driver. Never print to it: it
  would send PostScript that this printer cannot read. Ask the user before removing it.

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
`ESC J` after a band does mean "print the band", as `stub/printer_stub.py` assumes. CUPS gives
the filter the expected 1-bit image, 72 bytes per line. The container has never been
built.
