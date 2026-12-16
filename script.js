(function(){
  var views = document.querySelectorAll('[data-view]');
  var nav = document.getElementById('nav');
  var btn = document.getElementById('menu-btn');
  var ask = document.getElementById('ask');

  function closeMenu(){
    if (!nav || !btn) return;
    nav.classList.remove('open');
    btn.setAttribute('aria-expanded','false');
  }

  if (btn && nav) {
    btn.addEventListener('click', function(){
      var open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.querySelectorAll('a').forEach(function(a){
      a.addEventListener('click', closeMenu);
    });
    document.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && nav.classList.contains('open')) { closeMenu(); btn.focus(); }
    });
  }

  var baseTitle = document.title;
  var first = true;

  if (!views.length) return;

  function show(){
    var name = (location.hash || '#start').slice(1);
    if (name === 'oferta-kontenery') {
      location.replace('kontenery.html');
      return;
    }
    if (name === 'oferta-pogrzeby') {
      location.replace('https://pogrzeby-makarscy.pl/');
      return;
    }
    var found = false;
    views.forEach(function(v){ if (v.getAttribute('data-view') === name) found = true; });
    if (!found) name = 'start';
    views.forEach(function(v){ v.hidden = v.getAttribute('data-view') !== name; });
    var top = name.indexOf('harmonogram') === 0 ? 'harmonogramy' : name.indexOf('oferta') === 0 ? 'oferta' : name;
    if (nav) {
      nav.querySelectorAll('a').forEach(function(a){
        if (a.getAttribute('data-nav') === top) a.setAttribute('aria-current','page');
        else a.removeAttribute('aria-current');
      });
    }
    if (ask) ask.hidden = name.indexOf('oferta-') !== 0;
    closeMenu();
    window.scrollTo({top:0, left:0, behavior:'instant'});
    var current = document.querySelector('[data-view="' + name + '"]');
    var h = current && current.querySelector('h1, h2.h1');
    document.title = (name === 'start' || !h) ? baseTitle : h.textContent + ' - ZUK Makarski';
    if (!first && h) {
      h.setAttribute('tabindex','-1');
      h.focus({preventScroll:true});
    }
    first = false;
  }

  window.addEventListener('hashchange', show);
  show();
})();
