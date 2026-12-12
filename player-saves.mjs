import { DurableObject } from 'cloudflare:workers';

const networkRecoveryWindow = 30 * 24 * 60 * 60 * 1000;

function integer(value, fallback = 0) {
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

function sandState(sand) {
  const round = integer(sand?.round);
  if (round < 1 || round > 8) return null;
  const validBoard = board => Array.isArray(board) && board.length === round + 4 &&
    board.every(flask => Array.isArray(flask) && flask.length <= 4 &&
      flask.every(color => Number.isInteger(color) && color >= 0 && color < round + 2));
  if (!validBoard(sand.board) || !validBoard(sand.startingBoard)) return { round };
  return { round, board: sand.board, startingBoard: sand.startingBoard };
}

function snapshot(value, now) {
  if (!value || !Number.isInteger(value.level) || value.level < 0 || value.level > 6) return null;
  const stats = value.stats;
  const attempts = integer(stats?.attempts);
  const count = Math.min(5, integer(value.count));
  const star = value.star === true || value.level >= 5 || (value.level === 4 && count === 5);
  return {
    level: value.level,
    count,
    bowlFood: Math.min(12, integer(value.bowlFood)),
    star,
    pet: Math.min(3, integer(value.pet, -1)),
    outfit: Math.min(2, integer(value.outfit)),
    mode: value.mode === 'sand' ? 'sand' : 'adventure',
    sand: sandState(value.sand),
    stats: {
      attempts,
      correct: Math.min(attempts, integer(stats?.correct)),
      journeys: integer(stats?.journeys, star ? 1 : 0),
      best: Array.from({ length: 7 }, (_, index) => Math.min(5, integer(stats?.best?.[index])))
    },
    savedAt: Math.min(now + 300000, integer(value.savedAt))
  };
}

async function sign(key, value) {
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(signature))).replaceAll('+', '-').replaceAll('/', '_').replace(/=$/, '');
}

export class PlayerSaves extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS player_saves (
      id TEXT PRIMARY KEY, recovery_id TEXT NOT NULL, network TEXT, seen_at INTEGER NOT NULL,
      saved_at INTEGER NOT NULL, progress TEXT NOT NULL
    )`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS player_saves_network ON player_saves (network, seen_at)');
    this.key = ctx.blockConcurrencyWhile(async () => {
      let secret = await ctx.storage.get('network-key');
      if (!secret) {
        secret = crypto.getRandomValues(new Uint8Array(32));
        await ctx.storage.put('network-key', secret);
      }
      return crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    });
  }

  findByNetwork(network, now) {
    if (!network) return null;
    const since = now - networkRecoveryWindow;
    const profiles = this.sql.exec(
      'SELECT DISTINCT recovery_id FROM player_saves WHERE network = ? AND seen_at >= ? LIMIT 2', network, since
    ).toArray();
    if (profiles.length !== 1) return null;
    return this.sql.exec(`SELECT recovery_id, progress FROM player_saves
      WHERE network = ? AND recovery_id = ? AND seen_at >= ? ORDER BY saved_at DESC, seen_at DESC LIMIT 1`,
    network, profiles[0].recovery_id, since).one();
  }

  async sync(cookie, visit, ip, input, opening) {
    const key = await this.key;
    const [network, visitId] = await Promise.all([
      ip ? sign(key, `network:${ip}`) : null,
      sign(key, `visit:${visit}`)
    ]);
    const now = Date.now();
    const local = snapshot(input, now);
    const knownCookie = cookie && this.sql.exec('SELECT * FROM player_saves WHERE id = ?', cookie).toArray()[0];
    // The current page can keep writing one save when the browser blocks cookies.
    const player = knownCookie || this.sql.exec('SELECT * FROM player_saves WHERE id = ?', visitId).toArray()[0];
    const id = player?.id || (opening ? null : cookie) || visitId;
    let progress = local;
    let recoveryId = player?.recovery_id || id;

    if (player && (!local || local.savedAt <= player.saved_at)) {
      progress = JSON.parse(player.progress);
    } else if (!player && opening) {
      const backup = this.findByNetwork(network, now);
      if (backup && (!local || JSON.stringify(local) === backup.progress)) {
        progress = JSON.parse(backup.progress);
        recoveryId = backup.recovery_id;
      }
    }

    // An IP recovery has its own cookie and save. It cannot change the source player's save.
    if (progress) {
      this.sql.exec(`INSERT INTO player_saves (id, recovery_id, network, seen_at, saved_at, progress)
        VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET
        network = excluded.network, seen_at = excluded.seen_at,
        saved_at = excluded.saved_at, progress = excluded.progress`,
      id, recoveryId, network ?? player?.network ?? null, ip || !player ? now : player.seen_at,
      progress.savedAt, JSON.stringify(progress));
    }

    return { id, progress };
  }
}
