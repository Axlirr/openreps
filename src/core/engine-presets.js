/**
 * Engine strength presets (Phase 1 customisation).
 *
 * Maps the user's `engineStrength` setting ('fast' | 'balanced' | 'deep')
 * to concrete analyzeFen options per call-site kind, so every view shares
 * one budget table instead of hardcoding depth/time/multiPv.
 *
 * Cloud Stockfish (native) runs deeper than the WASM build at the same
 * strength — Fast D14 / Balanced D18 / Deep D20 vs WASM scan depths
 * D12 / D14 / D16 — via `cloudSfDepth`/`cloudTimeLimitMs`; the WASM
 * `sfDepth`/`timeLimitMs` budgets are unchanged.
 *
 * Kinds:
 *  - 'analysis'  live analysis board (multi-PV candidate lines)
 *  - 'review'    opening-review scan of imported games (many positions)
 *  - 'trainer'   trainer eval bar, hints and arena grading
 *  - 'scan'      full-game review sweep in the analysis view (every ply)
 */

import { getSettings } from './storage.js';

export const ENGINE_PRESETS = {
  fast: {
    analysis: { maxDepth: 2, sfDepth: 13, timeLimitMs: 420, multiPv: 2, cloudSfDepth: 14, cloudTimeLimitMs: 320 },
    review: { maxDepth: 2, sfDepth: 12, timeLimitMs: 360, multiPv: 1, cloudSfDepth: 14, cloudTimeLimitMs: 320, cloudNodes: 80000, wasmNodes: 40000 },
    trainer: { maxDepth: 2, sfDepth: 12, timeLimitMs: 320, multiPv: 1, cloudSfDepth: 14, cloudTimeLimitMs: 320 },
    scan: { maxDepth: 2, sfDepth: 12, timeLimitMs: 420, multiPv: 1, cloudSfDepth: 14, cloudTimeLimitMs: 320, cloudNodes: 80000, wasmNodes: 40000 },
  },
  balanced: {
    analysis: { maxDepth: 3, sfDepth: 15, timeLimitMs: 750, multiPv: 3, cloudSfDepth: 16, cloudTimeLimitMs: 650 },
    review: { maxDepth: 2, sfDepth: 14, timeLimitMs: 650, multiPv: 1, cloudSfDepth: 16, cloudTimeLimitMs: 520, cloudNodes: 150000, wasmNodes: 70000 },
    trainer: { maxDepth: 3, sfDepth: 14, timeLimitMs: 550, multiPv: 1, cloudSfDepth: 16, cloudTimeLimitMs: 520 },
    scan: { maxDepth: 3, sfDepth: 14, timeLimitMs: 750, multiPv: 1, cloudSfDepth: 16, cloudTimeLimitMs: 520, cloudNodes: 150000, wasmNodes: 70000 },
  },
  deep: {
    analysis: { maxDepth: 4, sfDepth: 17, timeLimitMs: 1400, multiPv: 3, cloudSfDepth: 18, cloudTimeLimitMs: 1200 },
    review: { maxDepth: 3, sfDepth: 16, timeLimitMs: 1200, multiPv: 1, cloudSfDepth: 18, cloudTimeLimitMs: 1100, cloudNodes: 350000, wasmNodes: 140000 },
    trainer: { maxDepth: 3, sfDepth: 16, timeLimitMs: 900, multiPv: 1, cloudSfDepth: 18, cloudTimeLimitMs: 1100 },
    scan: { maxDepth: 4, sfDepth: 16, timeLimitMs: 1400, multiPv: 1, cloudSfDepth: 18, cloudTimeLimitMs: 1100, cloudNodes: 350000, wasmNodes: 140000 },
  },
};

/**
 * Resolve analyzeFen options for a call-site kind from the current
 * engineStrength setting. Unknown kinds/strengths fall back to the
 * balanced trainer budget. Returns a fresh object the caller may mutate.
 */
export function analyzeOptions(kind) {
  let strength = 'balanced';
  try {
    strength = getSettings()?.engineStrength || 'balanced';
  } catch {
    // Storage unavailable (e.g. blocked localStorage): keep the default.
  }
  const table = ENGINE_PRESETS[strength] || ENGINE_PRESETS.balanced;
  const preset = table[kind] || table.trainer;
  return { ...preset };
}
