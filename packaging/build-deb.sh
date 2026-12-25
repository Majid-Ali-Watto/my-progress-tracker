#!/bin/sh
# Builds build/my-progress-tracker_<version>_amd64.deb: Electron, the app and its runtime packages in /opt.
# Works in build/, so a running checkout's dist/ and node_modules stay as they are.
set -eu
cd "$(dirname "$0")/.."
export PATH="$PATH:$(ls -d "$HOME"/.nvm/versions/node/*/bin 2>/dev/null | sort -V | tail -1)"
NAME=my-progress-tracker
VERSION=$(node -p 'require("./package.json").version')
PKG=build/deb
APP=$PKG/opt/$NAME/resources/app
umask 022
trap 'rm -rf "$PKG"' EXIT # left behind, its .ts files would join the next `npm run build`
rm -rf "$PKG"
mkdir -p "$PKG/DEBIAN" "$PKG/etc/apparmor.d" "$PKG/usr/share/applications" "$PKG/usr/share/icons/hicolor/512x512/apps" "$PKG/opt/$NAME"

cp -r node_modules/electron/dist/. "$PKG/opt/$NAME/"
mv "$PKG/opt/$NAME/electron" "$PKG/opt/$NAME/$NAME"
rm -f "$PKG/opt/$NAME/resources/default_app.asar"

mkdir -p "$APP"
node_modules/.bin/tsc -p tsconfig.build.json --outDir "$APP/dist" --incremental false
cp -r electron package.json package-lock.json .env.example "$APP/"
find "$APP/electron" \( -name '*.test.mjs' -o -name CLAUDE.md \) -delete
(cd "$APP" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)

cp packaging/deb/$NAME.desktop "$PKG/usr/share/applications/"
cp packaging/deb/apparmor "$PKG/etc/apparmor.d/opt.$NAME"
cp electron/assets/icon.png "$PKG/usr/share/icons/hicolor/512x512/apps/$NAME.png"
install -m 755 packaging/deb/postinst packaging/deb/prerm "$PKG/DEBIAN/"
echo "/etc/apparmor.d/opt.$NAME" > "$PKG/DEBIAN/conffiles"
cat > "$PKG/DEBIAN/control" <<EOF
Package: $NAME
Version: $VERSION
Architecture: amd64
Maintainer: Majid Ali <Majid-Ali-Watto@users.noreply.github.com>
Section: utils
Priority: optional
Installed-Size: $(du -sk "$PKG" | cut -f1)
Depends: libgtk-3-0t64 | libgtk-3-0, libnss3, libgbm1, libasound2t64 | libasound2, libatspi2.0-0t64 | libatspi2.0-0, xdg-utils
Description: Progress Tracker
 Desktop app to track Jira tickets, other work and hours.
EOF
chmod -R u=rwX,go=rX "$PKG"
dpkg-deb --root-owner-group --build "$PKG" "build/${NAME}_${VERSION}_amd64.deb"
