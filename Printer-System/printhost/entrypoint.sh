#!/bin/sh
# Starts CUPS and creates the printer queue from the environment.
set -eu
: "${PRINTER_URI:?}" "${PRINTER_NAME:=thermal}" "${CUT:=2FullCutDoc}"

cupsd -f &
cupsd=$!
trap 'kill "$cupsd"' TERM INT

tries=0
until lpstat -r 2>/dev/null | grep -q 'is running'; do
    tries=$((tries + 1))
    [ "$tries" -lt 50 ] || { echo "CUPS did not start" >&2; exit 1; }
    sleep 0.2
done

# DocCutType: the driver's default is NOT to cut, so it must be set here.
lpadmin -p "$PRINTER_NAME" -E -v "$PRINTER_URI" \
    -P /usr/share/cups/model/POS/POS-80.ppd \
    -o "DocCutType=$CUT" -o printer-error-policy=retry-job
lpadmin -d "$PRINTER_NAME"
echo "Queue '$PRINTER_NAME' ready -> $PRINTER_URI"

wait "$cupsd"
