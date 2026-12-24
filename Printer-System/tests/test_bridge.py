"""The bridge with a pretend website and printer, and the drawing of tickets."""

import contextlib
import io
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bridge"))
from bridge import Bridge, Jobs  # noqa: E402
from printing import WIDTH, CannotPrint  # noqa: E402
from ticket import BLANK_TAIL, EXAMPLE, draw_ticket, reais  # noqa: E402


class Site:
    def __init__(self, *ids):
        self.tickets = [{"id": i, "solicitado_em": "t"} for i in ids]
        self.offline_marks = 0

    def waiting(self):
        return list(self.tickets)

    def mark(self, ticket):
        if self.offline_marks:
            self.offline_marks -= 1
            raise OSError("no internet")
        self.tickets.remove(ticket)


class Printer:
    def __init__(self):
        self.on, self.takes, self.paper, self.bad = True, True, [], ()

    def connected(self):
        return self.on

    def send(self, ticket):
        if ticket["id"] in self.bad:
            raise CannotPrint("too wide")
        self.job = ticket["id"]
        return ticket["id"]

    def printed(self, job):
        if self.takes and job not in self.paper:
            self.paper.append(job)
        return self.takes


class BridgeTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.state = os.path.join(folder.name, "new", "jobs.json")
        self.printer = Printer()
        self.sent = []

    def bridge(self, site):
        def send(ticket):
            job = self.printer.send(ticket)
            self.sent.append(ticket["id"])
            return job
        return Bridge(site, Jobs(self.state), self.printer.connected, send, self.printer.printed)

    def step(self, bridge):
        with contextlib.redirect_stdout(io.StringIO()):
            bridge.step()

    def test_prints_in_order_and_marks(self):
        site = Site(1, 2)
        self.step(self.bridge(site))
        self.assertEqual((self.sent, site.tickets), ([1, 2], []))

    def test_printer_off_keeps_the_ticket_and_a_cancelled_one_never_prints(self):
        site, self.printer.on = Site(1, 2), False
        bridge = self.bridge(site)
        self.step(bridge)
        self.assertEqual((self.sent, len(site.tickets)), ([], 2))
        site.tickets.pop(0)
        self.printer.on = True
        self.step(bridge)
        self.assertEqual(self.sent, [2])

    def test_job_not_taken_is_tried_again(self):
        site, self.printer.takes = Site(1), False
        bridge = self.bridge(site)
        self.step(bridge)
        self.assertEqual(len(site.tickets), 1)
        self.printer.takes = True
        self.step(bridge)
        self.assertEqual((self.printer.paper, site.tickets), ([1], []))

    def test_internet_drops_after_printing_even_with_a_restart(self):
        site = Site(1)
        site.offline_marks = 1
        with self.assertRaises(OSError):
            self.step(self.bridge(site))
        self.step(self.bridge(site))  # a new Bridge, as after a restart
        self.assertEqual((self.sent, site.tickets), ([1], []))

    def test_a_ticket_that_cannot_print_does_not_block_the_others(self):
        site, self.printer.bad = Site(1, 2), (1,)
        self.step(self.bridge(site))
        self.assertEqual((self.sent, [t["id"] for t in site.tickets]), ([2], [1]))

    def test_print_again_prints_again(self):
        site = Site(1)
        bridge = self.bridge(site)
        self.step(bridge)
        site.tickets = [{"id": 1, "solicitado_em": "later"}]
        self.step(bridge)
        self.assertEqual(self.sent, [1, 1])


class TicketTest(unittest.TestCase):
    def test_money(self):
        self.assertEqual([reais(0), reais(4200), reais(123456)], ["R$ 0,00", "R$ 42,00", "R$ 1.234,56"])

    def test_nothing_is_cut_off_and_the_end_is_blank(self):
        long = {**EXAMPLE, "cliente": "Maria " * 12, "localizacao": "x" * 200, "total": 99999999,
                "itens": [{"titulo": "1 - " + "W" * 60, "linhas": ["palavra " * 60]}]}
        mesa = {**EXAMPLE, "origem": "balcao", "cliente": None, "mesa": 4, "localizacao": None, "total": None, "pago": None}
        for ticket in (EXAMPLE, long, mesa, {**EXAMPLE, "pago": True}):
            image = draw_ticket(ticket).convert("L").point(lambda v: 255 - v)
            left, _, _, bottom = image.getbbox()
            # Rules cross the whole width, so look for text touching the right edge.
            edge = image.crop((WIDTH - 4, 0, WIDTH, image.height))
            rows = [y for y in range(edge.height) if edge.crop((0, y, 4, y + 1)).getbbox()]
            self.assertLessEqual(len(rows), 8)
            self.assertLessEqual(bottom, image.height - BLANK_TAIL + 1)


if __name__ == "__main__":
    unittest.main()
