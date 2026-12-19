(function () {
  'use strict';

  window.createGameProgress = function () {
    var key = 'simona-star-v1';
    var endpoint = '/api/progress';
    var available = /^https?:$/.test(window.location.protocol);
    var visit = available ? Array.from(window.crypto.getRandomValues(new Uint8Array(16)), function (byte) {
      return ('0' + byte.toString(16)).slice(-2);
    }).join('') : '';
    var profile = read(key + '-player') || '';
    var profiles = read(key + '-players') || [];
    var recent = [];
    var current = read(saveKey());
    var pending, sending, retry, switching;

    function read(name) {
      try { return JSON.parse(localStorage.getItem(name)); } catch (error) { return null; }
    }
    function write(name, value) {
      try { localStorage.setItem(name, JSON.stringify(value)); } catch (error) {}
    }
    function saveKey() { return profile ? key + ':' + profile : key; }
    function store(progress) {
      current = progress;
      write(saveKey(), progress);
    }
    function activate(result) {
      profile = result.profile || '';
      recent = result.profiles || [];
      profiles = Array.from(new Set([profile].concat(profiles))).filter(Boolean).slice(0, 12);
      write(key + '-player', profile);
      write(key + '-players', profiles);
      store(result.progress);
    }
    function payload(opening, action, name) {
      return JSON.stringify({ opening: opening, visit: visit, profile: profile,
        progress: action === 'claim' ? read(key) : current, action: action, name: name });
    }

    async function send(body, timeout, keepalive) {
      var controller = new AbortController();
      var limit = window.setTimeout(function () { controller.abort(); }, timeout);
      try {
        var result = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: body,
          signal: controller.signal,
          keepalive: keepalive
        });
        if (result.status === 404 || result.status === 405 || result.status === 501) available = false;
        return result.ok || result.status === 409 ? await result.json() : null;
      } catch (error) {
        return null;
      } finally {
        window.clearTimeout(limit);
      }
    }

    async function flush() {
      window.clearTimeout(retry);
      if (sending || !available || !pending || !navigator.onLine) return;
      var body = pending;
      sending = send(body, 6500, true);
      var result = await sending;
      sending = null;
      if (result) {
        if (pending === body) pending = null;
        if (pending) flush();
      } else if (available && navigator.onLine) {
        retry = window.setTimeout(flush, 5000);
      }
    }

    window.addEventListener('online', flush);
    window.addEventListener('pagehide', function () {
      if (available && pending && navigator.sendBeacon) {
        navigator.sendBeacon(endpoint, new Blob([pending], { type: 'application/json' }));
      }
    });

    return {
      load: async function () {
        if (!available) return current;
        var result = navigator.onLine ? await send(payload(true), 3500, false) : null;
        if (result && !result.error) activate(result);
        if (!result && available && current) {
          pending = payload(false);
          if (navigator.onLine) retry = window.setTimeout(flush, 5000);
        }
        return current;
      },
      profile: function () { return profile; },
      profiles: function () { return Array.from(new Set(profiles.concat(recent))); },
      hasGuest: function () { return !!(profile && read(key)); },
      change: async function (action, name) {
        if (switching) return;
        switching = true;
        // Retire outstanding writes before the server replaces the HttpOnly cookie.
        while (sending) await sending;
        if (pending && available) await flush();
        var result;
        if (!available) {
          name = name.trim().normalize('NFC').replace(/\s+/g, ' ');
          var found = profiles.find(function (item) { return item.toLowerCase() === name.toLowerCase(); });
          if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,23}$/u.test(name)) result = { error: 'profileInvalid' };
          else if (action !== 'select' && found) result = { error: 'profileTaken' };
          else if (action === 'select' && !found) result = { error: 'profileMissing' };
          else result = { profile: found || name, progress: found ? read(key + ':' + found) : action === 'claim' ? read(key) : profile ? null : current };
        } else if (!pending && navigator.onLine) {
          result = await send(payload(false, action, name), 7000, false);
        }
        if (!result || result.error || !result.profile) {
          switching = false;
          return result && result.error || 'profileOffline';
        }
        if ((!profile && action === 'create') || action === 'claim') write(key, null);
        activate(result);
        window.location.reload();
      },
      write: function (progress) {
        if (switching) return;
        window.gameRules.update(progress);
        var previous = current && Number.isSafeInteger(current.savedAt) ? current.savedAt : 0;
        store(Object.assign({}, progress, { savedAt: Math.max(Date.now(), previous + 1) }));
        if (available) {
          pending = payload(false);
          flush();
        }
      }
    };
  };
})();
