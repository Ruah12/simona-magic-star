(function () {
  'use strict';

  window.setupSuggestions = function (copy, gameLanguage) {
    var panel = document.getElementById('suggestions');
    var language = document.getElementById('suggestionLanguage');
    var mic = document.getElementById('suggestionMic');
    var editor = document.getElementById('suggestionText');
    var form = document.getElementById('suggestionForm');
    var submit = document.getElementById('suggestionSubmit');
    var status = document.getElementById('suggestionStatus');
    var tickets = document.getElementById('suggestionTickets');
    var keyboard = document.getElementById('suggestionKeyboard');
    var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    var capture;
    var sending = false;
    var submission;
    var message = Recognition ? '' : 'suggestionUnavailable';
    var languageKey = 'simona-dictation-language';
    var preferredLanguage;
    var fallbackMessages = ['suggestionNoSpeech', 'suggestionNoAudio', 'suggestionDenied', 'suggestionNetwork', 'suggestionUnavailable'];
    try { preferredLanguage = localStorage.getItem(languageKey); } catch (error) {}
    if (preferredLanguage !== 'ru-RU' && preferredLanguage !== 'en-US') preferredLanguage = null;

    function defaultLanguage() {
      return gameLanguage() === 'ru' || /^ru\b/i.test(navigator.language || '') ? 'ru-RU' : 'en-US';
    }

    function render() {
      language.value = capture ? capture.language : preferredLanguage || defaultLanguage();
      var micLabel = capture ? 'suggestionStop' : (Recognition ? 'suggestionMic' : 'suggestionKeyboard');
      document.getElementById('suggestionMicLabel').textContent = copy(micLabel);
      status.textContent = message ? copy(message, { language: language.options[language.selectedIndex].textContent }) : '';
      tickets.hidden = message !== 'suggestionQueued';
      keyboard.hidden = !Recognition || !!capture || fallbackMessages.indexOf(message) < 0;
      editor.placeholder = copy('suggestionText');
      editor.readOnly = !!capture || sending;
      mic.disabled = sending || !!(capture && capture.stopping);
      mic.setAttribute('aria-pressed', String(!!capture));
      submit.disabled = !!capture || sending || !editor.value.trim();
    }

    function dictatedText(current) {
      return current.draft ? [current.original.trim(), current.draft].filter(Boolean).join(' ').slice(0, editor.maxLength) : current.original;
    }

    function finish(current, reason) {
      if (capture !== current) return;
      capture = null;
      editor.value = dictatedText(current);
      message = current.draft ? 'suggestionCaptured' : reason;
      render();
    }

    function stop() {
      if (!capture) return;
      var current = capture;
      finish(current, '');
      try { current.session.abort(); } catch (error) {}
    }

    function useKeyboard() {
      message = 'suggestionKeyboardHelp';
      render();
      editor.focus();
    }

    function missingSpeech(current) {
      return current && current.audioStarted ? 'suggestionNoSpeech' : 'suggestionNoAudio';
    }

    function speechError(current, error) {
      if (error === 'not-allowed' || error === 'service-not-allowed' || error === 'NotAllowedError') return 'suggestionDenied';
      if (error === 'audio-capture' || error === 'NotFoundError') return 'suggestionNoAudio';
      if (error === 'network') return 'suggestionNetwork';
      if (error === 'no-speech') return missingSpeech(current);
      return 'suggestionUnavailable';
    }

    function dictate() {
      if (sending) return;
      if (!Recognition) { useKeyboard(); return; }
      if (capture) {
        var recording = capture;
        recording.stopping = true;
        message = 'suggestionFinishing';
        render();
        try { recording.session.stop(); } catch (error) { finish(recording, missingSpeech(recording)); }
        return;
      }

      var session;
      try { session = new Recognition(); }
      catch (error) { message = speechError(null, error.name); render(); return; }
      var current = { session: session, original: editor.value, draft: '', language: language.value, audioStarted: false, stopping: false };
      session.lang = current.language;
      session.continuous = true;
      session.interimResults = true;
      capture = current;
      message = 'suggestionConnecting';
      render();

      function listening() {
        if (capture !== current) return;
        current.audioStarted = true;
        if (!current.stopping) {
          message = 'suggestionListening';
          render();
        }
      }

      session.onaudiostart = listening;
      session.onsoundstart = listening;
      session.onspeechstart = listening;
      session.onresult = function (event) {
        if (capture !== current) return;
        var phrases = [];
        for (var i = 0; i < event.results.length; i++) {
          var phrase = event.results[i][0].transcript.trim();
          if (phrase) phrases.push(phrase);
        }
        if (phrases.length) current.draft = phrases.join(' ');
        editor.value = dictatedText(current);
        listening();
      };
      session.onerror = function (event) {
        finish(current, speechError(current, event.error));
      };
      session.onend = function () {
        finish(current, missingSpeech(current));
      };
      try {
        session.start();
      } catch (error) {
        finish(current, speechError(current, error.name));
      }
    }

    language.addEventListener('change', function () {
      preferredLanguage = language.value;
      try { localStorage.setItem(languageKey, preferredLanguage); } catch (error) {}
      stop();
      render();
    });
    mic.addEventListener('click', dictate);
    keyboard.addEventListener('click', useKeyboard);
    editor.addEventListener('input', render);
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      var suggestion = editor.value.trim();
      if (sending || capture || !suggestion) return;
      sending = true;
      message = 'suggestionSending';
      render();
      try {
        if (!submission || submission.suggestion !== suggestion) {
          submission = { id: window.crypto.randomUUID(), suggestion: suggestion };
        }
        var response = await fetch('/api/suggestions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(submission)
        });
        if (response.status === 202) {
          submission = null;
          editor.value = '';
          message = 'suggestionQueued';
        } else {
          message = response.status === 429 ? 'suggestionTryLater' : 'suggestionFailed';
        }
      } catch (error) {
        message = 'suggestionFailed';
      } finally {
        sending = false;
        render();
      }
    });
    panel.addEventListener('toggle', function () {
      if (!panel.open) stop();
    });

    return { render: render, close: stop };
  };
})();
