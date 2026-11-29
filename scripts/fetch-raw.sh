#!/usr/bin/env bash
# Downloads the raw Natural Earth + World Bank inputs used by scripts/build-data.mjs.
set -euo pipefail
DIR="${1:-scripts/raw}"
mkdir -p "$DIR"
B=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_50m_rivers_lake_centerlines ne_50m_lakes ne_50m_geography_regions_polys ne_10m_geography_regions_elevation_points \
         ne_50m_geography_marine_polys ne_10m_populated_places_simple ne_50m_admin_0_countries ne_10m_geography_regions_points; do
  curl -fsSL -o "$DIR/$f.geojson" "$B/$f.geojson"
done
curl -fsSL -o "$DIR/population.csv" https://raw.githubusercontent.com/datasets/population/main/data/population.csv
echo "Raw data in $DIR — now run: node scripts/build-data.mjs $DIR"
