# idrive155-apps

BMW iDrive 7 / iDrive 8 (MGU) apps for the [MGU Store](https://github.com/robertnisipeanu/mgu-store).

Multi-app source: every folder under [`apps/`](apps/) with an `app.json` is published when you add this repository as a Store source.

## Install on the car

1. Root + [MGU Store](https://github.com/robertnisipeanu/mgu-store) on the head unit  
2. Store → **Settings → Add source** → **`idrive155/apps`** → **Releases**  
3. Install the apps you want

## Apps

| Id | Title | Folder |
|---|---|---|
| `idrive155_arrive` | **Arrive** — welcome / unlock lamp sequence | [`apps/idrive155_arrive`](apps/idrive155_arrive) |
| `idrive155_lights` | Lights — parked exterior lamp controls | [`apps/idrive155_lights`](apps/idrive155_lights) |
| `idrive155_gate` | **Gate** — Shelly Cloud gate opener (optional LAN) | [`apps/idrive155_gate`](apps/idrive155_gate) |
| `idrive155_tiktok` | TikTok feed (experimental) | [`apps/idrive155_tiktok`](apps/idrive155_tiktok) |

## Design · Liquid Glass

Shared UI language in [`design/`](design/): glass panels, buttons, badges, accent colours, circular transparent icons with **iDrive155** branding.

## ID7 Emulator

Develop and try apps with rotary + touch + dummy car data (and an exterior lamp preview):

```sh
npm run emu
```

See [`emulator/`](emulator/).

## Develop / publish

```sh
npm run build            # pack apps/ → dist/ + catalog.json
npm run emu              # ID7 emulator
```

Bump `version` in `apps/<id>/app.json`, push a `v*` tag (or run **Publish MGU Store catalog**).
