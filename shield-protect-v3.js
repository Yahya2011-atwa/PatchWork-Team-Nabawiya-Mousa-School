
/**
 * ShieldProtect v5.0
 * Combined protection layer
 * Frontend deterrence only.
 * Cannot guarantee OS-level screenshot blocking.
 */
(function () {
  'use strict';

  if (window.__SHIELD_PROTECT_V5__) return;
  window.__SHIELD_PROTECT_V5__ = true;

  const CONFIG = {
    allowedDomains: [],
    reportEndpoint: '',

    protectImages: true,
    blockContextMenu: true,
    blockCopy: true,
    blockCommonShortcuts: true,

    blackoutOnTabSwitch: true,
    blackoutOnWindowBlur: true,
    blackoutOnPrint: true,
    blackoutOnResize: true,

    blockModifierKeys: true,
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
        navigator.sendBeacon(
          CONFIG.reportEndpoint,
          payload
        );
      } else {
        fetch(CONFIG.reportEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: payload,
          keepalive: true
        }).catch(() => {});
      }
    } catch (_) {}
  }

  // Inject protection styles
  function injectStyles() {
    if (document.getElementById('shield-protect-styles')) {
      return;
    }

    const style = document.createElement('style');
    style.id = 'shield-protect-styles';

    style.textContent = `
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

      img, video, canvas {
        -webkit-user-drag: none !important;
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

        font-family:
          system-ui,
          Tahoma,
          Arial,
          sans-serif;
      }

      #shield-blackout-overlay.active {
        display: flex !important;
      }

      #shield-blackout-icon {
        width: 112px;
        height: 112px;
        max-width: 30vw;
        margin-bottom: 22px;

        filter:
          drop-shadow(
            0 0 18px rgba(239, 68, 68, .22)
          );
      }

      #shield-blackout-overlay h2 {
        color: #ef4444;
        font-size: 25px;
        margin: 0 0 14px;
      }

      #shield-blackout-overlay p {
        color: #ddd;
        max-width: 480px;
        line-height: 1.8;
        font-size: 15px;
        margin: 0 0 22px;
      }

      #shield-restore-btn {
        border: 0;
        border-radius: 9px;
        padding: 11px 24px;

        background: #ef4444;
        color: #fff;

        font-size: 15px;
        font-weight: 700;

        cursor: pointer;
      }

      #shield-restore-btn:hover {
        background: #dc2626;
      }

      @media (max-width: 480px) {
        #shield-blackout-icon {
          width: 90px;
          height: 90px;
        }

        #shield-blackout-overlay h2 {
          font-size: 21px;
        }

        #shield-blackout-overlay p {
          font-size: 14px;
        }
      }

      @media print {
        html, body {
          visibility: hidden !important;
          background: #000 !important;
        }

        #shield-blackout-overlay {
          visibility: visible !important;
          display: flex !important;
        }
      }
    `;

    (document.head || document.documentElement)
      .appendChild(style);
  }

  // Create blackout overlay
  function createOverlay() {
    if (!document.body) return null;

    let el = document.getElementById(
      'shield-blackout-overlay'
    );

    if (el) {
      overlay = el;
      return el;
    }

    el = document.createElement('div');
    el.id = 'shield-blackout-overlay';

    // Professional prohibition icon
    const icon = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'svg'
    );

    icon.setAttribute('id', 'shield-blackout-icon');
    icon.setAttribute('viewBox', '0 0 120 120');
    icon.setAttribute('role', 'img');
    icon.setAttribute('aria-label', 'ممنوع');

    icon.innerHTML = `
      <circle
        cx="60"
        cy="60"
        r="52"
        fill="#111"
        stroke="#ef4444"
        stroke-width="5"
      />

      <rect
        x="37"
        y="53"
        width="46"
        height="34"
        rx="7"
        fill="#222"
        stroke="#fff"
        stroke-width="4"
      />

      <path
        d="M46 53V43a14 14 0 0 1 28 0v10"
        fill="none"
        stroke="#fff"
        stroke-width="5"
        stroke-linecap="round"
      />

      <circle
        cx="60"
        cy="69"
        r="4"
        fill="#ef4444"
      />

      <path
        d="M23 97 97 23"
        stroke="#ef4444"
        stroke-width="8"
        stroke-linecap="round"
      />
    `;

    const title = document.createElement('h2');
    title.textContent = 'تم حجب الشاشة';

    const message = document.createElement('p');
    message.id = 'shield-blackout-message';

    message.textContent =
      'لا يُسمح بمحاولة تصوير أو نسخ محتوى الموقع.';

    const button = document.createElement('button');

    button.id = 'shield-restore-btn';
    button.type = 'button';
    button.textContent = 'العودة للموقع';

    button.addEventListener('click', () => {
      if (!document.hidden && document.hasFocus()) {
        hideBlackout();
      }
    });

    el.append(icon, title, message, button);

    document.body.appendChild(el);

    overlay = el;
    return el;
  }

  // Show blackout
  function showBlackout(
    reason,
    eventName = 'CONTENT_HIDDEN'
  ) {
    const el = createOverlay();
    if (!el) return;

    clearTimeout(blackoutTimer);

    const message = el.querySelector(
      '#shield-blackout-message'
    );

    if (message) {
      message.textContent = reason;
    }

    el.classList.add('active');

    report(eventName, reason);
  }

  // Hide blackout
  function hideBlackout() {
    const el = document.getElementById(
      'shield-blackout-overlay'
    );

    if (el) {
      el.classList.remove('active');
    }
  }

  // Delayed restoration
  function scheduleRestore() {
    clearTimeout(blackoutTimer);

    blackoutTimer = window.setTimeout(() => {
      if (
        !document.hidden &&
        (!CONFIG.blackoutOnWindowBlur || document.hasFocus())
      ) {
        hideBlackout();
      }
    }, CONFIG.restoreDelay);
  }

  // Editable elements
  function isEditable(target) {
    return !!(
      target &&
      target.closest &&
      target.closest(
        'input, textarea, select, ' +
        '[contenteditable="true"], ' +
        '[contenteditable=""], ' +
        '.shield-allow-select'
      )
    );
  }

  // Context menu protection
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

  // Copy / cut / drag protection
  if (CONFIG.blockCopy) {
    ['copy', 'cut', 'dragstart'].forEach(type => {
      document.addEventListener(
        type,
        event => {
          if (isEditable(event.target)) return;

          event.preventDefault();

          report(type.toUpperCase() + '_BLOCKED');
        },
        true
      );
    });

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

  // Screenshot shortcut detection
  function isScreenshotShortcut(event) {
    const key = String(
      event.key || ''
    ).toLowerCase();

    return (
      key === 'printscreen' ||
      event.code === 'PrintScreen' ||
      (
        (event.metaKey || event.ctrlKey) &&
        event.shiftKey &&
        ['3', '4', '5'].includes(key)
      )
    );
  }

  // Modifier keys detection
  function isModifierKey(event) {
    const key = String(
      event.key || ''
    ).toLowerCase();

    const modifierKeys = [
      'control',
      'shift',
      'alt',
      'meta',
      'os',
      'altgraph',
      'windows'
    ];

    const modifierCodes = [
      'ControlLeft',
      'ControlRight',
      'ShiftLeft',
      'ShiftRight',
      'AltLeft',
      'AltRight',
      'MetaLeft',
      'MetaRight',
      'OSLeft',
      'OSRight'
    ];

    return (
      modifierKeys.includes(key) ||
      modifierCodes.includes(event.code)
    );
  }

  // Restricted shortcuts
  function isRestrictedShortcut(event) {
    if (!CONFIG.blockCommonShortcuts) {
      return false;
    }

    const key = String(
      event.key || ''
    ).toLowerCase();

    return (
      key === 'f12' ||

      (
        event.ctrlKey &&
        ['p', 's', 'u'].includes(key)
      ) ||

      (
        event.ctrlKey &&
        event.shiftKey &&
        ['i', 'j', 'c'].includes(key)
      ) ||

      (
        event.metaKey &&
        event.altKey &&
        key === 'i'
      )
    );
  }

  // Keyboard protection
  document.addEventListener(
    'keydown',
    event => {
      const screenshot =
        isScreenshotShortcut(event);

      const modifierPressed =
        CONFIG.blockModifierKeys &&
        isModifierKey(event);

      const restricted =
        isRestrictedShortcut(event);

      if (
        screenshot ||
        modifierPressed ||
        restricted
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();

        showBlackout(
          screenshot
            ? 'تم رصد اختصار تصوير الشاشة. تم حجب محتوى الصفحة.'

            : modifierPressed
              ? 'استخدام مفاتيح Ctrl أو Shift أو Alt أو Windows/Command غير مسموح أثناء عرض المحتوى.'

              : 'تم رصد اختصار غير مسموح به. تم حجب محتوى الصفحة.',

          screenshot
            ? 'SCREENSHOT_SHORTCUT'

            : modifierPressed
              ? 'MODIFIER_KEY_PRESSED'

              : 'RESTRICTED_SHORTCUT'
        );
      }
    },
    true
  );

  // Screenshot key release detection
  document.addEventListener(
    'keyup',
    event => {
      if (isScreenshotShortcut(event)) {
        showBlackout(
          'تم رصد محاولة استخدام اختصار تصوير الشاشة. تم حجب المحتوى.',
          'SCREENSHOT_KEYUP'
        );
      }
    },
    true
  );

  // Tab switching protection
  document.addEventListener(
    'visibilitychange',
    () => {
      if (!CONFIG.blackoutOnTabSwitch) return;

      if (document.hidden) {
        showBlackout(
          'تم إخفاء محتوى الموقع عند الانتقال إلى تبويب أو نافذة أخرى.',
          'TAB_HIDDEN'
        );
      } else {
        scheduleRestore();
      }
    },
    true
  );

  // Application / window switching protection
  if (CONFIG.blackoutOnWindowBlur) {
    window.addEventListener('blur', () => {
      showBlackout(
        'تم إخفاء محتوى الموقع عند الانتقال إلى تطبيق أو نافذة أخرى.',
        'WINDOW_BLUR'
      );
    });

    window.addEventListener('focus', () => {
      scheduleRestore();
    });
  }

  // Screen and viewport dimensions monitoring
  let lastViewportWidth = window.innerWidth;
  let lastViewportHeight = window.innerHeight;

  let lastScreenWidth = window.screen
    ? window.screen.width
    : 0;

  let lastScreenHeight = window.screen
    ? window.screen.height
    : 0;

  if (CONFIG.blackoutOnResize) {
    window.addEventListener(
      'resize',
      () => {
        const width = window.innerWidth;
        const height = window.innerHeight;

        const screenWidth = window.screen
          ? window.screen.width
          : 0;

        const screenHeight = window.screen
          ? window.screen.height
          : 0;

        const viewportChanged =
          width !== lastViewportWidth ||
          height !== lastViewportHeight;

        const screenChanged =
          screenWidth !== lastScreenWidth ||
          screenHeight !== lastScreenHeight;

        lastViewportWidth = width;
        lastViewportHeight = height;

        lastScreenWidth = screenWidth;
        lastScreenHeight = screenHeight;

        if (viewportChanged || screenChanged) {
          showBlackout(
            'تم رصد تغيير في أبعاد نافذة العرض أو الشاشة. تم حجب المحتوى لحمايته.',
            'DISPLAY_SIZE_CHANGED'
          );
        }
      },
      { passive: true }
    );
  }

  // Print protection
  if (CONFIG.blackoutOnPrint) {
    window.addEventListener(
      'beforeprint',
      () => {
        showBlackout(
          'الطباعة غير متاحة لمحتوى الموقع.',
          'PRINT_ATTEMPT'
        );
      }
    );

    window.addEventListener(
      'afterprint',
      () => {
        scheduleRestore();
      }
    );
  }

  // Image protection
  function protectImages() {
    if (!CONFIG.protectImages) return;

    document.querySelectorAll(
      'img:not([data-shield-processed])'
    ).forEach(img => {
      img.setAttribute(
        'data-shield-processed',
        'true'
      );

      img.setAttribute('draggable', 'false');
    });
  }

  // Protection DOM monitoring
  function initObserver() {
    if (
      observer ||
      !document.documentElement
    ) {
      return;
    }

    observer = new MutationObserver(mutations => {
      if (internalMutation) return;

      let protectionRemoved = false;

      for (const mutation of mutations) {
        for (const node of mutation.removedNodes) {
          if (
            node.nodeType === 1 &&
            [
              'shield-blackout-overlay',
              'shield-protect-styles'
            ].includes(node.id)
          ) {
            protectionRemoved = true;
          }
        }
      }

      if (protectionRemoved) {
        internalMutation = true;

        injectStyles();
        createOverlay();

        showBlackout(
          'تم رصد تغيير في عناصر الحماية الأساسية.',
          'PROTECTION_DOM_CHANGE'
        );

        queueMicrotask(() => {
          internalMutation = false;
        });
      }

      protectImages();
    });

    observer.observe(
      document.documentElement,
      {
        childList: true,
        subtree: true
      }
    );
  }

  // Initialize protection
  function initialize() {
    injectStyles();
    createOverlay();
    protectImages();
    initObserver();

    report(
      'SHIELD_INITIALIZED',
      'ShieldProtect v5.0'
    );
  }

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      initialize,
      { once: true }
    );
  } else {
    initialize();
  }

})();
