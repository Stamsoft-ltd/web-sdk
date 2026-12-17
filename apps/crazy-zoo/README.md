# Crazy Zoo • frontend handoff

SvelteKit static app, Node 22.16+, pnpm 10.5.0. From the web-sdk root:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter crazy-zoo dev
corepack pnpm --filter crazy-zoo test
corepack pnpm --filter crazy-zoo build
```

Open [the showcase](http://127.0.0.1:3021/). No backend or sign-in required.
It cycles **14 scripted examples**, not weighted play. Pick a mode, then spin.
The top-left Demo button opens the last book; Next opens the upcoming one.
Use the slider to inspect each raw event alongside the reconstructed board.
Try Base → Parrot, Stoneheart → Collectors and Mystery → Max win. On phones
tap the mode icon at the bottom. The double arrow changes playback speed;
the stop button jumps to the final state without changing the result.

## Studio upload (pilot, not release approval)

Run `corepack pnpm --filter crazy-zoo build:studio` from the web-sdk root.
Upload the **contents** of `apps/crazy-zoo/build/` as frontend, with index.html
at root. This build excludes example books and requires an RGS or replay launch.
A bare URL intentionally fails closed. Use the normal dev build for the showcase.
Upload **only** the contents of math-sdk's `games/crazy_zoo/library/publish_files/`
as math, with index.json at root. Keep the two upload sets separate.
Do not publish without platform testing, social-copy review and math sign-off.

## Where to replace visuals

- `src/components/Board.svelte` and `src/routes/game.css`: replace the placeholder
  renderer/layout. `Art.svelte`, `Icon.svelte`, `Mascot.svelte` and `static/jungle.svg`
  are demo art, not production assets. The HUD is in `src/routes/+page.svelte`.
- `src/game/playback.ts`: implement animation by returning a promise from
  `render(frame,event,ms)` in the page. A null event rebuilds a resumed prefix.
  Use the abort signal for cleanup. Skip renders the final state, not every effect.
- `src/game/contract.ts`: typed wire events, runtime guards and config from
  math-sdk. Modes are lowercase. Positions are column-major: col = floor(p/9),
  row = p % 9. Board is 6 × 9. An animal event contains resolved changes, source
  position, expansions, refill and copied collector positions. Animate only;
  wait for coinReveal for replacement tiles. Never re-run animal priorities.
- `src/game/reducer.ts`: deterministic frame for every event. Reveal resets
  overlay tiles and restores marks, wilds and gates from the book. Parrot
  animations do not increment the authoritative free-spin count themselves.
  winInfo uses credited amounts; setTotalWin and finalWin are cumulative.
- `src/game/session.ts`: shared rgs-requests adapter. Wallet values are micro-units.
  requestBet takes the unmultiplied base amount in display units; the SDK scales
  once. Book amounts use hundredths of the **base** play. The wallet alone
  determines balances. Never charge the mode cost again or use the API's
  payoutMultiplier as a raw book amount.

## Weighted development server (optional)

Uses the actual Crazy Zoo pilot library, outside this checkout. Only a
loopback mock with local balances; no real transactions. Use a test session
name, never real credentials. From apps/crazy-zoo:

```sh
MATH="$HOME/Documents/GitHub/math-sdk"
LIB="$MATH/games/crazy_zoo/library"
"$MATH/env/bin/python" tools/mock-rgs.py "$LIB"
```

- [Weighted QA](http://127.0.0.1:3021/?sessionID=demo&rgs_url=127.0.0.1:8791&lang=en)
  reads mode costs, all six compressed book streams and integer lookup tickets.
  Refresh mid-bonus to test checkpoint recovery. Session state lives in memory.
- [Replay example](http://127.0.0.1:3021/?replay=true&rgs_url=127.0.0.1:8791&game=crazy_zoo&version=1&mode=mystery&event=6001&amount=1000000)
  uses a mode-local book ID. No wallet calls in replay. For a real RGS, use
  its launch parameters and event IDs; failed launches never fall back to demo.
- Run `node --experimental-strip-types tools/check-mock.mjs` with that server up
  for a six-mode integration check using the shared SDK transport.
- Update the fixture set or validate a replacement math library:

```sh
"$MATH/env/bin/python" tools/export-demo.py "$LIB"
set -o pipefail
zstd -dc "$LIB"/publish_files/books_*.jsonl.zst | node --experimental-strip-types tools/verify-books.mjs
```

Pilot verification: 54,000 published mode records replayed with matching terminal
payouts. The mock is not production certification. Confirm provisional rules,
operator launch/settlement behavior, jurisdiction copy and final art before release.
