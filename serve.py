"""Local server for THE GAME. Always sends the latest files (no browser caching).

python serve.py          play on this computer
python serve.py phone    also allow phones on the same Wi-Fi
"""
import http.server
import socket
import sys
import webbrowser

PORT = 8100


class Handler(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        # keep hidden folders such as .git private
        if any(part.startswith('.') for part in self.translate_path(self.path)[len(self.directory):].replace('\\', '/').split('/')):
            self.send_error(404)
            return None
        del self.headers['If-Modified-Since']
        return super().send_head()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


Handler.extensions_map = {**Handler.extensions_map, '.js': 'text/javascript'}


class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = False  # fail clearly if the game is already running


def wifi_address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect(('192.0.2.1', 80))  # sends nothing, just picks the network in use
        return s.getsockname()[0]


phone = 'phone' in sys.argv[1:]
try:
    server = Server(('0.0.0.0' if phone else '127.0.0.1', PORT), Handler)
except OSError:
    sys.exit(f'Port {PORT} is busy. Close the other game window and try again.')

print(f'On this computer: http://localhost:{PORT}')
if phone:
    try:
        print(f'On your phone:    http://{wifi_address()}:{PORT}')
    except OSError:
        print('Could not find your Wi-Fi address. Are you connected?')
print('Keep this window open while you play. Close it to stop the server.', flush=True)
if 'no-browser' not in sys.argv[1:]:
    webbrowser.open(f'http://localhost:{PORT}')
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
