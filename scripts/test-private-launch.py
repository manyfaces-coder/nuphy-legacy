#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Run only HTTP/loopback checks (no browser or device). Argument: staged package."""
import hashlib
import http.client
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import shutil
from urllib.parse import urlsplit

root=Path(sys.argv[1]).resolve()
def sha(data): return hashlib.sha256(data).hexdigest()
def need(x):
    if not x: raise AssertionError("launcher check failed")
count=0
for build,args in [("private-beta",[]),("read-only",["--readonly"])]:
    server=subprocess.Popen(["sh",str(root/"OPEN-PRIVATE-BETA.command"),"--no-open","--port","0",*args],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        url=urlsplit(server.stdout.readline().strip())
        need(url.scheme=="http" and url.hostname=="127.0.0.1" and url.port and url.path=="/")
        occupied=subprocess.run(["sh",str(root/"OPEN-PRIVATE-BETA.command"),"--no-open","--port",str(url.port)],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=5)
        need(occupied.returncode!=0 and not occupied.stdout and b"Local port busy" in occupied.stderr); count+=1
        def req(method,path,headers=None):
            conn=http.client.HTTPConnection(url.hostname,url.port,timeout=5)
            conn.request(method,path,headers=headers or {})
            response=conn.getresponse(); result=response.status,dict(response.getheaders()),response.read()
            conn.close();return result
        expected={line.split("  ",1)[1]:line.split("  ",1)[0] for line in (root/(build+".sha256")).read_text().splitlines()}
        for name,digest in expected.items():
            status,headers,body=req("GET","/"+name)
            need(status==200 and sha(body)==digest and headers["X-Content-Type-Options"]=="nosniff" and "connect-src 'none'" in headers["Content-Security-Policy"] and headers["X-Frame-Options"]=="DENY")
            count+=1
        need(sha(req("GET","/")[2])==expected["private.html" if build=="private-beta" else "index.html"])
        need(req("HEAD","/")[2]==b"")
        need(req("GET","/private.html")[0]==(200 if build=="private-beta" else 404))
        for locale in ("ru","en"):
            need(sha(req("GET","/"+locale+"/air75-v1/")[2])==expected[locale+"/air75-v1/index.html"])
        for path in ("/../source/README.md","/scripts/","/assets/","/OWNER-START.md","/local.py","/node_modules/","/%2e%2e/source/","/?private=1","/"+build+".sha256"):
            need(req("GET",path)[0]==404);count+=1
        for method in ("POST","PUT","PATCH","DELETE","OPTIONS","TRACE","CONNECT"):
            need(req(method,"/private.html")[0]==405);count+=1
        need(req("GET","/",{"Host":"example.invalid"})[0]==403)
        count+=6
    finally:
        server.terminate()
        extra,err=server.communicate(timeout=5)
        need("GET " not in extra and "GET " not in err)
with tempfile.TemporaryDirectory(prefix="NuPhy launcher test with spaces ") as tmp:
    stage=Path(tmp)/"Extracted package"
    stage.mkdir()
    for n in ("OPEN-PRIVATE-BETA.command","local.py","private-beta.sha256"):
        shutil.copyfile(root/n,stage/n)
    dest=stage/"private-beta"
    shutil.copytree(root/"private-beta",dest)
    page=dest/"private.html"
    page.write_bytes(page.read_bytes()+b" ")
    p=subprocess.run(["sh",str(stage/"OPEN-PRIVATE-BETA.command"),"--no-open"],cwd=stage,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=5)
    need(p.returncode!=0 and not p.stdout and "127.0.0.1" not in str(p.stderr));count+=1
print("PASS",count,"HTTP/asset/integrity checks; no browser or HID.")
