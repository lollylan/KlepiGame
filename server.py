"""Kleiner Webserver für das Spiel auf dem eigenen Rechner: python server.py [Port]

Wie "python -m http.server", nur fragt der Browser bei jeder Datei nach, ob sie sich
geändert hat. Sonst mischt er nach einem Update alte und neue Dateien.
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    handler = partial(Handler, directory=str(Path(__file__).resolve().parent))
    ThreadingHTTPServer(('127.0.0.1', port), handler).serve_forever()
