/**
 * ShieldProtect v5.0 (Selection & DevTools Only)
 * Frontend deterrence only.
 */
(function () {
  'use strict';

  if (window.__SHIELD_PROTECT_SELECT_DEVTOOLS__) return;
  window.__SHIELD_PROTECT_SELECT_DEVTOOLS__ = true;

  const CONFIG = {
    allowedDomains: [],
    reportEndpoint: '',

    blockSelection: true,
    blockContextMenu: true,
    blockDevToolsShortcuts: true,
    blockResizeBlackout: true,
    restoreDelay: 250
  };

  let overlay = null;
  let observer = null;
  let internalMutation = false;
  let blackoutTimer = null;

  // Domain validation
  if (CONFIG.allowedDomains.length) {
    const host = location.hostname.toLowerCase();

    const allowed = CONFIG.allowedDomains.some(domain => {
      domain = domain.toLowerCase();
      return host === domain || host.endsWith('.' + domain);
    });

    if (!allowed) {
      document.documentElement.textContent = '';
      throw new Error('ShieldProtect: Unauthorized domain');
    }
  }

  // Event reporting
  function report(eventName, details = '') {
    if (!CONFIG.reportEndpoint) return;

    try {
      const payload = JSON.stringify({
        event: eventName,
        details,
        timestamp: new Date().toISOString(),
        page: location.pathname,
        userAgent: navigator.userAgent
      });

      if (navigator.sendBeacon) {
        navigator.sendBeacon(CONFIG.reportEndpoint, payload);
      } else {
        fetch(CONFIG.reportEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true
        }).catch(() => {});
      }
    } catch (_) {}
  }

  // Inject selection & overlay styles
  function injectStyles() {
    if (document.getElementById('shield-protect-styles')) return;

    const style = document.createElement('style');
    style.id = 'shield-protect-styles';

    style.textContent = `
      ${
        CONFIG.blockSelection
          ? `
      html, body, body * {
        -webkit-user-select: none !important;
        user-select: none !important;
        -webkit-touch-callout: none !important;
      }

      input,
      textarea,
      select,
      [contenteditable="true"],
      [contenteditable=""],
      .shield-allow-select {
        -webkit-user-select: text !important;
        user-select: text !important;
        -webkit-touch-callout: default !important;
      }
      `
          : ''
      }

      #shield-blackout-overlay {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        z-index: 2147483647 !important;

        display: none;
        align-items: center;
        justify-content: center;
        flex-direction: column;

        box-sizing: border-box;
        padding: 24px;

        background: #000 !important;
        color: #fff !important;

        direction: rtl;
        text-align: center;
        font-family: system-ui, Tahoma, Arial, sans-serif;
      }

      #shield-blackout-overlay.active {
        display: flex !important;
      }

      #shield-blackout-overlay h2 {
        color: #ef4444;
        font-size: 24px;
        margin: 0 0 12px;
      }

      #shield-blackout-overlay p {
        color: #ddd;
        max-width: 460px;
        line-height: 1.8;
        font-size: 15px;
        margin: 0 0 20px;
      }

      #shield-restore-btn {
        border: 0;
        border-radius: 9px;
        padding: 10px 22px;
        background: #ef4444;
        color: #fff;
        font-size: 15px;
        font-weight: 700;
        cursor: pointer;
      }

      #shield-restore-btn:hover {
        background: #dc2626;
      }
    `;

    (document.head || document.documentElement).appendChild(style);
  }

  // Create overlay
  function createOverlay() {
    if (!document.body) return null;

    const existing = document.getElementById('shield-blackout-overlay');
    if (existing) {
      overlay = existing;
      return existing;
    }

    const el = document.createElement('div');
    el.id = 'shield-blackout-overlay';

    const title = document.createElement('h2');
    title.textContent = 'تم حجب العرض';

    const message = document.createElement('p');
    message.id = 'shield-blackout-message';
    message.textContent = 'فتح أدوات المطور أو عرض الكود غير مسموح.';

    const button = document.createElement('button');
    button.id = 'shield-restore-btn';
    button.type = 'button';
    button.textContent = 'العودة للموقع';
    button.addEventListener('click', hideBlackout);

    el.append(title, message, button);
    document.body.appendChild(el);

    overlay = el;
    return el;
  }

  function showBlackout(reason, eventName = 'DEVTOOLS_BLOCKED') {
    const el = createOverlay();
    if (!el) return;

    clearTimeout(blackoutTimer);
    const msg = el.querySelector('#shield-blackout-message');
    if (msg) msg.textContent = reason;

    el.classList.add('active');
    report(eventName, reason);
  }

  function hideBlackout() {
    const el = document.getElementById('shield-blackout-overlay');
    if (el) el.classList.remove('active');
  }

  function isEditable(target) {
    return !!(
      target &&
      target.closest &&
      target.closest(
        'input, textarea, select, [contenteditable="true"], [contenteditable=""], .shield-allow-select'
      )
    );
  }

  // Block selection
  if (CONFIG.blockSelection) {
    document.addEventListener(
      'selectstart',
      event => {
        if (!isEditable(event.target)) {
          event.preventDefault();
        }
      },
      true
    );
  }

  // Block context menu (prevents Inspect Element)
  if (CONFIG.blockContextMenu) {
    document.addEventListener(
      'contextmenu',
      event => {
        if (isEditable(event.target)) return;
        event.preventDefault();
        report('CONTEXT_MENU_BLOCKED');
      },
      true
    );
  }

  // DevTools & View Source shortcuts only
  function isDevToolsOrSourceShortcut(event) {
    if (!CONFIG.blockDevToolsShortcuts) return false;

    const key = String(event.key || '').toLowerCase();

    return (
      key === 'f12' ||
      (event.ctrlKey && key === 'u') ||
      (event.metaKey && event.altKey && key === 'u') ||
      (event.ctrlKey && event.shiftKey && ['i', 'j', 'c'].includes(key)) ||
      (event.metaKey && event.altKey && ['i', 'j', 'c'].includes(key))
    );
  }

  document.addEventListener(
    'keydown',
    event => {
      if (isDevToolsOrSourceShortcut(event)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        showBlackout(
          'تم رصد محاولة لفتح أدوات المطور أو عرض الكود.',
          'DEVTOOLS_SHORTCUT'
        );
      }
    },
    true
  );

  // Basic viewport-gap check for docked DevTools (optional)
  if (CONFIG.blockResizeBlackout) {
    window.addEventListener(
      'resize',
      () => {
        const widthGap = window.outerWidth - window.innerWidth;
        const heightGap = window.outerHeight - window.innerHeight;

        if (widthGap > 180 || heightGap > 180) {
          showBlackout(
            'تم رصد تغيير كبير في أبعاد النافذة مرتبط بأدوات المطور.',
            'DEVTOOLS_RESIZE'
          );
        } else {
          clearTimeout(blackoutTimer);
          blackoutTimer = window.setTimeout(hideBlackout, CONFIG.restoreDelay);
        }
      },
      { passive: true }
    );
  }

  // Protect overlay & styles from deletion
  function initObserver() {
    if (observer || !document.documentElement) return;

    observer = new MutationObserver(mutations => {
      if (internalMutation) return;

      let removed = false;
      for (const mutation of mutations) {
        for (const node of mutation.removedNodes) {
          if (
            node.nodeType === 1 &&
            ['shield-blackout-overlay', 'shield-protect-styles'].includes(node.id)
          ) {
            removed = true;
          }
        }
      }

      if (removed) {
        internalMutation = true;
        injectStyles();
        createOverlay();
        showBlackout(
          'تم رصد تعديل في عناصر الحماية.',
          'PROTECTION_DOM_CHANGE'
        );
        queueMicrotask(() => {
          internalMutation = false;
        });
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  function initialize() {
    injectStyles();
    createOverlay();
    initObserver();
    report('SHIELD_INITIALIZED', 'Select & DevTools mode');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})();