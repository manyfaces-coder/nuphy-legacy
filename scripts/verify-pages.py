# SPDX-License-Identifier: GPL-3.0-or-later
"""Allow only the hosting metadata delta from the audited portable beta."""

import hashlib
import io
from pathlib import Path
import sys
import tarfile
import zipfile

ZIP_SHA256 = "3d70cbec656edb7b3f88b6e96301edd95bd9080c94b69e8e2d316baa77f8ae2e"
BASE = "https://manyfaces-coder.github.io/nuphy-legacy/"
SOURCE = "nuphy-legacy-source.tar.gz"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def source_files(data):
    """Compare content and executable bits across GNU tar and bsdtar."""
    files = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
        for member in archive:
            path = Path(member.name)
            if path.is_absolute() or ".." in path.parts or member.uid or member.gid:
                raise ValueError(f"Unsafe source metadata: {path}")
            if member.isdir():
                continue
            if not member.isfile() or path in files:
                raise ValueError(f"Unexpected source entry: {path}")
            files[path] = (digest(archive.extractfile(member).read()), member.mode & 0o111)
    return files


def hosted_files(expected):
    del expected["START-HERE.txt"]
    canonical = f'      <link rel="canonical" href="{BASE}">\n'
    head = b"    </head>"
    expected["index.html"] = expected["index.html"].replace(head, canonical.encode() + head)
    guides = {lang: f"{lang}/air75-v1/" for lang in ("en", "ru")}
    for route in guides.values():
        links = [f'<link rel="canonical" href="{BASE}{route}">']
        for lang, peer in guides.items():
            links.append(f'<link rel="alternate" hreflang="{lang}" href="{BASE}{peer}">')
        key = route + "index.html"
        expected[key] = expected[key].replace(b"\n\n", ("\n" + "\n".join(links) + "\n").encode(), 1)

    locations = [f"  <url><loc>{BASE}{route}</loc></url>" for route in ("", *guides.values())]
    expected["sitemap.xml"] = "\n".join([
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        *locations,
        "</urlset>",
        "",
    ]).encode()


def verify(site, portable):
    if digest(portable.read_bytes()) != ZIP_SHA256:
        raise ValueError("Unexpected reference ZIP digest")
    with zipfile.ZipFile(portable) as archive:
        expected = {name: archive.read(name) for name in archive.namelist()}
    hosted_files(expected)
    paths = set()
    for path in site.rglob("*"):
        if path.is_symlink() or not (path.is_file() or path.is_dir()):
            raise ValueError(f"Unsafe deployment path: {path}")
        if path.is_file():
            paths.add(path.relative_to(site).as_posix())
    if paths != expected.keys():
        raise ValueError(f"Deployment inventory differs: {paths ^ expected.keys()}")

    source = (site / SOURCE).read_bytes()
    original = expected.pop(SOURCE)
    if source_files(source) != source_files(original):
        raise ValueError("Corresponding source differs from the audited release")
    for name in ("source-info.json", "source-sha256.txt", "preview-notices.html"):
        expected[name] = expected[name].replace(digest(original).encode(), digest(source).encode())
    for name, content in expected.items():
        if (site / name).read_bytes() != content:
            raise ValueError(f"Unexpected deployment content: {name}")
    print(f"Verified {len(paths)} hosted files and corresponding source {digest(source)}")


if __name__ == "__main__":
    verify(Path(sys.argv[1]), Path(sys.argv[2]))
