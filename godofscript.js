const StorageHelper = {
  get: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },

  set: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  },

  getJSON: (key) => {
    try {
      const val = localStorage.getItem(key);
      return val ? JSON.parse(val) : null;
    } catch {
      return null;
    }
  },

  setJSON: (key, obj) => {
    try {
      localStorage.setItem(key, JSON.stringify(obj));
    } catch {}
  },

  setWithExpiry: (key, value, durationMs) => {
    const now = Date.now();
    const data = { value, expiry: now + durationMs };
    StorageHelper.setJSON(key, data);
  },

  getWithExpiry: (key) => {
    const item = StorageHelper.getJSON(key);
    if (!item || Date.now() > item.expiry) {
      localStorage.removeItem(key);
      return null;
    }
    return item.value;
  },

  initVersion: ({ versionKey = 'version', currentVersion }) => {
    const savedVersion = localStorage.getItem(versionKey);
    if (savedVersion !== currentVersion) {
      localStorage.clear();
      localStorage.setItem(versionKey, currentVersion);
    }
  }
};

StorageHelper.initVersion({ currentVersion: '1.24' });

function isRuPage(pathname) {
  return pathname.startsWith('/ru/') || pathname === '/ru' || pathname === '/ru.html';
}

/**
 * Копирует текст в буфер обмена. Показывает визуальный отклик через showCopied.
 * @param {string|Element} source - Строка или DOM-узел, из которого берётся текст.
 * @param {Element} copyButton - Кнопка-источник для showCopied.
 */
function copyToClipboard(source, copyButton) {
  const text = typeof source === "string" ? source : (source?.textContent || "").trim();
  if (!text) return;

  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    navigator.clipboard
      .writeText(text)
      .then(() => showCopied(copyButton))
      .catch(() => {
        const tempInput = document.createElement("textarea");
        tempInput.value = text;
        tempInput.style.position = "fixed";
        tempInput.style.opacity = "0";
        document.body.appendChild(tempInput);
        tempInput.select();
        try { document.execCommand("copy"); } catch {}
        document.body.removeChild(tempInput);
        showCopied(copyButton);
      });
  } else {
    const tempInput = document.createElement("input");
    document.body.appendChild(tempInput);
    tempInput.value = text;
    tempInput.select();
    try { document.execCommand("copy"); } catch {}
    document.body.removeChild(tempInput);
    showCopied(copyButton);
  }
}

function showCopied(copyButton) {
  const title = document.createElement("div");
  title.className = "copied-title";
  title.textContent = (typeof languageTag !== "undefined" && languageTag === "ru") ? "Скопировано" : "Copied";
  copyButton.appendChild(title);
  copyButton.classList.add("icon-changed");

  title.style.display = "none";
  $(title).fadeIn(150, function () {
    $(this).delay(400).fadeOut(150, function () {
      $(this).remove();
    });
  });

  setTimeout(() => copyButton.classList.remove("icon-changed"), 800);
}

