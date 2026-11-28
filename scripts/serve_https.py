#!/usr/bin/env python3
"""Serwuje dist/ przez HTTPS (certyfikat samopodpisany), żeby na telefonie w sieci lokalnej
działała kamera (skaner kodów). Użycie: python3 -I scripts/serve_https.py [port=8443]

Telefon pokaże ostrzeżenie o certyfikacie: wybierz „Zaawansowane → Przejdź do strony”.
Uwaga: instalacja PWA i praca offline wymagają zaufanego certyfikatu (np. hosting https),
przy certyfikacie samopodpisanym przeglądarki nie rejestrują service workera.
"""
import http.server, socket, ssl, subprocess, sys, functools
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST, CERT_DIR = ROOT / "dist", ROOT / ".cert"
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8443


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("192.168.0.1", 1)); return s.getsockname()[0]   # no packet is sent
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


ip = lan_ip()
crt, key = CERT_DIR / f"cert-{ip}.pem", CERT_DIR / f"key-{ip}.pem"
if not crt.exists():
    CERT_DIR.mkdir(exist_ok=True)
    subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "825",
                    "-keyout", str(key), "-out", str(crt), "-subj", "/CN=CalTrack local",
                    "-addext", f"subjectAltName=IP:{ip},IP:127.0.0.1,DNS:localhost"],
                   check=True, capture_output=True)

ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain(crt, key)
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(DIST))
httpd = http.server.ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
print(f"CalTrack HTTPS: https://{ip}:{PORT}/caltrack.html  (Ctrl+C kończy)", flush=True)
httpd.serve_forever()
