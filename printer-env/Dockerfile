# Ubuntu print host with the GoldenSky 80mm driver inside.
# Set UBUNTU_VERSION to match the notebook if it differs.
ARG UBUNTU_VERSION=24.04
# The vendor driver only exists for Intel/AMD.
FROM --platform=linux/amd64 ubuntu:${UBUNTU_VERSION}

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      bzip2 cups cups-client cups-filters fonts-dejavu-core ghostscript \
      poppler-utils python3 python3-pil \
 && rm -rf /var/lib/apt/lists/*

COPY driver/POS-80 driver/install-driver.sh /opt/driver/
RUN sh /opt/driver/install-driver.sh

COPY printhost/cupsd.conf /etc/cups/cupsd.conf
COPY printhost/entrypoint.sh /opt/printhost/entrypoint.sh
COPY stub/printer_stub.py /opt/stub/printer_stub.py
COPY tests /opt/tests

CMD ["sh", "/opt/printhost/entrypoint.sh"]
