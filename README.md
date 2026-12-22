# BANANA OPS

Playable browser game prototype for PC and WebXR: a tactical minion arena with Gorilla Tag-inspired arm locomotion, weapons, vehicles, bots, progression and multiplayer rooms.

## Run

```powershell
npm install
npm start
```

Open **http://localhost:3000**. Use `npm test` for the deterministic gameplay/server suite and `npm run test:browser` for the Playwright smoke test.

## Controls (PC)

- **WASD / mouse** — movement and look; **Space** — jump
- **Q / C** or **F + mouse buttons** — palm strokes / Gorilla Tag locomotion
- **LMB** — fire; **R** — reload; **1–9 / mouse wheel** — weapon select
- **E** — pick up weapons, health/ammo, enter/exit vehicles; **V** — third person
- **Tab** — scoreboard; **Esc** — pause

## Included gameplay

- Procedural 3D minion soldiers with team colours, helmets, armour and animated limbs.
- Climbable/swept palm physics, collision, jump and parkour surfaces.
- Nine weapons (pistol, SMG, carbine, shotgun, sniper, LMG, RPG, plasma and rail gun) with recoil, spread, ammo, reload timing, pickups, hit effects and audio synthesis.
- Bots with combat AI, damage, respawns, kill feed and match scoring.
- Vehicles: jeep, tank, APC, truck, helicopter, plane and turret; enter, drive/fly, fire and exit.
- Open procedural arena containing base, forest, city blocks, airfield/runway, desert, cliffs, tunnels, hangars and training structures.
- TDM, FFA, CTF, King of the Hill, Sandbox, Infection and Military Battle rules.
- XP, levels, coins, unlockable weapons/skins, persistent profile and leaderboards.
- WebXR immersive VR with tracked head/hands, palm locomotion, haptics, physical weapon handling, two-hand aiming, manual magazine reload and a wrist menu. Requires HTTPS or localhost and a WebXR-capable browser/runtime.
- WebSocket rooms for LAN Team Deathmatch with server-authoritative movement, teams, hand poses, shots and damage.

The project is intentionally asset-free: models, effects, sounds and map pieces are generated procedurally at runtime, so it runs immediately after `npm install` without downloads or external services.
