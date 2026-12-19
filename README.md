# Fleet Lens

Hands-free diagnostic co-pilot for commercial technicians. Fleet Lens keeps the job, fault, and next measurement in view so a tech can stay on the vehicle instead of paging through a phone.

The current app is an Expo prototype: local diagnostic jobs, a three-line AR HUD preview, and a Supabase schema that is ready to wire up.

## Tech stack

- **Expo SDK 58** (`expo` `~58.1.4`) with **Expo Router** and **TypeScript**
- **AsyncStorage** offline-first job log and HUD settings (`src/services/localJobs.ts`)
- **Supabase** client plus starter schema (jobs, user-scoped manual chunks, diagnostic logs). The phone UI still reads and writes the local job store.
- Target glasses: **Rokid RV101** monochrome green HUD. Bluetooth pairing in settings is a mock until a native development build lands.

## Local development

Package manager is **npm** (`package-lock.json`).

```bash
npm install
npx expo start
```

Optional environment (needed only when you point the client at a real Supabase project):

Copy `.env.example` to `.env`.

Fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Expo inlines `EXPO_PUBLIC_` variables into the client bundle. Do not put secret keys in `.env`.

Checks:

```bash
npx expo lint
npx tsc --noEmit
```

Expo Go is enough for the current phone UI and HUD preview. Native Bluetooth to the RV101 will need an `eas build` development build. See [docs/ROKID_HUD_SPEC.md](docs/ROKID_HUD_SPEC.md).

## Repo layout

```
src/app/                 Expo Router screens (`index.tsx` diagnostic jobs / triage)
src/components/          HudPreviewCard, HudSettingsModal, shared UI
src/services/            localJobs.ts (AsyncStorage), supabase.ts (client)
src/hooks/, src/constants/
docs/                    Architecture and HUD constraints
supabase/migrations/     20261219_init_fleet_lens.sql
supabase/functions/      ask-copilot starter Edge Function
.env.example             Supabase public URL and anon key placeholders
```

Home (`src/app/index.tsx`) is the diagnostic flow: lock chassis / ESN / fault codes, then live triage with the HUD card (`STEP` / `SPEC` / `NEXT`). Explore is still the Expo starter tab.

## Docs

- [BYOL architecture](docs/BYOL_ARCHITECTURE.md) — OEM licenses, on-device vault, and what never goes to shared cloud storage
- [Rokid HUD spec](docs/ROKID_HUD_SPEC.md) — three-line cards, character limits, shop-floor safety, Expo Go vs development build
