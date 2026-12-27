# Apex Vortex — 3D Racing & Car Battle

> **Developed by DK Enterprisess · Coder DK**

A fast, cinematic 3D car racing and vehicular combat game built with **Three.js**, **React**, **TypeScript**, **Tailwind CSS**, **Web Audio API**, and **Express + WebSocket**. Auto-fits seamlessly on every screen — **Android phones (portrait & landscape)**, tablets, and desktop PCs.

---

## Download Android APK

Every push to `main` / `master` automatically builds a standalone installable Android APK using **Capacitor 7** and **GitHub Actions**:

1. Open the **Releases** section on the right side of this GitHub repository.
2. Download **`ApexVortex-DK-Enterprisess.apk`** directly (no ZIP extraction required).
3. Tap the downloaded APK on your Android phone to install (allow **Install unknown apps** if prompted).

You can also inspect build logs or grab the artifact from the **Actions** tab (**Build Android APK (Apex Vortex)**).

---

## Key Features

- **3D Racing & Dynamic Weather Physics** — Three tracks (*Solaris Coast*, *Shinjuku Apex*, *Nordic Pass*) with four weather modes (*Clear*, *Golden Dusk*, *Storm Rain*, *Snowstorm*) that dynamically change road grip, braking, lighting, and particle effects.
- **GTA-Style Car Combat (Offline & Online)** — Fight AI squads offline anytime with zero internet, or invite friends online using **Team Codes** (`DKXXXX`) or shareable `?room=CODE` invite links.
  - Red vs Blue **Team Battle** & Free-For-All **Battle FFA**
  - Weapons: Auto-Gun (`F`), Rockets (`Q`), Ram Takedown (`E`), plus track Repair & Ammo pickups
  - Overhead HP/team bars, explosions, kill feed, and quick respawns
- **Full Car Customization & Upgrades** — Show off your own custom name live on the **3D front & rear number plates**, pick paint/finish/livery/underglow neon/spoilers/rims/ride height/tint/calipers, and upgrade **Engine**, **Twin Turbo**, **Compound Tires**, and **Carbon Brakes** up to Level 3.
- **4 Supercars** — *Valkyrie GT-R*, *Monza RS-9*, *Kuroha S1*, and *Apex-X Proto*.
- **Dynamic Audio & Racing Music** — Procedural Web Audio engine roar, turbo spool, tire screech, rain bed, combat SFX, and looping synthwave racing/battle background music tuned for Android phone speakers.
- **All-Phone Auto-Fit Display** — Fullscreen sticky immersive Android mode, notch/punch-hole/gesture-bar safe-area insets, dynamic portrait FOV scaling, and compact HUD layouts for both narrow portrait (`360px`) and short landscape (`844×390`) phones.
- **Career, Leaderboards, Tournaments & Cloud Saves** — Progress across devices with `APX-XXXX-XXXX` cloud save codes plus local offline storage.
- **Cross-Play PWA** — Also installable directly from Chrome on Android as a full-screen offline-capable Progressive Web App.

---

## Controls

| Action | PC Keyboard | Mobile Touch |
| --- | --- | --- |
| Drive / Steer | `WASD` or `Arrow Keys` | `‹` / `›` + `GAS` / `BRK` |
| Nitro Boost | `Shift` | `⚡` (Nitro button) |
| Drift / Handbrake | `Space` | `DRIFT` button |
| Fire Gun (Battle) | `F` | `FIRE` button |
| Launch Rocket (Battle) | `Q` | `RKT` button |
| Ram Takedown (Battle) | `E` | `RAM` button |
| Switch Camera | `C` | Camera icon |
| Mute / Unmute Audio | `M` | Speaker icon |
| Pause / Resume | `Esc` or `P` | Pause icon |

---

## Local Development

```bash
# 1. Install dependencies
npm install --legacy-peer-deps

# 2. Run dev server (Express + WebSocket + Vite)
npm run dev

# 3. Build production frontend
npm run build

# 4. Run TypeScript check
npm run lint

# 5. Run unit tests (physics & combat logic)
npx --yes tsx --test src/game/physics.test.ts src/game/combat.test.ts
```

The server runs on **http://localhost:3000** by default.

---

## Tech Stack

- **Frontend:** React 19, Vite 8, TypeScript, Tailwind CSS v4, Lucide Icons
- **3D Engine:** Three.js (custom track spline builder, PBR car rigs, weather particles)
- **Audio:** Procedural Web Audio API (engine synthesis, SFX, dynamics compressor, background music)
- **Backend:** Express + `ws` WebSocket server (`server.ts`) for live multiplayer rooms, team battles, leaderboards, and cloud saves
- **Android / Mobile:** Capacitor 7, `vite-plugin-pwa`, GitHub Actions CI/CD APK release pipeline

---

## Credits

**DK Enterprisess · Coder DK**
