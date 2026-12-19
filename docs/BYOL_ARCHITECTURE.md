# Bring Your Own License (BYOL) Architecture

Fleet Lens is a hands-free diagnostic co-pilot for commercial technicians. OEM service portals such as Cummins QuickServe Online, and the manuals those portals serve, are licensed to a named shop, fleet, or technician. Fleet Lens does not resell, scrape, or warehouse those materials. BYOL keeps each user's OEM credentials and copyrighted documents isolated on that user's device, then later in that user's own cloud partition if they opt in.

This document describes the intended architecture. It is a design contract for later implementation, not a claim that the current Expo prototype already implements these controls.

## 1. Goals

1. **License fidelity.** A technician may view OEM content only through a session they personally authenticated, or from a PDF they personally obtained under their own license.
2. **Credential isolation.** OEM usernames, passwords, MFA secrets, cookies, and refresh tokens never enter shared Fleet Lens storage, analytics, model prompts, or another user's device.
3. **Copyright isolation.** Manual PDFs, portal HTML, wiring diagrams, and extracted procedure text stay bound to the licensed user who ingested them.
4. **On-device first.** The phone (or tablet) that the technician already uses in the bay is the system of record for OEM sessions and manuals.
5. **Cloud is optional and user-scoped.** Later Supabase integration may sync non-secret job metadata and, if the user opts in, encrypted document blobs that only that user can decrypt. Shared buckets and service-role reads of OEM secrets are out of scope.
6. **Useful co-pilot without becoming a pirate library.** Fleet Lens may cite a step the technician is looking at, keep a local job log, and render HUD cues. It must not become a multi-tenant cache of OEM manuals.

## 2. Scope and non-goals

**In scope**

- Encrypted on-device WebView sessions for OEM portals.
- Manual PDF ingestion from files the user already possesses.
- Per-user encryption keys, local indexes, and wipe/logout flows.
- Mapping those local artifacts onto later user-scoped Supabase storage without uploading OEM credentials.

**Out of scope**

- Reverse-engineering OEM portals, bypassing login, CAPTCHA, MFA, or license checks.
- Shared "Fleet Lens library" of QuickServe manuals.
- Server-side scraping of OEM sites with stored shop credentials.
- Redistributing PDFs, screenshots, or extracted procedures to other Fleet Lens users.

## 3. Threat model

### 3.1 Assets

| Asset | Sensitivity | Why it matters |
| --- | --- | --- |
| OEM username / password / MFA | Critical | Grants access to licensed manuals and vehicle data |
| WebView cookies, localStorage, session tokens | Critical | Equivalent to a live portal login |
| Manual PDFs and extracted text | High | Copyrighted; often contractually restricted |
| Job notes that quote OEM steps | High | Derivative of licensed content |
| Vehicle identifiers (VIN, ESN) | Medium | Customer / fleet confidential |
| HUD preferences, UI state | Low | Not OEM-licensed, still user-private |

### 3.2 Adversaries and failure modes

- **Another Fleet Lens user** attempting to read a colleague's manuals or reuse a shop login.
- **A compromised Fleet Lens backend or shared bucket** that would otherwise become a honeypot of OEM credentials.
- **A lost or stolen phone** with an unlocked or weakly protected local store.
- **Malware or a malicious WebView navigation** that tries to exfiltrate cookies to a non-OEM origin.
- **Accidental upload** through crash reports, analytics, AI prompt logs, or support screenshots.
- **Insider or support access** that can query production databases.

### 3.3 Trust boundaries

```
[ Technician ] --owns license--> [ OEM portal / PDF ]
        |                                |
        | authenticates locally          | content stays licensed to user
        v                                v
[ Fleet Lens app on device ]
   - WebView cookie jar (per user, encrypted)
   - PDF vault (per user, encrypted)
   - Job log (local; optional user-scoped sync)
        |
        | optional, user-authenticated, never OEM secrets
        v
[ Supabase project ]
   - auth.uid() scoped rows
   - private storage prefix per user
   - no OEM password columns
```

Fleet Lens servers, if introduced, are **not** trusted with OEM credentials. The OEM portal remains the authority for live access. The user's device is the authority for cached manuals.

### 3.4 Assumptions

- The technician's OEM license permits them to view the content on their own device.
- The OS keystore (Android Keystore / iOS Keychain, with biometric or device-passcode wrapping) is available on production builds.
- WebView traffic to the OEM origin uses TLS. Fleet Lens does not terminate or rewrite OEM TLS.
- Model inference, if used, receives the minimum excerpt the technician is currently viewing, not the full vault.

## 4. High-level design

BYOL has two ingestion paths that converge on the same local, encrypted, per-user vault:

