# DEGEN UI integration — 2026-12-16

Base: latest fetched `origin/feature/the-gates`, `d467e89f875e22bf0f042a8afb04bb0aa7ac6d98` (Latest ui).
Math: `e9fbf46af6dea6b4e162088fa17593974a67bf94`, verified eight-mode density release.

## Scope

DEGEN only: plain text buy row using the existing button treatment. No new icon,
art asset, scatter redesign, bonus animation or Super/Hidden rule-copy changes.
Existing four bonus cards remain unchanged; menu fitting reserves the extra row.
Frontend team owns final card/menu styling and icon selection. Confirmation has no
placeholder symbol and discloses cost and the possibility of zero payout.

Published ID `DEGEN`, cost1000x BASE bet, one paid spin/cascades, active1000x starting
multiplier from authoritative spinStart. Multiplier is guaranteed, payout is not.
No Keys/FS, RTP96.1%, cap25000x BASE bet (25x purchase cost). Existing reducer,
replay/resume and settlement consume book amounts; no frontend outcomes or payout
math. No changes to math payloads.

Confirmation sends exactly one DEGEN wager. Actor/demo reset to BASE after completion,
preventing subsequent normal/held spins from repeating an expensive buy. Affordability
uses wallet precision and full1000x cost. Existing disabled-buy jurisdiction guard
applies. Replay resolves DEGEN title/cost rather than silently labelling BASE.

Metadata synchronized from hash-verified final math files. New fixtures are actual
published books with their real LUT weights, not fabricated winning demonstrations.
DEGEN tests cover blank/win/cap, active starting multiplier at first reveal, every
resume cursor, exact authoritative terminal amounts and one-shot reset. A fixed real
book is imported only into the dev-only preview module, not a live math engine.

## Verification

- Entire Node UI suite:438/438 PASS, Node22.16.0; local certificate and Python/Pillow dependencies supplied outside Git.
- `pnpm run build-game the-gates`:PASS. Existing large-chunk advisory; no build error.
- Production Chromium desktop1440x1000 and mobile390x844:PASS, actual blank and
  winning DEGEN event streams via intercepted mock RGS. Menu within viewport;
  confirmation/cost visible; no symbol assigned; first wallet/play modeDEGEN,
  amount25000 micro for0.025 BASE bet (not multiplied again); next play modeBASE;
  zero page JS errors. No live wallet requests/wagers.
- Full-cursor reducer/resume and real shared wager/RGS adapter tests include DEGEN.
- Git user checkout and its uncommitted font work left untouched.

Ship frontend contents together with all17 final math upload files. Local build/tests
are not Studio publication acceptance or live-RGS certification. DEGEN must be enabled
in the published RGS game version; frontend cannot add a server-side mode by itself.
