#!/usr/bin/env node
/** Applies scripts/curated/country-fixes.mjs to the built public/data/countries.json, without the raw source files. */
import fs from 'node:fs';
import { applyCountryFixes } from './curated/country-fixes.mjs';

const file = new URL('../public/data/countries.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
applyCountryFixes(data.countries);
fs.writeFileSync(file, JSON.stringify(data));
