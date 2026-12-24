# Printer setup

Gets the GoldenSky thermal printer working on Ubuntu through CUPS with the
official driver.

> **Status:** set up on Ubuntu 24.04 on 2026-12-24; the real printer's test ticket came out right. The container has never been built.

## Set up the real printer

On the Ubuntu notebook, with the printer on, paper loaded and USB connected:

```
sudo sh notebook/setup-and-test.sh
```

It installs CUPS and the driver, creates the queue `thermal`, and prints the example
ticket. The output is saved to `printer-report.txt`.

Check on the paper: it was cut, there are no blank stripes between lines, the
accents are right, and nothing is missing at the edges.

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

What we know about the printer and its driver: [references/printer.md](references/printer.md).
