(function(){
  var views = document.querySelectorAll('[data-view]');
  var nav = document.getElementById('nav');
  var btn = document.getElementById('menu-btn');
  function show(){
    var name = (location.hash || '#start').slice(1);
    var found = false;
    views.forEach(function(v){ if (v.getAttribute('data-view') === name) found = true; });
    if (!found) name = 'start';
    views.forEach(function(v){ v.hidden = v.getAttribute('data-view') !== name; });
    var top = name.indexOf('harmonogram') === 0 ? 'harmonogramy' : name.indexOf('oferta') === 0 ? 'oferta' : name;
    nav.querySelectorAll('a').forEach(function(a){
      if (a.getAttribute('data-nav') === top) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
    });
    document.getElementById('ask').hidden = name.indexOf('oferta-') !== 0;
    nav.classList.remove('open');
    btn.setAttribute('aria-expanded','false');
    window.scrollTo(0,0);
  }
  btn.addEventListener('click', function(){
    var open = nav.classList.toggle('open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  window.addEventListener('hashchange', show);
  show();
})();
