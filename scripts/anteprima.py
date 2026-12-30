#!/usr/bin/env python3
"""Anteprima del sito in locale, senza Java né database.

Serve le pagine di questa cartella e legge menù, eventi e foto dal sito online.
È in sola lettura: prenotazioni e iscrizioni vengono rifiutate e non partono mai.

Uso: python3 scripts/anteprima.py [porta]     (predefinita: 8088)
"""
import json
import socket
import subprocess
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

SITE = "https://cornerpubgiovinazzo.com"
STATIC = Path(__file__).resolve().parent.parent / "src/main/resources/static"
PUBLIC = ("/api/menu", "/api/in_evidenza", "/api/events", "/api/speciali/attivi", "/api/promotions/",
          "/api/promo", "/api/booking-settings", "/api/advent/oggi", "/api/reservations/available", "/uploads/")
cache = {}


def fetch(url):
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            return r.status, r.headers.get("Content-Type", ""), r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Content-Type", ""), e.read()
    except OSError:
        # il Python del Mac può non avere i certificati: curl usa quelli di sistema
        r = subprocess.run(["curl", "-sS", "-m", "20", "-w", "\n%{http_code} %{content_type}", url], capture_output=True)
        if r.returncode:
            raise OSError(r.stderr.decode(errors="replace"))
        body, _, tail = r.stdout.rpartition(b"\n")
        code, _, kind = tail.decode().partition(" ")
        return int(code), kind, body


def without_ayce(body):
    """Il nuovo sito toglie l'All You Can Eat all'avvio: qui lo nascondo."""
    data = json.loads(body)
    if isinstance(data, list):
        data = [x for x in data if "all you can eat" not in str(x.get("titolo", "")).lower()]
    return json.dumps(data).encode()


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".webp": "image/webp",
                      ".woff2": "font/woff2", ".glb": "model/gltf-binary", ".svg": "image/svg+xml"}

    def __init__(self, *args, **kw):
        super().__init__(*args, directory=str(STATIC), **kw)

    def reply(self, status, kind, body):
        self.send_response(status)
        self.send_header("Content-Type", kind or "application/octet-stream")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path.startswith(("/api/", "/uploads/")):
            if not path.startswith(PUBLIC):
                return self.refuse()
            try:
                if self.path not in cache:
                    status, kind, body = fetch(SITE + self.path)
                    if status == 200 and path in ("/api/events", "/api/speciali/attivi"):
                        body = without_ayce(body)
                    if status != 200:
                        return self.reply(status, kind, body)
                    cache[self.path] = status, kind, body
                return self.reply(*cache[self.path])
            except (OSError, ValueError):
                return self.reply(502, "application/json", b'{"message":"Sito online non raggiungibile"}')
        if not (STATIC / path.lstrip("/")).exists():
            return self.reply(404, "text/html; charset=utf-8", (STATIC / "404.html").read_bytes())
        return super().do_GET()

    def refuse(self):
        text = "Anteprima: qui le prenotazioni non partono."
        self.reply(403, "application/json; charset=utf-8", json.dumps({"message": text, "error": text}).encode())

    do_POST = do_PUT = do_PATCH = do_DELETE = refuse

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


def lan_ip():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))
            return s.getsockname()[0]
        except OSError:
            return None


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8088
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"Sul computer:  http://localhost:{port}")
    if lan_ip():
        print(f"Sul telefono (stesso Wi-Fi):  http://{lan_ip()}:{port}")
    print("Per chiudere: Ctrl+C", flush=True)
    server.serve_forever()
