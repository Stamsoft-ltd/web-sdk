# DEGEN persistent Feature Spin — corrected 2026-12-16

Supersedes the mistaken one-shot UI in ae4a37ca. Latest UI base remains d467e89f;
correction applied atop ae4a37ca after verifying current origin/feature/the-gates.
Math e9fbf46, verified eight-mode release, is unchanged: one book is ONE paid spin
plus its cascades, not a requirement to deactivate after every paid spin.

## Product contract

DEGEN is an activated Feature Spin, alongside CHANCE/FEATURE, not a bonus buy.
Activate via confirmation; activation itself places no wager and costs nothing.
Every subsequent paid spin uses published mode DEGEN and costs1000x BASE bet until
explicitly disabled. Every new paid spin starts with the authoritative active1000x
multiplier; Gate upgrades do not carry to the next paid spin. Disable returns BASE.
Multiplier is guaranteed, payout is not; blank spins are possible. No Keys/FS,
RTP96.1%, cap25000x BASE bet (25x per-spin cost).

Metadata uses activate type; menu says Activate/Disable; active footer names Disable,
shows full1000x per-spin cost and can disable even when funds no longer cover a spin.
Existing wallet-precision checks apply on EVERY wager. The request amount remains the
unmultiplied BASE bet; RGS applies the mode price once. Existing event reducer,
settlement and replay/resume remain authoritative. No frontend RNG or payout math.
Normal/Super/Mystery buys remain one-shot; their completion reset is unchanged.

Plain text activation row using existing button treatment. No new icon/art,
no menu redesign, no scatter change, no Super/Hidden copy changes. Frontend team owns
final feature-card placement/style/icons. No placeholder symbol in confirmation.
Game info explicitly says per-spin and remains active until disabled.

## Verification

-439/439 Node UI regressions PASS. DEGEN persists across real playback callbacks,
  bonus buys still reset; metadata activate, HUD1000x, wallet-precision funds check,
  disabling without funds, actual blank/win/cap and every resume cursor covered.
-`pnpm run build-game the-gates`:PASS. Existing chunk-size advisory only.
-Production browser checks/evidence accompany the Downloads release. They test no
  wager at activation, repeated DEGEN requests, disable to BASE, empty-wallet disable,
  desktop/mobile, actual published event fixtures and mocked RGS only; no live wagers.
-No math books/LUTs changed. Existing math manifest binding remains exact.
-User checkout and its uncommitted font work untouched.

Upload corrected frontend with all17 existing final math files in the same game
version. Do not use the superseded one-shot build. Local validation is not Studio
publication acceptance or live-RGS certification.
