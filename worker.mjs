import { DurableObject } from 'cloudflare:workers';
export { PlayerSaves } from './player-saves.mjs';

const suggestionsPath = '/api/suggestions';
const queuePath = `${suggestionsPath}/pending`;
const progressPath = '/api/progress';
const requestId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const githubIssuer = 'https://token.actions.githubusercontent.com';
const githubAudience = 'https://simona-magic-star.ruahji.workers.dev/api/suggestions/pending';
const githubRepository = 'Ruah12/simona-magic-star';
const githubBranch = 'refs/heads/main';
const githubWorkflow = `${githubRepository}/.github/workflows/game-suggestion-tickets.yml@${githubBranch}`;

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readJson(request) {
  if (!request.headers.get('Content-Type')?.match(/^application\/json(?:\s*;|$)/i) || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(body + decoder.decode());
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  }
}

async function syncProgress(request, env, origin) {
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (request.headers.get('Origin') !== origin) return json({ error: 'forbidden' }, 403);
  const input = await readJson(request);
  if (typeof input?.opening !== 'boolean' || typeof input.visit !== 'string' || !/^[a-f0-9]{32}$/.test(input.visit)) {
    return json({ error: 'invalid save' }, 400);
  }

  const ip = request.headers.get('CF-Connecting-IP');
  const { success } = await env.PROGRESS_RATE.limit({ key: ip || 'local' });
  if (!success) return json({ error: 'rate limit' }, 429);

  const secure = origin.startsWith('https://');
  const name = secure ? '__Host-simona-player' : 'simona-player';
  const cookies = (request.headers.get('Cookie') || '').split(';').map(cookie => cookie.trim());
  const value = cookies.find(cookie => cookie.startsWith(`${name}=`))?.slice(name.length + 1);
  const cookie = /^[A-Za-z0-9_-]{43}$/.test(value || '') ? value : null;
  const { id, ...result } = await env.PLAYER_SAVES.getByName('game-progress').sync(cookie, input.visit, ip, input);
  if (result.error) return json(result, 409);
  const response = json(result);
  if (input.opening || input.action || !cookie) {
    response.headers.set('Set-Cookie', `${name}=${id}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
  }
  return response;
}

function unbase64(part) {
  return Uint8Array.from(atob(part.replaceAll('-', '+').replaceAll('_', '/')), byte => byte.charCodeAt(0));
}

async function fromGithubWorkflow(request) {
  const bearer = request.headers.get('Authorization');
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(bearer || '')?.[1];
  if (!token || token.length > 8192) return false;

  try {
    const [headerPart, claimPart, signature] = token.split('.');
    const decoder = new TextDecoder();
    const header = JSON.parse(decoder.decode(unbase64(headerPart)));
    const claims = JSON.parse(decoder.decode(unbase64(claimPart)));
    const now = Date.now() / 1000;
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' ||
        claims.iss !== githubIssuer || claims.aud !== githubAudience ||
        claims.repository !== githubRepository || claims.repository_id !== '1492847122' ||
        claims.ref !== githubBranch || claims.workflow_ref !== githubWorkflow ||
        typeof claims.exp !== 'number' || now >= claims.exp ||
        typeof claims.nbf !== 'number' || now < claims.nbf - 5) return false;

    const response = await fetch(`${githubIssuer}/.well-known/jwks`, { cf: { cacheTtl: 60 } });
    if (!response.ok) return false;
    const { keys } = await response.json();
    const key = keys.find(key => key.kid === header.kid && key.kty === 'RSA');
    if (!key) return false;
    const rsa = await crypto.subtle.importKey('jwk', key, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', rsa, unbase64(signature), new TextEncoder().encode(`${headerPart}.${claimPart}`));
  } catch {
    return false;
  }
}

export class SuggestionQueue extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS suggestions (
      id TEXT PRIMARY KEY, suggestion TEXT NOT NULL, submitted INTEGER NOT NULL, published INTEGER
    )`);
  }

  submit(id, suggestion) {
    const now = Date.now();
    this.sql.exec('DELETE FROM suggestions WHERE published < ?', now - 7 * 86400000);
    if (this.sql.exec('SELECT id FROM suggestions WHERE id = ?', id).toArray().length) return true;
    const { count } = this.sql.exec('SELECT COUNT(*) AS count FROM suggestions WHERE published IS NULL OR submitted >= ?', now - 86400000).one();
    if (count >= 50) return false;
    this.sql.exec('INSERT INTO suggestions (id, suggestion, submitted) VALUES (?, ?, ?)', id, suggestion, now);
    return true;
  }

  pending() {
    return this.sql.exec('SELECT id, suggestion, submitted FROM suggestions WHERE published IS NULL ORDER BY rowid LIMIT 10').toArray();
  }

  complete(id) {
    this.sql.exec("UPDATE suggestions SET suggestion = '', published = ? WHERE id = ? AND published IS NULL", Date.now(), id);
  }
}

export default {
  async fetch(request, env) {
    const { origin, pathname } = new URL(request.url);
    if (pathname === progressPath) return syncProgress(request, env, origin);
    if (pathname !== suggestionsPath && pathname !== queuePath) return env.ASSETS.fetch(request);
    const queue = env.SUGGESTIONS.getByName('game-suggestions');

    if (pathname === suggestionsPath && request.method === 'POST') {
      if (request.headers.get('Origin') !== origin) return json({ error: 'forbidden' }, 403);
      const input = await readJson(request);
      const suggestion = typeof input?.suggestion === 'string' ? input.suggestion.trim() : '';
      if (typeof input?.id !== 'string' || !requestId.test(input.id) || !suggestion || suggestion.length > 1000) {
        return json({ error: 'invalid suggestion' }, 400);
      }
      const ip = request.headers.get('CF-Connecting-IP') || 'local';
      const { success } = await env.SUGGESTION_RATE.limit({ key: ip });
      if (!success) return json({ error: 'rate limit' }, 429);
      if (!await queue.submit(input.id, suggestion)) return json({ error: 'queue limit' }, 429);
      return json({ accepted: true }, 202);
    }

    if (pathname === queuePath && (request.method === 'GET' || request.method === 'PUT')) {
      if (!await fromGithubWorkflow(request)) return json({ error: 'unauthorized' }, 401);
      if (request.method === 'GET') return json(await queue.pending());
      const input = await readJson(request);
      if (typeof input?.id !== 'string' || !requestId.test(input.id)) return json({ error: 'invalid id' }, 400);
      await queue.complete(input.id);
      return json({ completed: true });
    }

    return json({ error: 'method not allowed' }, 405);
  }
};