(function () {
  function getTextFromTarget(btn) {
    const explicit = btn.getAttribute("data-copy-text");
    if (explicit) return explicit;

    const codeAttr = btn.getAttribute("code") || btn.getAttribute("data-code");
    if (codeAttr) return String(codeAttr);

    const targetSel = btn.getAttribute("data-copy-target");
    if (targetSel) {
      const el = document.querySelector(targetSel);
      if (el) {
        const val = "value" in el ? el.value : (el.textContent || "");
        const trimmed = (val ?? "").toString().trim();
        if (trimmed) return trimmed;
      }
    }

    const prev = btn.previousElementSibling;
    if (prev) {
      if (prev.tagName === "CODE") return prev.textContent.trim();
      if (prev.tagName === "PRE") {
        const innerCode = prev.querySelector("code");
        if (innerCode) return innerCode.textContent.trim();
      }
    }

    const siteCode = document.querySelector(".site-code");
    if (siteCode) {
      const sc = (siteCode.value ?? siteCode.textContent ?? "").toString().trim();
      if (sc) return sc;
    }

    return "";
  }

  function onClick(e) {
    const btn = e.target.closest("[data-copy], .copy, .site-promo-copy");
    if (!btn) return;

    e.preventDefault();

    const text = getTextFromTarget(btn);
    if (!text) return;

    copyToClipboard(text, btn);
  }

  document.addEventListener("click", onClick, { passive: false });
})();

  $(document).ready(function() {
      $('.sitepros').click(function() {
          $(this).toggleClass("active");
  
          if ($(window).width() >= 1365) {
              var $methodlist = $(this).find('.methodlist');
              var methodlistHeight = $methodlist.outerHeight(true);
              var totalHeight = $(this).height() + methodlistHeight;
              var $parent = $(this).parent('.sitedetails');
              var $otherActiveSitepros = $(this).siblings('.sitepros.active');
              var currentHeight = parseInt($parent.css('height'));
  
              if ($(this).hasClass("active")) {
                  if (currentHeight < totalHeight) {
                      $parent.css('height', totalHeight + 'px');
                  }
              } else if ($otherActiveSitepros.length === 0) {
                  $parent.css('height', '');
              }
          }
      });
  
      $('.sitepros .methodlist').click(function(event) {
          event.stopPropagation();
      });
  });

  // const themeToggleBtn = document.getElementById('theme-toggle');
  // const themeIcon = themeToggleBtn ? themeToggleBtn.querySelector('i') : null;

  // const savedTheme =
  //   (StorageHelper.getJSON('theme_settings') || {}).theme ||
  //   localStorage.getItem('theme');

  // const systemPrefersLight =
  //   window.matchMedia &&
  //   window.matchMedia('(prefers-color-scheme: light)').matches;

  // let currentTheme =
  //   savedTheme ||
  //   (systemPrefersLight ? 'light' : 'dark');

  // syncThemeUI(currentTheme);

  // function disableTransitionsForOneSecond() {
  //   const html = document.documentElement;

  //   html.classList.add('transitions-disabled');

  //   setTimeout(() => {
  //     html.classList.remove('transitions-disabled');
  //   }, 300);
  // }

  // function applyTheme(theme, isManualSwitch = false) {
  //   currentTheme = theme;

  //   if (isManualSwitch) {
  //     disableTransitionsForOneSecond();
  //   }

  //   document.documentElement.setAttribute('data-theme', theme);

  //   StorageHelper.setJSON('theme_settings', {
  //     ...(StorageHelper.getJSON('theme_settings') || {}),
  //     theme
  //   });

  //   localStorage.setItem('theme', theme);

  //   const link = document.getElementById('theme-style');

  //   if (theme === 'light') {
  //     if (link) {
  //       link.href = '/style_light.css';
  //       link.disabled = false;
  //     }
  //   } else {
  //     if (link) {
  //       link.disabled = true;
  //       link.href = '';
  //     }
  //   }

  //   syncThemeUI(theme);
  // }

  // function syncThemeUI(theme) {
  //   if (!themeIcon) return;

  //   if (theme === 'light') {
  //     themeIcon.classList.replace('lightbulb-off', 'lightbulb-on');
  //   } else {
  //     themeIcon.classList.replace('lightbulb-on', 'lightbulb-off');
  //   }
  // }

  // if (themeToggleBtn) {
  //   themeToggleBtn.addEventListener('click', () => {
  //     const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  //     applyTheme(newTheme, true);
  //   });
  // }


  const sitesList = document.querySelector('.boxes-holder');
  const reviewBox = document.querySelector('.box.main .content');
  const modsboxes = document.querySelector('.mods-main-box');
  const supportedLanguages = ["en", "es", "hi", "pt", "ru", "tr"];


  function extractLanguageTagFromHTML() {
    const htmlElement = document.querySelector('html');
    if (htmlElement) {
      const langAttribute = htmlElement.getAttribute('lang');
      if (langAttribute) {
        return langAttribute.split('-')[0];
      }
    }
    return null;
  }
  
  var languageTag = extractLanguageTagFromHTML();

  function updateURLs(parentElement) {
    if (!parentElement) {
      return;
    }
  
    const links = parentElement.querySelectorAll('a[href]');
  
    if (!languageTag || languageTag === 'en' || languageTag === 'pl') {
      return;
    }
  
    links.forEach(link => {
      if (link.closest('div.instruction') || link.closest('div.instruction-mirrors') || link.closest('div.site-attention')) {
        return;
      }
  
      if ((languageTag === 'tr' || languageTag === 'es') && link.classList.contains('mirror-redirect')) {
        return;
      }

      if (languageTag !== 'ru' && link.classList.contains('mirror-visit')) {
        return;
      }
  
      let href = link.getAttribute('href');

      if (/^(https?:|mailto:|tel:)/i.test(href)) return;

      if (href.includes('/topic') && languageTag !== 'ru') {
        return;
      }
  
      if (href === '/') {
        href = `/${languageTag}/`;
      } else {
        const pathSegments = href.split('/');
        
        if (pathSegments.length > 1 && pathSegments[1].length === 2) {
          return;
        }
        
        if (href.startsWith('/')) {
          href = `/${languageTag}${href}`;
        } else {
          href = `/${languageTag}/${href}`;
        }
      }
  
      if (!link.classList.contains('visit') && !link.classList.contains('notupdt')) {
        if (languageTag === 'pt' || languageTag === 'hi') {
          if (!link.classList.contains('review-button') && !link.classList.contains('boxtitle') && !link.closest('.box')) {
            link.setAttribute('href', href);
          }
        } else {
          link.setAttribute('href', href);
        }
      }
      
    });
  }

  const path = window.location.pathname;
  const excludePaths = [
      "/topic",
      "/reviews/",
      "/mirrors/",
      "/privacy-policy",
      "/terms-of-service",
      "/contact-us",
      "/responsibility"
  ];
  
  const isExcluded = excludePaths.some(excludedPath => path.includes(excludedPath));
  const isErrorPage = document.getElementById('error-404');
  
  if (languageTag === 'ru' && !isExcluded && !isErrorPage) {
      updateURLs(sitesList);
  }
  
  if (
    !isErrorPage &&
    !window.location.pathname.includes("/mirrors/") &&
    !window.location.pathname.includes("/reviews/") &&
    !window.location.pathname.includes("/topic") &&
    !window.location.pathname.includes("/privacy-policy") &&
    !window.location.pathname.includes("/terms-of-service") &&
    !window.location.pathname.includes("/contact-us") &&
    !window.location.pathname.includes("/responsibility") &&
    window.location.pathname !== "/ru" &&
    window.location.pathname !== "/pt" &&
    window.location.pathname !== "/es" &&
    window.location.pathname !== "/tr" &&
    window.location.pathname !== "/hi" &&
    !window.location.pathname.endsWith("/ru.html") &&
    !window.location.pathname.endsWith("/pt.html") &&
    !window.location.pathname.endsWith("/es.html") &&
    !window.location.pathname.endsWith("/tr.html") &&
    !window.location.pathname.endsWith("/hi.html") &&
    !window.location.pathname.endsWith("/index.html") &&
    !window.location.pathname.endsWith("/")
  ) {
    var currentLanguage = languageTag;
    var langMenuDiv = document.querySelector(".lang-menu");
    
    function getLanguageName(lang) {
        switch (lang) {
            case "en": return "English";
            case "ru": return "Русский";
            case "pt": return "Português";
            case "es": return "Español";
            case "tr": return "Türkçe";
            case "hi": return "हिन्दी";
            default: return lang.charAt(0).toUpperCase() + lang.slice(1).toLowerCase();
        }
    }

    function getLocalizedSwitchText(lang) {
      var languageName = getLanguageName(lang);
      switch (currentLanguage) {
          case "en": return "Switch language to " + languageName;
          case "ru": return "Сменить язык на " + languageName;
          case "pt": return "Mudar idioma para " + languageName;
          case "es": return "Cambiar idioma a " + languageName;
          case "tr": return "Dili değiştir " + languageName;
          case "hi": return "भाषा बदलें " + languageName;
          default: return "Switch language to " + languageName;
      }
  }
  
  function createLanguageListItem(lang, path) {
      var ariaLabelText = getLocalizedSwitchText(lang);
      return `
          <li>
              <a href="${path}" 
                 class="lang-switch lang-${lang}" 
                 data-lang="${lang}" 
                 aria-label="${ariaLabelText}">
                  <i class="flagbox"></i>
              </a>
          </li>`;
  }
    
    function checkAndAddLanguage(lang) {
        const path = lang === "en"
            ? window.location.pathname.replace(/^\/[a-z]{2}\//, "/")
            : "/" + lang + window.location.pathname.replace(/^\/[a-z]{2}\//, "/");

        fetch(path, { method: 'HEAD' }).then(response => {
            if (response.ok && currentLanguage !== lang) {
                langMenuDiv.querySelector("ul").innerHTML += createLanguageListItem(lang, path);
            }
        });
    }
    
    var newContent = `
        <div class="selected-lang">
            ${getLanguageName(currentLanguage.charAt(0).toUpperCase() + currentLanguage.slice(1).toLowerCase())}
        </div>
        <ul></ul>`;
    langMenuDiv.innerHTML = newContent;
    
    supportedLanguages.forEach(function(lang) {
        checkAndAddLanguage(lang);
    });
    
  }

  if (
    window.location.pathname.includes("/mirrors/") ||
    window.location.pathname.includes("/reviews/")
  ) {
    document.addEventListener("DOMContentLoaded", () => {
      const langMenuDiv = document.querySelector(".lang-menu");
      const basePath = "/code-parts/site-infos";
      const currentPath = window.location.pathname;
    
      if (!langMenuDiv) return;
    
      function getLanguageName(lang) {
        switch (lang) {
          case "en": return "English";
          case "ru": return "Русский";
          case "es": return "Español";
          case "tr": return "Türkçe";
          case "pl": return "Polski";
          default: return lang.charAt(0).toUpperCase() + lang.slice(1).toLowerCase();
        }
      }
    
      function getLocalizedSwitchText(lang) {
        const languageName = getLanguageName(lang);
        switch (languageTag) {
          case "en": return "Switch language to " + languageName;
          case "ru": return "Сменить язык на " + languageName;
          case "es": return "Cambiar idioma a " + languageName;
          case "tr": return "Dili değiştir " + languageName;
          case "pl": return "Zmień język na " + languageName;
          default: return "Switch language to " + languageName;
        }
      }
    
      async function fetchSiteLanguages() {
        const siteKey = currentPath.split("/").pop().replace(".html", "") || "index";
        const jsonFilePath = `${basePath}/${siteKey}.json`;
    
        try {
          const response = await fetch(jsonFilePath);
          if (!response.ok) return [];
          const siteInfo = await response.json();
          let languages = siteInfo.languages
            ? siteInfo.languages.split(",").map((lang) => lang.trim())
            : [];
    
          if (currentPath.includes("/mirrors/")) {
            languages = languages.filter((lang) => ["ru", "en"].includes(lang));
          }
    
          return languages;
        } catch {
          return [];
        }
      }
    
      async function populateLangList() {
        const languages = await fetchSiteLanguages();
    
        if (languages.length === 0) return;
    
        const existingLangList = langMenuDiv.querySelector("ul");
        if (existingLangList) existingLangList.remove();
    
        const langList = document.createElement("ul");
        langMenuDiv.appendChild(langList);
    
        const languageOrder = ["en", "ru", "es", "tr", "pl"];
        const sortedLanguages = languages.sort((a, b) => {
          return languageOrder.indexOf(a) - languageOrder.indexOf(b);
        });
    
        sortedLanguages.forEach((lang) => {
          if (lang === languageTag) return;
    
          const listItem = document.createElement("li");
          const switchEl = document.createElement("a");
    
          switchEl.classList.add("lang-switch", `lang-${lang}`);
          switchEl.dataset.lang = lang;
    
          const path =
            lang === "en"
              ? currentPath.replace(/^\/[a-z]{2}\//, "/")
              : `/${lang}${currentPath.replace(/^\/[a-z]{2}\//, "/")}`;
    
          switchEl.href = path;
    
          switchEl.setAttribute("aria-label", getLocalizedSwitchText(lang));
    
          const flagBox = document.createElement("i");
          flagBox.classList.add("flagbox");
          switchEl.appendChild(flagBox);
    
          listItem.appendChild(switchEl);
          langList.appendChild(listItem);
        });
      }
    
      populateLangList();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const existingLangSwitches = document.querySelectorAll(".lang-switch");
  
    function getLanguageName(lang) {
      switch (lang) {
        case "en": return "English";
        case "ru": return "Русский";
        case "es": return "Español";
        case "tr": return "Türkçe";
        case "pt": return "Português";
        case "hi": return "हिन्दी";
        default: return lang.charAt(0).toUpperCase() + lang.slice(1).toLowerCase();
      }
    }
  
    function getLocalizedSwitchText(lang) {
      const languageName = getLanguageName(lang);
      switch (languageTag) {
        case "en": return "Switch language to " + languageName;
        case "ru": return "Сменить язык на " + languageName;
        case "es": return "Cambiar idioma a " + languageName;
        case "tr": return "Dili değiştir " + languageName;
        case "pt": return "Mudar idioma para " + languageName;
        case "hi": return "भाषा बदलें " + languageName;
        default: return "Switch language to " + languageName;
      }
    }
  
    existingLangSwitches.forEach((switchEl) => {
      const lang = switchEl.dataset.lang;
  
      if (!lang || lang === languageTag) return;
  
      const ariaLabelText = getLocalizedSwitchText(lang);
      switchEl.setAttribute("aria-label", ariaLabelText);
    });
  });

  const fallbackLang = 'en';

$(document).ready(function(){
  $('.screentable .screens').slick({
    slidesToShow: 1,
    slidesToScroll: 1,
    autoplay: true,
    speed: 450,
    autoplaySpeed: 5500,
    pauseOnHover: true,
    pauseOnDotsHover: true,
    prevArrow: '<button aria-label="Prev Slide" class="prev-button"><i class="officon chevron left"></i></button>',
    nextArrow: '<button aria-label="Next Slide" class="next-button"><i class="officon chevron right"></i></button>',
    dots: true
  });
});

$(document).ready(function(){
  $('.site-attention-multiple').slick({
    slidesToShow: 1,
    slidesToScroll: 1,
    autoplay: true,
    speed: 450,
    autoplaySpeed: 7000,
    pauseOnHover: true,
    pauseOnDotsHover: true,
    prevArrow: '<button aria-label="Prev Slide" class="prev-button"><i class="officon chevron left"></i></button>',
    nextArrow: '<button aria-label="Next Slide" class="next-button"><i class="officon chevron right"></i></button>',
    dots: true
  });
});
  
window.onload = function () {
  (function () {
    const pathname = window.location.pathname;

    function isRuPage(pathname) {
      return pathname.startsWith('/ru/') || pathname === '/ru' || pathname === '/ru.html';
    }

    const excludedPaths = [
      '/ru/reviews',
      '/ru/mirrors',
      '/ru/topic',
      '/privacy-policy',
      '/terms-of-service',
      '/contact-us',
      '/responsibility'
    ];

    const isExcludedPath = excludedPaths.some(path => pathname.includes(path));

    let buttonsContainer = document.querySelector('.buttons-container-page');
    let parentElement = document.querySelector('.ssiodox');

    if (!buttonsContainer) {
      buttonsContainer = document.createElement('div');
      buttonsContainer.className = 'buttons-container-page';

      if (parentElement) {
        parentElement.appendChild(buttonsContainer);
      }
    }

    if (isRuPage(pathname) && !isExcludedPath && !document.querySelector('#button-route-filter')) {
      const routeButtonContainer = document.createElement('div');
      routeButtonContainer.className = 'settings-menu';
      routeButtonContainer.innerHTML =
        '<div class="settings-button" id="button-route-filter" data-title="Скрыть сайты с Ограниченным Доступом"><i id="globe-icon" class="officon route-shield"></i></div>';

      buttonsContainer.appendChild(routeButtonContainer);
    
      const routeIcon = document.getElementById('globe-icon');
    
      function toggleRouteBlocks() {
        const routeBlocks = document.querySelectorAll('.box');
        routeBlocks.forEach(block => {
          if (block.querySelector('.route')) {
            block.classList.toggle('hidden-route');
          }
        });
      }
    
      function initializeRouteState() {
        const buttonState = StorageHelper.get('routeButtonState');
        if (buttonState === 'hidden') {
          toggleRouteBlocks();
          routeIcon.classList.replace('route-shield', 'route-shield-slash');
        }
    
        const buttonTitle = StorageHelper.get('routeButtonTitle');
        if (buttonTitle) {
          document.getElementById('button-route-filter').dataset.title = buttonTitle;
        }
      }
    
      const observer = new MutationObserver(() => {
        const buttonState = StorageHelper.get('routeButtonState');
        if (buttonState === 'hidden') {
          const routeBlocks = document.querySelectorAll('.box');
          routeBlocks.forEach(block => {
            if (block.querySelector('.route')) {
              block.classList.add('hidden-route');
            }
          });
        }
      });
    
      observer.observe(document.body, { childList: true, subtree: true });
    
      document.getElementById('button-route-filter').addEventListener('click', function () {
        toggleRouteBlocks();
    
        const currentState = StorageHelper.get('routeButtonState') || 'visible';
        const newState = currentState === 'hidden' ? 'visible' : 'hidden';
        StorageHelper.set('routeButtonState', newState);
    
        routeIcon.classList.toggle('route-shield');
        routeIcon.classList.toggle('route-shield-slash');
    
        const button = document.getElementById('button-route-filter');
        button.dataset.title = routeIcon.classList.contains('route-shield') ?
          'Скрыть сайты с Ограниченным Доступом' : 'Показать сайты с Ограниченным Доступом';
    
        StorageHelper.set('routeButtonTitle', button.dataset.title);
      });
    
      initializeRouteState();
    }
    

    if (!document.querySelector('#back-to-top-btn')) {
      const backToTopButton = document.createElement('button');
      backToTopButton.id = 'back-to-top-btn';
      backToTopButton.setAttribute('aria-label', 'Back to Top Button');
      backToTopButton.className = 'officon chevron btnExit';
      buttonsContainer.appendChild(backToTopButton);

      window.addEventListener("scroll", scrollFunction);

      function scrollFunction() {
        if (window.pageYOffset > 300) {
          if (!backToTopButton.classList.contains("btnEntrance")) {
            backToTopButton.classList.remove("btnExit");
            backToTopButton.classList.add("btnEntrance");
          }
        } else {
          if (backToTopButton.classList.contains("btnEntrance")) {
            backToTopButton.classList.remove("btnEntrance");
            backToTopButton.classList.add("btnExit");
          }
        }
      }

      backToTopButton.addEventListener("click", smoothScrollBackToTop);

      function smoothScrollBackToTop() {
        const targetPosition = 0;
        const startPosition = window.pageYOffset;
        const distance = targetPosition - startPosition;
        const duration = 750;
        let start = null;

        window.requestAnimationFrame(step);

        function step(timestamp) {
          if (!start) start = timestamp;
          const progress = timestamp - start;
          window.scrollTo(0, easeInOutCubic(progress, startPosition, distance, duration));
          if (progress < duration) window.requestAnimationFrame(step);
        }
      }

      function easeInOutCubic(t, b, c, d) {
        t /= d / 2;
        if (t < 1) return c / 2 * t * t * t + b;
        t -= 2;
        return c / 2 * (t * t * t + 2) + b;
      }
    }
  })();
};

// file: /code-parts/search.js
(() => {
  'use strict';

  // ===== Config =====
  const CACHE_KEY = 'search_data';
  const CACHE_DURATION_MS = 1000 * 60 * 60;

  const Lang = (window.languageTag || 'en').toLowerCase();
  const PLACEHOLDER_EN = 'Sites, Modes, Bonuses or Keywords…';
  const PLACEHOLDER_RU = 'Сайты, Режимы, Бонусы или Ключевые Слова…';
  const PLACEHOLDER = Lang === 'ru' ? PLACEHOLDER_RU : PLACEHOLDER_EN;

  const Storage = window.StorageHelper || {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }
  };

  let sites = [];
  let siteTranslations = {};
  let fuse = null;

  // Prefer page language (en/ru) over og for display
  function getPreferredLabel(t) {
    if (!t || typeof t !== 'object') return '';
    if (Lang === 'ru') return t.ru || t.en || t.og || '';
    return t.en || t.ru || t.og || '';
  }

  // ===== CSS =====
  function injectStyles() {
    if (document.getElementById('search-menu-ghost-css')) return;
    const css = `
      .menu-search-section .search-field { position: relative; }
      .menu-search-section .search-input {
        width: 100%;
        caret-color: currentColor;
        background: transparent;
        padding-right: 36px;
      }
      .menu-search-section .search-field .ghost {
        position: absolute; left: 3px; right: 44px; top: 50%;
        transform: translateY(-50%);
        pointer-events: none;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        transition: opacity .12s linear;
      }
      .menu-search-section .search-field .search-input.has-value + .ghost { opacity: 0; }

      .menu-search-section .search-field .close-button {
        position: absolute; right: 8px; top: 50%;
        transform: translateY(-50%);
        display: none; cursor: pointer; line-height: 0;
      }
      .menu-search-section .search-field .close-button.visible { display: flex; }
      .menu-search-section .search-field .close-button i { pointer-events: none; }

      .menu-search-list.hidden { display: none; }
      .menu-search-list.show { display: flex; }

      .menu-main-section.hidden { display: none; }
      .menu-main-parts { position: relative; }
      .menu-main-part { display: none; }
      .menu-main-part.active { display: flex; }
    `;
    document.head.insertAdjacentHTML('beforeend', `<style id="search-menu-ghost-css">${css}</style>`);
  }

  // ===== HTML-каркас =====
  function injectMenuHTML(rootEl) {
    rootEl.insertAdjacentHTML('afterbegin', `
      <div class="menu-holder" data-search-menu="1">
        <div class="menu-box">
          <div class="menu-search-section">
            <div class="search-field">
              <input id="search-input"
                     class="search-input"
                     type="text"
                     aria-label="Search"
                     autocomplete="off"
                     spellcheck="false"
                     placeholder=" ">
              <span class="ghost" aria-hidden="true">${PLACEHOLDER}</span>
              <div class="close-button" aria-label="Clear search"><i class="officon cross"></i></div>
            </div>
            <div id="site-list" class="menu-search-list hidden"></div>
          </div>
          <div class="menu-main-section">
            <div class="menu-nav-part"><!-- из JSON --></div>
            <div class="menu-main-parts"><!-- из JSON --></div>
          </div>
        </div>
      </div>
    `);
  }

  // ===== Search data =====
  function loadCombinedSearchData() {
    const cached = Storage.get(CACHE_KEY);
    const now = Date.now();

    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (parsed.expiry && now < parsed.expiry) {
          return Promise.resolve({ configData: parsed.configData, translationData: parsed.translationData });
        }
      } catch (e) { console.warn('Cache parse error:', e); }
    }

    async function readSearchFile(name) {
      const response = await fetch('/code-parts/search-config/' + name + '.json');
      if (!response.ok) throw Error('Search ' + name + ': HTTP ' + response.status);
      return response.json();
    }
    return Promise.all([
      readSearchFile('config'),
      readSearchFile('translations')
    ]).then(([configData, translationData]) => {
      Storage.set(CACHE_KEY, JSON.stringify({ configData, translationData, expiry: Date.now() + CACHE_DURATION_MS }));
      return { configData, translationData };
    });
  }

  function prepareFuseData() {
    const list = (sites || []).map(path => {
      const t = siteTranslations[path] || {};
      return {
        path,
        label: getPreferredLabel(t) || path,
        en: t.en || '',
        ru: t.ru || '',
        og: t.og || '',
        keywords: (t.keywords || []).join(' '),
        icon: t.icon || ''
      };
    });

    if (window.Fuse) {
      fuse = new Fuse(list, {
        keys: [
          { name: 'en', weight: 0.6 },
          { name: 'ru', weight: 0.6 },
          { name: 'label', weight: 0.5 },
          { name: 'keywords', weight: 0.3 },
          { name: 'og', weight: 0.2 }
        ],
        threshold: 0.4,
        minMatchCharLength: 2,
        ignoreLocation: true
      });
    } else {
      console.warn('Fuse.js not found. Fallback to basic filter.');
      fuse = {
        search(q, { limit = 50 } = {}) {
          const n = (q || '').toLowerCase();
          return list
            .filter(it =>
              (it.label || '').toLowerCase().includes(n) ||
              it.en.toLowerCase().includes(n) ||
              it.ru.toLowerCase().includes(n) ||
              it.og.toLowerCase().includes(n) ||
              it.keywords.toLowerCase().includes(n))
            .slice(0, limit)
            .map(item => ({ item }));
        }
      };
    }
  }

  // ===== Search rendering =====
  function getPathClass(path) {
    const p = (path || '').toLowerCase();
    if (/(trade-skins|sell-skins|trade-items|sell-items|buy-skins|buy-items|instant-sell|marketplaces)(\/|$)/.test(p)) return 'skins';
    if (/topic(\/|$)/.test(p)) return 'topic';
    if (p.includes('/steam/')) return 'steam';
    if (p.includes('/reviews/')) return 'review';
    if (/earning(\/|$)/.test(p)) return 'earning';
    return 'gambling';
  }

  function shouldPrefixPath(path, lang) {
    const isTopic = /\/topic(\/|$)/.test(path);
    const isMirrors = /\/mirrors\//.test(path);
    const isReviews = /\/reviews\//.test(path);
    if (isTopic || isMirrors) return lang === 'ru';
    if (isReviews) return ['ru', 'es', 'tr'].includes(lang);
    return ['ru', 'es', 'tr', 'pt', 'hi'].includes(lang);
  }

  function createSiteItem(path) {
    const t = siteTranslations[path] || {};
    const preferred = getPreferredLabel(t);
    const label = preferred || path; // keep final fallback
    const icon = t.icon;

    const el = document.createElement('div');
    el.className = `site-item show ${getPathClass(path)}`;

    const a = document.createElement('a');
    a.href = shouldPrefixPath(path, Lang) ? `/${Lang}${path}` : path;

    if (icon) {
      const img = document.createElement('img');
      img.src = icon; img.alt = ''; img.className = 'site-icon';
      a.appendChild(img);
    }
    a.appendChild(document.createTextNode(label));
    el.appendChild(a);
    return el;
  }

  // ===== Menu from JSON =====
  function tPick(obj) {
    if (!obj || typeof obj !== 'object') return '';
    return (Lang in obj && obj[Lang]) ? obj[Lang] : (obj.en || obj.def || '');
  }

  function localizeHref(href) {
    const url = (href || '').trim();
    if (!url) return '#';
    if (Lang !== 'ru') return url;
    if (/^(https?:)?\/\//i.test(url) || /^mailto:|^tel:/i.test(url)) return url;
    if (/^\/ru(\/|$)/i.test(url)) return url;
    if (url.startsWith('/')) return '/ru' + url;
    return '/ru/' + url;
  }

  function buildNavAndParts(menuData, menuMainSection) {
    const navPart   = menuMainSection.querySelector('.menu-nav-part');
    const partsHost = menuMainSection.querySelector('.menu-main-parts');
    navPart.innerHTML = '';
    partsHost.innerHTML = '';

    const items = (menuData && Array.isArray(menuData.nav)) ? menuData.nav : [];
    items.forEach((item, idx) => {
      const nav = document.createElement('div');
      nav.className = `menu-nav-item${idx === 0 ? ' active' : ''}`;
      const iconName = (item && item.icon) ? String(item.icon) : 'cs2';
      const spanIcon = document.createElement('span');
      spanIcon.className = `singlemod-icon officon ${iconName}`;
      nav.appendChild(spanIcon);
      nav.appendChild(document.createTextNode(' ' + tPick(item?.title)));
      nav.dataset.index = String(idx);
      navPart.appendChild(nav);

      const part = document.createElement('div');
      part.className = `menu-main-part${idx === 0 ? ' active' : ''}`;
      part.dataset.index = String(idx);

      const groups = Array.isArray(item?.groups) ? item.groups : [];
      groups.forEach(group => {
        const sectionName = document.createElement('div');
        sectionName.className = 'menu-main-section-name menu-main-section-mame';
        const span = document.createElement('span');
        span.textContent = tPick(group?.name) || '';
        sectionName.appendChild(span);
        part.appendChild(sectionName);

        const reviewsWrap = document.createElement('div');
        reviewsWrap.className = 'menu-main-reviews';

        const ruArr = group?.['reviews-ru'];
        const enArr = group?.reviews;
        const reviewsData =
          (Lang === 'ru' && Array.isArray(ruArr) && ruArr.length) ? ruArr :
          (Array.isArray(enArr) ? enArr : []);

        reviewsData.forEach(rv => {
          const a = document.createElement('a');
          a.className = 'menu-main-reviews-item';
          a.href = rv?.href || '#';

          const logo = document.createElement('div');
          logo.className = 'logobg';
          const img = document.createElement('img');
          img.src = rv?.img || '';
          img.setAttribute('draggable','false');
          img.alt = rv?.alt || '';
          logo.appendChild(img);

          const content = document.createElement('div');
          content.className = 'content';

          a.appendChild(logo);
          a.appendChild(content);
          reviewsWrap.appendChild(a);
        });

        part.appendChild(reviewsWrap);
      });

      const solidList = document.createElement('div');
      solidList.className = 'menu-main-solid-list';
      (Array.isArray(item?.solid) ? item.solid : []).forEach(si => {
        const a = document.createElement('a');
        a.className = 'menu-main-solid-item';
        a.href = localizeHref(si?.href || '#');
        a.textContent = tPick(si?.text) || '';
        solidList.appendChild(a);
      });
      part.appendChild(solidList);

      partsHost.appendChild(part);
    });

    navPart.addEventListener('click', (e) => {
      const el = e.target.closest('.menu-nav-item');
      if (!el) return;
      const idx = el.dataset.index;
      navPart.querySelectorAll('.menu-nav-item').forEach(n => n.classList.toggle('active', n.dataset.index === idx));
      partsHost.querySelectorAll('.menu-main-part').forEach(p => p.classList.toggle('active', p.dataset.index === idx));
    });
  }

  // ===== Pages visibility =====
  function setPagesSearchHidden(flag) {
    const nodes = document.querySelectorAll('.pages');
    nodes.forEach(n => {
      n.classList.toggle('search_hidden', !!flag);
    });
  }

  // ===== Main =====
  document.addEventListener('DOMContentLoaded', () => {
    const root = document.querySelector('.ssiodox');
    if (!root) { console.warn('Container .ssiodox not found'); return; }

    injectStyles();
    if (!root.querySelector('.menu-holder[data-search-menu="1"]')) injectMenuHTML(root);

    const menuHolder      = root.querySelector('.menu-holder[data-search-menu="1"]');
    const menuBox         = menuHolder.querySelector('.menu-box');
    const menuMainSection = menuHolder.querySelector('.menu-main-section');
    const navPart         = menuMainSection.querySelector('.menu-nav-part');
    const partsHost       = menuMainSection.querySelector('.menu-main-parts');

    const searchInput  = menuHolder.querySelector('#search-input');
    const closeButton  = menuHolder.querySelector('.search-field .close-button');
    const siteList     = menuHolder.querySelector('#site-list');
    const searchEnabler= document.querySelector('.search-enabler');

    function showSiteList(show) {
      siteList.classList.toggle('hidden', !show);
      siteList.classList.toggle('show', !!show);
    }
    function syncGhost() {
      const has = !!searchInput.value.trim();
      searchInput.classList.toggle('has-value', has);
      closeButton.classList.toggle('visible', has);
      if (menuMainSection) menuMainSection.classList.toggle('hidden', has);
    }
    function resetSearchUI() {
      searchInput.value = '';
      searchInput.classList.remove('has-value');
      closeButton.classList.remove('visible');
      showSiteList(false);
      siteList.innerHTML = '';
      if (menuMainSection) menuMainSection.classList.remove('hidden');
      const firstNav  = navPart.querySelector('.menu-nav-item[data-index="0"]');
      const firstPart = partsHost.querySelector('.menu-main-part[data-index="0"]');
      if (firstNav && firstPart) {
        navPart.querySelectorAll('.menu-nav-item').forEach(n => n.classList.toggle('active', n === firstNav));
        partsHost.querySelectorAll('.menu-main-part').forEach(p => p.classList.toggle('active', p === firstPart));
      }
    }
    function renderResults(term) {
      siteList.innerHTML = '';
      if (!term) { showSiteList(false); return; }
      const results = fuse ? fuse.search(term, { limit: 50 }) : [];
      if (!results.length) { showSiteList(false); return; }
      const frag = document.createDocumentFragment();
      results.forEach(({ item }) => frag.appendChild(createSiteItem(item.path)));
      siteList.appendChild(frag);
      showSiteList(true);
    }

    // The menu works without the catalog. Only parse it and build Fuse on demand.
    let preparingSearch = false;
    async function ensureSearch() {
      if (fuse || preparingSearch) return;
      preparingSearch = true;
      try {
        const { configData, translationData } = await loadCombinedSearchData();
        sites = configData?.sites || [];
        siteTranslations = translationData || {};
        prepareFuseData();
      } catch (error) {
        console.warn('Search data unavailable', error);
        return;
      } finally {
        preparingSearch = false;
      }
      // The query may have changed, or the menu may have closed during the request.
      if (menuHolder.classList.contains('active')) renderResults(searchInput.value.trim());
    }

    function openSearch() {
      ensureSearch();
      menuHolder.classList.add('active');
      setPagesSearchHidden(true);
      searchInput.focus();
      const len = searchInput.value.length;
      try { searchInput.setSelectionRange(len, len); } catch {}
      syncGhost();
      if (searchInput.value) renderResults(searchInput.value.trim());
    }
    function closeSearch() {
      menuHolder.classList.remove('active');
      setPagesSearchHidden(false);
      resetSearchUI();
    }

    if (searchEnabler) {
      searchEnabler.addEventListener('click', () => {
        if (menuHolder.classList.contains('active')) {
          closeSearch();
        } else {
          openSearch();
        }
      });
    }

    menuHolder.addEventListener('click', (e) => {
      if (!menuBox.contains(e.target)) closeSearch();
    });
    menuBox.addEventListener('click', (e) => e.stopPropagation());

    closeButton.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      resetSearchUI();
      searchInput.focus();
    });

    searchInput.addEventListener('input', () => { ensureSearch(); syncGhost(); renderResults(searchInput.value.trim()); });
    searchInput.addEventListener('focus', () => { ensureSearch(); syncGhost(); showSiteList(!!searchInput.value.trim()); });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSearch();
    });

    fetch('/code-parts/search-config/menu-build.json')
      .then(r => r.json())
      .catch(() => ({ nav: [] }))
      .then(menuData => buildNavAndParts(menuData || { nav: [] }, menuMainSection));

    const q = new URLSearchParams(window.location.search).get('s');
    if (q) {
      searchInput.value = q;
      openSearch();
    } else {
      syncGhost();
    }
  });
})();

