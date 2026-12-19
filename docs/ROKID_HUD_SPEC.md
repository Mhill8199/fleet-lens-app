# Rokid RV101 HUD Spec

Fleet Lens is a hands-free diagnostic co-pilot for commercial technicians. The Rokid RV101 is the in-bay display: a monochrome green Micro-LED waveguide HUD the technician glances at while both hands stay on the vehicle. This document is the implementation contract for HUD cards (`step` / `spec` / `next`). It is a product and UX constraint set, not a claim that the current Expo prototype already drives real glasses.

Phone preview lives in `HudPreviewCard`. Canonical demo copy lives in `DEFAULT_HUD_CARD` in `src/services/localJobs.ts`. Match that voice.

## 1. Hardware the copy must survive

Published Rokid Glasses (RV101) figures used for layout:

| Constraint | Value | Why it matters |
| --- | --- | --- |
| Display | Binocular Micro-LED waveguide, single green | No color coding. Meaning comes from words, order, and contrast. |
| Resolution | 480 × 640 (Rokid published) | Enough for a few short lines. Not enough for a procedure page. |
| Field of view | 30° | Text sits in a small overlay. Long lines wrap, clip, or force a head turn. |
| Brightness | Up to 1,500 nits, dimmable | Daylight bays need bright glyphs. Idle HUD must not wash out the work. |
| Radios | Bluetooth 5.3, Wi-Fi 6 | Phone-to-glasses pairing is a native Bluetooth job. |
| Ingress | IPX4 | Splash resistant. Treat the glasses as shop PPE, not a tablet. |

Independent listings sometimes quote a smaller *visible* window than the published 480 × 640 figure. Design for the tighter case: short lines, large glyphs, three rows. Do not fill the pixel budget.

The phone HUD preview (`AR HUD PREVIEW • MONO GREEN`) is a layout mock. It is not a substitute for reading the same card on the glasses.

## 2. Card shape: three lines, always

Every live HUD card is exactly three lines, in this order:

```
STEP: <what to do now>
SPEC: <the number, range, or pass/fail rule>
NEXT: <the spoken or tapped reply that advances the job>
```

Rules:

1. **Three lines max.** No title bar, no fourth hint, no scrolling body, no wrapped paragraph.
2. **Fixed labels.** Always `STEP:`, `SPEC:`, and `NEXT:` in that order. The technician learns the scan path: action, limit, reply.
3. **One idea per line.** If a step needs two actions, it is two cards, not one crowded card.
4. **No empty labels.** If a field is unknown, write a short hold state (`SPEC: Await reading`) rather than a blank row.
5. **Phone log can be long. HUD cannot.** The co-pilot transcript on the phone may explain context. The glasses show only the current card.

Canonical demo card (fits the glasses and the phone preview):

```
STEP: Check DPF diff. sensor tubes
SPEC: 4.75-5.25V ref | 0.5-4.5V sig
NEXT: Say "Clear" or "Blocked"
```

Other in-app cards that already follow the same pattern:

```
STEP: Test Pin 1-3 voltage (KOEO)
SPEC: Target: 4.75V - 5.25V DC
NEXT: Report voltage reading
```

```
STEP: Confirm vehicle lock
SPEC: Year / make / model + ESN
NEXT: Start live triage
```

## 3. Character-length target per line

Count the **full rendered line**, including the label and the space after the colon.

| Mode | Target | Hard cap | Notes |
| --- | --- | --- | --- |
| Standard text | ≤ 36 characters | 40 characters | Default for `mono-green` and `high-contrast-white`. |
| Large text | ≤ 28 characters | 32 characters | Use when `textSize` is `large`. Rewrite; do not shrink the type. |

Body-only targets (text after `STEP: ` / `SPEC: ` / `NEXT: `):

- Standard: about 24–30 characters.
- Large: about 18–24 characters.

The canonical demo lines are 34 / 36 / 30 characters. Stay in that band.

If a line would exceed the cap:

1. Abbreviate shop-standard terms the technician already uses (`DPF`, `KOEO`, `diff.`, `ref`, `sig`, `ESN`).
2. Drop filler (`Please`, `Now`, `the technician should`).
3. Split into the next card.
4. Truncate only as a last resort, and never truncate a voltage, pin, or fault code.

Do not wrap. A wrapped `STEP` line becomes a fourth visual row and breaks the three-line scan.

## 4. High-contrast wording

The RV101 paints one green. Color cannot carry status. Write so the line still works in glare, rain, night lighting, and a dirty lens.

**Do**

- Lead with a verb on `STEP`: `Check`, `Test`, `Measure`, `Inspect`, `Confirm`.
- Put the measurable rule on `SPEC`: ranges, units, pin pairs, KOEO / KOER.
- Put the expected reply on `NEXT`: `Say "Clear" or "Blocked"`, `Report voltage reading`.
- Keep units tight to the number: `4.75-5.25V`, `0.5-4.5V`.
- Use ASCII the glasses and a shop font can draw: letters, digits, `.`, `-`, `|`, `"`.
- Prefer the two display modes already in HUD settings: **Mono Green** (default, daylight bays) and **High-Contrast White** (glare, rain, night).

**Do not**

