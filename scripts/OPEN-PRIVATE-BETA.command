#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
set -eu
cd "$(dirname "$0")"
if ! command -v python3 >/dev/null 2>&1; then
    printf '%s\n' 'Нужен Python 3.8+; сборка не запущена. / Python 3.8+ required; nothing was started.' >&2
    exit 1
fi
exec python3 -I -B ./local.py "$@"
