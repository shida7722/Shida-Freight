import { createGlobeRenderer } from './globeRenderer.js';
import { createServicesThreeScene } from './servicesThreeScene.js';
import {
  clamp01,
  computeHorizon,
  computeServicesScroll,
  computeUnits,
  formatStatCount,
} from './kvMath.js';

const params = new URLSearchParams(window.location.search);
const isRecMode = params.has('rec');
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const isAutomated = isRecMode || navigator.webdriver === true;

const root = document.documentElement;
root.classList.add('js-anim');
if (isRecMode || reducedMotion) {
  root.classList.add('anim-done');
}

const headerEl = document.getElementById('sa-header');
const topProgressFill = document.getElementById('top-progress-fill');
const sideRailEl = document.getElementById('side-scroll-rail');
const headerLinks = Array.from(document.querySelectorAll('[data-nav-id]'));
const railButtons = Array.from(document.querySelectorAll('[data-rail-id]'));

const hwrapEl = document.getElementById('top');
const heroEl = document.getElementById('hero-stage');
const copyEl = document.getElementById('hero-copy');
const globeWrapEl = document.getElementById('hero-globe-wrap');
const globeCanvas = document.getElementById('globe');

const glowEl = document.getElementById('horizon-glow');

const statsSectionEl = document.getElementById('about');
const statsPhEl = document.getElementById('stats-ph');
const statNumEls = Array.from(document.querySelectorAll('.num-val[data-target]'));

const trackEl = document.getElementById('services');
const sceneEl = document.getElementById('services-scene');
const threeHostEl = document.getElementById('three-host');
const stripEl = document.getElementById('strip');
const giantEl = document.getElementById('giant-letters');
const spdEl = document.getElementById('spd');
const stripBarFillEl = document.getElementById('strip-bar-fill');

const footerEl = document.getElementById('contact');

// Modal refs
const quoteModalEl = document.getElementById('quote-modal');
const quoteFormEl = document.getElementById('quote-form');
const quoteConfirmEl = document.getElementById('quote-confirmation');
const quoteErrorEl = document.getElementById('quote-error');
const quoteRefEl = document.getElementById('quote-ref');
const quoteSummaryEl = document.getElementById('quote-confirm-copy');
const modeButtons = Array.from(document.querySelectorAll('[data-mode-btn]'));
const originSelect = document.getElementById('quote-origin');
const destSelect = document.getElementById('quote-destination');
const cargoInput = document.getElementById('quote-cargo');
const emailInput = document.getElementById('quote-email');

let selectedMode = 'Ocean FCL / LCL';
let units = computeUnits(window.innerWidth, window.innerHeight, heroEl?.offsetHeight || window.innerHeight);
let activeSection = 'top';
let isDarkSection = false;
let lastScrollPainted = -1;
let globeTimeSec = 0;

// Initialize Globe Renderer
const globe = globeCanvas ? createGlobeRenderer(globeCanvas) : null;

// Initialize Three.js Services Scene
const threeScene = threeHostEl ? createServicesThreeScene(threeHostEl) : null;

function applyViewportUnits() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  units = computeUnits(vw, vh, heroEl?.offsetHeight || vh);

  root.classList.toggle('m-port', units.isPort);
  root.classList.toggle('m-land', units.isLand);
  root.classList.toggle('m-hp', units.isHp);

  root.style.setProperty('--u', `${units.u}px`);
  root.style.setProperty('--uc', `${units.uc}px`);
  root.style.setProperty('--uv', `${units.uv}px`);
  root.style.setProperty('--us', `${units.us}px`);

  if (globe) {
    globe.resize();
    globe.render(globeTimeSec);
  }
  if (threeScene) {
    threeScene.resize(vw, vh);
  }
}

function setActiveNavUI(sec, headerDark, railDark) {
  if (sec !== activeSection) {
    activeSection = sec;
    for (const a of headerLinks) {
      a.classList.toggle('is-active', a.dataset.navId === sec);
    }
    for (const btn of railButtons) {
      btn.classList.toggle('is-active', btn.dataset.railId === sec);
    }
  }
  if (headerDark !== isDarkSection) {
    isDarkSection = headerDark;
    headerEl?.classList.toggle('is-dark', headerDark);
  }
  sideRailEl?.classList.toggle('is-dark', railDark);
}

