# RARS prototype: restaurant order printer

Handoff written 2026-12-24 on the Windows PC. Work continues on the Ubuntu
notebook, which has the printer connected over USB.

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
| 3. Printer setup | Ubuntu notebook | CUPS queue `thermal` with the GoldenSky driver | Scripts written, **never run on Linux** |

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

Printer on, paper loaded, USB connected. Then, from `printer-env/`:

```
sudo sh notebook/setup-and-test.sh
```

It installs CUPS and the driver, finds the USB printer, creates the queue, checks
the converted job, and prints one short ticket. The output is also saved to
`printer-env/printer-report.txt`. It changes the system (packages, CUPS), and
sudo needs the user's password, so the user may have to run it.

Then ask the user how the paper looks:

1. Did it come out, and was it cut?
2. Is the text free of blank stripes between lines? (see "Not confirmed")
3. Are the accents right (ç, ã, é, º)?
4. Is anything missing at the left or right edge?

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

Found by reading the PPD and disassembling the filter, not by running it:

- **Never cuts by default.** Needs `DocCutType=2FullCutDoc` (or `1PartialCutDoc`).
- **Default page is 210mm.** A longer order would be split with a gap. Print each
  ticket on a page of its own height: `-o PageSize=Custom.204x<height in points>`.
  The PPD allows heights from 72 to 9282 points.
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

- That the driver works on the notebook's Ubuntu version. It was built for much
  older releases. Fallback: <https://github.com/klirichek/zj-58>, an open-source
  driver for the same family of printers.
- That CUPS gives the filter a 1-bit image, 72 bytes per line. If the check in
  `print_ticket.py` reports "4600 dots wide", this is the problem.
- That `ESC J` after each image band means "print the band" and not extra paper.
  Blank stripes on the paper mean the assumption in `stub/printer_stub.py` is wrong.

## What has been tested

Only the Python code, on Windows: the job decoder's unit tests, and the pre-print
check on made-up jobs (it accepts a good one and rejects inverted, too wide and
empty ones). No shell script, container or real print has been run.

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