const btnfaq = document.getElementById("btnfaq");

if (btnfaq) {
  btnfaq.onclick = function () {
    const targetDiv = document.getElementById("FAQ");

    if (targetDiv) {
      const targetDivComputedStyle = window.getComputedStyle(targetDiv);
      const targetDivPaddingTop = parseFloat(targetDivComputedStyle.paddingTop);
      const targetDivPaddingBottom = parseFloat(targetDivComputedStyle.paddingBottom);
      const targetDivHeight = targetDiv.scrollHeight + targetDivPaddingTop + targetDivPaddingBottom;

      const currentHeight = parseFloat(targetDiv.style.height) || 0;

      if (currentHeight === 0) {
        targetDiv.style.height = targetDivHeight * 2 + "px";
        btnfaq.classList.add("active");
        targetDiv.classList.add("active");
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        targetDiv.style.height = "0px";
        btnfaq.classList.remove("active");
        targetDiv.classList.remove("active");
      }
    }
  };
}

const href = window.location.href;

const isExcludedPage = [
  "newest",
  "newest.html",
  "/reviews/",
  "/mirrors/",
  "/privacy-policy",
  "/topic",
  "/terms-of-service",
  "/contact-us",
  'responsibility'
].some(exclusion => path.endsWith(exclusion) || href.includes(exclusion));

