// Hourly Solana trend bot for the bars-replay sandbox.
//
// Idea: in a 72-hour final window there is no time to be clever,
// so the bot rides the strongest short trends and otherwise sits
// in cash. Every 6 bars it ranks the universe by 12-bar return,
// keeps only names whose 12-bar return is positive AND whose
// latest close sits above their 24-bar average (trend agreement
// across two horizons), and holds at most three of them equally.
// Positions that fall out of the target are sold whole; buys wait
// one batch after sells so proceeds are actually in cash.
// Everything is deterministic: fixed windows, stable tie-breaks
// by symbol name, no clock, no randomness, no fitted parameters
// beyond the round numbers above.

import { runBars, type BarsState, type OrderInput } from './vendor/makefun-bars.ts';

const FAST = 12;          // return lookback, in hourly bars
const SLOW = 24;          // average window for trend agreement
const REBALANCE = 6;      // bars between portfolio reviews
const MAX_HOLDINGS = 3;   // concentration beats spraying fees
const SLIPPAGE_BPS = 300; // generous but not a blank cheque

// Close history per symbol, indexed by batch sequence.
const closes = new Map<string, (bigint | null)[]>();
let nextReview = SLOW;
let pendingBuys: string[] | null = null;

function record(state: BarsState): void {
  for (const { symbol } of state.hello.symbols) {
    if (!closes.has(symbol)) closes.set(symbol, []);
    const bar = state.latest.get(symbol);
    const fresh = bar !== undefined && state.seq >= 0;
    closes.get(symbol)![state.seq] = fresh ? BigInt(bar.c) : null;
  }
}

// Average of the last SLOW closes ending at seq, or null if any
// bar in the window is missing (a gap means do not trust it).
function average(symbol: string, seq: number): bigint | null {
  const series = closes.get(symbol)!;
  let sum = 0n;
  for (let i = seq - SLOW + 1; i <= seq; i++) {
    const value = series[i];
    if (value === null || value === undefined) return null;
    sum += value;
  }
  return sum / BigInt(SLOW);
}

// Ranked target portfolio for this review, best trend first.
function target(state: BarsState): string[] {
  const seq = state.seq;
  const scored: { symbol: string; now: bigint; then: bigint }[] = [];
  for (const { symbol } of state.hello.symbols) {
    const series = closes.get(symbol)!;
    const now = series[seq];
    const then = series[seq - FAST];
    const mean = average(symbol, seq);
    if (now == null || then == null || mean === null) continue;
    if (now <= then) continue;        // 12-bar return must be up
    if (now <= mean) continue;        // and above the slow average
    scored.push({ symbol, now, then });
  }
  // Compare returns exactly by cross-multiplication; ties keep
  // universe order because Array.prototype.sort is stable.
  scored.sort((a, b) => {
    const left = a.now * b.then;
    const right = b.now * a.then;
    return left > right ? -1 : left < right ? 1 : 0;
  });
  const slots = Math.min(
    MAX_HOLDINGS,
    state.hello.caps.max_open_positions,
    state.hello.caps.max_orders_per_bar,
  );
  return scored.slice(0, slots).map((entry) => entry.symbol);
}

function buyOrders(state: BarsState, symbols: string[]): OrderInput[] {
  const held = new Set(state.positions.keys());
  const entering = symbols.filter((symbol) => !held.has(symbol));
  if (entering.length === 0 || state.cash <= 0n) return [];
  const minNotional = BigInt(state.hello.fees.min_notional_quote_units);
  const weightCap =
    (state.equity * BigInt(state.hello.caps.max_weight_bps)) / 10_000n;
  const evenShare = state.cash / BigInt(entering.length);
  const notional = evenShare < weightCap ? evenShare : weightCap;
  if (notional < minNotional) return [];
  return entering.map((symbol) => ({
    side: 'buy' as const,
    symbol,
    notional_quote_units: notional,
    max_slippage_bps: SLIPPAGE_BPS,
  }));
}

await runBars({
  onBatch(state) {
    record(state);
    if (state.warmingUp) return [];
    // Buys queued after last review's sells execute now that the
    // sale proceeds have landed in the account.
    if (pendingBuys !== null) {
      const orders = buyOrders(state, pendingBuys);
      pendingBuys = null;
      return orders;
    }
    if (state.seq < nextReview) return [];
    nextReview = state.seq + REBALANCE;
    const wanted = new Set(target(state));
    const sells: OrderInput[] = [];
    for (const [symbol, position] of state.positions) {
      if (!wanted.has(symbol) && position.qty > 0n) {
        sells.push({
          side: 'sell',
          symbol,
          qty: position.qty,
          max_slippage_bps: SLIPPAGE_BPS,
        });
      }
    }
    if (sells.length > 0) {
      pendingBuys = [...wanted];
      return sells;
    }
    // No sells this review, so buys can go out immediately
    // with the cash already sitting in the account.
    return buyOrders(state, [...wanted]);
  },
});
