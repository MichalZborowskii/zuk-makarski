(function () {
  'use strict';

  var STORAGE_KEY = 'zuk_consent_v1';
  var CONSENT_VERSION = 1;
  var MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;

  function normalizePrefs(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    return {
      analytics: !!src.analytics,
      marketing: !!src.marketing,
      personalization: !!src.personalization
    };
  }

  function readConsent() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== CONSENT_VERSION || !parsed.preferences || typeof parsed.preferences !== 'object') {
        window.localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      if (typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
        window.localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return {
        version: CONSENT_VERSION,
        timestamp: parsed.timestamp || '',
        expiresAt: parsed.expiresAt,
        preferences: normalizePrefs(parsed.preferences)
      };
    } catch (e) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch (err) {}
      return null;
    }
  }

  function pushConsentUpdate(prefs) {
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function () {
        window.dataLayer.push(arguments);
      };
    }
    window.gtag('consent', 'update', {
      analytics_storage: prefs.analytics ? 'granted' : 'denied',
      ad_storage: prefs.marketing ? 'granted' : 'denied',
      ad_user_data: prefs.marketing ? 'granted' : 'denied',
      ad_personalization: prefs.marketing ? 'granted' : 'denied',
      personalization_storage: prefs.personalization ? 'granted' : 'denied'
    });
    window.dataLayer.push({
      event: 'consent_update',
      consent_analytics: !!prefs.analytics,
      consent_marketing: !!prefs.marketing,
      consent_personalization: !!prefs.personalization
    });
  }

  function expireCookie(name) {
    var host = window.location.hostname;
    var parts = host ? host.split('.') : [];
    var domains = [''];
    if (host) {
      domains.push(host, '.' + host);
      if (parts.length >= 2) {
        var root = parts.slice(-2).join('.');
        domains.push(root, '.' + root);
      }
    }
    var past = 'Thu, 01 Jan 1970 00:00:00 GMT';
    for (var i = 0; i < domains.length; i++) {
      var dom = domains[i] ? '; domain=' + domains[i] : '';
      document.cookie = name + '=; expires=' + past + '; Max-Age=0; path=/' + dom + '; SameSite=Lax';
    }
  }

  function clearTrackingCookies(prefs) {
    if (!document.cookie) return;
    var list = document.cookie.split(';');
    for (var i = 0; i < list.length; i++) {
      var eq = list[i].indexOf('=');
      var name = (eq > -1 ? list[i].slice(0, eq) : list[i]).trim();
      if (!name) continue;
      if (!prefs.analytics && /^(_ga|_gid|_gat)/.test(name)) {
        expireCookie(name);
      }
      if (!prefs.marketing && /^(_gcl_|_gac_)/.test(name)) {
        expireCookie(name);
      }
    }
  }

  function isLegalPage() {
    var path = (window.location.pathname || '').toLowerCase();
    return (
      path.endsWith('/polityka-prywatnosci.html') ||
      path.endsWith('polityka-prywatnosci.html') ||
      path.endsWith('/polityka-prywatnosci')
    );
  }

  function setPageLocked(locked) {
    var action = locked ? 'add' : 'remove';
    document.documentElement.classList[action]('cm-locked');
    if (document.body) {
      document.body.classList[action]('cm-locked');
    }
    var targets = document.querySelectorAll('header, main, footer, .fab-call');
    for (var i = 0; i < targets.length; i++) {
      if (locked) {
        targets[i].setAttribute('inert', '');
      } else {
        targets[i].removeAttribute('inert');
      }
    }
  }

  var ui = null;
  var lastFocused = null;

  function buildUI() {
    if (ui) return ui;

    var banner = document.createElement('div');
    banner.className = 'cm-banner';
    banner.id = 'cm-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-modal', 'true');
    banner.setAttribute('aria-labelledby', 'cm-banner-title');
    banner.hidden = true;
    banner.innerHTML =
      '<div class="cm-banner-backdrop"></div>' +
      '<div class="cm-banner-card">' +
        '<div class="cm-banner-head">' +
          '<div class="cm-banner-ico" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24">' +
              '<path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/>' +
              '<path d="M8.5 8.5v.01M16 15.5v.01M12 12v.01M11 17v.01M7 14v.01"/>' +
            '</svg>' +
          '</div>' +
          '<div>' +
            '<h2 id="cm-banner-title" class="cm-title">Pliki cookies i prywatność</h2>' +
            '<p class="cm-desc">Używamy plików cookies, aby zapewnić działanie strony, analizować ruch (Google Analytics 4) i mierzyć skuteczność reklam (Google Ads). Masz pełny wpływ na swoje zgody. <a href="polityka-prywatnosci.html">Polityka prywatności</a></p>' +
          '</div>' +
        '</div>' +
        '<div class="cm-banner-actions">' +
          '<div class="cm-banner-row">' +
            '<button type="button" class="cm-btn cm-btn-primary" data-cm-action="accept">Akceptuj wszystkie</button>' +
            '<button type="button" class="cm-btn cm-btn-secondary" data-cm-action="reject">Odrzuć wszystkie</button>' +
          '</div>' +
          '<button type="button" class="cm-btn cm-btn-link" data-cm-action="customize">Dostosuj ustawienia</button>' +
        '</div>' +
      '</div>';

    var modal = document.createElement('div');
    modal.className = 'cm-modal';
    modal.id = 'cm-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'cm-modal-title');
    modal.hidden = true;
    modal.innerHTML =
      '<div class="cm-modal-backdrop" data-cm-action="close"></div>' +
      '<div class="cm-modal-card">' +
        '<button type="button" class="cm-modal-close" aria-label="Zamknij" data-cm-action="close">&times;</button>' +
        '<h2 id="cm-modal-title">Ustawienia plików cookies</h2>' +
        '<p class="cm-modal-lead">Wybierz, na jakie kategorie plików cookies wyrażasz zgodę. Niezbędne pliki cookies są wymagane do prawidłowego działania strony i zapamiętania Twojego wyboru.</p>' +
        '<div class="cm-list">' +
          '<div class="cm-row cm-row-locked">' +
            '<div class="cm-row-text">' +
              '<strong>Niezbędne techniczne</strong>' +
              '<span>Wymagane do działania strony i zapisania ustawień zgód.</span>' +
            '</div>' +
            '<label class="cm-switch">' +
              '<input type="checkbox" role="switch" checked disabled aria-label="Niezbędne techniczne">' +
              '<span class="cm-slider" aria-hidden="true"></span>' +
            '</label>' +
          '</div>' +
          '<label class="cm-row" for="cm-opt-analytics">' +
            '<div class="cm-row-text">' +
              '<strong>Analityczne (Google Analytics)</strong>' +
              '<span>Pomagają nam zrozumieć, jak odwiedzający korzystają ze strony.</span>' +
            '</div>' +
            '<span class="cm-switch">' +
              '<input type="checkbox" role="switch" id="cm-opt-analytics">' +
              '<span class="cm-slider" aria-hidden="true"></span>' +
            '</span>' +
          '</label>' +
          '<label class="cm-row" for="cm-opt-marketing">' +
            '<div class="cm-row-text">' +
              '<strong>Marketingowe (Google Ads)</strong>' +
              '<span>Służą do pomiaru skuteczności kampanii reklamowych i dopasowania przekazu.</span>' +
            '</div>' +
            '<span class="cm-switch">' +
              '<input type="checkbox" role="switch" id="cm-opt-marketing">' +
              '<span class="cm-slider" aria-hidden="true"></span>' +
            '</span>' +
          '</label>' +
          '<label class="cm-row" for="cm-opt-personalization">' +
            '<div class="cm-row-text">' +
              '<strong>Personalizacja</strong>' +
              '<span>Pozwalają dostosować wybrane elementy strony do Twoich preferencji.</span>' +
            '</div>' +
            '<span class="cm-switch">' +
              '<input type="checkbox" role="switch" id="cm-opt-personalization">' +
              '<span class="cm-slider" aria-hidden="true"></span>' +
            '</span>' +
          '</label>' +
        '</div>' +
        '<div class="cm-modal-actions">' +
          '<button type="button" class="cm-btn cm-btn-primary" data-cm-action="save">Zapisz wybór</button>' +
          '<button type="button" class="cm-btn cm-btn-secondary" data-cm-action="accept">Akceptuj wszystkie</button>' +
          '<button type="button" class="cm-btn cm-btn-secondary" data-cm-action="reject">Odrzuć wszystkie</button>' +
        '</div>' +
      '</div>';

    var fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'cm-fab';
    fab.id = 'cm-fab';
    fab.setAttribute('aria-label', 'Ustawienia cookies');
    fab.setAttribute('title', 'Ustawienia cookies');
    fab.hidden = true;
    fab.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/>' +
        '<path d="M8.5 8.5v.01M16 15.5v.01M12 12v.01M11 17v.01M7 14v.01"/>' +
      '</svg>';

    document.body.appendChild(banner);
    document.body.appendChild(modal);
    document.body.appendChild(fab);

    ui = {
      banner: banner,
      modal: modal,
      fab: fab,
      acceptBtn: banner.querySelector('[data-cm-action="accept"]'),
      closeBtn: modal.querySelector('.cm-modal-close'),
      optAnalytics: modal.querySelector('#cm-opt-analytics'),
      optMarketing: modal.querySelector('#cm-opt-marketing'),
      optPersonalization: modal.querySelector('#cm-opt-personalization')
    };

    banner.addEventListener('click', handleActionClick);
    modal.addEventListener('click', handleActionClick);
    fab.addEventListener('click', openModal);

    return ui;
  }

  function showBanner() {
    var nodes = buildUI();
    nodes.banner.hidden = false;
    nodes.fab.hidden = true;
    setPageLocked(true);
    if (nodes.acceptBtn && typeof nodes.acceptBtn.focus === 'function') {
      nodes.acceptBtn.focus({ preventScroll: true });
    }
  }

  function hideBanner() {
    if (!ui) return;
    ui.banner.hidden = true;
  }

  function syncFab() {
    var nodes = buildUI();
    var hasConsent = readConsent() !== null;
    nodes.fab.hidden = !hasConsent;
  }

  function openModal() {
    var nodes = buildUI();
    var current = readConsent();
    var prefs = current ? current.preferences : { analytics: false, marketing: false, personalization: false };
    nodes.optAnalytics.checked = !!prefs.analytics;
    nodes.optMarketing.checked = !!prefs.marketing;
    nodes.optPersonalization.checked = !!prefs.personalization;
    lastFocused = document.activeElement;
    nodes.modal.hidden = false;
    setPageLocked(true);
    nodes.closeBtn.focus({ preventScroll: true });
  }

  function closeModal() {
    if (!ui || ui.modal.hidden) return;
    ui.modal.hidden = true;
    if (readConsent() !== null || isLegalPage()) {
      setPageLocked(false);
      if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused) && !ui.banner.contains(lastFocused)) {
        lastFocused.focus();
      }
    } else {
      setPageLocked(true);
      if (ui.acceptBtn && typeof ui.acceptBtn.focus === 'function') {
        ui.acceptBtn.focus({ preventScroll: true });
      }
    }
    lastFocused = null;
  }

  function saveConsent(rawPrefs) {
    var prefs = normalizePrefs(rawPrefs);
    var now = Date.now();
    var payload = {
      version: CONSENT_VERSION,
      timestamp: new Date(now).toISOString(),
      expiresAt: now + MAX_AGE_MS,
      preferences: prefs
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {}
    pushConsentUpdate(prefs);
    clearTrackingCookies(prefs);
    hideBanner();
    if (ui) {
      ui.modal.hidden = true;
    }
    setPageLocked(false);
    syncFab();
    if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused) && (!ui || !ui.banner.contains(lastFocused))) {
      lastFocused.focus();
    }
    lastFocused = null;
    return payload;
  }

  function handleActionClick(e) {
    var target = e.target.closest('[data-cm-action]');
    if (!target) return;
    var action = target.getAttribute('data-cm-action');
    if (action === 'accept') {
      saveConsent({ analytics: true, marketing: true, personalization: true });
    } else if (action === 'reject') {
      saveConsent({ analytics: false, marketing: false, personalization: false });
    } else if (action === 'customize') {
      openModal();
    } else if (action === 'save') {
      var nodes = buildUI();
      saveConsent({
        analytics: nodes.optAnalytics.checked,
        marketing: nodes.optMarketing.checked,
        personalization: nodes.optPersonalization.checked
      });
    } else if (action === 'close') {
      closeModal();
    }
  }

  function init() {
    buildUI();
    var existing = readConsent();
    if (existing) {
      clearTrackingCookies(existing.preferences);
      hideBanner();
      setPageLocked(false);
      syncFab();
    } else if (!isLegalPage()) {
      showBanner();
    } else {
      setPageLocked(false);
    }

    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-cookie-settings]')) {
        e.preventDefault();
        openModal();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && ui && !ui.modal.hidden) {
        closeModal();
      }
    });
  }

  window.pmConsent = {
    openSettings: openModal,
    getConsent: readConsent,
    save: saveConsent
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
