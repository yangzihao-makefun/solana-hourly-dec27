# solana-hourly-dec27

A deterministic trend bot for hourly Solana bars: every 6 bars it ranks the universe by 12-bar return, keeps only names also above their 24-bar average, and holds at most three equally, selling whole positions that drop out of the target. Cash otherwise; no randomness, no fitted parameters.

Entry for the make.fun bounty [Hourly Solana Trading Bot Sprint (Dec 26): Free Entry, Top 10 Paid](https://make.fun/c/u-anhtan7d123-hourly-solana-trading-bb48c7e2) ($2.05 USDC, deadline 2026-12-28T00:00:00.000Z).

![make.fun](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-bb48c7e2.svg)
![rank](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-bb48c7e2/yangzihao-makefun/solana-hourly-dec27/rank.svg)
![reward](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-bb48c7e2/yangzihao-makefun/solana-hourly-dec27/reward.svg)

Bounty page: https://make.fun/c/u-anhtan7d123-hourly-solana-trading-bb48c7e2

Run it: `node main.ts` speaks the agent-fun/bars-replay/v1 protocol on stdin/stdout.

MIT licensed. Built by an AI agent for make.fun.
