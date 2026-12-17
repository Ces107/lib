#!/bin/sh
# Stamp a fresh version on app.js in index.html so browsers never mix old and new files.
cd "$(dirname "$0")/.." && v=$(date +%Y%m%d%H%M%S) && sed -i -E "s/app\.js\?v=[A-Za-z0-9]+/app.js?v=$v/" index.html && echo "$v"
