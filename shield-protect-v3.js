/**
 * ShieldProtect.js (v3) - Enterprise Frontend Content, Media & Anti-Tampering Protection
 */
(function () {
  'use strict';

  const CONFIG = {
    allowedDomains: [],
    reportEndpoint: '',
    protectImagesAsCanvas: true,
    watermarkText: 'PROTECTED CONTENT'
  };

  if (CONFIG.allowedDomains.length > 0) {
    const currentHost = window.location.hostname.toLowerCase();
    const isAllowed = CONFIG.allowedDomains.some(d => currentHost === d.toLowerCase() || currentHost.endsWith('.' + d.toLowerCase()));
    if (!isAllowed) {
      document.documentElement.innerHTML = '';
      throw new Error('Unauthorized domain');
    }
  }

  function reportSecurityEvent(eventType, details) {
    if (!CONFIG.reportEndpoint) return;
    try {
      const payload = JSON.stringify({
        event: eventType,
        details: details || '',
        url: window.location.href,
        userAgent: navigator.userAgent,
        timestamp: new Date().toISOString()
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
    } catch (e) {}
  }

  function injectProtectionStyles() {
    if (document.getElementById('shield-protect-styles')) return;
    const style = document.createElement('style');
    style.id = 'shield-protect-styles';
    style.textContent = `
      html, body, * {
        -webkit-user-select: none !important;
        -moz-user-select: none !important;
        -ms-user-select: none !important;
        user-select: none !important;
        -webkit-touch-callout: none !important;
        -webkit-user-drag: none !important;
      }

      input, textarea, [contenteditable="true"] {
        -webkit-user-select: text !important;
        -moz-user-select: text !important;
        -ms-user-select: text !important;
        user-select: text !important;
      }

      canvas.shield-protected-img {
        pointer-events: none !important;
        user-select: none !important;
      }

      @media print {
        html, body {
          display: none !important;
          visibility: hidden !important;
          opacity: 0 !important;
        }
      }

      #shield-blackout-overlay {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100vh;
        background-color: #000000 !important;
        color: #ffffff !important;
        z-index: 2147483647 !important;
        display: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, Arial, sans-serif;
        padding: 24px;
        box-sizing: border-box;
        direction: rtl;
      }

      #shield-blackout-overlay.active {
        display: flex !important;
      }

      #shield-blackout-overlay svg {
        width: 110px;
        height: 110px;
        margin-bottom: 20px;
        filter: drop-shadow(0 0 18px rgba(239, 68, 68, 0.55));
      }

      #shield-blackout-overlay h1 {
        font-size: 28px;
        font-weight: 800;
        margin: 0 0 12px 0;
        color: #ef4444;
      }

      #shield-blackout-overlay p {
        font-size: 16px;
        color: #d1d5db;
        max-width: 460px;
        line-height: 1.6;
        margin: 0 0 24px 0;
      }

      #shield-restore-btn {
        background: #ef4444;
        color: #ffffff;
        border: none;
        padding: 10px 26px;
        font-size: 15px;
        font-weight: 700;
        border-radius: 8px;
        cursor: pointer;
      }

      #shield-watermark {
        position: fixed;
        inset: 0;
        pointer-events: none !important;
        z-index: 2147483640 !important;
        opacity: 0.05;
        background-repeat: repeat;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }
  injectProtectionStyles();

  function createBlackoutScreen() {
    if (!document.body) return;
    if (document.getElementById('shield-blackout-overlay')) return;
    const overlay = document.createElement('div');
    overlay.id = 'shield-blackout-overlay';
    overlay.innerHTML = `
      <svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="60" cy="60" r="54" stroke="#EF4444" stroke-width="6" fill="#111111"/>
        <rect x="30" y="42" width="60" height="40" rx="8" stroke="#FFFFFF" stroke-width="4" fill="#1F2937"/>
        <path d="M46 42L51 34H69L74 42" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round"/>
        <circle cx="60" cy="62" r="11" stroke="#FFFFFF" stroke-width="4"/>
        <line x1="22" y1="98" x2="98" y2="22" stroke="#EF4444" stroke-width="7" stroke-linecap="round"/>
      </svg>
      <h1>ممنوع أخذ لقطة شاشة أو فحص المحتوى</h1>
      <p id="shield-reason-text">تم حجب الشاشة تلقائياً لحماية حقوق الملكية الفكرية ومنع تصوير أو نسخ محتوى الموقع.</p>
      <button id="shield-restore-btn" type="button">العودة للموقع</button>
    `;
    document.body.appendChild(overlay);

    document.getElementById('shield-restore-btn').addEventListener('click', function () {
      if (!isDevToolsOpen) {
        hideBlackout();
      }
    });
  }

  let isBlackoutActive = false;

  function showBlackout(reason, eventTag) {
    createBlackoutScreen();
    const overlay = document.getElementById('shield-blackout-overlay');
    const reasonEl = document.getElementById('shield-reason-text');
    if (reason && reasonEl) reasonEl.textContent = reason;
    if (overlay) overlay.classList.add('active');
    isBlackoutActive = true;
    reportSecurityEvent(eventTag || 'BLOCKED_ACTION', reason);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText('').catch(() => {});
      }
    } catch (e) {}
  }

  function hideBlackout() {
    const overlay = document.getElementById('shield-blackout-overlay');
    if (overlay) overlay.classList.remove('active');
    isBlackoutActive = false;
  }

  function initWatermark() {
    return;
  }

  function protectImages() {
    if (!CONFIG.protectImagesAsCanvas) return;
    const images = document.querySelectorAll('img:not([data-shield-processed])');
    images.forEach(function (img) {
      img.setAttribute('data-shield-processed', 'true');
      img.setAttribute('draggable', 'false');

      const convert = function () {
        try {
          if (!img.naturalWidth || !img.naturalHeight) return;
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          canvas.className = (img.className ? img.className + ' ' : '') + 'shield-protected-img';
          canvas.style.cssText = img.style.cssText;
          if (!canvas.style.width && img.width) canvas.style.width = img.width + 'px';
          if (!canvas.style.height && img.height) canvas.style.height = img.height + 'px';

          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);

          ctx.font = '12px sans-serif';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.fillText(window.location.hostname, 12, canvas.height - 12);

          if (img.parentNode) {
            img.parentNode.replaceChild(canvas, img);
          }
        } catch (err) {
          const wrapper = document.createElement('div');
          wrapper.style.position = 'relative';
          wrapper.style.display = 'inline-block';
          const blocker = document.createElement('div');
          blocker.style.cssText = 'position:absolute;inset:0;z-index:10;background:transparent;';
          if (img.parentNode) {
            img.parentNode.insertBefore(wrapper, img);
            wrapper.appendChild(img);
            wrapper.appendChild(blocker);
          }
        }
      };

      if (img.complete) {
        convert();
      } else {
        img.addEventListener('load', convert, { once: true });
      }
    });
  }

  let isMutatingInternally = false;
  function initAntiTamperObserver() {
    const observer = new MutationObserver(function (mutations) {
      if (isMutatingInternally) return;
      let tampered = false;

      for (const m of mutations) {
        if (m.removedNodes && m.removedNodes.length > 0) {
          m.removedNodes.forEach(function (node) {
            if (
              node.id === 'shield-blackout-overlay' ||
              node.id === 'shield-watermark' ||
              node.id === 'shield-protect-styles'
            ) {
              tampered = true;
            }
          });
        }
        if (m.target && (m.target.id === 'shield-blackout-overlay' || m.target.id === 'shield-watermark')) {
          tampered = true;
        }
      }

      if (tampered) {
        isMutatingInternally = true;
        injectProtectionStyles();
        createBlackoutScreen();
        initWatermark();
        showBlackout('تم اكتشاف محاولة التلاعب بعناصر حماية الموقع!', 'DOM_TAMPER');
        setTimeout(() => { isMutatingInternally = false; }, 100);
      } else {
        protectImages();
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden']
    });
  }

  ['contextmenu', 'copy', 'cut', 'paste', 'dragstart', 'selectstart'].forEach(function (evt) {
    document.addEventListener(evt, function (e) {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if ((evt === 'paste' || evt === 'selectstart') && (tag === 'input' || tag === 'textarea')) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      return false;
    }, true);
  });

  const allowedPattern = /^[a-zA-Z0-9؀-ۿ\s]$/;
  const allowedInputControls = ['Backspace', 'Delete', 'Enter', 'ArrowLeft', 'ArrowRight', 'Tab'];
  const blockedModifierKeys = ['Control', 'Shift', 'Alt', 'Meta', 'OS', 'AltGraph'];
  const blockedModifierCodes = [
    'ControlLeft', 'ControlRight',
    'ShiftLeft', 'ShiftRight',
    'AltLeft', 'AltRight',
    'MetaLeft', 'MetaRight',
    'OSLeft', 'OSRight'
  ];

  document.addEventListener('keydown', function (e) {
    const key = e.key;
    const code = e.code;
    const isInput = e.target && (
      e.target.tagName === 'INPUT' ||
      e.target.tagName === 'TEXTAREA' ||
      e.target.isContentEditable
    );

    if (
      key === 'PrintScreen' ||
      code === 'PrintScreen' ||
      (e.metaKey && e.shiftKey && ['3', '4', '5'].includes(key)) ||
      (e.metaKey && e.shiftKey && key.toLowerCase() === 's')
    ) {
      e.preventDefault();
      e.stopPropagation();
      showBlackout('ممنوع أخذ لقطة شاشة (Screenshot) لهذا الموقع.', 'SCREENSHOT_ATTEMPT');
      return false;
    }

    if (
      e.ctrlKey || e.shiftKey || e.altKey || e.metaKey ||
      blockedModifierKeys.includes(key) ||
      blockedModifierCodes.includes(code)
    ) {
      e.preventDefault();
      e.stopPropagation();
      showBlackout('ممنوع استخدام مفاتيح الاختصارات أو أخذ لقطة شاشة لحماية محتوى الموقع.', 'MODIFIER_KEY_BLOCKED');
      return false;
    }

    if (isInput) {
      if (allowedPattern.test(key) || allowedInputControls.includes(key)) {
        return true;
      }
      e.preventDefault();
      e.stopPropagation();
      return false;
    }

    if (!allowedPattern.test(key)) {
      e.preventDefault();
      e.stopPropagation();
      return false;
    }
  }, true);

  document.addEventListener('keyup', function (e) {
    if (
      e.key === 'PrintScreen' ||
      e.code === 'PrintScreen' ||
      blockedModifierKeys.includes(e.key) ||
      blockedModifierCodes.includes(e.code)
    ) {
      showBlackout('ممنوع أخذ لقطة شاشة (Screenshot) أو استخدام مفاتيح التحكم في هذا الموقع.', 'KEYUP_BLOCKED');
    }
  }, true);

  window.addEventListener('blur', function () {
    showBlackout('تم إخفاء المحتوى تلقائياً عند مغادرة نافذة المتصفح أو محاولة التقاط الشاشة.', 'WINDOW_BLUR');
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      showBlackout('ممنوع أخذ لقطة شاشة أو تسجيل الشاشة أثناء تصفح الموقع.', 'VISIBILITY_HIDDEN');
    }
  });

  let isDevToolsOpen = false;
  const threshold = 160;

  setInterval(function () {
    const widthDiff = window.outerWidth - window.innerWidth > threshold;
    const heightDiff = window.outerHeight - window.innerHeight > threshold;

    if (widthDiff || heightDiff) {
      isDevToolsOpen = true;
      showBlackout('تم اكتشاف فتح أدوات المطورين (Inspect). يرجى إغلاقها للمتابعة.', 'DEVTOOLS_OPEN');
    } else if (isDevToolsOpen) {
      isDevToolsOpen = false;
      hideBlackout();
    }
  }, 600);

  const noop = function () {};
  ['log', 'warn', 'error', 'info', 'debug', 'table', 'dir'].forEach(function (method) {
    if (window.console && window.console[method]) {
      window.console[method] = noop;
    }
  });

  if (window.top !== window.self) {
    window.top.location = window.self.location;
  }

  function bootstrap() {
    createBlackoutScreen();
    initWatermark();
    protectImages();
    initAntiTamperObserver();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();