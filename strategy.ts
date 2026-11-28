import { type BotState, type Batch, type OrderInput, type Pubkey, LAMPORTS_PER_SOL } from './vendor/makefun-bot.ts';

export interface Params {
  minAge: number;
  maxAge: number;
  minRealSol: bigint;
  stakeLamports: bigint;
  takeProfitBps: number;
  stopLossBps: number;
  maxHoldSlots: number;
  maxPositions: number;
}

export const DEFAULT_PARAMS: Params = {
  minAge: 100,
  maxAge: 150,
  minRealSol: 1000000000n, // 1.0 SOL
  stakeLamports: 50000000n, // 0.05 SOL
  takeProfitBps: 1000, // 10%
  stopLossBps: 1200, // 12%
  maxHoldSlots: 120,
  maxPositions: 5,
};

interface MintTrack {
  creator?: Pubkey;
  createdSlot: number;
  maxQuote: bigint;
  minQuote: bigint;
  buyCount: number;
  sellCount: number;
  netInflow: bigint;
  lastTradeSlot: number;
  creatorSold: boolean;
  complete: boolean;
}

export function createStrategy(params: Params = DEFAULT_PARAMS) {
  const mints = new Map<string, MintTrack>();
  const entrySlots = new Map<string, number>();
  const positionMaxGainBps = new Map<string, bigint>();
  const positionPartialTpDone = new Set<string>();

  return {
    onBatch(state: BotState, batch: Batch): OrderInput[] {
      const orders: OrderInput[] = [];
      const currentSlot = batch.slot;

      // Clean up stale position tracking
      for (const mint of positionMaxGainBps.keys()) {
        if (!state.positions.has(mint)) {
          positionMaxGainBps.delete(mint);
          positionPartialTpDone.delete(mint);
        }
      }

      // Process fills (delete entrySlots and position tracking when sell fill is filled)
      for (const fill of batch.fills) {
        if (fill.side === 'sell' && fill.status === 'filled') {
          entrySlots.delete(fill.mint);
          positionMaxGainBps.delete(fill.mint);
          positionPartialTpDone.delete(fill.mint);
        }
      }

      // 1. Process events in batch (CreateEvent, TradeEvent, CompleteEvent)
      for (const ev of batch.events) {
        if (ev.event === 'CreateEvent') {
          const vq = BigInt(ev.virtual_quote_reserves);
          mints.set(ev.mint, {
            creator: ev.creator,
            createdSlot: ev.slot,
            maxQuote: vq,
            minQuote: vq,
            buyCount: 0,
            sellCount: 0,
            netInflow: 0n,
            lastTradeSlot: ev.slot,
            creatorSold: false,
            complete: false,
          });
        } else if (ev.event === 'TradeEvent') {
          const vq = BigInt(ev.virtual_quote_reserves);
          const sol = BigInt(ev.sol_amount);
          let m = mints.get(ev.mint);
          if (!m) {
            m = {
              createdSlot: ev.slot - 50, // fallback estimate
              maxQuote: vq,
              minQuote: vq,
              buyCount: 0,
              sellCount: 0,
              netInflow: 0n,
              lastTradeSlot: ev.slot,
              creatorSold: false,
              complete: false,
            };
            mints.set(ev.mint, m);
          }
          m.lastTradeSlot = ev.slot;
          if (vq > m.maxQuote) {
            m.maxQuote = vq;
          }
          if (vq < m.minQuote) {
            m.minQuote = vq;
          }
          if (ev.is_buy) {
            m.buyCount++;
            m.netInflow += sol;
          } else {
            m.sellCount++;
            m.netInflow -= sol;
            if (m.creator && ev.user === m.creator) {
              m.creatorSold = true;
            }
          }
        } else if (ev.event === 'CompleteEvent') {
          let m = mints.get(ev.mint);
          if (!m) {
            m = {
              createdSlot: ev.slot - 50,
              maxQuote: 0n,
              minQuote: 0n,
              buyCount: 0,
              sellCount: 0,
              netInflow: 0n,
              lastTradeSlot: ev.slot,
              creatorSold: true,
              complete: true,
            };
            mints.set(ev.mint, m);
          } else {
            m.creatorSold = true;
            m.complete = true;
          }
        }
      }

      // 2. Evaluate Exits for existing positions
      const activePositions = Array.from(state.positions.entries());
      for (const [mint, pos] of activePositions) {
        // Pending-sell guard: never send a sell for a mint that already has a sell pending
        let hasPendingSell = false;
        for (const p of state.pending.values()) {
          if (p.order.side === 'sell' && p.order.mint === mint) {
            hasPendingSell = true;
            break;
          }
        }
        if (hasPendingSell) continue;

        const curve = state.curves.get(mint);
        const mTrack = mints.get(mint);

        const entrySlot = entrySlots.get(mint) || (curve && curve.created_slot != null ? curve.created_slot : currentSlot - 50);
        const holdAge = currentSlot - entrySlot;

        let shouldExit = false;
        let sellAmount = 0n;

        if (mTrack && (mTrack.creatorSold || mTrack.complete)) {
          shouldExit = true;
          sellAmount = pos.token_amount;
        } else if (curve && curve.complete) {
          shouldExit = true;
          sellAmount = pos.token_amount;
        } else if (holdAge > params.maxHoldSlots) {
          shouldExit = true;
          sellAmount = pos.token_amount;
        } else if (curve && pos.token_amount > 0n) {
          const vt = curve.virtual_token_reserves;
          const vq = curve.virtual_quote_reserves;
          const grossVal = (pos.token_amount * vq) / (vt + pos.token_amount);
          const netVal = (grossVal * 9875n) / 10000n;
          const cost = pos.cost_lamports;

          const gainBps = cost > 0n ? ((netVal - cost) * 10000n) / cost : 0n;
          let maxGain = positionMaxGainBps.get(mint) ?? -99999n;
          if (gainBps > maxGain) {
            maxGain = gainBps;
            positionMaxGainBps.set(mint, maxGain);
          }

          // Hard stop loss
          if (gainBps <= -BigInt(params.stopLossBps)) {
            shouldExit = true;
            sellAmount = pos.token_amount;
          }
          // Full take profit
          else if (gainBps >= BigInt(params.takeProfitBps)) {
            shouldExit = true;
            sellAmount = pos.token_amount;
          }
          // Trailing stop: once up >= 800bps over cost, exit if value falls >= 400bps below that best
          else if (maxGain >= 800n && gainBps <= maxGain - 400n) {
            shouldExit = true;
            sellAmount = pos.token_amount;
          }
          // Partial take-profit: when a position first reaches +1000bps over cost, sell HALF its tokens (once per position)
          else if (gainBps >= 1000n && !positionPartialTpDone.has(mint)) {
            positionPartialTpDone.add(mint);
            shouldExit = true;
            sellAmount = pos.token_amount / 2n;
          }
        }

        if (shouldExit && sellAmount > 0n) {
          orders.push({
            side: 'sell',
            mint,
            token_amount: sellAmount,
            max_slippage_bps: 10000,
          });
          if (sellAmount >= pos.token_amount) {
            entrySlots.delete(mint);
            positionMaxGainBps.delete(mint);
            positionPartialTpDone.delete(mint);
          }
          if (orders.length >= state.hello.caps.max_orders_per_batch) break;
        }
      }

      // 3. Evaluate Entries for new positions
      const openCount = state.committedPositionCount() + orders.filter(o => o.side === 'buy').length;
      if (openCount < params.maxPositions && state.freeCashLamports() > params.stakeLamports * 2n) {
        const candidateMints = Array.from(state.curves.entries()).filter(([mint, curve]) => {
          if (curve.complete) return false;
          if (state.positions.has(mint)) return false;
          // Check if we already have a pending or active buy order for this mint
          for (const p of state.pending.values()) {
            if (p.order.side === 'buy' && p.order.mint === mint) return false;
          }

          const m = mints.get(mint);
          if (!m || m.creatorSold || m.complete) return false;

          const createdSlot = curve.created_slot ?? m.createdSlot;
          if (createdSlot == null) return false;
          const age = currentSlot - createdSlot;
          if (age < params.minAge || age > params.maxAge) return false;
          if (curve.real_quote_reserves < params.minRealSol) return false;

          // Stricter entries: buyCount >= 5, netInflow >= 0.5 SOL, pullback between 3% and 25% (300 - 2500 bps)
          if (m.buyCount < 5) return false;
          if (m.netInflow < 500000000n) return false;

          const pullback = m.maxQuote > 0n ? (m.maxQuote - curve.virtual_quote_reserves) * 10000n / m.maxQuote : 0n;
          if (pullback < 300n || pullback > 2500n) return false;

          return true;
        });

        // Sort candidates by potential quality (e.g., trades count)
        candidateMints.sort((a, b) => b[1].trades - a[1].trades);

        for (const [mint, curve] of candidateMints) {
          if (openCount >= params.maxPositions) break;
          if (orders.length >= state.hello.caps.max_orders_per_batch) break;

          const maxBuy = state.maxBuyLamports(mint);
          const stake = maxBuy < params.stakeLamports ? maxBuy : params.stakeLamports;
          if (stake < 1000000n) continue; // skip if too small

           orders.push({
            side: 'buy',
            mint,
            quote_lamports: stake,
            max_slippage_bps: 1000,
          });
          entrySlots.set(mint, currentSlot);
          break; // take one per batch or up to caps
        }
      }

      return orders;
    },
  };
}
