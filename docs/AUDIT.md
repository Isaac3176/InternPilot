# Health audit — November 30, 2026

A snapshot of how InternPilot is doing: code health, what changed in this
audit, and what to tackle next. Re-run the checks in **How to re-run** and
add a new dated section at the top when you audit again.

## Summary

The app is in good working shape. Every automated check passes, the shipped
app has no known vulnerable dependencies, and every cloud table is protected
by row-level security. This audit fixed four real problems — conflicting
conversion rates, a slow Dashboard, a confusing extension error, and AI
requests that could hang forever — and updated dependencies.

The biggest remaining risks are operational, not code: the items still open
in [PRODUCTION.md](PRODUCTION.md) (email confirmation, auth rate limiting,
Gmail OAuth verification, code signing, a server-side AI proxy).

## Scorecard

| Area | Status | Evidence |
| --- | --- | --- |
| Unit tests | ✅ 143 passing, 30 files | `npm test` |
| End-to-end tests | ✅ 11 passing | `npm run test:e2e` |
| Type safety | ✅ clean, `strict` + no-unused | `npx tsc --noEmit` |
| Bundle size | ⚠️ 1,143 / 1,210 KiB JS gzip (94%) | `npm run check:bundle` |
| Production dependencies | ✅ 0 known vulnerabilities | `npm audit --omit=dev` |
| Dev dependencies | ⚠️ Vitest 2 has advisories; fix is a major upgrade | `npm audit` |
| Cloud data isolation | ✅ RLS `own_rows` policy on all 16 tables | `cloud/schema.sql` |
| Desktop bridge | ✅ token-checked, constant-time compare, PII routes localhost-only | `src-tauri/src/lib.rs` |
| Activity | 291 commits since June 24; 8 in the last 30 days | `git log` |

Size: ~23.6k lines of TypeScript across 26 pages, ~680 lines of Rust.

## Fixed in this audit

| Commit | Problem | Fix |
| --- | --- | --- |
| `1dd81c1` | Dashboard OA rate used each application's *current* status, so an OA that ended in rejection disappeared — the Dashboard showed 13% where Diagnostics and the Progress report showed 38% for the same data. | Rates now use the deepest stage reached (`reachedRank`), like the other pages. Also fixes the phone app and AI strategy. |
| `3542d02` | Dashboard awaited seven independent queries one after another — seven sequential Supabase round trips on the web app. | Queries run together with `Promise.all`. |
| `a9520f9` | After an extension update, "Read this email" failed with "unknown message" because Chrome kept the old background worker running. | The popup reloads the extension and the tab itself, then explains. Extension → 0.1.1. |
| `93f848c` | 15 files each hand-rolled the OpenAI request: no timeout (buttons could stay on "Thinking…" forever), no retry, unchecked `JSON.parse`. | One client in `src/ai/openai.ts`: 60s timeout, one retry on 429/5xx/network, clear bad-key and quota messages, safe JSON parsing. −217 lines. |
| `cd57358` | Supabase, Sentry and several dev packages were behind. | Updated within semver ranges; non-breaking audit fix applied. |

## Recommended next steps

In priority order. **[code]** items can be done in the repo; **[ops]** items
need an account or config change.

1. **[ops] Finish the launch blockers in [PRODUCTION.md](PRODUCTION.md)** —
   email confirmation, auth rate limiting/CAPTCHA, custom SMTP, and Gmail OAuth
   verification. These matter more than any code change before inviting users.
2. **[code] Move AI calls server-side.** On the web app the user's OpenAI key
   sits in `localStorage`. Now that every request goes through
   `src/ai/openai.ts`, swapping it for a Supabase Edge Function is a one-file
   change on the client side.
3. ~~**[code] Free up bundle headroom.**~~ **Done (2026-12-21).** The release
   history dataset is now a separate hashed JSON file that `loadReleaseHistory()`
   fetches when a forecast is needed, not part of the JavaScript. JavaScript
   went from 1,164.9 to 1,073.9 KiB gzip (89% of the 1,210 KiB budget), and the
   Radar and Home pages no longer wait for the data before rendering.
4. ~~**[code] Upgrade Vitest 2 → 5.**~~ **Done (2026-12-21).** Vitest and
   `@vitest/coverage-v8` are on 5.1.2, and `npm audit` reports 0
   vulnerabilities across all dependencies. No config changes were needed.
5. ~~**[code] Page through applications on the web.**~~ **Done (2026-12-02).**
   Every full-table application query now goes through `fetchAllPages`
   (`src/cloud/paginate.ts`), which reads 1,000-row pages until one comes back
   short. Other tables (contacts, referrals, internships) still use a single
   request; route them through the same helper if they can grow that large.
6. ~~**[code] Phone layout parity.**~~ **Done (2026-12-22).** Phone Home shows
   the weekly check-in, the phone Tracker shows a clean-up button when
   `findCleanup` finds duplicates or junk rows, and the phone Toolkit has the
   Progress report summary with the Markdown download. All three reuse the
   desktop modules. `tests/e2e/mobile-parity.spec.js` covers them at a 390px
   viewport.
7. ~~**[code] Update the Tauri plugins together.**~~ **Done (2026-12-29).**
   Tauri is on 2.13 and the http, notification, opener, sql and oauth plugins
   match on the JS and Rust sides. A release build loads SQL, reports the
   notification permission and renders the main pages. `cargo-platform` is
   pinned to 0.3.3 because 0.3.5 needs Rust 1.97; drop the pin after
   `rustup update`.
8. ~~**[code] Split the largest pages.**~~ **Done (2026-12-30).**
   `Internships.tsx` is down from 912 to 356 lines, `Settings.tsx` from 780 to
   53 and `Dashboard.tsx` from 633 to 216. The pieces live in
   `src/pages/internships/`, `src/pages/settings/` and `src/pages/dashboard/`.
   A demo-mode build of the old and new code renders the same HTML on all
   three pages.

## How to re-run

```sh
npm test                 # unit tests
npx tsc --noEmit         # type-check
npm run build && npm run check:bundle
npm run test:e2e         # browser smoke tests
npm audit --omit=dev     # shipped dependencies
npm audit                # including dev tooling
npm outdated
```
