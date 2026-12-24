"""Draw one ticket, in the shape of ../../_shared/pedido.md, as a one-page PDF.

    python3 bridge/ticket.py            print the example ticket
    python3 bridge/ticket.py --check    only check it, without using paper

Sizes: ../references/ticket-layout.md. Do not make any text smaller.
"""

import os
import sys
import tempfile
from datetime import datetime
from zoneinfo import ZoneInfo

from PIL import Image, ImageDraw, ImageFont

from printing import DPI, WIDTH, check, connected, printed, send

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf"
BIG, TITLE, TEXT = 42, 40, 38
EDGE, INDENT = 8, 48
LINE_SPACING = 1.28
# If the ticket ends in the middle of a 24-dot band, the driver adds a line of
# random dots under it. A blank band at the end avoids that.
BLANK_TAIL = 30

EXAMPLE = {
    "id": 0,
    "criado_em": "2026-12-24T15:45:00+00:00",
    "origem": "externo",
    "cliente": "Maria",
    "mesa": None,
    "localizacao": "Rua das Flores, 120",
    "total": 0,
    "pago": False,
    "itens": [
        {"titulo": "2 - Marmitas P", "linhas": ["Frango", "Sem feijão", "Com salada"]},
        {"titulo": "1 - Coca 2L", "linhas": []},
    ],
}


def reais(centavos):
    return "R$ " + f"{centavos / 100:,.2f}".translate(str.maketrans(",.", ".,"))


def wrap(text, font, width):
    """Break text into lines that fit, cutting a word only if it is wider than a line."""
    lines, line = [], ""
    for word in text.split():
        if font.getlength(f"{line} {word}".strip()) <= width:
            line = f"{line} {word}".strip()
            continue
        if line:
            lines.append(line)
        while font.getlength(word) > width:
            fits = next(n for n in range(len(word), 0, -1) if font.getlength(word[:n]) <= width)
            lines.append(word[:fits])
            word = word[fits:]
        line = word
    return lines + [line] if line else lines


class Drawing:
    """Collects what to draw, so that the picture is made with the right height."""

    def __init__(self):
        self.parts = []  # (x, y, text, font), or (y,) for a rule
        self.y = EDGE

    def text(self, text, size, bold=False, x=EDGE):
        font = ImageFont.truetype(FONT % ("-Bold" if bold else ""), size)
        for line in wrap(text, font, WIDTH - EDGE - x):
            self.parts.append((x, self.y, line, font))
            self.y += int(size * LINE_SPACING)

    def pair(self, left, right, size):
        """Bold text at both edges, on two lines when they do not fit on one."""
        font = ImageFont.truetype(FONT % "-Bold", size)
        x = WIDTH - EDGE - font.getlength(right)
        if EDGE + font.getlength(left) + size / 2 > x:
            self.text(left, size, bold=True)
        else:
            self.parts.append((EDGE, self.y, left, font))
        self.parts.append((x, self.y, right, font))
        self.y += int(size * LINE_SPACING)

    def rule(self):
        self.parts.append((self.y + 6,))
        self.y += 20

    def image(self):
        image = Image.new("1", (WIDTH, self.y + BLANK_TAIL), 1)
        draw = ImageDraw.Draw(image)
        for part in self.parts:
            if len(part) == 1:
                draw.rectangle((0, part[0], WIDTH, part[0] + 3), fill=0)
            else:
                x, y, text, font = part
                draw.text((x, y), text, font=font, fill=0)
        return image


def draw_ticket(ticket):
    externo = ticket["origem"] == "externo"
    sent = datetime.fromisoformat(ticket["criado_em"]).astimezone(ZoneInfo("America/Sao_Paulo"))
    d = Drawing()
    d.pair("EXTERNO" if externo else "BALCÃO", f"{sent:%H:%M}", BIG)
    who = f"Mesa {ticket['mesa']}" if ticket["mesa"] is not None else ticket["cliente"]
    d.text(who.upper(), BIG, bold=True)
    if externo:
        d.text(ticket["localizacao"], TEXT)
    d.rule()
    for item in ticket["itens"]:
        d.text(item["titulo"], TITLE, bold=True)
        for line in item["linhas"]:
            d.text(line, TEXT, x=INDENT)
    if externo:
        d.rule()
        if ticket["pago"]:
            d.text("PAGO", BIG, bold=True)
        else:
            d.pair("COBRAR", reais(ticket["total"]), BIG)
    return d.image()


def send_ticket(ticket, only_check=False):
    """Check a ticket and give it to CUPS. Returns the job's number."""
    with tempfile.TemporaryDirectory() as folder:
        os.chmod(folder, 0o755)  # CUPS reads the file as another user
        path = os.path.join(folder, "ticket.pdf")
        image = draw_ticket(ticket)
        image.save(path, "PDF", resolution=DPI)
        check(path, image.height)
        return None if only_check else send(path, image.height, f"Ticket {ticket['id']}")


def main():
    if "--check" in sys.argv:
        send_ticket(EXAMPLE, only_check=True)
        print("OK: the example ticket would print correctly.")
        return 0
    if not connected():
        print("FAIL: the printer is off or unplugged.")
        return 1
    if not printed(send_ticket(EXAMPLE)):
        print("FAIL: the printer did not take the job.")
        return 1
    print("SENT: the printer took the whole job. Check the paper.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
