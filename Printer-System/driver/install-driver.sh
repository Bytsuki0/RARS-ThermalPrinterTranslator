#!/bin/sh
# Installs the official GoldenSky 80mm driver (POS-80) into CUPS.
# Used by the container, and works unchanged on the Ubuntu notebook:
#   sudo ./install-driver.sh
#
# Does the same as the vendor's own installer, minus restarting CUPS and
# writing to /tmp, plus one fix to the PPD. Refuses to run if the driver file
# was altered.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
driver="$here/POS-80"
sha256=6234c8af49a9b74f93382a37fdf84bd26a305923fe063ce6988625532fbb0d7a

[ "$(id -u)" -eq 0 ] || { echo "Run as root (sudo)." >&2; exit 1; }
[ "$(uname -m)" = x86_64 ] || { echo "This driver only exists for Intel/AMD (x86_64)." >&2; exit 1; }
echo "$sha256  $driver" | sha256sum -c -

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# The file is a 9-line shell header followed by a tar.bz2.
tail -n +10 "$driver" | tar -xj --no-same-owner -C "$tmp"

# The vendor's PPD never closes its PageRegion section, so CUPS ignores custom
# page sizes and falls back to US Letter. Add the missing line.
grep -q '^\*CloseUI: \*PageRegion' "$tmp/POS-80.ppd" ||
    sed -i '/^\*DefaultImageableArea:/i *CloseUI: *PageRegion\n' "$tmp/POS-80.ppd"
grep -q '^\*CloseUI: \*PageRegion' "$tmp/POS-80.ppd"

install -D -o root -g root -m 755 "$tmp/pos_64" /usr/lib/cups/filter/pos
install -D -o root -g root -m 644 "$tmp/POS-80.ppd" /usr/share/cups/model/POS/POS-80.ppd

# USB workarounds the vendor adds for its two USB vendor ids.
quirks=/usr/share/cups/usb/org.cups.usb-quirks
mkdir -p "$(dirname "$quirks")"
touch "$quirks"
for id in 0x2D37 0x2D84; do
    line="$id no-reattach soft-reset unidir"
    grep -qxF "$line" "$quirks" || printf '\n%s\n' "$line" >> "$quirks"
done

if ldd /usr/lib/cups/filter/pos | grep 'not found'; then
    echo "Driver installed, but the libraries above are missing." >&2
    exit 1
fi
echo "POS-80 driver installed."