if (!isExcludedPage) {
  function createElement(tag, className) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    return element;
  }

  const lang = typeof languageTag !== 'undefined' ? languageTag : 'en';
  const cacheKey = 'newest_boxes_json';
  const cacheDuration = 12 * 60 * 60 * 1000; // 12h

  const titles = {
    ru: 'Недавно Добавленные',
    tr: 'Yeni Eklenenler',
    pt: 'Recentemente Adicionados',
    es: 'Recientemente Añadidos',
    hi: 'हाल ही में जोड़ा गया',
  };

  const moreText = lang === 'ru' ? 'Больше' : 'More';
  const moreHref = lang === 'ru' ? '/ru/newest' : '/newest';

  const buildBox = (entry) => {
  const reviewHref = lang === 'ru' ? `/ru${entry.reviewHref}` : entry.reviewHref;
  const visitHref = entry.visitHref;
  const bonus = lang === 'ru' ? entry.bonus_ru : entry.bonus;
  const alt = lang === 'ru' ? `Логотип ${entry.site}` : `${entry.site} logo`;
  const labelReview = lang === 'ru' ? `Читать Обзор ${entry.site}` : `Read Review ${entry.site}`;
  const labelVisit = lang === 'ru' ? `Перейти на ${entry.site}` : `Visit ${entry.site}`;
  const ReviewSpan = lang === 'ru' ? `Подробнее` : `Read Review`;
  const VisitSpan = lang === 'ru' ? `Перейти` : `Visit`;

  const box = document.createElement('div');
  box.className = 'box';
  box.id = entry.site;

  const bonusHTML = bonus ? `<div class="best">${bonus}</div>` : '';

  box.innerHTML = `
    <div class="logobg">
      <a href="${reviewHref}"><img src="${entry.logoSrc}" loading="lazy" draggable="false" alt="${alt}"></a>
      ${bonusHTML}
    </div>
    <div class="content">
      <a href="${reviewHref}" class="review-button" aria-label="${labelReview}"><span>${ReviewSpan}</span></a>
      <a href="${visitHref}" aria-label="${labelVisit}" target="_blank" rel="noopener" class="review-button visit"><span>${VisitSpan}</span></a>
    </div>
  `;

  return box;
  };



  const applyBoxes = (json) => {
    const newestBoxesDiv = createElement('div', 'newest-boxes');
    if (lang === 'ru') newestBoxesDiv.classList.add('lang-ru');
    const newestBoxesTitleDiv = createElement('div', 'newest-boxes-title');
    const newestBoxesIconDiv = createElement('div', 'singlemod-icon officon newest');
    const newestBoxesTitleBoxDiv = createElement('div', 'newest-boxes-title-box');

    const titleSpan = document.createElement('span');
    titleSpan.textContent = titles[lang] || 'Recently Added';

    const newestBoxesMoreLink = createElement('a', 'newest-boxes-more');
    newestBoxesMoreLink.href = moreHref;
    newestBoxesMoreLink.textContent = moreText;

    newestBoxesTitleBoxDiv.append(newestBoxesIconDiv, titleSpan);
    newestBoxesTitleDiv.appendChild(newestBoxesTitleBoxDiv);
    newestBoxesTitleDiv.appendChild(newestBoxesMoreLink);
    newestBoxesDiv.appendChild(newestBoxesTitleDiv);

    json.forEach(entry => {
      newestBoxesDiv.appendChild(buildBox(entry));
    });

    const sliderContainer = document.querySelector('.slider-container');
    const insertBeforeElement = sliderContainer ? sliderContainer.nextSibling : document.querySelector('footer');
    insertBeforeElement.parentNode.insertBefore(newestBoxesDiv, insertBeforeElement);
  };

  const cached = StorageHelper.getWithExpiry(cacheKey);
  if (cached) {
    applyBoxes(cached);
  } else {
    const jsonPath = '/code-parts/newest-boxes.json';

    fetch(jsonPath)
      .then((res) => res.json())
      .then((json) => {
        StorageHelper.setWithExpiry(cacheKey, json, cacheDuration);
        applyBoxes(json);
      })
      .catch(console.error);
  }
}

$(document).ready(function() {
  var excludedPages = ['/terms-of-service', '/privacy-policy', '/contact-us', '/responsibility'];
  var path = window.location.pathname;
  var excluded = false;

  excludedPages.forEach(function(excludedPage) {
    if (path.endsWith(excludedPage) || path.endsWith(excludedPage + '.html')) {
      excluded = true;
    }
  });

  if (excluded) {
    return;
  }

  var sliderContainer = $('.slider-container');

  if (!sliderContainer.length) {
    return;
  }

  if (!sliderContainer.hasClass('slick-initialized')) {
    sliderContainer.slick({
      slidesToShow: 1,
      slidesToScroll: 1,
      autoplay: true,
      speed: 450,
      autoplaySpeed: 6000,
      pauseOnHover: true,
      pauseOnDotsHover: true,
      prevArrow: '<button aria-label="Prev Slide" class="prev-button"><i class="officon chevron left"></i></button>',
      nextArrow: '<button aria-label="Next Slide" class="next-button"><i class="officon chevron right"></i></button>',
      dots: true,
      customPaging: function(slider, i) {
        return '<button class="slider-dot">' + (i + 1) + '</button>';
      },
    });
  }

  const sliderlinks = sliderContainer.get(0);
  if (sliderlinks && languageTag !== 'pl') {
    updateURLs(sliderlinks);
  }
});

$(document).ready(function() {
  $(window).on('scroll resize', function() {
      var $pages = $('.pages');
      if ($pages.length && $(window).width() <= 1365) {
          if ($(window).scrollTop() >= 100) {
              $pages.addClass('hidden');
          } else {
              $pages.removeClass('hidden');
          }
      }
  });

  $(window).trigger('scroll');
});

/* eslint-disable */
(function(){
  const path = window.location.pathname;

  // REVIEW PAGE: навешиваем клики на уже сгенерированный оффлайн-блок
  if (path.includes('/reviews/')) {
    function highlight(targetEl){
      if (!targetEl) return;
      targetEl.classList.remove('navmark');
      void targetEl.offsetWidth;
      targetEl.classList.add('navmark');
      targetEl.addEventListener('animationend', function h(){ targetEl.classList.remove('navmark'); targetEl.removeEventListener('animationend', h); });
    }
    function scrollToEl(el, offset){
      const rect = el.getBoundingClientRect();
      const top = window.scrollY + rect.top - (offset||150);
      window.scrollTo({ top, behavior:'smooth' });
    }

    // rating click → прокрутка к .ratingsumm (без cursor: pointer)
    (function bindRating(){
      const ratingTrigger = document.querySelector('.box.main .rating');
      const ratingTarget  = document.querySelector('.ratingsumm');
      if (!ratingTrigger || !ratingTarget) return;
      ratingTrigger.addEventListener('click', ()=>{ scrollToEl(ratingTarget, 200); highlight(ratingTarget); });
    })();

    // nav-review clicks
    const nav = document.querySelector('.box-extra-links .nav-review');
    if (nav){
      const lis = Array.from(nav.querySelectorAll('li'));
      lis.forEach(li=>{
        li.addEventListener('click', ()=>{
          const sel = li.getAttribute('data-target');
          const el  = sel ? document.querySelector(sel) : null;
          if (el){ scrollToEl(el, 150); }
          if (sel==='.smallreview') highlight(document.querySelector('.smallreview'));
          else if (sel==='.instruction') highlight(document.querySelector('.instruction'));
          else if (el) highlight(el);

          if (sel==='.sitedetails'){
            document.querySelectorAll('.sitedetails .sitepros').forEach(sp=>sp.classList.toggle('active'));
            if (window.innerWidth >= 1365){
              const parent = document.querySelector('.sitedetails');
              if (parent){
                let max=0;
                parent.querySelectorAll('.sitepros .methodlist').forEach(m=>{ max = Math.max(max, m.offsetHeight || 0); });
                const one = parent.querySelector('.sitepros');
                const total = (one ? one.offsetHeight : 0) + max;
                const cur = parseInt(window.getComputedStyle(parent).height) || 0;
                if (parent.querySelectorAll('.sitepros.active').length){ if (cur < total) parent.style.height = total+'px'; }
                else { parent.style.height = ''; }
              }
            }
          }
        });
      });

      // подсветка активного пункта при скролле
      function highlightCurrent(){
        const threshold = 400;
        let current = -1;
        lis.forEach((li, idx)=>{
          const sel = li.getAttribute('data-target');
          const el  = sel ? document.querySelector(sel) : null;
          if (!el) return;
          const rect = el.getBoundingClientRect();
          if (rect.top - threshold <= 0) current = idx;
        });
        if (current === -1) current = 0;
        lis.forEach((li,i)=> li.classList.toggle('current', i===current));
      }
      highlightCurrent();
      window.addEventListener('scroll', highlightCurrent);
      window.addEventListener('resize', highlightCurrent);
    }

  // TOPIC PAGE: оставляем кликабельность как была
  } else if (path.includes('/topic/')) {
    const navReview = document.querySelector('.nav-review.blog');
    if (!navReview) return;

    const navItems = navReview.querySelectorAll('li');
    const textColInfos = document.querySelectorAll('.text-col-info');
    if (navItems.length !== textColInfos.length) return;

    const threshold = 220;
    navItems.forEach((li, index) => {
      const targetElement = textColInfos[index];
      li.addEventListener('click', () => {
        const rect = targetElement.getBoundingClientRect();
        const offsetTop = window.scrollY + rect.top - 150;
        window.scrollTo({ top: offsetTop, behavior: 'smooth' });
        targetElement.classList.remove('navmark'); void targetElement.offsetWidth;
        targetElement.classList.add('navmark');
        targetElement.addEventListener('animationend', function handler() {
          targetElement.classList.remove('navmark');
          targetElement.removeEventListener('animationend', handler);
        });
      });
    });

    function highlightTopicSection() {
      let currentIndex = -1;
      textColInfos.forEach((section, index) => {
        const rect = section.getBoundingClientRect();
        if (rect.top - threshold <= 0) currentIndex = index;
      });
      if (currentIndex === -1) currentIndex = 0;
      navItems.forEach((li, index) => { li.classList.toggle('current', index === currentIndex); });
    }
    highlightTopicSection();
    window.addEventListener('scroll', highlightTopicSection);
    window.addEventListener('resize', highlightTopicSection);
  }
})();