function updateScrollEffects(force = false) {
  const scrollY = window.scrollY || window.pageYOffset || 0;
  if (!force && Math.abs(scrollY - lastScrollPainted) < 0.25) return;
  lastScrollPainted = scrollY;

  const vw = window.innerWidth;
  const vh = Math.max(1, window.innerHeight);
  const docMax = Math.max(1, root.scrollHeight - vh);
  const scrollRatio = clamp01(scrollY / docMax);

  if (topProgressFill) {
    topProgressFill.style.transform = `scaleX(${scrollRatio.toFixed(4)})`;
  }

  // Horizon Glow + Hero parallax (active on sticky desktop layout)
  if (hwrapEl && heroEl && glowEl) {
    if (!units.isSticky) {
      glowEl.style.opacity = '0';
      glowEl.style.visibility = 'hidden';
      heroEl.style.visibility = 'visible';
      if (copyEl) {
        copyEl.style.transform = 'none';
        copyEl.style.opacity = '1';
      }
      if (globeWrapEl) {
        globeWrapEl.style.transform = 'none';
        globeWrapEl.style.opacity = '1';
      }
    } else {
      const hwrapH = hwrapEl.offsetHeight || vh * 1.62;
      const hz = computeHorizon(hwrapH, scrollY, vh, units.isSticky);

      if (!hz.visible) {
        glowEl.style.opacity = '0';
        glowEl.style.visibility = 'hidden';
      } else {
        glowEl.style.visibility = 'visible';
        glowEl.style.opacity = hz.opacity.toFixed(4);
        glowEl.style.transform = `translate3d(0, ${(hz.drawnEdge * vh).toFixed(2)}px, 0)`;
      }

      heroEl.style.visibility = hz.heroVisible ? 'visible' : 'hidden';

      if (copyEl) {
        const copyFade = Math.max(0, 1 - hz.k * 1.15);
        copyEl.style.transform = `translate3d(0, ${(-hz.k * 42).toFixed(2)}px, 0)`;
        copyEl.style.opacity = copyFade.toFixed(3);
      }
      if (globeWrapEl) {
        const globeFade = Math.max(0, 1 - hz.k * 0.92);
        globeWrapEl.style.transform = `translate3d(0, ${(hz.k * 24).toFixed(2)}px, 0)`;
        globeWrapEl.style.opacity = globeFade.toFixed(3);
      }
    }
  }

  // Stats photo clip reveal & subtle parallax
  if (statsPhEl) {
    const rect = statsPhEl.getBoundingClientRect();
    if (rect.top < vh * 0.92 && rect.bottom > 0) {
      statsPhEl.classList.add('revealed');
    }
    const phMid = rect.top + rect.height * 0.5;
    const offset = ((phMid - vh * 0.5) / vh) * -14;
    statsPhEl.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;
  }

  // Services Three.js scrub + giant letters + dark card strip
  if (trackEl && sceneEl && stripEl) {
    const stripW = stripEl.scrollWidth || vw * 1.8;
    const lettersW = giantEl?.scrollWidth || vw * 1.6;
    const trackTop = trackEl.offsetTop;

    const svc = computeServicesScroll(scrollY, trackTop, vh, vw, stripW, lettersW, 4.04);
    const totalTrackH = (1 + svc.A + svc.B) * vh;
    trackEl.style.setProperty('--track-h', `${Math.round(totalTrackH)}px`);

    sceneEl.style.setProperty('--sx', `${svc.stripX.toFixed(2)}px`);
    sceneEl.style.setProperty('--lx', `${svc.lettersX.toFixed(2)}px`);

    const progress = svc.targetTime / 4.04;
    let bandRatio = 0.829;
    if (threeScene) {
      bandRatio = threeScene.setProgress(progress);
    }
    sceneEl.style.setProperty('--bg-split', `${(bandRatio * 100).toFixed(2)}%`);

    if (spdEl) {
      const kmh = progress > 0.02 && progress < 0.44
        ? Math.round((1 - (progress - 0.02) / 0.42) * 34 + 6)
        : 0;
      spdEl.textContent = `${String(kmh).padStart(2, '0')} KM/H`;
    }

    if (stripBarFillEl) {
      stripBarFillEl.style.transform = `scaleX(${svc.r.toFixed(4)})`;
    }

    // Active section & surface-aware darkness detection
    const aboutTop = statsSectionEl?.offsetTop ?? vh * 1.6;
    const trackEnd = trackTop + totalTrackH;
    const contactTop = footerEl?.offsetTop ?? trackEnd;

    let sec = 'top';
    let headerDark = false;
    let railDark = false;

    if (scrollY >= contactTop - vh * 0.45) {
      sec = 'contact';
      headerDark = scrollY >= contactTop - 72;
      railDark = scrollY >= contactTop - vh * 0.5;
    } else if (scrollY >= trackTop - vh * 0.35) {
      sec = 'services';
      headerDark = false;
      railDark = bandRatio <= 0.52 && svc.r > 0.02;
    } else if (scrollY >= aboutTop - vh * 0.45) {
      sec = 'about';
      headerDark = false;
      railDark = false;
    } else {
      sec = 'top';
      headerDark = false;
      railDark = false;
    }
    setActiveNavUI(sec, headerDark, railDark);
  }
}

