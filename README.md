# Spacebox GameSets & Resources Mirror (`spacebox-gamesets`)

Versioned mirror of official **Spacebox** `Mods/` (including `GameSets/Default`, `GameSets/Empty`, `ExampleExtension`, `ExamplePack`) and `Resources/` folders, kept **strictly detached** from [Modding Toolkit for Spacebox](https://github.com/olekkut/spacebox-modding-toolkit) for multi-version modding, schema diffing (`0.1.5.1`, `0.1.6`, ...), automated testing, and browser-side loading.

## Ownership & License Notice

- **Not Open Source (All Rights Reserved):** All Spacebox game data, textures, 3D models, audio, shaders, and configuration files in `versions/` and `packs/` belong exclusively to **PasterLak** (creator of Spacebox).
- **Explicit Permission:** Mirrored with explicit permission from PasterLak for community modding, version diffing, and tooling.
- **Not AGPL:** Unlike `spacebox-modding-toolkit` (`AGPL-3.0-only`), this repository intentionally carries **no open-source license**. Third-party font licenses shipped with Spacebox remain intact inside `versions/<ver>/Resources/Fonts/`.
- **Immediate Removal:** If PasterLak ever requests removal or modification of any files or this entire repository, it will be taken down immediately. See [NOTICE.md](./NOTICE.md).

## Repository Layout

```text
manifest.json                 # Machine-readable index (versions, pack paths, SHA-256, sizes)
versions/
  0.1.5.1/
    Mods/                     # Official shipped GameSets, ExampleExtension, ExamplePack
    Resources/                # Official shipped Models, Textures, Editor metadata, Audio, etc.
  0.1.6/
    Mods/
    Resources/
packs/
  default-0.1.5.1.zip         # Fast browser pack: Default GameSet + Mob Models/Textures + Editor help
  full-0.1.5.1.zip            # Full snapshot: complete Mods/ + Resources/
  default-0.1.6.zip
  full-0.1.6.zip
scripts/
  pack-version.mjs            # Zero-dependency Node script to import a new version & rebuild packs
```

## Browser / Tooling Usage (GitHub Pages)

When GitHub Pages is enabled on this repository, `manifest.json` and `packs/*.zip` are served over HTTPS with CORS (`Access-Control-Allow-Origin: *`), allowing browser tools to fetch a versioned GameSet in **one HTTP request** without hitting GitHub API rate limits:

1. Fetch `manifest.json` to discover available Spacebox versions, pack URLs, and SHA-256 checksums.
2. Fetch `packs/default-<version>.zip` (fast browser bundle) or `packs/full-<version>.zip` (complete assets) and unpack client-side (e.g. via `fflate`).

## Adding a New Spacebox Version (Maintainer)

```bash
node scripts/pack-version.mjs 0.1.6 "C:\path\to\Spacebox_v0.1.6_windows"
```

This copies `Mods/` and `Resources/` into `versions/<ver>/`, builds deterministic `packs/default-<ver>.zip` and `packs/full-<ver>.zip`, and updates `manifest.json`.
