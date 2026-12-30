/**
 * Automatic Background Game Resync on Page Load / Refresh
 *
 * Whenever the user refreshes or reopens Cavalier with a linked Chess.com or
 * Lichess username saved in profile, silently fetches their latest games in
 * the background, merges them into `games-store` (preserving all existing
 * Stockfish reviews), syncs blunder puzzles, and notifies active views via
 * `cavalier:games-synced` so Home and My Games update without clicking Load.
 */

import { getState } from './storage.js';
import { fetchChessComGames, fetchLichessGames } from './lichess-api.js';
import { normalizeSavedGame, addSavedGames, listSavedGames } from './games-store.js';
import { syncBlunderPuzzlesFromGames } from './blunder-puzzles.js';
import { showToast } from '../components/modals.js';

let syncInFlight = null;

function linkedAccountsFromProfile() {
  const p = getState().profile || {};
  const list = [];
  const seen = new Set();
  const push = (platform, username) => {
    const u = String(username || '').trim();
    if (!u || !['chesscom', 'lichess'].includes(platform)) return;
    const key = `${platform}:${u.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    list.push({ platform, username: u });
  };

  if (p.lastPlayerUser) {
    push(p.lastPlayerPlatform === 'lichess' ? 'lichess' : 'chesscom', p.lastPlayerUser);
  }
  push('chesscom', p.chessComUser);
  push('lichess', p.lichessUser);
  return list;
}

export function autoSyncSavedAccounts({ limit = 40 } = {}) {
  if (syncInFlight) return syncInFlight;
  const accounts = linkedAccountsFromProfile();
  if (!accounts.length) return Promise.resolve({ added: 0, fetched: 0 });

  syncInFlight = (async () => {
    let totalAdded = 0;
    let totalFetched = 0;
    const beforeCount = listSavedGames().length;

    for (const acc of accounts) {
      try {
        const rawGames = acc.platform === 'chesscom'
          ? await fetchChessComGames(acc.username, { limit })
          : await fetchLichessGames(acc.username, { limit });
        const normalized = (rawGames || [])
          .map((g) => normalizeSavedGame(g, { source: acc.platform, username: acc.username }))
          .filter(Boolean);
        totalFetched += normalized.length;
        if (normalized.length) {
          addSavedGames(normalized);
        }
      } catch {
        // Silent background failure when offline or rate-limited — never disrupt UI
      }
    }

    const afterGames = listSavedGames();
    totalAdded = Math.max(0, afterGames.length - beforeCount);

    if (totalFetched > 0) {
      try { syncBlunderPuzzlesFromGames(afterGames); } catch { /* best-effort */ }
      try {
        window.dispatchEvent(new CustomEvent('cavalier:games-synced', {
          detail: { added: totalAdded, fetched: totalFetched, total: afterGames.length, accounts },
        }));
      } catch { /* ignore */ }
    }

    if (totalAdded > 0) {
      showToast(`Synced ${totalAdded} new ${totalAdded === 1 ? 'game' : 'games'} automatically`, 'success');
    }

    return { added: totalAdded, fetched: totalFetched };
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}