const boxes = Array.from(document.querySelectorAll('.box:not(.main)'));

boxes.forEach((box) => {
  const logoLink = box.querySelector('.logobg a[href]');
  if (!logoLink) return;

  const href = logoLink.getAttribute('href');
  const h2 = box.querySelector('.content h2:first-child');
  if (!h2) return;

  // Если в h2 уже есть ссылка - выходим, чтобы не делать вложенные <a>
  if (h2.querySelector('a')) return;

  const a = document.createElement('a');
  a.href = href;
  a.classList.add('boxtitle');

  // Переносим ВСЁ текущее содержимое h2 внутрь ссылки (сохраняет разметку/иконки и т.п.)
  while (h2.firstChild) {
    a.appendChild(h2.firstChild);
  }

  h2.appendChild(a);
});

  const mq = window.matchMedia("(min-width: 1281px)");

  function initLeftPanelScroll() {
    const leftBlock = document.querySelector(".siteleftpannel .siteblock");
    if (!leftBlock) return;

    let isScrolled = false;

    function updateLeftPanel() {
      const y = window.scrollY;

      if (!isScrolled && y > 70) {
        isScrolled = true;
        leftBlock.classList.add("is-animated");
        leftBlock.classList.add("is-offset");
        leftBlock.classList.remove("no-animate");
      } else if (isScrolled && y < 40) {
        isScrolled = false;
        leftBlock.classList.add("no-animate");
        leftBlock.classList.remove("is-offset");
      }
    }

    requestAnimationFrame(() => {
      leftBlock.classList.add("is-ready");
      updateLeftPanel();
    });

    window.addEventListener("scroll", updateLeftPanel, { passive: true });

    // вернём функцию очистки (важно для ресайза)
    return () => {
      window.removeEventListener("scroll", updateLeftPanel);
      leftBlock.classList.remove("is-offset", "is-animated", "no-animate", "is-ready");
      isScrolled = false;
    };
  }

  let destroyFn = null;

  function handleWidthChange(e) {
    if (e.matches) {
      // >=1281px
      if (!destroyFn) {
        destroyFn = initLeftPanelScroll();
      }
    } else {
      // <=1280px
      if (destroyFn) {
        destroyFn();
        destroyFn = null;
      }
    }
  }

  // init
  handleWidthChange(mq);

  // слушаем изменение ширины
  mq.addEventListener("change", handleWidthChange);

document.addEventListener("DOMContentLoaded", function () {
  if (
    !window.location.pathname.includes("/privacy-policy") &&
    !window.location.pathname.includes("/terms-of-service") &&
    !window.location.pathname.includes("/contact-us") &&
    !window.location.pathname.includes("/responsibility") &&
    !isErrorPage
  ) {
    const boxContainer = document.querySelector(".category-selector");
    if (!boxContainer) return;

    const pages = document.querySelector(".pages");
    const desktopMenu = window.matchMedia("(min-width: 1281px)");

    function fitCategoryMenu() {
      if (!desktopMenu.matches) return;
      const menu = boxContainer.querySelector(":scope > .category:hover > .submenu");
      if (!menu) {
        boxContainer.style.removeProperty("--menu-height");
        return;
      }

      // scrollHeight includes the open, absolutely positioned second level.
      const top = menu.getBoundingClientRect().top - boxContainer.getBoundingClientRect().top;
      boxContainer.style.setProperty("--menu-height", Math.ceil(top + menu.scrollHeight + 6) + "px");
    }

    boxContainer.addEventListener("mouseover", fitCategoryMenu);
    boxContainer.addEventListener("mouseleave", fitCategoryMenu);
    window.addEventListener("resize", fitCategoryMenu);
    desktopMenu.addEventListener("change", () => {
      boxContainer.style.removeProperty("--menu-height");
      if (!desktopMenu.matches) return;
      boxContainer.classList.remove("current");
      pages?.classList.remove("hardplaced");
      boxContainer.querySelectorAll(".current, .big-category.active").forEach(item => {
        item.classList.remove("current");
        if (item.matches(".big-category")) item.classList.remove("active");
      });
      boxContainer.querySelectorAll(".submenu").forEach(menu => menu.style.removeProperty("left"));
      fitCategoryMenu();
    });

    const spaceboxContainer = document.querySelector(".spaceblock");

    const buttonsContainer = document.createElement("div");
    const prevButtonContainer = document.createElement("button");
    const nextButtonContainer = document.createElement("button");

    const categoryItems = () =>
      Array.from(boxContainer.querySelectorAll(":scope > div.category"));

    const hasBoxes = () => categoryItems().length > 0;

    let scrollPosition = 0;
    let buttonScrollPosition = 0;
    let isMouseDown = false;
    let startX = 0;
    let startY = 0;
    let scrollLeft = 0;

    function updateLastVisibleCategory() {
      const items = getItemMetrics();
      const currentLeft = boxContainer.scrollLeft;
      const viewportRight = currentLeft + boxContainer.clientWidth;
      const tolerance = 2;

      // Сначала очищаем прошлый last
      items.forEach(({ element }) => {
        const categoryBox = element.querySelector("a.category-box, div.category-box");
        if (categoryBox) {
          categoryBox.classList.remove("last");
        }
      });

      // Берем все видимые элементы
      const visibleItems = items.filter(
        (item) => item.right > currentLeft + tolerance && item.left < viewportRight - tolerance
      );

      if (!visibleItems.length) return;

      // Последний видимый
      const lastVisibleItem = visibleItems[visibleItems.length - 1];
      const lastCategoryBox = lastVisibleItem.element.querySelector(
        "a.category-box, div.category-box"
      );

      if (lastCategoryBox) {
        lastCategoryBox.classList.add("last");
      }
    }

    buttonsContainer.classList.add("buttons-container");
    prevButtonContainer.classList.add("controls-button", "disabled");
    prevButtonContainer.setAttribute("aria-label", "Prev Category");
    prevButtonContainer.innerHTML = '<i class="officon chevron left"></i>';

    nextButtonContainer.classList.add("controls-button");
    nextButtonContainer.setAttribute("aria-label", "Next Category");
    nextButtonContainer.innerHTML = '<i class="officon chevron right"></i>';

    buttonsContainer.appendChild(prevButtonContainer);
    buttonsContainer.appendChild(nextButtonContainer);

    // Вставка кнопок:
    // 1) перед .spaceblock если он есть
    // 2) иначе сразу после .category-selector
    if (spaceboxContainer && spaceboxContainer.parentNode) {
      spaceboxContainer.parentNode.insertBefore(buttonsContainer, spaceboxContainer);
    } else {
      boxContainer.insertAdjacentElement("afterend", buttonsContainer);
    }

    prevButtonContainer.addEventListener("click", () => {
      if (!hasBoxes()) return;

      const target = getPrevScrollPosition();
      boxContainer.scrollTo({ left: target, behavior: "smooth" });
      buttonScrollPosition = target;
      scrollPosition = target;

      requestAnimationFrame(updateLastVisibleCategory);
    });

    nextButtonContainer.addEventListener("click", () => {
      if (!hasBoxes() || !hasNextHiddenItem()) return;

      const target = getNextScrollPosition();

      if (Math.abs(target - boxContainer.scrollLeft) <= 2) {
        updateControlsState();
        return;
      }

      boxContainer.scrollTo({ left: target, behavior: "smooth" });
      buttonScrollPosition = target;
      scrollPosition = target;

      requestAnimationFrame(() => {
        updateControlsState();
        updateLastVisibleCategory();
      });
    });

    boxContainer.addEventListener("click", (e) => {
      if (desktopMenu.matches) return;
      const targetBox = e.target.closest(".category-box");
      const bigCategoryLink = e.target.closest(".big-category a");
      const submenu2 = e.target.closest(".submenu2");

      if (submenu2) return;

      if (targetBox) {
        const parentListItem = targetBox.closest(".category");
        const submenu = parentListItem ? parentListItem.querySelector(".submenu") : null;

        const isTargetBoxNewest = targetBox.classList.contains("newest");

        if (!isTargetBoxNewest) {
          e.preventDefault();
        }

        const allTargetBoxes = boxContainer.querySelectorAll(".category-box");
        allTargetBoxes.forEach((box) => {
          if (box !== targetBox) {
            box.classList.remove("current");
            const parent = box.closest(".category");
            const siblingSubmenu = parent ? parent.querySelector(".submenu") : null;
            if (siblingSubmenu) {
              siblingSubmenu.classList.remove("current");
            }
          }
        });

        boxContainer.classList.remove("current");
        targetBox.classList.toggle("current");

        const isActive = Array.from(allTargetBoxes).some((box) =>
          box.classList.contains("current")
        );

        if (isActive) {
          boxContainer.classList.add("current");
          if (pages) pages.classList.add("hardplaced");
        } else {
          if (pages) pages.classList.remove("hardplaced");
        }

        if (submenu) {
          submenu.classList.toggle("current");
          centerSubmenu(submenu);
        }
      }

      if (bigCategoryLink) {
        const bigCategory = bigCategoryLink.closest(".big-category");
        if (!bigCategory) return;

        const hasSubmenu2 = bigCategory.querySelector(".submenu2");

        if (hasSubmenu2) {
          e.preventDefault();
        }

        const isActive = bigCategory.classList.contains("active");

        const bigCategories = document.querySelectorAll(".big-category.active");
        bigCategories.forEach((item) => {
          item.classList.remove("active");
          const submenu2 = item.querySelector(".submenu2");
          if (submenu2) {
            submenu2.classList.remove("current");
          }
        });

        if (!isActive) {
          bigCategory.classList.add("active");
          const submenu2El = bigCategory.querySelector(".submenu2");
          if (submenu2El) {
            submenu2El.classList.add("current");
          }
        }
      }

      if (e.target.closest(".submenu2 a")) {
        return;
      }
    });

    boxContainer.addEventListener("click", function (event) {
      if (event.target === boxContainer) {
        const boxesCurrent = boxContainer.querySelectorAll(".category-box.current");
        const submenuCurrent = boxContainer.querySelectorAll(".submenu.current");

        boxContainer.classList.remove("current");
        if (pages) pages.classList.remove("hardplaced");

        boxesCurrent.forEach(function (box) {
          box.classList.remove("current");
        });

        submenuCurrent.forEach(function (submenu) {
          submenu.classList.remove("current");
        });

        const activeBigCategories = document.querySelectorAll(".big-category.active");
        activeBigCategories.forEach((item) => {
          item.classList.remove("active");
          const submenu2 = item.querySelector(".submenu2");
          if (submenu2) {
            submenu2.classList.remove("current");
          }
        });
      }
    });

    function getContainerPaddingRight() {
      const styles = window.getComputedStyle(boxContainer);
      return parseFloat(styles.paddingRight) || 0;
    }

    function getMaxScrollLeft() {
      return boxContainer.scrollWidth - boxContainer.clientWidth;
    }

    function getVisibleContentWidth() {
      const styles = window.getComputedStyle(boxContainer);
      const paddingLeft = parseFloat(styles.paddingLeft) || 0;
      const paddingRight = parseFloat(styles.paddingRight) || 0;

      return boxContainer.clientWidth - paddingLeft - paddingRight;
    }

    function getRightScrollTolerance() {
      const rightPadding = getContainerPaddingRight();

      return Math.max(8, rightPadding + 2);
    }

    function hasNextHiddenItem() {
      const items = getItemMetrics();
      const currentLeft = boxContainer.scrollLeft;
      const visibleContentWidth = getVisibleContentWidth();
      const viewportRight = currentLeft + visibleContentWidth;
      const tolerance = getRightScrollTolerance();

      return items.some((item) => item.right > viewportRight + tolerance);
    }

    function updateControlsState() {
      if (boxContainer.scrollLeft <= 1) {
        prevButtonContainer.classList.add("disabled");
      } else {
        prevButtonContainer.classList.remove("disabled");
      }

      if (hasNextHiddenItem()) {
        nextButtonContainer.classList.remove("disabled");
      } else {
        nextButtonContainer.classList.add("disabled");
      }
    }

    boxContainer.addEventListener("scroll", () => {
      scrollPosition = boxContainer.scrollLeft;
      buttonScrollPosition = boxContainer.scrollLeft;

      updateControlsState();
      updateLastVisibleCategory();
    });

    updateControlsState();
    updateLastVisibleCategory();

    boxContainer.addEventListener("mousedown", (e) => {
      e.preventDefault();
      isMouseDown = true;
      startX = e.pageX - boxContainer.offsetLeft;
      scrollLeft = boxContainer.scrollLeft;
    });

    boxContainer.addEventListener("mousemove", (e) => {
      if (!isMouseDown) return;
      e.preventDefault();
      const x = e.pageX - boxContainer.offsetLeft;
      const walk = (x - startX) * 0.6;
      const newScrollLeft = scrollLeft - walk;
      boxContainer.scrollLeft = newScrollLeft;
      buttonScrollPosition = newScrollLeft;
    });

    boxContainer.addEventListener("mouseup", () => {
      isMouseDown = false;
    });

    boxContainer.addEventListener("mouseleave", () => {
      isMouseDown = false;
    });

    boxContainer.addEventListener("touchstart", (e) => {
      const touch = e.touches[0];
      isMouseDown = true;
      startX = touch.pageX - boxContainer.offsetLeft;
      scrollLeft = boxContainer.scrollLeft;
      startY = touch.pageY;
    });

    boxContainer.addEventListener("touchmove", (e) => {
      if (!isMouseDown) return;

      const touch = e.touches[0];
      const x = touch.pageX - boxContainer.offsetLeft;
      const y = touch.pageY;

      const horizontalMove = Math.abs(x - startX);
      const verticalMove = Math.abs(y - startY);

      if (horizontalMove > verticalMove) {
        const walk = (x - startX) * 1.2;
        const newScrollLeft = scrollLeft - walk;
        boxContainer.scrollLeft = newScrollLeft;
        buttonScrollPosition = newScrollLeft;
      }
    });

    boxContainer.addEventListener("touchend", () => {
      isMouseDown = false;
    });

    const categoryElements = Array.from(
      boxContainer.querySelectorAll(":scope > div.category")
    );

    if (categoryElements.length) {
      categoryElements.sort(function (a, b) {
        const aCategoryBox = a.querySelector("a.category-box, div.category-box");
        const bCategoryBox = b.querySelector("a.category-box, div.category-box");

        if (!aCategoryBox || !bCategoryBox) return 0;

        function getWeight(categoryBox) {
          let weight = 0;

          if (categoryBox.classList.contains("active")) {
            weight -= 3; // выше всего
          } else if (categoryBox.classList.contains("locked")) {
            weight -= 2; // ниже active
          }

          if (categoryBox.classList.contains("last")) {
            weight += 1;
          }

          return weight;
        }

        const aWeight = getWeight(aCategoryBox);
        const bWeight = getWeight(bCategoryBox);

        if (aWeight !== bWeight) {
          return aWeight - bWeight;
        }

        return Math.random() - 0.5;
      });

      boxContainer.innerHTML = "";
      categoryElements.forEach(function (element) {
        boxContainer.appendChild(element);
      });

      updateLastVisibleCategory();
    }

    buttonsContainer.scrollLeft = buttonScrollPosition;

    function getContainerPaddingLeft() {
      const styles = window.getComputedStyle(boxContainer);
      return parseFloat(styles.paddingLeft) || 0;
    }

    function getItemMetrics() {
      const items = categoryItems();
      const containerPaddingLeft = getContainerPaddingLeft();

      return items.map((item) => {
        const style = window.getComputedStyle(item);
        const marginLeft = parseFloat(style.marginLeft) || 0;
        const marginRight = parseFloat(style.marginRight) || 0;

        // Компенсируем padding контейнера
        const left = item.offsetLeft - containerPaddingLeft - marginLeft;
        const width = item.offsetWidth + marginLeft + marginRight;
        const right = left + width;

        return {
          element: item,
          left,
          right,
          width
        };
      });
    }

    function getEffectiveMaxScrollLeft() {
      const items = getItemMetrics();
      const visibleContentWidth = getVisibleContentWidth();

      if (!items.length) return 0;

      const lastItem = items[items.length - 1];

      return Math.max(0, Math.round(lastItem.right - visibleContentWidth));
    }

    function clampScroll(value) {
      const effectiveMaxScrollLeft = getEffectiveMaxScrollLeft();

      if (value <= 2) return 0;

      return Math.max(0, Math.min(Math.round(value), effectiveMaxScrollLeft));
    }

    function getNextScrollPosition() {
      const items = getItemMetrics();
      const currentLeft = boxContainer.scrollLeft;
      const visibleContentWidth = getVisibleContentWidth();
      const viewportRight = currentLeft + visibleContentWidth;
      const tolerance = getRightScrollTolerance();

      const nextItem = items.find((item) => item.right > viewportRight + tolerance);

      if (!nextItem) return currentLeft;

      const target = nextItem.right - visibleContentWidth;
      const normalizedTarget = clampScroll(target);

      if (normalizedTarget <= currentLeft + 2) {
        return currentLeft;
      }

      return normalizedTarget;
    }

    function getPrevScrollPosition() {
      const items = getItemMetrics();
      const currentLeft = boxContainer.scrollLeft;
      const tolerance = 6;

      const prevItems = items.filter((item) => item.left < currentLeft - tolerance);

      if (!prevItems.length) return 0;

      const prevItem = prevItems[prevItems.length - 1];

      return clampScroll(prevItem.left);
    }

    function centerSubmenu(submenu) {
      const screenWidth = window.innerWidth;
      const submenuWidth = submenu.offsetWidth;
      const currentScrollLeft = boxContainer.scrollLeft;

      const offsetX = (screenWidth - submenuWidth) / 2 + currentScrollLeft;
      submenu.style.left = `${offsetX}px`;
    }
  }
});

