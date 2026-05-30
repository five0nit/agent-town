from http.server import BaseHTTPRequestHandler, HTTPServer

TARGET = "https://mikenet-1.tailac9a86.ts.net:8445/"
HOST = "127.0.0.1"
PORT = 3015

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(302)
        self.send_header("Location", TARGET)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def do_HEAD(self):
        self.send_response(302)
        self.send_header("Location", TARGET)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def log_message(self, format, *args):
        return

if __name__ == "__main__":
    server = HTTPServer((HOST, PORT), Handler)
    server.serve_forever()