// Globe live rotation loop
let globeTimer = null;
let globeRaf = 0;
let lastNow = performance.now();

function scheduleGlobeFrame() {
  if (!globe) return;
  if (reducedMotion || isRecMode) {
    globe.render(globeTimeSec);
    return;
  }

  if (isAutomated) {
    globeTimer = window.setTimeout(() => {
      const now = performance.now();
      globeTimeSec += Math.min(0.25, (now - lastNow) / 1000);
      lastNow = now;
      globe.render(globeTimeSec);
      scheduleGlobeFrame();
    }, 180);
    return;
  }

  globeRaf = requestAnimationFrame((now) => {
    globeTimeSec += Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;
    globe.render(globeTimeSec);
    scheduleGlobeFrame();
  });
}

// Hero entrance choreography
function runHeroEntrance() {
  if (reducedMotion || isRecMode) {
    root.classList.add('anim-done');
    document.querySelectorAll('.ent').forEach((el) => el.classList.add('in'));
    return;
  }
  const entEls = Array.from(document.querySelectorAll('.ent'));
  const glEls = Array.from(document.querySelectorAll('.gl'));
  requestAnimationFrame(() => {
    entEls.forEach((el, idx) => {
      window.setTimeout(() => el.classList.add('in'), idx * 85);
    });
    glEls.forEach((el, idx) => {
      window.setTimeout(() => el.classList.add('glitch'), 120 + idx * 110);
    });
    window.setTimeout(() => {
      root.classList.add('anim-done');
    }, 1100);
  });
}

// Counting stats intersection animation
function setupStatsCounters() {
  if (!statNumEls.length) return;
  const triggered = new WeakSet();

  const animateEl = (el) => {
    if (triggered.has(el)) return;
    triggered.add(el);
    const target = parseFloat(el.dataset.target || '0');
    const fmt = el.dataset.fmt || 'int-plus';

    if (reducedMotion || isRecMode) {
      el.textContent = formatStatCount(target, fmt, 1);
      return;
    }

    const start = performance.now();
    const duration = 950;
    const step = (now) => {
      const p = clamp01((now - start) / duration);
      el.textContent = formatStatCount(target, fmt, p);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  if (isRecMode || reducedMotion || !('IntersectionObserver' in window)) {
    statNumEls.forEach(animateEl);
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          animateEl(entry.target);
          io.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.25 }
  );
  statNumEls.forEach((el) => io.observe(el));

  if (statsPhEl) {
    const phIo = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            statsPhEl.classList.add('revealed');
            phIo.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.15 }
    );
    phIo.observe(statsPhEl);
  }
}

// Navigation smooth scroll helpers
function scrollToTarget(id) {
  if (id === 'top') {
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    return;
  }
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  }
}

document.querySelectorAll('[data-scroll-target]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    const target = btn.getAttribute('data-scroll-target');
    if (target) {
      e.preventDefault();
      scrollToTarget(target);
    }
  });
});

// Quote Modal controller
function openQuoteModal() {
  if (!quoteModalEl) return;
  quoteModalEl.hidden = false;
  if (quoteFormEl) quoteFormEl.hidden = false;
  if (quoteConfirmEl) quoteConfirmEl.hidden = true;
  if (quoteErrorEl) {
    quoteErrorEl.hidden = true;
    quoteErrorEl.textContent = '';
  }
  document.body.style.overflow = 'hidden';
  emailInput?.focus();
}

function closeQuoteModal() {
  if (!quoteModalEl) return;
  quoteModalEl.hidden = true;
  document.body.style.overflow = '';
}

document.querySelectorAll('[data-open-quote]').forEach((btn) => {
  btn.addEventListener('click', openQuoteModal);
});

