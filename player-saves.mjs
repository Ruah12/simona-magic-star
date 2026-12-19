import { DurableObject } from 'cloudflare:workers';
import './public/rules.js';
const rules = globalThis.gameRules;

const networkRecoveryWindow = 30 * 24 * 60 * 60 * 1000;

function integer(value, fallback = 0) {
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

function sandState(sand) {
  const round = integer(sand?.round);
  if (round < 1 || round > rules.sandRounds) return null;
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
  const count = Math.min(rules.lengths[value.level], integer(value.count));
  const star = value.star === true || value.level >= 5 || (value.level === 4 && count === 5);
  return rules.update({
    level: value.level,
    count,
    bowlFood: Math.min(12, integer(value.bowlFood)),
    star,
    pet: Math.min(3, integer(value.pet, -1)),
    outfit: Math.min(2, integer(value.outfit)),
    mode: ['sand', 'dots'].includes(value.mode) && star ? value.mode : 'adventure',
    dots: value.dots,
    sand: sandState(value.sand),
    stats: {
      attempts,
      correct: Math.min(attempts, integer(stats?.correct)),
      journeys: integer(stats?.journeys, star ? 1 : 0),
      sand: stats?.sand, dots: stats?.dots,
      best: Array.from({ length: 7 }, (_, index) => Math.min(5, integer(stats?.best?.[index])))
    },
    savedAt: Math.min(now + 300000, integer(value.savedAt))
  });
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
    this.sql.exec(`CREATE TABLE IF NOT EXISTS player_names (
      id TEXT PRIMARY KEY, nickname TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL
    )`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS player_networks (
      id TEXT NOT NULL, network TEXT NOT NULL, seen_at INTEGER NOT NULL, PRIMARY KEY(network, id)
    )`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS player_visits (
      visit TEXT PRIMARY KEY, id TEXT NOT NULL, seen_at INTEGER NOT NULL
    )`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS player_visits_age ON player_visits (seen_at)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS player_networks_age ON player_networks (seen_at)');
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
      'SELECT DISTINCT recovery_id FROM player_saves WHERE network = ? AND seen_at >= ? AND id NOT IN (SELECT id FROM player_names) LIMIT 2', network, since
    ).toArray();
    if (profiles.length !== 1) return null;
    return this.sql.exec(`SELECT recovery_id, progress FROM player_saves
      WHERE network = ? AND recovery_id = ? AND seen_at >= ? AND id NOT IN (SELECT id FROM player_names) ORDER BY saved_at DESC, seen_at DESC LIMIT 1`,
    network, profiles[0].recovery_id, since).one();
  }

  async sync(cookie, visit, ip, input) {
    const key = await this.key;
    const [network, visitId] = await Promise.all([
      ip ? sign(key, `network:${ip}`) : null,
      sign(key, `visit:${visit}`)
    ]);
    return this.ctx.storage.transactionSync(() => this.update(cookie, visitId, network, input));
  }

  update(cookie, visitId, network, input) {
    const now = Date.now();
    const { opening, action, profile = '' } = input;
    const lookup = id => id && this.sql.exec(`SELECT s.*, n.display_name FROM player_saves s
      LEFT JOIN player_names n ON n.id = s.id WHERE s.id = ?`, id).toArray()[0];
    const session = !cookie && this.sql.exec('SELECT id FROM player_visits WHERE visit = ?', visitId).toArray()[0];
    let player = lookup(cookie) || lookup(session?.id || visitId);
    if (!player && opening && !action && typeof profile === 'string' && profile) {
      const remembered = this.sql.exec('SELECT id FROM player_names WHERE display_name = ?', profile).toArray()[0];
      if (remembered) player = lookup(remembered.id);
    }
    let id = player?.id || visitId;
    let local = snapshot(input.progress, now);
    let nickname = player?.display_name || '';
    const samePlayer = nickname === profile;

    // An old tab sees a newly selected cookie. Never attach that tab's save to the new hero.
    if (!samePlayer && (!opening || action)) return { error: 'profileChanged' };
    if (!samePlayer) local = null;
    if (action) {
      const name = typeof input.name === 'string' ? input.name.normalize('NFC').trim().replace(/\s+/gu, ' ') : '';
      if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,23}$/u.test(name)) return { error: 'profileInvalid' };
      const normalized = name.toLowerCase();
      const match = this.sql.exec('SELECT id FROM player_names WHERE nickname = ?', normalized).toArray()[0];
      if (action === 'select') {
        if (!match) return { error: 'profileMissing' };
        id = match.id;
        player = lookup(id);
        nickname = player.display_name;
        local = null;
      } else if (action === 'create' || (action === 'claim' && nickname && local)) {
        if (match) return { error: 'profileTaken' };
        // Only a guest's own save can seed a new named profile.
        if (nickname) {
          id = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+', '-').replaceAll('/', '_').slice(0, 43);
          player = null;
          if (action !== 'claim') local = null;
        }
        nickname = name;
        this.sql.exec('INSERT INTO player_names VALUES (?, ?, ?)', id, normalized, name);
        if (!local && !player) local = snapshot({ level: 0 }, now);
      } else return { error: 'profileInvalid' };
    }
    let recoveryId = player?.recovery_id || id;
    let progress = local;
    if (player) {
      const previous = snapshot(JSON.parse(player.progress), now);
      progress = !local || local.savedAt <= player.saved_at ? previous : rules.update(local, previous);
    } else if (opening && !action && !profile) {
      // Anonymous recovery remains a separate copy. Named profiles require an explicit choice.
      const backup = this.findByNetwork(network, now);
      const recovered = backup && snapshot(JSON.parse(backup.progress), now);
      if (recovered && (!local || JSON.stringify(local) === JSON.stringify(recovered))) {
        progress = recovered;
        recoveryId = backup.recovery_id;
      }
    }
    if (progress) {
      this.sql.exec(`INSERT INTO player_saves (id, recovery_id, network, seen_at, saved_at, progress)
        VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET
        network = excluded.network, seen_at = excluded.seen_at,
        saved_at = excluded.saved_at, progress = excluded.progress`,
      id, recoveryId, network ?? player?.network ?? null, network || !player ? now : player.seen_at,
      progress.savedAt, JSON.stringify(progress));
    }
    if (opening || action) {
      this.sql.exec('DELETE FROM player_visits WHERE seen_at < ?', now - 86400000);
      if (nickname) this.sql.exec('INSERT OR REPLACE INTO player_visits VALUES (?, ?, ?)', visitId, id, now);
    }
    let profiles;
    if (network && (opening || action)) {
      this.sql.exec('DELETE FROM player_networks WHERE seen_at < ?', now - networkRecoveryWindow);
      if (nickname) this.sql.exec('INSERT OR REPLACE INTO player_networks VALUES (?, ?, ?)', id, network, now);
      profiles = this.sql.exec(`SELECT display_name FROM player_networks JOIN player_names USING(id)
        WHERE network = ? ORDER BY seen_at DESC LIMIT 8`, network).toArray().map(row => row.display_name);
    }
    return { id, progress, profile: nickname, profiles };
  }
}
