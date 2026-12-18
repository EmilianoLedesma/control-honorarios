/* Tema de la app: "auto" sigue al sistema; "claro" y "oscuro" lo fuerzan. Se guarda solo en este navegador. */
(function () {
  var KEY = 'tema';
  function leer() { try { var t = localStorage.getItem(KEY); return t === 'claro' || t === 'oscuro' ? t : 'auto'; } catch (e) { return 'auto'; } }
  function aplicar(t) {
    var r = document.documentElement;
    if (t === 'claro') r.setAttribute('data-tema', 'light'); else if (t === 'oscuro') r.setAttribute('data-tema', 'dark'); else r.removeAttribute('data-tema');
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) {
      var m = metas[i], oscuro = /dark/.test(m.getAttribute('media') || '');
      if (t === 'auto') m.removeAttribute('data-off'); else m.setAttribute('data-off', (t === 'oscuro') === oscuro ? '' : '1');
      m.disabled = t !== 'auto' && (t === 'oscuro') !== oscuro;
    }
  }
  window.Tema = {
    get: leer,
    set: function (t) { try { if (t === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch (e) {} aplicar(t); }
  };
  aplicar(leer());
})();
