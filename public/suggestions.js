(function () {
  'use strict';

  window.setupSuggestions = function (copy, gameLanguage) {
    var panel = document.getElementById('suggestions');
    var language = document.getElementById('suggestionLanguage');
    var mic = document.getElementById('suggestionMic');
    var editor = document.getElementById('suggestionText');
    var form = document.getElementById('suggestionForm');
    var submit = document.getElementById('suggestionSubmit');
    var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    var recognition;
    var accepted;
    var message = Recognition ? 'suggestionHelp' : 'suggestionUnavailable';
    var languageChosen = false;

    function render() {
      if (!languageChosen) language.value = gameLanguage() === 'ru' ? 'ru-RU' : 'en-US';
      document.getElementById('suggestionMicLabel').textContent = copy(recognition ? 'suggestionStop' : 'suggestionMic');
      document.getElementById('suggestionStatus').textContent = copy(message);
      editor.placeholder = copy('suggestionText');
      editor.readOnly = !!recognition;
      mic.disabled = !Recognition;
      mic.setAttribute('aria-pressed', String(!!recognition));
      submit.disabled = !!recognition || !editor.value.trim();
    }

    function stop(cancel) {
      if (!recognition) return;
      var session = recognition;
      if (!cancel) {
        try { session.stop(); } catch (error) { stop(true); }
        return;
      }
      recognition = null;
      editor.value = accepted;
      try { session.abort(); } catch (error) {}
      message = 'suggestionHelp';
      render();
    }

    function dictate() {
      if (recognition) {
        stop(false);
        return;
      }
      if (!Recognition) return;

      var session = new Recognition();
      var prefix = editor.value.trim();
      var resultMessage = 'suggestionNoSpeech';
      accepted = editor.value;
      session.lang = language.value;
      session.interimResults = true;
      recognition = session;
      message = 'suggestionListening';
      render();

      session.onresult = function (event) {
        if (recognition !== session) return;
        var finalWords = [];
        var draft = [];
        for (var i = 0; i < event.results.length; i++) {
          var phrase = event.results[i][0].transcript.trim();
          if (phrase) {
            draft.push(phrase);
            if (event.results[i].isFinal) finalWords.push(phrase);
          }
        }
        var head = prefix ? [prefix] : [];
        accepted = head.concat(finalWords).join(' ').slice(0, editor.maxLength);
        editor.value = head.concat(draft).join(' ').slice(0, editor.maxLength);
        if (finalWords.length) resultMessage = 'suggestionHelp';
      };
      session.onerror = function (event) {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') resultMessage = 'suggestionDenied';
        else if (event.error !== 'no-speech') resultMessage = 'suggestionUnavailable';
      };
      session.onend = function () {
        if (recognition !== session) return;
        recognition = null;
        editor.value = accepted;
        message = resultMessage;
        render();
      };
      try {
        session.start();
      } catch (error) {
        recognition = null;
        message = 'suggestionUnavailable';
        render();
      }
    }

    language.addEventListener('change', function () {
      languageChosen = true;
      stop(true);
    });
    mic.addEventListener('click', dictate);
    editor.addEventListener('input', render);
    form.addEventListener('submit', function (event) {
      if (recognition || !editor.value.trim()) {
        event.preventDefault();
        return;
      }
      message = 'suggestionReview';
      render();
    });
    panel.addEventListener('toggle', function () {
      if (!panel.open) stop(true);
    });

    return { render: render, close: function () { stop(true); } };
  };
})();
