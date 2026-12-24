#!/bin/sh
# Sets up the real printer on the Ubuntu notebook and prints one test ticket.
# Printer on, paper loaded, USB cable connected. From the Printer-System folder:
#
#   sudo sh notebook/setup-and-test.sh
#
# Everything shown is also saved to printer-report.txt. Safe to run again.
# If the printer is not found by itself: PRINTER_URI="usb://..." in front of sh.
set -u
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo." >&2; exit 1; }
cd "$(dirname "$0")/.." || exit 1
report=$PWD/printer-report.txt

find_printer() {
    # lpinfo lists plugged-in USB printers as: direct usb://Maker/Model?serial=..
    lpinfo --include-schemes usb -v | sed -n 's/^direct \(usb:.*\)$/\1/p'
}

run() {
    set -e
    . /etc/os-release
    echo "== $PRETTY_NAME, $(uname -m)"

    echo "== Installing CUPS"
    apt-get update -q
    apt-get install -yq bzip2 cups cups-client cups-filters fonts-dejavu-core \
        ghostscript poppler-utils python3 python3-cups python3-pil usbutils

    echo "== Installing the GoldenSky driver"
    sh driver/install-driver.sh
    systemctl restart cups

    echo "== USB devices"
    lsusb

    uri=${PRINTER_URI:-}
    tries=0
    while [ -z "$uri" ] && [ "$tries" -lt 5 ]; do
        sleep 2
        tries=$((tries + 1))
        uri=$(find_printer)
    done
    if [ -z "$uri" ]; then
        echo "FAIL: no USB printer found. Is it switched on and plugged in?"
        return 1
    fi
    if [ "$(printf '%s\n' "$uri" | wc -l)" -ne 1 ]; then
        echo "FAIL: more than one USB printer. Run again with PRINTER_URI set to one of:"
        echo "$uri"
        return 1
    fi

    echo "== Creating the queue 'thermal' on $uri"
    # The driver does not cut unless told to.
    lpadmin -p thermal -E -v "$uri" -P /usr/share/cups/model/POS/POS-80.ppd \
        -o DocCutType=2FullCutDoc -o printer-error-policy=retry-job

    echo "== Test ticket"
    python3 -B bridge/ticket.py
}

{ (run); echo "exit code: $?"; echo "== Queue"; lpstat -p thermal -v thermal; echo "== CUPS log"; tail -n 40 /var/log/cups/error_log; } 2>&1 | tee "$report"

[ -z "${SUDO_UID:-}" ] || chown "$SUDO_UID:$SUDO_GID" "$report"
echo
echo "Saved to $report"
