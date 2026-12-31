"""Paused. Do not consume incoming messages or issue codes."""
from http.server import BaseHTTPRequestHandler


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(410)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b'{"ok":false,"error":"WhatsApp is paused"}')

    do_POST = do_GET
    do_OPTIONS = do_GET
