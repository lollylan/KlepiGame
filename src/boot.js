// Fängt Startfehler ab, die vor dem eigentlichen Programm auftreten. Häufigste Ursache nach einer Änderung:
// Der Browser mischt alte Dateien aus seinem Zwischenspeicher mit neuen. Dann einmal alles frisch holen und
// neu laden. Hilft das nicht, erscheint eine Meldung statt einer endlosen Ladeanzeige.
// Kein Modul, damit es auch dann läuft, wenn die Module nicht zusammenpassen.
(function () {
  var KEY = 'roboter-quartal:neu-geladen';
  var busy = false;

  function lastTry() {
    try { return Number(sessionStorage.getItem(KEY)) || 0; } catch { return Date.now(); } // ohne Speicher kein Versuch, sonst droht eine Schleife
  }

  addEventListener('error', function (event) {
    var loading = document.getElementById('loading');
    if (busy || !loading || loading.hidden || location.protocol === 'file:') return;
    busy = true;
    if (Date.now() - lastTry() > 30000) {
      sessionStorage.setItem(KEY, Date.now());
      var files = performance.getEntriesByType('resource').map(function (r) { return r.name; })
        .filter(function (url) { return url.startsWith(location.origin + '/'); });
      Promise.allSettled(files.map(function (url) { return fetch(url, { cache: 'reload' }); })).then(function () { location.reload(); });
      return;
    }
    loading.hidden = true;
    var box = document.getElementById('error');
    box.hidden = false;
    box.querySelector('pre').textContent = 'Einige Dateien passen nicht zusammen oder fehlen.\nBitte mit Strg+F5 neu laden.\n\n'
      + (event.message || 'Nicht geladen: ' + (event.target && event.target.src || 'unbekannte Datei'));
  }, true);
})();
