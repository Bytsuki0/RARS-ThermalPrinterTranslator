"""Print one test ticket on the real printer, after checking the job.

The driver sends whatever image it is given, so a wrong conversion would waste
metres of paper. The job is therefore converted and decoded first, and only
printed if it is what the printer expects.
"""

import os
import subprocess
import sys
import tempfile
import time

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path[:0] = [os.path.join(ROOT, "stub"), os.path.join(ROOT, "tests")]
from printer_stub import DOTS_PER_MM, HEAD_BYTES, decode  # noqa: E402
from smoke import DPI, FEED_BEFORE_CUT_MM, sample_ticket  # noqa: E402

QUEUE = "thermal"
PPD = "/usr/share/cups/model/POS/POS-80.ppd"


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
    print(f"Checked: {length:.0f}mm of paper, {ink:.1f}% black, 1 cut")
    return problems


def check_and_print(path, height, send=True):
    """Check a one-page PDF `height` dots tall, then print it. Returns an exit code."""
    page = f"PageSize=Custom.204x{round(height * 72 / DPI)}"

    # Without -e, cupsfilter stops before the driver's own filter.
    dry_run = subprocess.run(
        ["cupsfilter", "-e", "-p", PPD, "-m", "printer/foo",
         "-o", page, "-o", "DocCutType=2FullCutDoc", path],
        capture_output=True,
    )
    problems = problems_in(dry_run.stdout, height / DOTS_PER_MM + FEED_BEFORE_CUT_MM)
    if dry_run.returncode or problems:
        print("FAIL: not printed, the converted job is wrong:", *problems, sep="\n  ")
        print(dry_run.stderr.decode(errors="replace")[-4000:])
        return 1
    if not send:
        return 0

    subprocess.run(["lp", "-d", QUEUE, "-o", page, path], check=True)
    for _ in range(30):
        time.sleep(1)
        if not subprocess.run(["lpstat", "-o", QUEUE], capture_output=True).stdout:
            print("SENT: the printer took the whole job. Check the paper.")
            return 0
    print("FAIL: the job is still waiting after 30s")
    return 1


def main():
    with tempfile.TemporaryDirectory() as folder:
        os.chmod(folder, 0o755)
        path = os.path.join(folder, "ticket.pdf")
        return check_and_print(path, sample_ticket(3, path))


if __name__ == "__main__":
    sys.exit(main())