1. **Live portal path.** The technician signs into QuickServe Online (or another OEM portal) inside an isolated WebView. Session material stays in that WebView's partitioned store.
2. **Manual PDF path.** The technician imports a PDF they already downloaded under their license. The file is copied into the vault, hashed, and indexed locally.

The diagnostic UI and AR HUD consume **references** (document id, page, section, short excerpt) rather than uploading the source document.

```
OEM login (user types credentials in WebView)
        |
        v
Isolated WebView session  ---- encrypt at rest ----> Device vault
        |                                              ^
        | user saves page / downloads PDF              |
        v                                              |
PDF ingest (file picker)  ---- encrypt at rest --------+
        |
        v
Local index (title, OEM, ESN/VIN tags, page map)
        |
        v
Triage / HUD  (excerpt only, never the credential)
```

## 5. Session isolation

### 5.1 One vault per Fleet Lens user on the device

Each signed-in Fleet Lens identity gets a distinct vault directory and a distinct WebView data store. Switching users, or signing out, must:

- Close OEM WebViews.
- Drop in-memory cookies and decrypted keys.
- Leave the previous user's ciphertext on disk only if that user remains enrolled on the device; otherwise wipe it.

A shop tablet shared by two technicians is treated as two vaults, not one shared QuickServe login.

### 5.2 WebView partitioning

OEM portals open in a dedicated WebView profile, separate from any general in-app browser:

- **Origin allowlist.** Navigation is limited to the OEM's documented hosts (for example QuickServe Online and its identity provider). Off-allowlist redirects fail closed.
- **No shared cookie jar** with the rest of the app, Expo web, or other OEM portals.
- **No JavaScript bridge** that can read `document.cookie`, form fields, or `localStorage` from the OEM page. The bridge may receive only coarse events the product needs later (page title, "user requested save"), never credentials.
- **No credential autofill from Fleet Lens cloud.** The user types OEM credentials into the OEM page. Fleet Lens does not store the password after submit.
- **Incognito-equivalent teardown option.** "Forget OEM session" clears that portal's cookies, cache, and DOM storage for the current user.

### 5.3 What the co-pilot may observe

The co-pilot may use:

- The fault code, ESN/VIN, and notes the technician typed into Fleet Lens.
- A short excerpt the technician explicitly pinned from the current page or PDF.
- Local job history for that user.

The co-pilot may not use:

- The OEM password or session cookie.
- A background crawl of the portal.
- Another user's vault.

## 6. Encryption at rest

### 6.1 Key hierarchy

```
OS unlock (passcode / biometric)
        |
        v
Device wrapping key  (Keystore / Keychain, non-exportable)
        |
        v
Per-user data key  (random 256-bit, wrapped by device key)
        |
        +--> WebView session blob
        +--> PDF ciphertext files
        +--> local index database
```

- Data keys are generated on device. They are not derived from the OEM password.
- Ciphertext uses an authenticated mode (AES-256-GCM or the platform equivalent).
- Keys are unwrapped only while the app is unlocked and the matching Fleet Lens user is active.
- Optional later cloud sync wraps the same user data key with a user-held secret or a key stored only in that user's secure enclave backup. The Supabase service role never receives the plaintext data key.

### 6.2 What is encrypted

- Persisted WebView cookies and portal storage snapshots.
- Imported PDF bytes.
- Extracted text used for local search.
- Job notes that quote OEM procedures.

HUD display preferences (mono green vs high-contrast white, text size, auto-dim) are not OEM secrets. They may live in ordinary app storage, still per user.

### 6.3 Device loss

If the OS keystore entry is destroyed (factory reset, key invalidation after biometric change, explicit wipe), ciphertext is unrecoverable by design. The technician re-authenticates to the OEM portal and re-imports PDFs. Fleet Lens does not keep a cloud escrow of OEM logins to make recovery easier.

## 7. PDF ingestion flow

Manual PDFs are a first-class BYOL path because many shops already download licensed files for offline bay work.

1. **User action.** The technician picks a PDF from the system file picker or from a file they saved after an authenticated portal download. Fleet Lens does not fetch PDFs with stored OEM credentials in the background.
2. **License attestation.** The import sheet states that the user confirms they are licensed to possess the file. Import is refused if the user declines.
3. **Validation.** Accept PDF only. Reject unexpected MIME types. Enforce a size cap appropriate for a phone vault. Compute SHA-256 of the plaintext for de-duplication inside that user's vault only.
4. **Metadata.** Record OEM, title, optional ESN/VIN or engine family, import time, and source (`portal-download` vs `user-file`). Do not record the OEM password.
5. **Encrypt and store.** Write ciphertext under the user's vault path. Keep the plaintext only in memory while the viewer is open.
6. **Local index.** Build a per-user search index (outline, page text) stored encrypted. The index is not uploaded by default.
7. **Use in triage.** The HUD may show a short step the technician selected. The job log stores a citation (`docId`, page, heading), not a full-manual dump.
8. **Delete.** User delete removes ciphertext, index rows, and derived excerpts for that document. Optional cloud copies, if they exist later, are deleted from that user's storage prefix in the same action.

