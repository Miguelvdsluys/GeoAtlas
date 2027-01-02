#!/usr/bin/env bash
# Downloads the sources of the detailed region maps, used by scripts/build-regions.mjs.
# Natural Earth (public domain), geoBoundaries (CC BY 4.0) and click_that_hood (MIT, the Dutch provinces with real coastlines).
set -euo pipefail
DIR="${1:-scripts/raw/regions}"
mkdir -p "$DIR"
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_10m_admin_1_states_provinces ne_10m_admin_0_countries ne_10m_lakes ne_10m_lakes_europe ne_10m_rivers_lake_centerlines ne_10m_rivers_europe; do
  curl -fsSL -o "$DIR/$f.geojson" "$NE/$f.geojson"
done
GB=https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen
for f in BEL/ADM2 DEU/ADM1 AUT/ADM1 CHE/ADM1; do
  curl -fsSL -o "$DIR/gb-${f/\//-}.geojson" "$GB/$f/geoBoundaries-${f/\//-}.geojson"
done
curl -fsSL -o "$DIR/the-netherlands.geojson" https://raw.githubusercontent.com/codeforgermany/click_that_hood/main/public/data/the-netherlands.geojson
echo "Raw data in $DIR - now run: node scripts/build-regions.mjs $DIR"