// /assets/js/main-mode-insert.js
$(function () {
  // Общие настройки для всех слайдеров
  const mainSliderOptions = {
    slidesToShow: 4,
    slidesToScroll: 1,
    autoplay: true,
    infinite: true,
    speed: 450,
    autoplaySpeed: 5500,
    pauseOnHover: true,
    prevArrow:
      '<button aria-label="Prev Slide" class="prev-button controls-button"><i class="officon chevron left"></i></button>',
    nextArrow:
      '<button aria-label="Next Slide" class="next-button controls-button"><i class="officon chevron right"></i></button>',
    dots: false,
    responsive: [
      {
        breakpoint: 1024,
        settings: {
          slidesToShow: 3
        }
      },
      {
        breakpoint: 600,
        settings: {
          slidesToShow: 2
        }
      }
    ]
  };

  function initModesSlider($el) {
    if (!$el.length || $el.hasClass('slick-initialized')) return;

    $el.slick(mainSliderOptions);

    const sliderEl = $el.get(0);
    if (typeof updateURLs === 'function' && sliderEl) {
      updateURLs(sliderEl);
    }
  }

  // 1) Главный слайдер вверху страницы
  initModesSlider($('.main-mode-selection'));

  $('.boxes-holder').each(function () {
    const $boxesHolder = $(this);
    const $allBoxes = $boxesHolder.children('.box');
    const $visibleBoxes = $allBoxes.filter(':not(.hidden):not(.hidden-route)');

    if (!$boxesHolder.closest('.main-page').length && $visibleBoxes.length >= 12) {
      const importPath =
        typeof languageTag !== 'undefined' && languageTag === 'ru'
          ? '/code-parts/micro-parts/main-mode-import-ru.html'
          : '/code-parts/micro-parts/main-mode-import.html';

      $.get(importPath, function (html) {
        const $importedContent = $(html);
        const $anchor = $visibleBoxes.eq(11);

        if ($anchor.length) {
          $anchor.after($importedContent);
        } else {
          $boxesHolder.append($importedContent);
        }

        // Если внутри импортированного блока есть .main-mode-selection - инициализируем её
        const $slider = $importedContent.filter('.main-mode-selection').length
          ? $importedContent.filter('.main-mode-selection')
          : $importedContent.find('.main-mode-selection');

        initModesSlider($slider);
      });
    }
  });
});


