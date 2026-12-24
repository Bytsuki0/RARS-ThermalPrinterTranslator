"""Send a one-page PDF to the printer, after checking what the driver makes of it.

The driver sends whatever image it is given, so a wrong conversion would waste
metres of paper. The job is therefore converted and decoded first, and only
printed if it is what the printer expects.
"""

import os
import subprocess
import sys
import time
from urllib.parse import parse_qs, urlsplit

import cups

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "stub"))
from printer_stub import DOTS_PER_MM, HEAD_BYTES, decode  # noqa: E402

QUEUE = "thermal"
PPD = "/usr/share/cups/model/POS/POS-80.ppd"
DPI = 203
WIDTH = 575  # what the driver's 204pt page gives at 203 dpi
FEED_BEFORE_CUT_MM = 32  # the driver always feeds 255 dots at the end of a page

JOB_ACTIVE = (3, 4, 5, 6)  # waiting, held, printing, stopped
JOB_COMPLETED = 9


class CannotPrint(Exception):
    """This page would come out wrong. Trying again will not help."""


def problems_in(job, expected_mm):
    """What would go wrong if this job were printed."""
    pieces, events, errors = decode(job)
    if errors:
        return errors[:5]
    if [e["type"] for e in events] != ["cut"] or len(pieces) != 1:
        return [f"expected one ticket and one cut, got {len(pieces)} and {events}"]
    rows = pieces[0]
    problems = []
    length = len(rows) / DOTS_PER_MM
    if abs(length - expected_mm) > 8:
        problems.append(f"{length:.0f}mm long, expected about {expected_mm:.0f}mm")
    black = sum(byte.bit_count() for row in rows for byte in row)
    ink = 100 * black / (len(rows) * HEAD_BYTES * 8)
    if not 0.5 < ink < 30:
        problems.append(f"{ink:.1f}% black: blank or inverted")
    return problems


def _page(height):
    return f"Custom.204x{round(height * 72 / DPI)}"


def check(path, height):
    """Raise CannotPrint unless the PDF, `height` dots tall, converts correctly."""
    # Without -e, cupsfilter stops before the driver's own filter.
    run = subprocess.run(
        ["cupsfilter", "-e", "-p", PPD, "-m", "printer/foo",
         "-o", f"PageSize={_page(height)}", "-o", "DocCutType=2FullCutDoc", path],
        capture_output=True, timeout=60,
    )
    problems = problems_in(run.stdout, height / DOTS_PER_MM + FEED_BEFORE_CUT_MM)
    if run.returncode or problems:
        log = run.stderr.decode(errors="replace")[-2000:]
        raise CannotPrint("; ".join(problems) + "\n" + log)


def connected():
    """Whether the printer is switched on and plugged in."""
    uri = cups.Connection().getPrinterAttributes(QUEUE)["device-uri"]
    serial = parse_qs(urlsplit(uri).query).get("serial")
    if not serial:
        return True  # nothing to look for; CUPS will tell
    usb = "/sys/bus/usb/devices"
    for device in os.listdir(usb):
        try:
            with open(f"{usb}/{device}/serial") as f:
                if f.read().strip() == serial[0]:
                    return True
        except OSError:
            pass
    return False


def send(path, height, title):
    """Give a checked PDF to CUPS. Returns the job's number."""
    return cups.Connection().printFile(QUEUE, path, title, {"PageSize": _page(height)})


def printed(job, seconds=45):
    """Wait for a job. If it does not finish it is taken back, so nothing comes out later."""
    connection = cups.Connection()

    def state():
        try:
            return connection.getJobAttributes(job)["job-state"]
        except cups.IPPError:
            return None  # CUPS no longer knows it

    deadline = time.monotonic() + seconds
    while state() in JOB_ACTIVE and time.monotonic() < deadline:
        time.sleep(0.5)
    if state() in JOB_ACTIVE:
        try:
            connection.cancelJob(job)
        except cups.IPPError:
            pass  # it finished just now; the state below tells
    return state() == JOB_COMPLETED
