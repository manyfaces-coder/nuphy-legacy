#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""NuPhy Legacy Task 13: local package launcher (Python 3.8+, stdlib only).
Build-time placeholder. Run the stamped copy at the root of the audit package.
"""
import argparse
import hashlib
import json
import re
import sys
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parent
DIGESTS = "__NUPHY_MANIFEST_DIGESTS__"
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8", ".json": "application/json",
        ".txt": "text/plain; charset=utf-8", ".woff": "font/woff", ".woff2": "font/woff2",
        ".svg":"image/svg+xml", ".png":"image/png"}
def sha(data):
    return hashlib.sha256(data).hexdigest()
def insist(ok):
    if not ok:
        raise ValueError("package")
def files_for(build):
    base = ROOT / build
    names = ROOT / (build + ".sha256")
    insist(isinstance(DIGESTS, dict) and not names.is_symlink() and not base.is_symlink())
    raw = names.read_bytes()
    insist(sha(raw) == DIGESTS[build])
    mapping = {}
    for ln in raw.decode("ascii").splitlines():
        want, name = ln.split("  ", 1)
        check = PurePosixPath(name)
        insist(re.fullmatch("[a-zA-Z0-9_./-]+",name) and str(check)==name and
               all(s not in (".","..") and not s.startswith(".") for s in check.parts)
               and not check.is_absolute() and "/"+name not in mapping and check.suffix in MIME)
        item = base.joinpath(*check.parts)
        insist(item.resolve(strict=True)==item and item.is_file())
        data = item.read_bytes()
        insist(sha(data)==want)
        mapping["/"+name] = MIME[check.suffix],data
    mapping["/"] = mapping["/private.html" if build=="private-beta" else "/index.html"]
    for lang in ("ru","en"):
        stem = "/"+lang+"/air75-v1/"
        mapping[stem] = mapping[stem+"index.html"]
    return mapping
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--no-open",action="store_true")
    parser.add_argument("--readonly",action="store_true",help="serve only the standard, read-only build")
    parser.add_argument("--port",type=int,default=41375,help="Audit-only alternative with --no-open; normally use the fixed local port.")
    args=parser.parse_args()
    if not 0<=args.port<=65535 or (args.port!=41375 and not args.no_open): parser.error("alternate ports require --no-open (isolated audit only)")
    build = "read-only" if args.readonly else "private-beta"
    try:
        assets=files_for(build)
    except (OSError,ValueError,KeyError,TypeError):
        sys.exit("Файлы отсутствуют или изменены. Распакуйте архив заново. / Missing or changed build files; extract a fresh copy.")
    class Handler(BaseHTTPRequestHandler):
        server_version="NuPhyLocal"
        sys_version=""
        def log_message(self,*_): pass
        def send_error(self,code,message=None,explain=None):
            self.reply(code)
        def reply(self,code,mime="text/plain; charset=utf-8",data=b""):
            self.send_response(code)
            self.send_header("Content-Type",mime)
            self.send_header("Content-Length",str(len(data)))
            self.send_header("Cache-Control","no-store")
            self.send_header("X-Content-Type-Options","nosniff")
            self.send_header("X-Frame-Options","DENY")
            self.send_header("Referrer-Policy","no-referrer")
            self.send_header("Permissions-Policy","hid=(self), camera=(), microphone=(), usb=(), serial=(), geolocation=()")
            self.send_header("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'")
            self.end_headers()
            if data and self.command!="HEAD":
                try: self.wfile.write(data)
                except (ConnectionResetError,BrokenPipeError): pass
        def serve(self):
            if self.headers.get_all("Host")!=["127.0.0.1:"+str(self.server.server_port)]:
                return self.reply(403)
            resource=assets.get(self.path)
            if resource is None: return self.reply(404)
            return self.reply(200,*resource)
        do_GET=do_HEAD=serve
        def reject(self): self.reply(405)
        do_POST=do_PUT=do_PATCH=do_DELETE=do_OPTIONS=do_TRACE=do_CONNECT=reject
    try: server=ThreadingHTTPServer(("127.0.0.1",args.port),Handler)
    except OSError: sys.exit("Порт занят или недоступен. Не запускайте вторую копию. / Local port busy or unavailable. Do not start a second copy.")
    with server:
        url="http://127.0.0.1:"+str(server.server_port)+"/"
        print(url,flush=True)
        print("Только чтение / Read-only" if args.readonly else "Приватная бета: реальная запись только с подтверждением / Private beta: real writes after confirmation.",flush=True)
        print("Оставьте окно открытым. Остановить: Ctrl+C. / Keep this window open. Stop: Ctrl+C.",flush=True)
        if not args.no_open:
            try: webbrowser.open_new_tab(url)
            except webbrowser.Error: pass
        try: server.serve_forever()
        except KeyboardInterrupt: pass
if __name__=="__main__": main()
