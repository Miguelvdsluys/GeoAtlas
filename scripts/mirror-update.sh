#!/usr/bin/env bash
# Puts the Android update files (latest.json + bundle.zip) in <out>/, for https://geoatlas-game.web.app/update/.
# A deploy replaces the whole site, so deploying without these files breaks the update check in every app.
# 1. Take them from the GitHub release; try again while a release is being replaced or GitHub has a hiccup.
# 2. Otherwise keep the files that are live now.
# 3. Otherwise fail, so nothing is deployed and the current site stays as it is.
set -uo pipefail
out=${1:?usage: mirror-update.sh <out dir>}
base=${UPDATE_BASE:-https://geoatlas-game.web.app/update}
tries=${MIRROR_TRIES:-6}
pause=${MIRROR_PAUSE:-20}

# The bundle must match the checksum in the feed.
valid() {
  local want
  want=$(jq -r '.body' "$out/latest.json" 2>/dev/null | sed -n 's/^bundleChecksum: *\([0-9a-f]\{64\}\).*/\1/p')
  [ -n "$want" ] && [ -f "$out/bundle.zip" ] && [ "$(sha256sum "$out/bundle.zip" | cut -d' ' -f1)" = "$want" ]
}
fresh() { rm -rf "$out"; mkdir -p "$out"; }

from_release() {
  gh release download android-app --repo "$GITHUB_REPOSITORY" -p bundle.zip -D "$out" || return 1
  gh release view android-app --repo "$GITHUB_REPOSITORY" --json name,body \
    | jq --arg base "$base" --arg repo "$GITHUB_REPOSITORY" '{name, body, assets: [{name: "bundle.zip", browser_download_url: "\($base)/bundle.zip"}, {name: "GeoAtlas.apk", browser_download_url: "https://github.com/\($repo)/releases/latest/download/GeoAtlas.apk"}]}' \
    > "$out/latest.json" || return 1
  valid
}
from_live() {
  curl -fsS --retry 3 "$base/latest.json" -o "$out/latest.json" && curl -fsS --retry 3 "$base/bundle.zip" -o "$out/bundle.zip" && valid
}

for i in $(seq "$tries"); do
  fresh
  if from_release; then echo "Update files taken from the release:"; cat "$out/latest.json"; exit 0; fi
  echo "Release not complete (attempt $i of $tries)"
  [ "$i" = "$tries" ] || sleep "$pause"
done
fresh
if from_live; then
  echo "::warning::The android-app release is incomplete; keeping the update files that are live now."
  exit 0
fi
rm -rf "$out"
echo "::error::No valid update files found; not deploying, because the app could not check for updates any more."
exit 1
