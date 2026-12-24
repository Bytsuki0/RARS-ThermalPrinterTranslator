"""End-to-end check: sample order -> CUPS -> GoldenSky driver -> printer stub.

    docker compose exec printhost python3 /opt/tests/smoke.py

The sample layout is only a placeholder to exercise the printer; the real ticket
design belongs to the bridge module.
"""

import glob
import json
import os
import subprocess
import sys
import tempfile
import time

from PIL import Image, ImageDraw, ImageFont

OUTPUT = "/output"
DPI = 203
WIDTH = 575  # what the driver's 204pt page gives at 203 dpi
FEED_BEFORE_CUT_MM = 32  # the driver always feeds 255 dots at the end of a page
# If the ticket ends in the middle of a 24-dot band, the driver adds a line of
# random dots under it. A blank band at the end avoids that.
BLANK_TAIL = 30
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"


def sample_ticket(items, path):
    """Draw a sample order as a one-page PDF. Returns its height in dots."""
    lines = ["PEDIDO DE TESTE", "-" * 32]
    lines += [f"{n}x Pão de açúcar nº {n}" for n in range(1, items + 1)]
    lines += ["-" * 32, "Obs: sem cebola, ação rápida"]
    height = 34 * len(lines) + 20 + BLANK_TAIL
    # 1-bit, because grey images are saved as JPEG, which puts specks around text.
    image = Image.new("1", (WIDTH, height), 1)
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype(FONT, 26)
    for number, line in enumerate(lines):
        draw.text((10, 10 + 34 * number), line, font=font, fill=0)
    image.save(path, "PDF", resolution=DPI)
    return height


def print_and_wait(path, height, timeout=60):
    """Print the PDF on a page of its own size and return the stub's report."""
    before = set(glob.glob(f"{OUTPUT}/*.json"))
    points = round(height * 72 / DPI)
    subprocess.run(["lp", "-o", f"PageSize=Custom.204x{points}", path], check=True)
    deadline = time.time() + timeout
    while time.time() < deadline:
        new = set(glob.glob(f"{OUTPUT}/*.json")) - before
        if new:
            with open(new.pop(), encoding="utf-8") as f:
                return json.load(f)
        time.sleep(0.3)
    subprocess.run(["lpstat", "-t"])
    sys.exit("FAIL: nothing reached the printer stub")


def check(name, items):
    with tempfile.TemporaryDirectory() as folder:
        path = os.path.join(folder, "ticket.pdf")
        height = sample_ticket(items, path)
        report = print_and_wait(path, height)
    print(json.dumps(report, indent=2))

    problems = list(report["errors"])
    cuts = [e for e in report["events"] if e["type"] == "cut"]
    if len(cuts) != 1 or len(report["pieces"]) != 1:
        problems.append(f"expected 1 piece and 1 cut, got {len(report['pieces'])} and {len(cuts)}")
    else:
        expected = height / 8 + FEED_BEFORE_CUT_MM
        length = report["pieces"][0]["length_mm"]
        if abs(length - expected) > 8:
            problems.append(f"ticket is {length}mm long, expected about {expected:.0f}mm")
    print(f"{'FAIL' if problems else 'PASS'}: {name}", *problems, sep="\n  ")
    return not problems


if __name__ == "__main__":
    # The long one is taller than the driver's default 210mm page.
    results = [check("short ticket", 3), check("long ticket", 60)]
    sys.exit(0 if all(results) else 1)