window.initPayments = function () {
  const basePath = "/code-parts/site-infos";
  const boxesHolder = document.querySelector(".boxes-holder");
  const paymentsButton = document.querySelector(".payments-button");

  if (!paymentsButton || !boxesHolder) return;

  const boxes = Array.from(boxesHolder.querySelectorAll(".box"));

  let depositList, withdrawalList, depositInput, withdrawalInput;
  let paymentContainersLoaded = false;

  const originalOrder = boxes.slice();

  function loadPaymentMethods(filePath) {
    return fetch(filePath).then(res => res.json());
  }

  function transformLinkToDiv(htmlString) {
    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = htmlString.trim();
    const link = tempDiv.querySelector("a");
    if (!link) return htmlString;

    const aria = link.getAttribute("aria-label") || "";
    const className = link.className || "";
    const div = document.createElement("div");
    div.className = `payment-method ${className}`;
    div.textContent = aria;
    return div.outerHTML;
  }

  function addMethodWithoutDuplicates(arr, set, html) {
    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = html.trim();
    const link = tempDiv.querySelector("a");
    if (!link) return;

    const label = link.getAttribute("aria-label") || "";
    if (!set.has(label)) {
      arr.push(html);
      set.add(label);
    }
  }

  function populatePaymentList(container, list) {
    container.innerHTML = "";
    list.forEach(html => container.insertAdjacentHTML("beforeend", transformLinkToDiv(html)));
  }

  function reorderBoxesToFront() {
    const visible = boxes.filter(box => !box.classList.contains("hidden-deposit") && !box.classList.contains("hidden-withdrawal"));
    const sortedVisible = originalOrder.filter(b => visible.includes(b));
    const hidden = originalOrder.filter(b => !visible.includes(b));
    [...sortedVisible, ...hidden].forEach(box => boxesHolder.appendChild(box));
  }

  function restoreOriginalBoxOrder() {
    originalOrder.forEach(box => boxesHolder.appendChild(box));
  }

  function allFiltersCleared() {
    return boxes.every(box => !box.classList.contains("hidden-deposit") && !box.classList.contains("hidden-withdrawal"));
  }

  function animateBoxesSequentially(visibleBoxes) {
    visibleBoxes.forEach((box, index) => {
      const delay = (index + 1) * 0.15;
      box.style.animationDelay = `${delay}s`;
      box.classList.add("animate-in");
      box.addEventListener("animationend", () => {
        box.classList.remove("animate-in");
        box.style.animationDelay = "";
        box.classList.remove("was-hidden");
      }, { once: true });
    });
  }

  function clearFilter(input, hiddenClass) {
    input.value = "";
    const visibleBoxes = [];
    boxes.forEach(box => {
      if (box.classList.contains(hiddenClass)) {
        box.classList.remove(hiddenClass);
        if (!box.classList.contains("hidden-deposit") && !box.classList.contains("hidden-withdrawal")) {
          box.classList.add("was-hidden");
          visibleBoxes.push(box);
        }
      }
    });
    animateBoxesSequentially(visibleBoxes);
    if (allFiltersCleared()) restoreOriginalBoxOrder();
    else reorderBoxesToFront();
    const closeButton = input.closest("form").querySelector(".payment-close-button");
    checkCloseButtonVisibility(closeButton, input, hiddenClass);
    input.closest("form").querySelector(".selected")?.classList.remove("selected");
  }

  function filterBoxesByMethod(method, type) {
    const methodLC = method.toLowerCase();
    const hiddenClass = type === "deposit" ? "hidden-deposit" : "hidden-withdrawal";

    const promises = boxes.map(box => {
      const link = box.querySelector(".logobg a");
      if (!link) return Promise.resolve();
      const path = link.getAttribute("href").split("/").pop();
      const filePath = `${basePath}/${path}.json`;
      return fetch(filePath)
        .then(res => res.json())
        .then(data => {
          const methods = (type === "deposit" ? data.firstMethodContent : data.secondMethodContent) || [];
          const hasMethod = methods.some(html => {
            const temp = document.createElement("div");
            temp.innerHTML = html.trim();
            const a = temp.querySelector("a");
            return a && a.getAttribute("aria-label").toLowerCase() === methodLC;
          });
          if (hasMethod) {
            box.classList.remove(hiddenClass);
            if (!box.classList.contains("hidden-deposit") && !box.classList.contains("hidden-withdrawal")) {
              box.classList.add("was-hidden");
            }
          } else {
            box.classList.add(hiddenClass);
          }
        });
    });

    Promise.all(promises).then(() => {
      const reveal = boxes.filter(b => b.classList.contains("was-hidden") && !b.classList.contains("hidden-deposit") && !b.classList.contains("hidden-withdrawal"));
      animateBoxesSequentially(reveal);
      if (allFiltersCleared()) restoreOriginalBoxOrder();
      else reorderBoxesToFront();
    });
  }

  function checkCloseButtonVisibility(btn, input, hiddenClass) {
    const hasFilter = input.value !== "" || Array.from(boxes).some(b => b.classList.contains(hiddenClass));
    btn.classList.toggle("visible", hasFilter);
  }

  const paymentsBlock = document.createElement("div");
  paymentsBlock.className = "payments-block";

  const block1 = document.createElement("div");
  block1.className = "payments-block-separate";
  block1.appendChild(paymentsButton);

  const block2 = document.createElement("div");
  block2.className = "payments-block-separate";
  paymentsBlock.append(block1, block2);
  boxesHolder.insertBefore(paymentsBlock, boxesHolder.firstChild);

  const depositContainer = document.createElement("div");
  depositContainer.className = "payment-container";
  depositContainer.innerHTML = `
    <form id="payment-form">
      <input type="text" id="filter-input" autocomplete="off" readonly>
      <div class="methodlist payment-list"></div>
      <div class="payment-close-button"><i class="officon cross"></i></div>
    </form>`;

  const withdrawalContainer = document.createElement("div");
  withdrawalContainer.className = "payment-container";
  withdrawalContainer.innerHTML = `
    <form id="withdrawal-form">
      <input type="text" id="withdrawal-filter-input" autocomplete="off" readonly>
      <div class="methodlist payment-list" id="withdrawal-payment-list"></div>
      <div class="payment-close-button"><i class="officon cross"></i></div>
    </form>`;

  block2.append(depositContainer, withdrawalContainer);

  depositList = depositContainer.querySelector(".payment-list");
  depositInput = depositContainer.querySelector("#filter-input");
  withdrawalList = withdrawalContainer.querySelector(".payment-list");
  withdrawalInput = withdrawalContainer.querySelector("#withdrawal-filter-input");

  const translations = {
    deposit: { en: "Deposit", ru: "Пополнение" },
    withdraw: { en: "Withdraw", ru: "Вывод" }
  };

  function getTranslation(key) {
    return translations[key][languageTag] || translations[key].en;
  }

  function applyTranslations() {
    depositInput.setAttribute("placeholder", getTranslation("deposit"));
    withdrawalInput.setAttribute("placeholder", getTranslation("withdraw"));
  }

  applyTranslations();

  paymentsButton.addEventListener("click", () => {
    paymentsBlock.classList.toggle("visible");
    if (!paymentContainersLoaded) {
      setupInputClickEvents();
      setupCloseButtons();
      loadPaymentMethodsOnDemand(depositList, withdrawalList);
      paymentContainersLoaded = true;
    }
  });

  function setupInputClickEvents() {
    depositInput.addEventListener("click", e => {
      e.stopPropagation();
      hideAllPaymentLists();
      depositList.classList.toggle("visible");
      depositInput.classList.toggle("active");
    });
    withdrawalInput.addEventListener("click", e => {
      e.stopPropagation();
      hideAllPaymentLists();
      withdrawalList.classList.toggle("visible");
      withdrawalInput.classList.toggle("active");
    });
  }

  function hideAllPaymentLists() {
    depositList.classList.remove("visible");
    withdrawalList.classList.remove("visible");
    depositInput.classList.remove("active");
    withdrawalInput.classList.remove("active");
  }

  function setupCloseButtons() {
    document.querySelector("#payment-form .payment-close-button")?.addEventListener("click", () => clearFilter(depositInput, "hidden-deposit"));
    document.querySelector("#withdrawal-form .payment-close-button")?.addEventListener("click", () => clearFilter(withdrawalInput, "hidden-withdrawal"));
  }

  function loadPaymentMethodsOnDemand(depositList, withdrawalList) {
    let depArr = [], withArr = [], depSet = new Set(), withSet = new Set();

    boxes.forEach(box => {
      const link = box.querySelector(".logobg a");
      if (!link) return;

      const path = link.getAttribute("href").split("/").pop();
      const filePath = `${basePath}/${path}.json`;

      loadPaymentMethods(filePath).then(data => {
        (data.firstMethodContent || []).forEach(html => addMethodWithoutDuplicates(depArr, depSet, html));
        (data.secondMethodContent || []).forEach(html => addMethodWithoutDuplicates(withArr, withSet, html));

        populatePaymentList(depositList, depArr);
        populatePaymentList(withdrawalList, withArr);
      });
    });
  }

  document.addEventListener("click", e => {
    if (e.target.classList.contains("payment-method")) {
      const method = e.target.textContent;
      const form = e.target.closest("form");
      const input = form.querySelector("input");
      input.value = method;
      form.querySelector(".payment-list").classList.remove("visible");
      form.querySelector(".selected")?.classList.remove("selected");
      e.target.classList.add("selected");

      const type = input.id.includes("withdrawal") ? "withdrawal" : "deposit";
      filterBoxesByMethod(method, type);
      const btn = form.querySelector(".payment-close-button");
      checkCloseButtonVisibility(btn, input, type === "withdrawal" ? "hidden-withdrawal" : "hidden-deposit");
    } else {
      hideAllPaymentLists();
    }
  });
};

if (typeof window.initPayments === "function") {
  window.initPayments();
}

(() => {
  const PARTICLE_COUNT = 45;
  const TARGET_FPS = 30;
  const FRAME_INTERVAL = 1000 / TARGET_FPS;

  const BACKGROUNDS = [
    "url(/img/icons/main-modes/rust-logo.png)",
    "url(/img/icons/main-modes/cs2-logo.png)",
    "url(/img/icons/main-modes/dota2-logo.png)",
    "url(/img/icons/main-modes/freebies.png)",
    "url(/img/icons/main-modes/steam.png)"
  ];

  const SafeStorage = {
    get(key) {
      try {
        return typeof StorageHelper !== "undefined" &&
          typeof StorageHelper.get === "function"
          ? StorageHelper.get(key)
          : null;
      } catch {
        return null;
      }
    },

    set(key, value) {
      try {
        if (
          typeof StorageHelper !== "undefined" &&
          typeof StorageHelper.set === "function"
        ) {
          StorageHelper.set(key, value);
        }
      } catch {
        /* ignore */
      }
    }
  };

  const desktopQuery = window.matchMedia("(min-width: 1366px)");

  let particleflakes = [];

  let animationFrameId = null;
  let resizeFrameId = null;

  let previousTime = 0;
  let viewportWidth = document.documentElement.clientWidth;
  let viewportHeight = document.documentElement.clientHeight;

  let enableAnimations = false;

  const storedParticles = SafeStorage.get("particles");

  let particles = storedParticles === null
    ? true
    : ![
        false,
        "false",
        0,
        "0"
      ].includes(storedParticles);

  SafeStorage.set("particles", particles);

  function runAfterDomReady(callback) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", callback, {
        once: true
      });
    } else {
      callback();
    }
  }

  function addMediaQueryListener(mediaQuery, handler) {
    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handler);
    } else if (typeof mediaQuery.addListener === "function") {
      mediaQuery.addListener(handler);
    }
  }

  function getRandomPosition(offset, size) {
    return Math.round(
      -offset + Math.random() * (size + offset * 2)
    );
  }

  class Particleflake {
    constructor(element, speed, xPos, yPos) {
      this.element = element;
      this.speed = speed;
      this.xPos = xPos;
      this.yPos = yPos;
      this.scale = 1;
      this.counter = 0;
      this.sign = Math.random() < 0.5 ? 1 : -1;

      this.element.style.opacity = String(
        (0.1 + Math.random()) / 3
      );
    }

    update(delta, width, height) {
      this.counter += (this.speed / 5000) * delta;

      this.xPos += (
        this.sign *
        delta *
        this.speed *
        Math.cos(this.counter)
      ) / 40;

      this.yPos +=
        Math.sin(this.counter) / 40 +
        (this.speed * delta) / 30;

      this.scale =
        0.5 +
        Math.abs((10 * Math.cos(this.counter)) / 20);

      this.element.style.transform =
        `translate3d(` +
        `${Math.round(this.xPos)}px, ` +
        `${Math.round(this.yPos)}px, 0) ` +
        `scale(${this.scale})`;

      if (this.yPos > height) {
        this.yPos = -50;
        this.xPos = getRandomPosition(50, width);
      }
    }
  }

  function updateToggleIcon(toggleElement) {
    const icon = toggleElement.querySelector(".officon");

    toggleElement.setAttribute(
      "aria-pressed",
      String(particles)
    );

    if (!icon) return;

    icon.classList.toggle("effect-on", particles);
    icon.classList.toggle("effect-off", !particles);
  }

  function updateViewport(resetParticles = false) {
    viewportWidth = document.documentElement.clientWidth;
    viewportHeight = document.documentElement.clientHeight;

    if (!resetParticles) return;

    for (const particle of particleflakes) {
      particle.xPos = getRandomPosition(50, viewportWidth);
      particle.yPos = getRandomPosition(50, viewportHeight);
    }
  }

  function clearParticles(container) {
    for (const particle of particleflakes) {
      particle.element.remove();
    }

    particleflakes = [];
    
    container
      .querySelectorAll(".particleflake")
      .forEach(element => element.remove());
  }

  function generateParticleflakes(container) {
    clearParticles(container);
    updateViewport();

    const fragment = document.createDocumentFragment();

    for (let index = 0; index < PARTICLE_COUNT; index++) {
      const element = document.createElement("div");

      element.className = "particleflake";

      element.style.backgroundImage =
        BACKGROUNDS[
          Math.floor(Math.random() * BACKGROUNDS.length)
        ];

      const xPos = getRandomPosition(50, viewportWidth);
      const yPos = getRandomPosition(50, viewportHeight);
      const speed = 5 + Math.random() * 40;

      fragment.appendChild(element);

      particleflakes.push(
        new Particleflake(
          element,
          speed,
          xPos,
          yPos
        )
      );
    }

    container.appendChild(fragment);
  }

  function stopAnimationLoop() {
    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }

    previousTime = 0;
  }

  function animate(currentTime) {
    animationFrameId = null;

    if (
      !enableAnimations ||
      !particles ||
      !desktopQuery.matches ||
      particleflakes.length === 0 ||
      document.hidden
    ) {
      return;
    }

    const elapsed = currentTime - previousTime;

    /*
     * requestAnimationFrame может работать в 60–240 FPS.
     * DOM обновляем не чаще TARGET_FPS.
     */
    if (elapsed >= FRAME_INTERVAL) {
      const delta = Math.min(
        elapsed / FRAME_INTERVAL,
        3
      );

      previousTime =
        currentTime - (elapsed % FRAME_INTERVAL);

      for (const particle of particleflakes) {
        particle.update(
          delta,
          viewportWidth,
          viewportHeight
        );
      }
    }

    animationFrameId = requestAnimationFrame(animate);
  }

  function startAnimationLoop() {
    /*
     * Не создаём второй параллельный цикл.
     */
    if (animationFrameId !== null) return;

    previousTime = performance.now();
    animationFrameId = requestAnimationFrame(animate);
  }

  function stop(container) {
    enableAnimations = false;

    stopAnimationLoop();
    clearParticles(container);

    container.style.display = "none";
  }

  function start(container, toggleElement) {
    updateToggleIcon(toggleElement);

    if (!particles || !desktopQuery.matches) {
      stop(container);
      return;
    }

    container.style.display = "block";
    enableAnimations = true;

    /*
     * Повторно не генерируем частицы, если они уже существуют.
     */
    if (particleflakes.length === 0) {
      generateParticleflakes(container);
    }

    startAnimationLoop();
  }

  function handleResize() {
    /*
     * Не выполняем перерасчёт на каждое resize-событие.
     */
    if (resizeFrameId !== null) return;

    resizeFrameId = requestAnimationFrame(() => {
      resizeFrameId = null;

      updateViewport(
        enableAnimations && particleflakes.length > 0
      );
    });
  }

  function toggleParticles(container, toggleElement) {
    particles = !particles;

    SafeStorage.set("particles", particles);

    if (particles) {
      start(container, toggleElement);
    } else {
      updateToggleIcon(toggleElement);
      stop(container);
    }
  }

  function init() {
    const container = document.querySelector(
      "#particleflakeContainer"
    );

    const toggleElement = document.querySelector(
      "#particles-toggle"
    );

    if (!container || !toggleElement) return;

    /*
     * Защита на случай повторного подключения скрипта.
     */
    if (container.dataset.particlesInitialized === "true") {
      return;
    }

    container.dataset.particlesInitialized = "true";

    updateViewport();
    start(container, toggleElement);

    toggleElement.addEventListener("click", () => {
      toggleParticles(container, toggleElement);
    });

    addMediaQueryListener(desktopQuery, () => {
      updateViewport();
      start(container, toggleElement);
    });

    window.addEventListener("resize", handleResize, {
      passive: true
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        enableAnimations = false;
        stopAnimationLoop();
        return;
      }

      start(container, toggleElement);
    });
  }

  runAfterDomReady(init);
})();


