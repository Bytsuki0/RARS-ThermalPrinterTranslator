"""Stand-in for the GoldenSky GS-T80C-WF thermal printer.

Listens on TCP 9100 like the real printer does on Wi-Fi. Each connection is one
print job. For every job it writes to the output folder:

    <job>.bin       the exact bytes received
    <job>-<n>.png   one picture per piece of paper (a cut starts a new piece)
    <job>.json      cuts, beeps, lengths and errors (written last)

It understands only what the GoldenSky POS-80 Linux driver sends. Anything else
is reported under "errors" instead of being guessed at.
"""

import argparse
import json
import os
import socket
import struct
import time
import zlib

HEAD_BYTES = 72  # 576 dots: the 72mm print head
DOTS_PER_MM = 8  # 203 dpi
LINE_DOTS = 30  # default line feed
MARGIN_BYTES = 4  # 4mm of unprintable paper on each side of an 80mm roll
IDLE_TIMEOUT_S = 60


class Paper:
    """The paper coming out: finished pieces, plus the one still attached."""

    def __init__(self):
        self.pieces = []
        self.rows = []

    def feed(self, dots):
        self.rows.extend([bytes(HEAD_BYTES)] * dots)

    def cut(self):
        self.pieces.append(self.rows)
        self.rows = []

    def finish(self):
        """Pieces to draw: the uncut remainder counts only if it has ink."""
        rest = [self.rows] if any(any(row) for row in self.rows) else []
        return self.pieces + rest


def decode(data):
    """Turn a print job into (pieces of paper, events, errors)."""
    paper, events, errors = Paper(), [], []
    pos = 0
    band_height = None  # set right after an image band, see ESC J below

    def error(message):
        errors.append(f"byte {pos}: {message}")

    while pos < len(data):
        two = data[pos : pos + 2]
        after_band, band_height = band_height, None

        if data[pos] == 0:  # the driver opens every job with 64 of these
            pos += 1
            continue
        if data[pos] == 0x0A:  # LF
            paper.feed(LINE_DOTS)
            pos += 1
            continue

        size = {
            b"\x1b@": 2,  # reset
            b"\x1b$": 4,  # horizontal position
            b"\x1bJ": 3,  # feed dots
            b"\x1bd": 3,  # feed lines
            b"\x1bB": 4,  # buzzer
            b"\x1bp": 5,  # cash drawer
            b"\x1cp": 4,  # stored logo
            b"\x1dV": 3,  # cut
            b"\x1dv": 8,  # image band (header)
        }.get(two)
        if size is None:
            error(f"unknown command {data[pos:pos + 4].hex(' ')}")
            pos += 1
            continue
        args = data[pos + 2 : pos + size]
        if len(args) < size - 2:
            error("job ended in the middle of a command")
            break

        if two == b"\x1bJ":
            # The driver follows each band with ESC J <band height>. Taken as
            # "print the band", not as extra blank paper. TO CONFIRM on the real
            # printer: if text comes out with gaps, this assumption is wrong.
            if args[0] != after_band:
                paper.feed(args[0])
        elif two == b"\x1bd":
            paper.feed(args[0] * LINE_DOTS)
        elif two == b"\x1bB":
            events.append({"type": "beep", "times": args[0], "duration": args[1]})
        elif two == b"\x1bp":
            events.append({"type": "drawer", "number": args[0] + 1})
        elif two == b"\x1cp":
            events.append({"type": "logo", "id": args[0]})
        elif two == b"\x1dV":
            if args[0] in (0, 1):
                events.append({"type": "cut", "mode": ("full", "partial")[args[0]]})
                paper.cut()
            else:
                error(f"unknown cut mode {args[0]}")
        elif two == b"\x1dv":
            kind, mode, width, height = struct.unpack("<BBHH", args)
            if kind != 0x30 or mode != 0 or width == 0:
                error(f"unsupported image header {args.hex(' ')}")
                pos += size
                continue
            if width > HEAD_BYTES:
                error(f"image is {width * 8} dots wide, the head has {HEAD_BYTES * 8}")
            image = data[pos + size : pos + size + width * height]
            if len(image) < width * height:
                error("job ended in the middle of an image")
            for start in range(0, len(image), width):
                row = image[start : start + min(width, HEAD_BYTES)]
                paper.rows.append(row.ljust(HEAD_BYTES, b"\0"))
            band_height = height
            pos += len(image)
        pos += size

    return paper.finish(), events, errors


def png(rows):
    """1-bit PNG of a piece of paper (a set bit is black, as on the printer)."""
    margin = bytes(MARGIN_BYTES)
    rows = rows or [bytes(HEAD_BYTES)]
    white = bytes(range(255, -1, -1))  # PNG wants 1 = white
    raw = b"".join(b"\0" + (margin + r + margin).translate(white) for r in rows)
    width = (HEAD_BYTES + 2 * MARGIN_BYTES) * 8

    def chunk(kind, body):
        crc = zlib.crc32(kind + body)
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", crc)

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, len(rows), 1, 0, 0, 0, 0))
        + chunk(b"pHYs", struct.pack(">IIB", 7992, 7992, 1))  # 203 dpi
        + chunk(b"IDAT", zlib.compress(raw))
        + chunk(b"IEND", b"")
    )


def save(data, out, connection_error=None):
    """Write the files for one job and return its report."""
    now = time.time()
    job = time.strftime("%Y%m%d-%H%M%S", time.localtime(now)) + f"-{int(now * 1000) % 1000:03d}"
    pieces, events, errors = decode(data)
    if connection_error:
        errors.append(connection_error)
    report = {"job": job, "bytes": len(data), "pieces": [], "events": events, "errors": errors}

    with open(os.path.join(out, f"{job}.bin"), "wb") as f:
        f.write(data)
    for number, rows in enumerate(pieces, 1):
        name = f"{job}-{number}.png"
        with open(os.path.join(out, name), "wb") as f:
            f.write(png(rows))
        report["pieces"].append({"png": name, "length_mm": round(len(rows) / DOTS_PER_MM, 1)})

    # Renamed into place so that a reader never sees half a report.
    path = os.path.join(out, f"{job}.json")
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    os.replace(path + ".tmp", path)
    return report


def receive(connection):
    """Read one job until the sender closes. Returns (bytes, error or None)."""
    connection.settimeout(IDLE_TIMEOUT_S)
    data = bytearray()
    try:
        while chunk := connection.recv(65536):
            data += chunk
    except OSError as e:
        return bytes(data), f"connection broke: {e}"
    return bytes(data), None


def main():
    parser = argparse.ArgumentParser(description="Thermal printer stub")
    parser.add_argument("--out", default="output")
    parser.add_argument("--port", type=int, default=9100)
    options = parser.parse_args()
    os.makedirs(options.out, exist_ok=True)

    with socket.create_server(("", options.port)) as server:
        print(f"Printer stub listening on port {options.port}, paper goes to {options.out}")
        while True:  # one job at a time, like the real printer
            connection, _ = server.accept()
            with connection:
                data, connection_error = receive(connection)
            if data:
                print(json.dumps(save(data, options.out, connection_error)))


if __name__ == "__main__":
    main()