document.querySelectorAll('[data-close-quote]').forEach((btn) => {
  btn.addEventListener('click', closeQuoteModal);
});

quoteModalEl?.addEventListener('click', (e) => {
  if (e.target === quoteModalEl) {
    closeQuoteModal();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && quoteModalEl && !quoteModalEl.hidden) {
    closeQuoteModal();
  }
});

modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedMode = btn.dataset.modeBtn || 'Ocean FCL / LCL';
    modeButtons.forEach((b) => {
      b.classList.toggle('is-selected', b === btn);
    });
  });
});

quoteFormEl?.addEventListener('submit', (e) => {
  e.preventDefault();
  const originVal = originSelect?.value.trim() || '';
  const destVal = destSelect?.value.trim() || '';
  const emailVal = emailInput?.value.trim() || '';
  const cargoVal = cargoInput?.value.trim() || 'Standard Freight';

  if (!originVal || !destVal) {
    if (quoteErrorEl) {
      quoteErrorEl.textContent = 'Specify both origin and destination hubs.';
      quoteErrorEl.hidden = false;
    }
    return;
  }

  if (!emailVal.includes('@') || !emailVal.includes('.')) {
    if (quoteErrorEl) {
      quoteErrorEl.textContent = 'Enter a valid dispatch contact email.';
      quoteErrorEl.hidden = false;
    }
    return;
  }

  if (quoteErrorEl) {
    quoteErrorEl.hidden = true;
    quoteErrorEl.textContent = '';
  }

  const refNum = `SA-2026-${Math.floor(1000 + Math.random() * 9000)}`;
  if (quoteRefEl) {
    quoteRefEl.textContent = `DISPATCH LOGGED · ${refNum}`;
  }
  if (quoteSummaryEl) {
    quoteSummaryEl.textContent =
      `Routing desk assigned ${selectedMode} from ${originVal} to ${destVal} (${cargoVal}). ` +
      `Schedule confirmation sent to ${emailVal}.`;
  }
  if (quoteFormEl) quoteFormEl.hidden = true;
  if (quoteConfirmEl) quoteConfirmEl.hidden = false;
});

// Deterministic recording hook for automated scroll verification (?rec=1)
window.__recTime = (sec) => {
  const vh = Math.max(1, window.innerHeight);
  const vw = window.innerWidth;
  const stripW = stripEl?.scrollWidth || vw * 1.8;
  const lettersW = giantEl?.scrollWidth || vw * 1.6;
  const trackTop = trackEl?.offsetTop || vh * 2.7;
  const svc = computeServicesScroll(0, trackTop, vh, vw, stripW, lettersW, 4.04);
  const totalTrackH = (1 + svc.A + svc.B) * vh;

  let targetY = 0;
  if (sec <= 0.5) {
    targetY = 0;
  } else if (sec <= 3.5) {
    const t = (sec - 0.5) / 3.0;
    targetY = t * (statsSectionEl?.offsetTop || vh * 1.62);
  } else if (sec <= 7.0) {
    const t = (sec - 3.5) / 3.5;
    targetY = trackTop + t * (svc.A * vh);
  } else {
    const t = clamp01((sec - 7.0) / 5.0);
    targetY = trackTop + svc.A * vh + t * (svc.B * vh + 240);
  }

  globeTimeSec = sec * 2.2;
  globe?.render(globeTimeSec);
  window.scrollTo({ top: Math.min(targetY, trackTop + totalTrackH + 600), behavior: 'auto' });
  updateScrollEffects(true);

  return {
    scrollY: window.scrollY,
    activeSection,
    isDarkSection,
  };
};

window.__saState = () => ({
  activeSection,
  isDarkSection,
  scrollY: window.scrollY,
  modalOpen: Boolean(quoteModalEl && !quoteModalEl.hidden),
});

// Boot
applyViewportUnits();
setupStatsCounters();
updateScrollEffects(true);
runHeroEntrance();
scheduleGlobeFrame();

window.addEventListener('resize', () => {
  applyViewportUnits();
  updateScrollEffects(true);
});

window.addEventListener('scroll', () => updateScrollEffects(false), { passive: true });
window.addEventListener('beforeunload', () => {
  if (globeRaf) cancelAnimationFrame(globeRaf);
  if (globeTimer) clearTimeout(globeTimer);
  globe?.dispose();
  threeScene?.dispose();
});
