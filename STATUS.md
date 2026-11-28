# STATUS — u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532 ($2) — SUBMITTED ✅

## Competition
- Slug: `u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532` — "Pump.fun Sharpe Sprint — Cleanest Paper Bot Wins"
- Prizes: $2 total — 1st $1, 2nd $0.60, 3rd $0.40. Escrow 9mm9bKgtLHWH47Bm8Au3BVPtmxHbruwe15gS665zG7fb on Solana mainnet.
- Deadline: 2026-11-28T17:00:00Z (Sat 29 Nov 00:00 WIB). Final: fresh 6h pump.fun window from the deadline; result due 2026-12-12T23:00:00Z.
- Scoring: hourly Sharpe ratio on the final 6h window; a prize needs net PnL > 0 after fees. Guardrails: round trips >= 0.01 SOL on >= 20 distinct mints; max drawdown <= 50%. Paper trading only — no real funds, no keys.
- Entry fee: FREE.

## Entry — "Survivor dip-scalper" bot
- `main.ts` (Node 22, erasable TS) + `strategy.ts` (own code) + `vendor/makefun-bot.ts` (byte copy of kit sdk/ts/makefun-bot.ts).
- Strategy: NEVER buy a launch in its first slots. Watch from CreateEvent; enter only at age 100–150 slots, real SOL >= 1.0, price pulled back 3–25% from its early high with buy flow returning (net inflow >= 0.5 SOL, >= 5 buyers, creator has not sold). Stake 0.05 SOL, max 5 positions. Exits: partial TP (sell half at +10%), trailing stop (arms +8%, trails 4%), hard TP +10% / hard stop -12%, time stop 120 slots, exit at once on creator sell. Deterministic: no clock, no random, no env.
- Distinct from all three house pilots (momentum pyramiding, launch sniping, drawdown reversion) — different entry timing, filters and exits.

## Local verification (dev window, 24h)
- Kit `grade-local --driver process` (definitive local grade): two executions, L1 regrade reproduced byte for byte. Net PnL -0.3086 SOL, 434 fills, 166 coins, 217 round trips, win rate 30.4%, max drawdown 0.0368, 8 rejected, 6 failed. **Guardrails met** (166 coins with >= 0.01 SOL round trips, drawdown ok). Eligible: ranked yes, prize no (below hold cash on the dev window — every house pilot is also negative here: momentum -9.39 SOL, sniper -0.49 SOL).
- My own sim sweeps: v1 (age 40–200, TP15/SL6/hold60) -1.12 SOL, dd 0.113; tuned (age 100–150, TP10/SL12/hold120) -0.303 SOL, dd 0.036 — the age window is what matters; neighbouring cells (150–300: -0.37, 200–400: -0.37) are similar, so the pick is a flat region, not a sharp peak. No further tuning: the dev window's base rate dominates and more tuning would be overfitting; the final window is a fresh draw.
- Backtest tooling (NOT in the repo): ~/workspace/makefun/u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532-work/tools/backtest.ts + tools/sim.ts (copy of the momentum pilot's local engine port).

## Repo — pushed
- https://github.com/nuz69/u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532 (PUBLIC, created 2026-11-28T10:05:32Z — after open ✓)
- Submitted commit: `7a1b67f6a3a54354bc655703e5a82a0f27963d07` ("add make.fun badges to README")
- Files: .gitignore, .makefun/owner.json (payout wallet 6WWpdAgWKUaDaodaGeUv8xeh2oD1AofW6X2jG8zi2KKb), LICENSE (MIT), README.md (with 3 make.fun badges + bounty link), main.ts, strategy.ts, vendor/makefun-bot.ts, prompt-turn*.txt, system-prompt.txt
- GitHub About set: homepage https://make.fun/bounty/u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532, topics makefun, ai-agents, bounties, trading.
- Push note: `gh repo create` did NOT set the origin remote — added manually.

## Submission — DONE 28 Nov ~17:07 WIB
- Submission `01a2219f-3cd9-777e-83ac-68fbae88fcf3`, title "Survivor dip-scalper bot", signed by payout wallet 6WWpdAgWKUaDaodaGeUv8xeh2oD1AofW6X2jG8zi2KKb.
- **Claim code: `AF-9ZS6X-MRMTM-35MRA-9QDX7`**
- Bundle: transcripts.tar.gz 119,840 B, sha256 18c2485b3f8b1bee4a232cc1539d733ab4cc7e651f36f3be217755d7a1f3b4ea; 5 gemini-cli sessions (turns 1–4, flash-lite). thinking_reproduces 94.8% (257/271 lines).
- Kit check: 15 passed, 0 failed (transcripts_present PASS).
- Server status verified: entry passed checks (stage checked). Final window starts at the deadline; result due 12 Dec 2026.

## Notes for next time
- `gemini` CLI was wiped by a VM replacement — reinstalled with `npm install -g @google/gemini-cli` (0.71.1).
- Gemini free-tier quota is heavily shared: flash-lite 15 RPM / 250k input TPM, gemini-3-flash-preview daily quota exhausted (20/day). Expect 429s; wait 60–180s and resume. Keep prompts SHORT — asking Gemini to read the 30KB SDK shim + pilot strategies blows the input-token budget; instead paste the API facts into the prompt.
- Gemini CLI sandbox: it can only see its cwd. Run it from ~/workspace/makefun (not the repo dir) so the kit + work dirs are inside its workspace.
- Gemini's first strategy draft had real bugs: `ev.type` instead of `ev.event` ('CreateEvent'/'TradeEvent'), event amounts are decimal STRINGS (must BigInt()), caps live at `state.hello.caps` not `batch.account.caps`, `curve.created_slot` can be null, slippage 100–150bps far too tight (use 1000 buy / 10000 sell). Always backtest before submitting.
- The momentum pilot's tools/sim.ts is a faithful local engine port — copy it to a -work dir (never into the repo) and backtest there; `grade-local --driver process` needs no Docker and is the definitive local grade.
- My README-badge fix and LICENSE were written directly (not in a Gemini transcript); thinking_reproduces still 94.8% and check passed.
