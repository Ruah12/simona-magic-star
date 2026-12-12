(function () {
  'use strict';

  window.createGameProgress = function () {
    var key = 'simona-star-v1';
    var endpoint = '/api/progress';
    var available = /^https?:$/.test(window.location.protocol);
    var visit = available ? Array.from(window.crypto.getRandomValues(new Uint8Array(16)), function (byte) {
      return ('0' + byte.toString(16)).slice(-2);
    }).join('') : '';
    var current = null;
    var pending;
    var sending = false;
    var retry;

    try { current = JSON.parse(localStorage.getItem(key)); } catch (error) {}

    function store(progress) {
      current = progress;
      try { localStorage.setItem(key, JSON.stringify(progress)); } catch (error) {}
    }

    function payload(opening) {
      return JSON.stringify({ opening: opening, visit: visit, progress: current });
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
        return result.ok ? await result.json() : null;
      } catch (error) {
        return null;
      } finally {
        window.clearTimeout(limit);
      }
    }

    async function flush() {
      window.clearTimeout(retry);
      if (sending || !available || !pending || !navigator.onLine) return;
      sending = true;
      var body = pending;
      var result = await send(body, 6500, true);
      sending = false;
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
        var result = navigator.onLine ? await send(payload(true), 2200, false) : null;
        if (result && result.progress) store(result.progress);
        if (!result && available && current) {
          pending = payload(false);
          if (navigator.onLine) retry = window.setTimeout(flush, 5000);
        }
        return current;
      },
      write: function (progress) {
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