PDFs are never placed in a world-readable cache, never attached to crash reports, and never copied into a shared "demo manuals" folder in production builds.

## 8. What is never uploaded

The following stay on device unless a future design review explicitly changes this contract. The default is **never**:

- OEM usernames, passwords, MFA codes, recovery codes.
- WebView cookies, bearer tokens, SAML assertions, or portal `localStorage`.
- Full manual PDFs, wiring diagrams, or bulk extracted text.
- Screenshots of OEM pages that include licensed procedure content, unless the user explicitly exports them for their own records outside Fleet Lens cloud.
- Cross-user document hashes used to detect "who else has this manual."
- Model-training corpora built from OEM manuals.

Crash analytics, if added, must scrub file paths inside the vault, portal URLs with session query params, and any form field values.

## 9. Mapping to later Supabase / user-scoped storage

Supabase is a candidate for Fleet Lens accounts, job sync, and optional backup. It is not a place to park OEM logins.

### 9.1 Allowed later

| Data | Where | Access rule |
| --- | --- | --- |
| Fleet Lens account profile | `auth.users` + profile row | `auth.uid()` |
| Job header (vehicle, ESN, fault codes, timestamps) | Postgres with RLS | owner only |
| HUD / app preferences | Postgres or local | owner only |
| Optional encrypted PDF backup | Private Storage bucket, prefix `users/{uid}/vault/` | owner only; ciphertext only |
| Document citations in a job log | Postgres with RLS | owner only; no full manual body |

Row Level Security must key every table and storage policy to `auth.uid()`. Service-role keys stay on trusted server functions that still cannot decrypt vault blobs, because they never hold the user data key.

### 9.2 Forbidden later

- Columns such as `quickserve_password`, `oem_cookie`, or `portal_refresh_token`.
- A shared Storage bucket of manuals keyed by engine model.
- Edge functions that log into QuickServe with credentials the user pasted into a Fleet Lens form and then stored in Postgres.
- Using the Supabase anon key plus a public bucket to "make manuals easy to cache."

### 9.3 Sync sketch

```
Device vault (plaintext only in memory)
    |  encrypt with per-user data key
    v
Ciphertext blob
    |  user session JWT
    v
Supabase Storage  users/{uid}/vault/{docId}.bin
    |
    v
Second device of the SAME user
    |  unwrap data key locally
    v
Device vault
```

A second technician on the same fleet does not receive the blob. Fleet-wide sharing, if a customer later requires it, would need a separate licensed-content agreement and a different design. It is not part of BYOL.

### 9.4 Account deletion

Deleting a Fleet Lens account:

1. Wipes the local vault and WebView OEM stores for that user.
2. Deletes that user's Storage prefix and RLS-owned rows.
3. Does not attempt to "return" manuals to a Fleet Lens library, because no such library exists.

## 10. Operational controls

- **Logout:** clear in-memory keys; optionally forget OEM sessions.
- **Wipe device enrollment:** destroy the wrapped data key, then delete ciphertext.
- **Portal allowlist updates:** ship as app config, reviewed when an OEM changes identity hosts.
- **Support:** staff cannot ask a technician to paste a QuickServe password into a ticket. Support can reset the Fleet Lens account, not the OEM login.
- **Demo mode:** the current prototype may show labeled demo HUD content (`QuickServe Online (Demo)`). Demo strings are synthetic. Production BYOL must not silently substitute a shared real manual.

## 11. Implementation sequence (later)

This prototype does not yet include the vault. A safe order of work is:

1. Per-user local encrypted store and wipe/logout.
2. Isolated OEM WebView with origin allowlist and no credential bridge.
3. PDF picker, attestation, encrypt, local viewer, citation-only job log.
4. Supabase auth + RLS for job metadata only.
5. Optional encrypted backup of vault blobs, still user-scoped, still with no OEM secrets in Postgres.

Until those pieces exist, Fleet Lens should treat any real OEM credential or real copyrighted manual as out of band: the technician uses the OEM's own app or browser, and Fleet Lens records only the technician's own notes.

## 12. Summary

BYOL lets Fleet Lens stay useful in the bay without becoming an unlicensed manual host. The technician brings the OEM license. The device holds the session and the PDFs, encrypted and partitioned per user. The cloud, when it arrives, may remember jobs and optionally store ciphertext for that same user. OEM credentials never enter shared cloud storage, and copyrighted manuals never become a multi-tenant Fleet Lens asset.
