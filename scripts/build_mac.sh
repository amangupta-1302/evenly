#!/bin/sh
# Builds Expenses.app into Applications. Your data isn't in the app: it's in ~/Library/Application Support/Expenses.
set -eu
cd "$(dirname "$0")/.."
if pgrep -xq Expenses; then echo "Quit Expenses first." >&2; exit 1; fi

app="$(mktemp -d)/Expenses.app"
res="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$res"

npm run build
npx vite build -c macapp/vite.config.ts --outDir "$res/server"
# The engine that wrote the data. The other pglite in node_modules is an older Postgres that can't open it.
pglite=node_modules/@netlify/database-dev/node_modules/@electric-sql/pglite/dist
cp "$pglite/pglite.wasm" "$pglite/pglite.data" "$res/server/"
cp -R dist "$res/web"
cp -R netlify/database/migrations "$res/migrations"
cp macapp/Info.plist "$app/Contents/"
sips -s format icns public/icon-512.png --out "$res/Expenses.icns" >/dev/null
swiftc -O -parse-as-library -swift-version 5 macapp/Expenses.swift -o "$app/Contents/MacOS/Expenses"
codesign --force --sign - "$app"

rm -rf /Applications/Expenses.app
mv "$app" /Applications/
echo "Expenses is in Applications."