function loadCachedData(key) {
  return StorageHelper.getJSON(key);
}

function saveToCache(key, data) {
  StorageHelper.setJSON(key, data);
}

// path: /assets/js/header-hide.js
(() => {
  const header = document.querySelector('header');
  if (!header) return;

  const cfg = {
    upVelocityReveal: 0.6,   // px/ms - "резкость" апа (≈600 px/s)
    upDeltaReveal: 80,       // px - альт. порог рывка вверх
    ignoreDelta: 2,          // px - игнор шума
    minLockMs: 400,          // ms - защита от мгновенного скрытия
    hideAfter: () => headerH + 12,
    scrollHiddenAfter: 100   // px - когда включать "долгую" скрытность
  };

  let headerH = header.offsetHeight;
  let lastY = Math.max(0, window.scrollY || 0);
  let lastT = performance.now();
  let ticking = false;
  let lockUntil = 0;

  let hidden = false;        // состояние is-hidden
  let scrollHidden = false;  // состояние scroll-hidden

  const hide = () => {
    if (!hidden) { header.classList.add('is-hidden'); hidden = true; }
  };

  const show = (lock = false) => {
    if (hidden) { header.classList.remove('is-hidden'); hidden = false; }
    if (lock) lockUntil = performance.now() + cfg.minLockMs; // почему: не прячем сразу после резкого апа
  };

  const setScrollHidden = () => {
    if (!scrollHidden) { header.classList.add('scroll-hidden'); scrollHidden = true; }
  };

  const clearScrollHidden = () => {
    if (scrollHidden) { header.classList.remove('scroll-hidden'); scrollHidden = false; }
  };

  const update = () => {
    ticking = false;

    const now = performance.now();
    const y = Math.max(0, window.scrollY || 0); // почему: iOS bounce
    const dy = y - lastY;
    const dt = Math.max(16, now - lastT);
    const v = dy / dt;

    headerH = header.offsetHeight;

    // В самом верху всегда полностью показываем и сбрасываем "долгую" скрытность
    if (y <= 0) {
      show(false);
      clearScrollHidden();
      lastY = y; lastT = now;
      return;
    }

    // Микроподвижки игнорируем
    if (Math.abs(dy) <= cfg.ignoreDelta) {
      lastY = y; lastT = now;
      return;
    }

    // --- Логика is-hidden (как была) ---
    const fastUp = dy < 0 && ((-v) >= cfg.upVelocityReveal || (-dy) >= cfg.upDeltaReveal);

    if (fastUp) {
      show(true);
    } else if (dy > 0 && y > cfg.hideAfter() && now >= lockUntil) {
      hide();
    } else if (dy < 0) {
      show(false);
    }

    // --- Логика scroll-hidden (новая) ---
    // Включаем при движении вниз после условных 100px и больше не трогаем,
    // чтобы не "возвращался" при апе. Снимется только в блоке y <= 0.
    if (!scrollHidden && dy > 0 && y >= cfg.scrollHiddenAfter) {
      setScrollHidden();
    }

    lastY = y;
    lastT = now;
  };

  const onScroll = () => {
    if (!ticking) { requestAnimationFrame(update); ticking = true; }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { headerH = header.offsetHeight; }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    // почему: при возврате на вкладку устраняем "рывок" из-за устаревших lastY/lastT
    lastY = Math.max(0, window.scrollY || 0);
    lastT = performance.now();
  });

  update();
})();
document.addEventListener("DOMContentLoaded", () => {
  const BREAKPOINT = 1280;

  function getHiddenLimit() {
    return window.innerWidth <= BREAKPOINT ? 1 : 3;
  }

  function getHiddenCount(btn) {
    return window.innerWidth <= BREAKPOINT
      ? Number(btn.dataset.mobileHiddenCount || 0)
      : Number(btn.dataset.desktopHiddenCount || 0);
  }

function getRuPromoWord(count) {
  const n = Math.abs(count) % 100;
  const n1 = n % 10;

  if (n > 10 && n < 20) return "Промокодов";
  if (n1 > 1 && n1 < 5) return "Промокода";
  if (n1 === 1) return "Промокод";

  return "Промокодов";
}

function renderMoreText(btn) {
  const count = getHiddenCount(btn);

  const lang = document.documentElement.lang || "en";

  if (lang === "ru") {
    btn.querySelector("p").innerHTML =
      `Еще <span>${count}</span> ${getRuPromoWord(count)}`;
    return;
  }

  const template =
    btn.dataset.moreHtml ||
    '<span>{count}</span> More Promo Codes';

  btn.querySelector("p").innerHTML =
    template.replace("{count}", count);
}

  function renderHideText(btn) {
    const hideText = btn.dataset.hideText || "Hide Promo Codes";
    btn.querySelector("p").textContent = hideText;
  }

  document.querySelectorAll(".box-extra-links").forEach(section => {
    const list = section.querySelector(".promo-boxes-list");
    const btn = section.querySelector(".more-promos");

    if (!list || !btn) return;

    const promos = [...list.querySelectorAll(".promo-box")];

    function collapsePromos() {
      const limit = getHiddenLimit();

      promos.forEach((promo, index) => {
        const shouldHide = index >= limit;

        promo.classList.toggle("hidden", shouldHide);

        if (shouldHide) {
          promo.classList.remove("show");
        }
      });

      btn.classList.remove("active");
      renderMoreText(btn);
    }

    function expandPromos() {
      const limit = getHiddenLimit();

      promos.forEach((promo, index) => {
        if (index >= limit) {
          promo.classList.remove("hidden");
          promo.classList.add("show");
        }
      });

      btn.classList.add("active");
      renderHideText(btn);
    }

    collapsePromos();

    btn.addEventListener("click", () => {
      if (btn.classList.contains("active")) {
        collapsePromos();
      } else {
        expandPromos();
      }
    });

    window.addEventListener("resize", () => {
      if (!btn.classList.contains("active")) {
        collapsePromos();
      }
    });
  });
});

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".best-alternates").forEach((block) => {
    const boxes = Array.from(block.querySelectorAll(".rec-box"));
    if (boxes.length < 2) return;

    let activeIndex = Math.max(0, boxes.findIndex(box => box.classList.contains("active")));
    let timer = null;

    const setActive = (index) => {
      boxes.forEach(box => box.classList.remove("active"));
      boxes[index].classList.add("active");
      activeIndex = index;
    };

    const start = () => {
      if (timer) return;
      timer = setInterval(() => {
        setActive((activeIndex + 1) % boxes.length);
      }, 10000);
    };

    const stop = () => {
      clearInterval(timer);
      timer = null;
    };

    boxes.forEach((box, index) => {
      box.addEventListener("mouseenter", () => setActive(index));
    });

    block.addEventListener("mouseenter", stop);
    block.addEventListener("mouseleave", start);

    setActive(activeIndex);
    start();
  });
});

// ===== LOCALHOST: добавляем .html к внутренним ссылкам =====
(() => {
  const LOCAL_HOSTS = new Set([
    'localhost',
    '127.0.0.1',
    '0.0.0.0',
    '::1'
  ]);

  // На реальном сайте код вообще ничего не делает
  if (!LOCAL_HOSTS.has(window.location.hostname)) {
    return;
  }

  function fixLocalLink(link) {
    if (!link || !link.hasAttribute('href')) return;

    const href = link.getAttribute('href');

    if (
      !href ||
      href.startsWith('#') ||
      /^(mailto:|tel:|javascript:|data:)/i.test(href)
    ) {
      return;
    }

    let url;

    try {
      url = new URL(href, window.location.href);
    } catch {
      return;
    }

    // Не трогаем внешние ссылки
    if (url.origin !== window.location.origin) {
      return;
    }

    const pathname = url.pathname;

    // Не трогаем:
    // /
    // /ru/
    // уже существующие .html
    // файлы .css, .js, .json, .png и т.д.
    if (!pathname || pathname.endsWith('/')) {
      return;
    }

    const lastPart = pathname.split('/').pop();

    if (!lastPart || /\.[a-z0-9]+$/i.test(lastPart)) {
      return;
    }

    // Добавляем .html перед ?query и #hash
    url.pathname = pathname + '.html';

    link.setAttribute(
      'href',
      url.pathname + url.search + url.hash
    );
  }

  function fixAllLinks(root = document) {
    if (root.matches?.('a[href]')) {
      fixLocalLink(root);
    }

    root.querySelectorAll?.('a[href]').forEach(fixLocalLink);
  }

  function init() {
    // Исправляем уже существующие ссылки
    fixAllLinks(document);

    // Исправляем ссылки, которые добавляются динамически
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (
          mutation.type === 'attributes' &&
          mutation.attributeName === 'href'
        ) {
          fixLocalLink(mutation.target);
          return;
        }

        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            fixAllLinks(node);
          }
        });
      });
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href']
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

document.querySelectorAll('.main-guide-details').forEach((details) => {
    const summary = details.querySelector('summary');
    const content = details.querySelector('.main-guide-details-content');

    if (!summary || !content) return;

    let animation = null;
    let isClosing = false;
    let isExpanding = false;

    summary.addEventListener('click', (e) => {
        e.preventDefault();

        details.style.overflow = 'hidden';

        if (isClosing || !details.open) {
            openDetails();
        } else if (isExpanding || details.open) {
            closeDetails();
        }
    });

    function closeDetails() {
        isClosing = true;

        const startHeight = `${details.offsetHeight}px`;
        const endHeight = `${summary.offsetHeight}px`;

        if (animation) {
            animation.cancel();
        }

        animation = details.animate(
            {
                height: [startHeight, endHeight]
            },
            {
                duration: 150,
                easing: 'ease'
            }
        );

        animation.onfinish = () => {
            details.open = false;
            details.style.height = '';
            details.style.overflow = '';
            animation = null;
            isClosing = false;
        };

        animation.oncancel = () => {
            isClosing = false;
        };
    }

    function openDetails() {
        details.style.height = `${details.offsetHeight}px`;
        details.open = true;

        requestAnimationFrame(() => {
            isExpanding = true;

            const startHeight = `${summary.offsetHeight}px`;
            const endHeight = `${summary.offsetHeight + content.offsetHeight}px`;

            if (animation) {
                animation.cancel();
            }

            animation = details.animate(
                {
                    height: [startHeight, endHeight]
                },
                {
                    duration: 150,
                    easing: 'ease'
                }
            );

            animation.onfinish = () => {
                details.style.height = '';
                details.style.overflow = '';
                animation = null;
                isExpanding = false;
            };

            animation.oncancel = () => {
                isExpanding = false;
            };
        });
    }
});