- Rely on red/amber/green, icons, emoji, or thin punctuation to mean pass/fail.
- Use low-contrast hedging: `maybe`, `it seems`, `consider possibly`.
- Dump a sentence from the phone log onto the glasses.
- Show OEM passwords, session cookies, full VINs as decoration, or a paragraph of manual text. BYOL allows a short excerpt or citation cue, not a manual page. See `docs/BYOL_ARCHITECTURE.md`.

Good / bad pairs:

| Prefer | Avoid |
| --- | --- |
| `STEP: Check DPF diff. sensor tubes` | `STEP: The next thing we should probably look at is whether the tubes might be restricted` |
| `SPEC: 4.75-5.25V ref \| 0.5-4.5V sig` | `SPEC: Voltage should be around five volts give or take` |
| `NEXT: Say "Clear" or "Blocked"` | `NEXT: Let me know what you find when you have a chance` |

## 5. Shop-floor safety

The HUD is a glance aid. The technician’s eyes stay on the vehicle, the lift, and the people around them.

1. **Hands stay free.** Pairing, job lock, and settings happen on the phone before live triage. During triage, advance with voice or a short spoken reading. Do not require the technician to tap the phone while under a chassis.
2. **Glance, then look back.** Cards must be readable in one look. If a line needs a second read, it is too long.
3. **Never cover the work.** Keep the three lines compact. Honor auto-dim (`15s` / `30s` / `60s` / `2m`) so idle glasses do not wash out bay lighting. Default auto-dim is 30s.
4. **No motion, no animation, no flashing.** A pulsing HUD is a distraction next to rotating equipment.
5. **State the machine condition when it matters.** Use `KOEO` / `KOER` on the card when the test depends on key or engine state. Do not hide a live-engine warning in the phone log only.
6. **One vehicle, one job.** Confirm year/make/model, engine, ESN/VIN, and fault codes on the phone before `Start Live Triage`. The HUD may show a short lock cue (`STEP: Confirm vehicle lock`); it is not the place to edit identity.
7. **Fail closed on disconnect.** If the glasses drop, keep the card on the phone preview and say so in the log. Do not invent a “still connected” state.
8. **Demo content stays labeled.** The phone preview source `QuickServe Online (Demo)` is synthetic. Do not present demo strings as a live OEM manual.
9. **PPE and site rules win.** If the bay requires the glasses off (welding, some wash bays, customer ride-along), the phone remains the fallback display.
10. **The co-pilot does not replace the OEM procedure or shop safety rules.** HUD copy cites the current step. It does not authorize a shortcut around lockout, high voltage, or hot exhaust.

## 6. Implementing a card

Map every producer (phone triage, later `ask-copilot`, later voice) onto the same three fields:

```ts
type HudCardState = {
  step: string;
  spec: string;
  next: string;
};
```

Checklist before a card ships to the glasses or the preview:

- [ ] Exactly three lines after labels are applied.
- [ ] Each full line is within the character target for the active text size.
- [ ] `STEP` is an imperative the technician can do now.
- [ ] `SPEC` has the number, range, pin, or pass/fail rule, with units.
- [ ] `NEXT` names the reply that advances the job.
- [ ] No color-only meaning, no wrap, no fourth line.
- [ ] OEM secrets and full manual pages are absent.

`HudPreviewCard` already renders `STEP` / `SPEC` / `NEXT`. New copy should look correct there **and** still fit the RV101 limits above.

## 7. Expo Go now, development build when Bluetooth is real

Current prototype facts:

- The app runs with Expo SDK 58 (`expo` `~58.1.4`) and can be previewed in Expo Go.
- HUD settings include a **mock** Rokid RV101 Bluetooth switch. It does not scan or connect to hardware.
- Expo Go is a prebuilt sandbox. It only includes the native modules bundled into that app. JavaScript cannot add a missing native Bluetooth stack to Expo Go.

Stay on Expo Go while work is limited to phone UI, local jobs, HUD preview, and the mock connection toggle.

**Transition when Fleet Lens must talk to real RV101 hardware over native Bluetooth** (scan, pair, connect, send the three-line card, recover from disconnect). That work needs a library with native code that Expo Go does not contain. At that point:

1. Install the SDK-compatible dev client: `npx expo install expo-dev-client`.
2. Produce a development build. This repo uses npm, so run EAS CLI as `npx eas-cli@latest`. Cloud development build (no local Xcode / Android Studio required):

   ```bash
   npx eas-cli@latest build --platform android --profile development
   ```

   iOS device builds also need Apple signing. Local compile is `npx expo run:android` / `npx expo run:ios` when the native toolchain is installed.
3. Install that build on the phone, then start Metro with `npx expo start`. After `expo-dev-client` is installed, that command targets the development build rather than Expo Go.
4. Rebuild the native app after adding or updating a native Bluetooth library, changing `app.json` native config, or upgrading the Expo SDK. JS-only HUD copy changes do not need a new native build.

A development build is the project’s own app plus Expo’s developer tools. It is the supported path for native Bluetooth. Expo Go remains useful for earlier UI work; it cannot load the native glasses link.

Docs: [development builds](https://docs.expo.dev/develop/development-builds/introduction/), [Expo services / EAS](https://docs.expo.dev/eas/), [SDK 58](https://docs.expo.dev/versions/v58.0.0/).

## 8. Summary

Three lines. Short high-contrast words. Glance, then eyes back on the vehicle. Keep Expo Go until native Bluetooth to the RV101 is real; then ship an `eas build` development build and keep the same `STEP` / `SPEC` / `NEXT` contract.
