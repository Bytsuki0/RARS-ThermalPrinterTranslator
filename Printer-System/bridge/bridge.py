"""Print the pedidos sent to the kitchen on the website. Runs all the time.

    python3 bridge/bridge.py [settings file]

The settings file (default ~/.config/restaurante/bridge.env) holds:

    SITE_URL=https://...
    IMPRESSORA_TOKEN=...

How the website is asked: ../../_shared/pedido.md. A ticket is marked as printed
only after the printer took it, so whatever goes wrong before that, it stays in the
website's list and is tried again. Jobs given to CUPS are written to a file first,
so that a ticket already on paper is only marked, never printed twice.
"""

import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

import cups

import printing
from ticket import send_ticket

SETTINGS = os.path.expanduser("~/.config/restaurante/bridge.env")
STATE = os.path.expanduser("~/.local/state/restaurante/jobs.json")
EVERY_SECONDS = 5


class Site:
    def __init__(self, url, token):
        self.url = url.rstrip("/") + "/api/impressora/tickets"
        self.token = token

    def _ask(self, url, body=None):
        request = urllib.request.Request(url, headers={
            "Authorization": f"Bearer {self.token}",
            "Content-Type": "application/json",
            "User-Agent": "ticket-printer/1.0",
        }, data=None if body is None else json.dumps(body).encode())
        with urllib.request.urlopen(request, timeout=15) as answer:
            return answer.read()

    def waiting(self):
        return json.loads(self._ask(self.url))

    def mark(self, ticket):
        self._ask(f"{self.url}/{ticket['id']}/impresso", {"solicitado_em": ticket["solicitado_em"]})


class Jobs:
    """Which CUPS job each print became, kept on disk until the website knows."""

    def __init__(self, path):
        self.path = path
        try:
            with open(path) as f:
                self.jobs = json.load(f)
        except (FileNotFoundError, json.JSONDecodeError):
            self.jobs = {}

    def get(self, key):
        return self.jobs.get(key)

    def set(self, key, job):
        self.jobs[key] = job
        self._save()

    def remove(self, key):
        if self.jobs.pop(key, None) is not None:
            self._save()

    def _save(self):
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        with open(self.path + ".tmp", "w") as f:
            json.dump(self.jobs, f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(self.path + ".tmp", self.path)


class Bridge:
    def __init__(self, site, jobs, connected=printing.connected, send=send_ticket, printed=printing.printed):
        self.site, self.jobs = site, jobs
        self.connected, self.send, self.printed = connected, send, printed
        self.refused = set()  # tickets that cannot be printed, reported once
        self.last = None

    def say(self, text):
        """Log a change, not the same thing every few seconds."""
        if text != self.last:
            print(text, flush=True)
            self.last = text

    def step(self):
        """Print what is waiting. Asks again after each ticket, as one may be cancelled."""
        while self._one():
            pass

    def _one(self):
        tickets = [(f"{t['id']} {t['solicitado_em']}", t) for t in self.site.waiting()]
        tickets = [(key, t) for key, t in tickets if key not in self.refused]
        if not tickets:
            self.say("Nothing to print.")
            return False
        key, ticket = tickets[0]
        job = self.jobs.get(key)
        if job is None:
            if not self.connected():
                self.say(f"The printer is off or unplugged. {len(tickets)} waiting.")
                return False
            try:
                job = self.send(ticket)
            except Exception as error:
                if isinstance(error, (cups.IPPError, RuntimeError, OSError, subprocess.TimeoutExpired)):
                    raise  # CUPS is in trouble, not this ticket
                self.refused.add(key)
                self.say(f"Ticket {ticket['id']} cannot be printed: {error!r}")
                return True
            self.jobs.set(key, job)
        if not self.printed(job):
            self.jobs.remove(key)
            self.say(f"The printer did not take ticket {ticket['id']}. Trying again.")
            return False
        self.site.mark(ticket)
        self.jobs.remove(key)
        self.say(f"Printed ticket {ticket['id']}.")
        return True

    def run(self):
        while True:
            try:
                self.step()
            except urllib.error.HTTPError as error:
                self.say(f"The website answered {error.code}." + (" Check IMPRESSORA_TOKEN." if error.code == 401 else ""))
            except Exception as error:  # no internet, CUPS restarting: try again later
                self.say(f"Will try again: {error!r}")
            time.sleep(EVERY_SECONDS)


def read_settings(path):
    with open(path) as f:
        pairs = (line.strip().split("=", 1) for line in f if "=" in line and not line.lstrip().startswith("#"))
        settings = {name.strip(): value.strip() for name, value in pairs}
    missing = [n for n in ("SITE_URL", "IMPRESSORA_TOKEN") if not settings.get(n)]
    if missing:
        sys.exit(f"{path} is missing {' and '.join(missing)}")
    return settings


if __name__ == "__main__":
    settings = read_settings(sys.argv[1] if len(sys.argv) > 1 else SETTINGS)
    print(f"Watching {settings['SITE_URL']}", flush=True)
    Bridge(Site(settings["SITE_URL"], settings["IMPRESSORA_TOKEN"]), Jobs(STATE)).run()
