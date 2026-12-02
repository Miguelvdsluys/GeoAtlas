#!/usr/bin/env node
/**
 * Fingerprint of the native layer (Android project, Capacitor config and native plugin versions).
 * A live-update web bundle is only offered to apps with the same fingerprint; any native change
 * produces a new fingerprint, so those updates go through a new APK instead.
 */
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const tracked = execSync('git ls-files -s android capacitor.config.ts', { encoding: 'utf8' })
  .split('\n')
  .filter((l) => l && !l.includes('android/app/src/main/assets/')) // generated web assets are not native
  .join('\n');
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
const nativeDeps = Object.entries(lock.packages || {})
  .filter(([p]) => /^node_modules\/(@capacitor|@capawesome|@capacitor-firebase)\//.test(p))
  .map(([p, v]) => `${p}@${v.version}`)
  .sort()
  .join('\n');
process.stdout.write(createHash('sha256').update(tracked + '\n' + nativeDeps).digest('hex').slice(0, 16));
