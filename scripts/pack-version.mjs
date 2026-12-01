#!/usr/bin/env node
// Zero-dependency version importer & deterministic ZIP pack builder for spacebox-gamesets.
// Usage: node scripts/pack-version.mjs <version> <spacebox-install-dir>
// Example: node scripts/pack-version.mjs 0.1.5.1 "C:\path\to\Spacebox_v0.1.5.1_windows"

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

// ---- Deterministic minimal ZIP writer (standard Deflate / Store, CRC32, fixed timestamp) ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildDeterministicZip(entries) {
  // Sort lexicographically for 100% reproducible archives & SHA-256 hashes
  const sorted = [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  // Fixed DOS date/time: 2026-01-01 00:00:00
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;

  for (const { name, data } of sorted) {
    const nameBuf = Buffer.from(name.replace(/\\/g, '/'), 'utf8');
    const crc = crc32(data);
    const deflated = zlib.deflateRawSync(data, { level: 6 });
    const useDeflate = deflated.length < data.length;
    const payload = useDeflate ? deflated : data;
    const method = useDeflate ? 8 : 0;

    // Local file header (30 bytes + name)
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lh.writeUInt16LE(method, 8);
    lh.writeUInt16LE(dosTime, 10);
    lh.writeUInt16LE(dosDate, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(payload.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    localParts.push(lh, nameBuf, payload);

    // Central directory header (46 bytes + name)
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt16LE(dosTime, 12);
    ch.writeUInt16LE(dosDate, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(payload.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    centralParts.push(ch, nameBuf);

    offset += lh.length + nameBuf.length + payload.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(sorted.length, 8);
  eocd.writeUInt16LE(sorted.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function walkFiles(dir, prefix = '') {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === '.DS_Store' || ent.name === 'Thumbs.db' || ent.name === 'desktop.ini' || ent.name === '.spacebox-install') continue;
    const full = path.join(dir, ent.name);
    const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
    if (ent.isDirectory()) {
      out.push(...walkFiles(full, rel));
    } else if (ent.isFile()) {
      out.push({ rel, full });
    }
  }
  return out;
}

function copyTreeClean(srcDir, dstDir) {
  fs.rmSync(dstDir, { recursive: true, force: true });
  fs.mkdirSync(dstDir, { recursive: true });
  const files = walkFiles(srcDir);
  for (const { rel, full } of files) {
    const outPath = path.join(dstDir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.copyFileSync(full, outPath);
  }
  return files.length;
}

function isBrowserDefaultPackFile(rel) {
  const lower = rel.toLowerCase();
  return (
    lower.startsWith('mods/gamesets/default/') ||
    lower.startsWith('resources/models/mobs/') ||
    lower.startsWith('resources/textures/mobs/') ||
    lower.startsWith('resources/editor/')
  );
}

function compareSemverLike(a, b) {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return a.localeCompare(b);
}

function rebuildPacksAndManifest() {
  const versionsDir = path.join(REPO_ROOT, 'versions');
  const packsDir = path.join(REPO_ROOT, 'packs');
  fs.mkdirSync(packsDir, { recursive: true });

  const versionNames = fs
    .readdirSync(versionsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort(compareSemverLike);

  const manifestVersions = [];

  for (const ver of versionNames) {
    const verRoot = path.join(versionsDir, ver);
    const allFiles = walkFiles(verRoot);
    const fullEntries = allFiles.map(({ rel, full }) => ({
      name: rel,
      data: fs.readFileSync(full),
    }));
    const defaultEntries = fullEntries.filter((e) => isBrowserDefaultPackFile(e.name));

    const defaultZip = buildDeterministicZip(defaultEntries);
    const fullZip = buildDeterministicZip(fullEntries);

    const defaultRel = `packs/default-${ver}.zip`;
    const fullRel = `packs/full-${ver}.zip`;
    fs.writeFileSync(path.join(REPO_ROOT, defaultRel), defaultZip);
    fs.writeFileSync(path.join(REPO_ROOT, fullRel), fullZip);

    manifestVersions.push({
      version: ver,
      defaultPack: {
        path: defaultRel,
        sha256: sha256Hex(defaultZip),
        bytes: defaultZip.length,
        files: defaultEntries.length,
      },
      fullPack: {
        path: fullRel,
        sha256: sha256Hex(fullZip),
        bytes: fullZip.length,
        files: fullEntries.length,
      },
    });
    console.log(
      `[pack] ${ver}: default=${defaultEntries.length} files (${(defaultZip.length / 1024).toFixed(1)} KB), full=${fullEntries.length} files (${(fullZip.length / 1024 / 1024).toFixed(2)} MB)`,
    );
  }

  const manifest = {
    schemaVersion: 1,
    attribution: 'Spacebox GameSets & Resources (c) PasterLak. All Rights Reserved. Mirrored with explicit permission.',
    latest: versionNames[versionNames.length - 1] ?? null,
    versions: manifestVersions,
  };
  fs.writeFileSync(path.join(REPO_ROOT, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`[pack] Updated manifest.json (${manifestVersions.length} version(s), latest=${manifest.latest})`);
}

const [, , versionArg, sourceDirArg] = process.argv;
if (versionArg && sourceDirArg) {
  const srcMods = path.join(sourceDirArg, 'Mods');
  const srcResources = path.join(sourceDirArg, 'Resources');
  if (!fs.existsSync(srcMods) || !fs.existsSync(srcResources)) {
    console.error(`Error: Expected both "Mods" and "Resources" inside "${sourceDirArg}"`);
    process.exit(1);
  }
  const verRoot = path.join(REPO_ROOT, 'versions', versionArg);
  const modsCount = copyTreeClean(srcMods, path.join(verRoot, 'Mods'));
  const resCount = copyTreeClean(srcResources, path.join(verRoot, 'Resources'));
  console.log(`[import] Copied ${versionArg}: Mods=${modsCount} files, Resources=${resCount} files`);
  rebuildPacksAndManifest();
} else if (!versionArg) {
  rebuildPacksAndManifest();
} else {
  console.error('Usage: node scripts/pack-version.mjs <version> <spacebox-install-dir>');
  process.exit(1);
}
