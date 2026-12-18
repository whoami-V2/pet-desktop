#!/usr/bin/env node
// Membuat installer Windows: dist/Kucing-Desktop-Setup-<versi>.exe + dist/latest.yml (untuk pembaruan otomatis).
// 1) electron-builder --win dir   → dist/win-unpacked (aplikasi siap jalan)
// 2) makensis build/kucing-installer.nsi → installer
// 3) latest.yml berisi versi, ukuran, dan sha512 installer
// Di Windows bisa juga langsung: npm run dist (installer bawaan electron-builder).
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const pkg = require(path.join(ROOT, 'package.json'));
const OUT = path.join(ROOT, 'dist');
const unpacked = path.join(OUT, 'win-unpacked');
const setupName = `Kucing-Desktop-Setup-${pkg.version}.exe`;
const setup = path.join(OUT, setupName);

function findMakensis() {
  const cands = ['makensis', 'makensis.exe', 'C:\\Program Files (x86)\\NSIS\\makensis.exe', 'C:\\Program Files\\NSIS\\makensis.exe'];
  for (const c of cands) {
    try { execFileSync(c, ['-VERSION'], { stdio: 'ignore' }); return c; } catch (_) { /* coba berikutnya */ }
  }
  throw new Error('makensis tidak ditemukan. Pasang NSIS (https://nsis.sourceforge.io) atau pakai "npm run dist" di Windows.');
}

console.log('1/3 Menyiapkan aplikasi (electron-builder --win dir)...');
execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['electron-builder', '--win', 'dir', '--x64'], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });

console.log('2/3 Membuat installer (NSIS)...');
execFileSync(findMakensis(), [`-DVERSION=${pkg.version}`, `-DSRC=${unpacked}`, `-DOUT=${setup}`, path.join(ROOT, 'build', 'kucing-installer.nsi')], { stdio: 'inherit' });

console.log('3/3 Menulis latest.yml...');
const buf = fs.readFileSync(setup);
const sha512 = crypto.createHash('sha512').update(buf).digest('base64');
const yml = [
  `version: ${pkg.version}`,
  'files:',
  `  - url: ${setupName}`,
  `    sha512: ${sha512}`,
  `    size: ${buf.length}`,
  `path: ${setupName}`,
  `sha512: ${sha512}`,
  `releaseDate: '${new Date().toISOString()}'`,
  '',
].join('\n');
fs.writeFileSync(path.join(OUT, 'latest.yml'), yml);
console.log(`Selesai: ${path.relative(ROOT, setup)} (${(buf.length / 1048576).toFixed(1)} MB) + dist/latest.yml`);
