#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Stage both *already built* web outputs and a pinned offline launcher in a NEW directory."""
from pathlib import Path
import hashlib
import json
import shutil
import sys

source=Path(__file__).resolve().parents[1]
target=Path(sys.argv[1]).resolve()
if source==target or source in target.parents: raise SystemExit("Choose a new directory outside the source tree.")
target.mkdir(exist_ok=False)
digests={}
for name,folder in (("read-only","dist"),("private-beta","dist-private")):
    src=source/"packages"/"web"/folder
    if not (src/("index.html" if name=="read-only" else "private.html")).is_file(): raise SystemExit("Build both web entry points first.")
    keep=[".html",".css",".js",".svg",".png",".woff",".woff2",".json",".txt"]
    assets=[]
    for p in sorted(src.rglob("*")):
        if p.is_symlink(): raise ValueError("Unexpected symlink")
        if p.is_dir(): continue
        if p.suffix not in keep: raise ValueError("Unexpected non-web resource")
        rel=p.relative_to(src).as_posix()
        if any(part.startswith(".") for part in p.relative_to(src).parts): raise ValueError("Hidden file")
        out=target/name/rel
        out.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(p,out)
        assets.append(hashlib.sha256(out.read_bytes()).hexdigest()+"  "+rel+"\n")
    manifest="".join(assets).encode("ascii")
    (target/(name+".sha256")).write_bytes(manifest)
    digests[name]=hashlib.sha256(manifest).hexdigest()
launcher=(source/"scripts"/"serve-private.py").read_text()
token='"__NUPHY_MANIFEST_DIGESTS__"'
if launcher.count(token)!=1: raise ValueError("Missing or duplicated stamp")
(target/"local.py").write_text(launcher.replace(token,json.dumps(digests,sort_keys=True)))
shutil.copyfile(source/"scripts"/"OPEN-PRIVATE-BETA.command",target/"OPEN-PRIVATE-BETA.command")
(target/"OPEN-PRIVATE-BETA.command").chmod(0o755)
print("Staged both exclusive loopback builds.")
