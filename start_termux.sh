#!/data/data/com.termux/files/usr/bin/bash
cd "$(dirname "$0")" || exit 1
python -m http.server 8080
