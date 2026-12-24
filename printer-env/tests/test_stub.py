"""Checks the stub's decoder with hand-made driver output. Needs only Python:

    python -m unittest discover -s tests
"""

import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "stub"))
from printer_stub import decode, save  # noqa: E402

START = bytes(64) + b"\x1b@\x1b$\x01\x00"
END_PAGE = b"\x1bJ\xff"
FULL_CUT = b"\x1dV\x00"


def band(height=24, width=72, fill=b"\xff"):
    """An image band exactly as the POS-80 filter sends it."""
    header = b"\x1dv0\x00" + width.to_bytes(2, "little") + height.to_bytes(2, "little")
    return header + fill * (width * height) + b"\x1bJ" + bytes([height])


class DecodeTest(unittest.TestCase):
    def test_ticket_with_cut(self):
        pieces, events, errors = decode(START + band() + band() + END_PAGE + FULL_CUT)
        self.assertEqual(errors, [])
        self.assertEqual(events, [{"type": "cut", "mode": "full"}])
        self.assertEqual([len(p) for p in pieces], [24 + 24 + 255])

    def test_blank_feed_between_bands_is_kept(self):
        pieces, _, _ = decode(START + band() + b"\x1bJ\x18" + band())
        self.assertEqual(len(pieces[0]), 24 * 3)

    def test_uncut_ticket_is_still_shown(self):
        pieces, events, _ = decode(START + band() + END_PAGE)
        self.assertEqual((len(pieces), events), (1, []))

    def test_beep_and_drawer(self):
        _, events, errors = decode(b"\x1b@\x1bB\x02\x03\x1bp\x00\x40\x40")
        self.assertEqual(errors, [])
        self.assertEqual([e["type"] for e in events], ["beep", "drawer"])

    def test_problems_are_reported(self):
        for data, expected in [
            (START + b"hello", "unknown command"),
            (START + band(width=80), "640 dots wide"),
            (START + band()[:500], "middle of an image"),
            (START + b"\x1dV", "middle of a command"),
        ]:
            with self.subTest(expected):
                self.assertIn(expected, " ".join(decode(data)[2]))


class SaveTest(unittest.TestCase):
    def test_files(self):
        with tempfile.TemporaryDirectory() as out:
            report = save(START + band() + END_PAGE + FULL_CUT, out)
            self.assertEqual(len(os.listdir(out)), 3)
            with open(os.path.join(out, report["job"] + ".json"), encoding="utf-8") as f:
                self.assertEqual(json.load(f), report)
            with open(os.path.join(out, report["pieces"][0]["png"]), "rb") as f:
                self.assertTrue(f.read().startswith(b"\x89PNG"))


if __name__ == "__main__":
    unittest.main()
