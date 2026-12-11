/**
 * Self-hosted visitor analytics — full Clarity replacement.
 *
 * Tracks everything Clarity does plus what it can't:
 *
 * ✅ Session lifecycle (start → page views → exit)
 * ✅ Click tracking (element, text, position, viewport) → heatmap data
 * ✅ Rage clicks (3+ rapid clicks same area = frustration)
 * ✅ Dead clicks (clicks on non-interactive elements)
 * ✅ Scroll depth + scroll heatmap buckets
 * ✅ Mouse movement sampling (for cursor heatmaps)
 * ✅ Session recording timeline (event log for replay)
 * ✅ Custom events (form submit, order placed, etc.)
 * ✅ Tab visibility (switching tabs / minimizing)
 * ✅ Funnel staging (landing → browse → product → cart → checkout)
 *
 * + What Clarity CAN'T do:
 * ✅ Conversion tracking tied to real Supabase orders
 * ✅ GeoIP via Vercel headers (server-side, free)
 * ✅ Bot filtering (server-side user-agent analysis)
 * ✅ Funnel analysis with drop-off rates
 * ✅ Raw SQL queries against your own data
 *
 * Privacy:
 *   - OPT-IN under NDPA 2023: nothing is recorded before explicit consent
 *   - Session ID is random localStorage, not tied to auth identity
 *   - Dashboard routes excluded — no PII enters the pipeline
 *   - No cookies set — localStorage only
 *   - No IP collected client-side (GeoIP done server-side via Vercel)
 *   - Input field values are NEVER tracked — only element metadata
 */

import { CONSENT_EVENT, hasAnalyticsConsent } from './analyticsConsent';

// ── Preview / dashboard opt-out ────────────────────────────────────────────
/**
 * When the public site is rendered inside the analytics dashboard's heatmap
 * iframe, the tracker inside that iframe would record a brand-new session for
 * whoever is looking at the dashboard — polluting the very data being viewed.
 *
 * The dashboard loads the iframe with `?__analytics_preview=1`. We check for it
 * here so the embedded page never writes to the analytics tables.
 *
 * This is checked on EVERY entry point (not just at module load) because the
 * query string is always present at load time, but the tracker module is
 * imported by App.tsx before the router resolves — so a module-level constant
 * would be safe too. We use a function to be robust against late URL changes.
 */
export function isAnalyticsPreview(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('__analytics_preview') === '1';
  } catch {
    return false;
  }
}

// ── Routes that must never be tracked ──────────────────────────────────────
const EXCLUDED_PREFIXES = [
  '/vintage-dashboard',
  '/tweetit-dashboard',
  '/vendor-dashboard',
  '/buyer-dashboard',
  '/seller-dashboard',
  '/blog-editor',
];

function isTrackable(pathname: string): boolean {
  if (isAnalyticsPreview()) return false;
  // NDPA 2023: no analytics at all until the visitor opts in. This is checked
  // on every event, so rejecting consent stops tracking immediately.
  if (!hasAnalyticsConsent()) return false;
  return !EXCLUDED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

// ── Funnel staging ──────────────────────────────────────────────────────────
/**
 * Maps a route to a stage of the real /shop checkout flow (see src/App.tsx):
 *
 *   /                        landing
 *   /shop                    browse      product grid
 *   /shop/product/:slug      product     detail; "Buy now" adds to cart
 *   /shop/checkout           checkout    single-page form (no multi-step routes)
 *   /shop/order-confirmed    confirmation
 *
 * There is NO /shop/cart route — the cart lives in ShopNav's drawer and links
 * straight to /shop/checkout, so no "cart" stage exists.
 *
 * /cococonnect is deliberately excluded: that marketplace has its own order
 * dialog on a single URL, so routes cannot express its steps. Its conversions
 * are captured separately with trackCustomEvent('order_placed', ...). Counting
 * those sessions as shop "browse" would inflate the shop funnel.
 *
 * Every other page returns null so page_views.funnel_stage only ever holds real
 * funnel stages. Stage names MUST stay in sync with the `stages` array in
 * handleFunnel() in api/visitor-tracking.js — they are joined by string, so a
 * typo silently drops a stage from the dashboard.
 */
function getFunnelStage(path: string): string | null {
  // Strip query/hash and trailing slashes so /shop/?utm=... and /shop/ both
  // resolve to the same stage.
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';

  if (clean === '/') return 'landing';
  if (clean === '/shop') return 'browse';
  if (clean.startsWith('/shop/product/') && clean.length > '/shop/product/'.length) return 'product';
  if (clean === '/shop/checkout') return 'checkout';
  if (clean === '/shop/order-confirmed') return 'confirmation';
  return null;
}

// ── Session ID ──────────────────────────────────────────────────────────────
const SESSION_KEY = 'coconoto_visitor_session';
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const LAST_ACTIVE_KEY = 'coconoto_visitor_last_active';

function getSessionId(): string {
  try {
    const now = Date.now();
    const lastActive = parseInt(localStorage.getItem(LAST_ACTIVE_KEY) || '0', 10);
    if (lastActive && now - lastActive > SESSION_TIMEOUT_MS) {
      localStorage.removeItem(SESSION_KEY);
    }
    let id = localStorage.getItem(SESSION_KEY);
    if (!id) {
      id = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(SESSION_KEY, id);
    }
    localStorage.setItem(LAST_ACTIVE_KEY, String(now));
    return id;
  } catch {
    return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function touchSession(): void {
  try { localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now())); } catch { /* */ }
}

// ── Device / browser detection ──────────────────────────────────────────────
function detectDeviceType(): string {
  const ua = navigator.userAgent;
  if (/tablet|ipad/i.test(ua)) return 'tablet';
  if (/mobile|iphone|ipod|android.*mobile|windows phone/i.test(ua)) return 'mobile';
  return 'desktop';
}

function detectBrowser(): string {
  const ua = navigator.userAgent;
  if (/edg/i.test(ua)) return 'edge';
  if (/chrome/i.test(ua) && !/chromium/i.test(ua)) return 'chrome';
  if (/safari/i.test(ua) && !/chrome/i.test(ua)) return 'safari';
  if (/firefox/i.test(ua)) return 'firefox';
  return 'other';
}

function detectOS(): string {
  const ua = navigator.userAgent.toLowerCase();
  if (/windows/i.test(ua)) return 'windows';
  if (/mac os|macintosh/i.test(ua)) return 'macos';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  if (/linux/i.test(ua)) return 'linux';
  return 'other';
}

function getExternalReferrer(): string | null {
  try {
    const ref = document.referrer;
    if (!ref) return null;
    const refHost = new URL(ref).hostname;
    if (refHost === window.location.hostname) return null;
    return ref;
  } catch { return null; }
}

// ── Beacon sender (batched) ─────────────────────────────────────────────────
const ENDPOINT = '/api/visitor-tracking';

// Event queue — batch small events together to reduce network calls
const eventQueue: Array<Record<string, unknown>> = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const FLUSH_INTERVAL_MS = 4000;  // flush every 4 seconds
const MAX_QUEUE_SIZE = 15;       // or when queue hits 15 events

/**
 * Returns true only when the event actually entered the queue. Callers use the
 * return value to tell "recorded" apart from "dropped because the visitor had
 * not accepted the banner yet" — a distinction the old void signature threw
 * away, which is what silently lost the landing page view.
 */
function queueEvent(data: Record<string, unknown>): boolean {
  // Last line of defence: even if a caller forgets to check consent, no event
  // enters the pipeline after opting out.
  if (!hasAnalyticsConsent() || isAnalyticsPreview()) return false;
  eventQueue.push(data);
  touchSession();

  if (eventQueue.length >= MAX_QUEUE_SIZE) {
    flushQueue();
  } else if (!flushTimer) {
    flushTimer = setTimeout(flushQueue, FLUSH_INTERVAL_MS);
  }
  return true;
}

export function flushQueue(): void {
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
  if (eventQueue.length === 0) return;

  const batch = eventQueue.splice(0, eventQueue.length);
  sendBeacon({ type: 'batch', events: batch });
}

function sendBeacon(data: Record<string, unknown>): void {
  const payload = JSON.stringify(data);
  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon(ENDPOINT, blob)) return;
    }
  } catch { /* */ }
  try {
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch { /* */ }
}

// ── Tracking state ─────────────────────────────────────────────────────────
let sessionStarted = false;
// Whether session_start actually reached the queue. A visitor who lands before
// accepting the banner has this false: startSession() ran, but queueEvent()
// dropped the event. startSession() is called a second time on consent, and
// that second call must not be a no-op.
let sessionStartRecorded = false;
// Whether the current path's page_view reached the queue. Same trap: the
// landing page view is dropped pre-consent and nothing re-fires it, because
// the VisitorTracker effect is keyed on pathname and pathname never changes.
let landingViewRecorded = false;
let currentPath = '';
let currentPathEnteredAt = 0;
let maxScrollDepth = 0;
let scrollCheckInterval: ReturnType<typeof setInterval> | null = null;
let mouseTrackInterval: ReturnType<typeof setInterval> | null = null;
let sessionStartTime = 0;
let pageCount = 0;
let clickCount = 0;
let eventSeq = 0;

// Rage click detection state
const recentClicks: Array<{ x: number; y: number; t: number }> = [];

// ── Element analysis ────────────────────────────────────────────────────────
const INTERACTIVE_TAGS = ['a', 'button', 'input', 'select', 'textarea', 'label', 'summary'];
const INTERACTIVE_ROLES = ['button', 'link', 'tab', 'checkbox', 'radio', 'menuitem', 'option', 'switch'];

function isInteractiveElement(el: HTMLElement): boolean {
  if (!el) return false;

  // Walk the WHOLE ancestor chain, not just 3 levels. A click on the small
  // Mail/Phone SVG icon in the contact card lands on an <svg> nested several
  // levels inside the <a href="mailto:..."> — the old 3-level check missed it
  // and mislabelled a genuine link as a "dead click".
  let node: Element | null = el;
  for (let i = 0; node && i < 15; i++, node = node.parentElement) {
    const tag = (node.tagName || '').toLowerCase();
    if (INTERACTIVE_TAGS.includes(tag)) {
      // A bare <a> with no href is not a link.
      if (tag !== 'a' || node.hasAttribute('href')) return true;
    }
    const role = node.getAttribute('role');
    if (role && INTERACTIVE_ROLES.includes(role)) return true;
    if (node.hasAttribute('onclick') || node.hasAttribute('tabindex')) return true;
  }

  // React attaches click handlers by delegation on the root, so there is no
  // `onclick` attribute in the DOM to find. `cursor: pointer` is the closest
  // browser-level signal that the element was meant to be clicked.
  try {
    if (window.getComputedStyle(el).cursor === 'pointer') return true;
  } catch { /* jsdom / detached node */ }

  return false;
}

function getElementInfo(el: HTMLElement) {
  const tag = (el.tagName || '').toLowerCase();
  // For SVG icons and nested spans, walk up to the nearest real link so the
  // recorded element (and its href) describes what the visitor actually
  // clicked, not just the innermost node under the pointer.
  let linkNode: Element | null = el;
  let href: string | null = null;
  for (let i = 0; linkNode && i < 15; i++, linkNode = linkNode.parentElement) {
    if (linkNode.tagName?.toLowerCase() === 'a' && linkNode.hasAttribute('href')) {
      href = (linkNode as HTMLAnchorElement).href;
      break;
    }
  }
  return {
    tag,
    text: ((el as HTMLElement).innerText || el.textContent || '').slice(0, 80).trim(),
    id: el.id || null,
    className: (el.className || '').toString().slice(0, 200),
    href,
    isInteractive: isInteractiveElement(el),
  };
}

// ── Session recording: log event to session_events timeline ─────────────────
function logSessionEvent(eventType: string, payload: Record<string, unknown> = {}): void {
  if (!sessionStarted) return;
  const sessionId = getSessionId();
  queueEvent({
    type: 'session_event',
    sessionId,
    seq: ++eventSeq,
    eventType,
    pagePath: currentPath,
    payload,
    elapsedMs: Date.now() - sessionStartTime,
  });
}

// ── Public API ──────────────────────────────────────────────────────────────

export function startSession(path: string): void {
  if (!isTrackable(path)) return;

  const sessionId = getSessionId();
  sessionStartTime = Date.now();
  currentPath = path;
  currentPathEnteredAt = Date.now();
  pageCount = 1;
  eventSeq = 0;

  sessionStarted = true;
  if (!sessionStartRecorded) {
    sessionStartRecorded = queueEvent({
      type: 'session_start',
      sessionId,
      path,
      referrer: getExternalReferrer(),
      deviceType: detectDeviceType(),
      browser: detectBrowser(),
      os: detectOS(),
      userAgent: navigator.userAgent.slice(0, 500),
      language: navigator.language || null,
      screenWidth: window.screen.width,
      screenHeight: window.screen.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    });
  }

  // NOTE: deliberately do NOT fire the first page_view here. The
  // VisitorTracker's [pathname] effect calls trackPageChange on mount too, and
  // that is the single place that owns page views. Firing here as well would
  // double-count the landing page (and React StrictMode would triple it).
  startScrollTracking();
  startMouseTracking();
}

export function trackPageChange(path: string): void {
  if (!isTrackable(path)) {
    // Entering a dashboard — flush and stop tracking for this page. Clear
    // currentPath so returning to a public page does not re-close a stale
    // page view with a second exit event.
    if (currentPath) firePageExit(currentPath, 'navigation');
    currentPath = '';
    flushQueue();
    stopScrollTracking();
    stopMouseTracking();
    return;
  }

  if (currentPath && currentPath !== path) {
    firePageExit(currentPath, 'navigation');
  }

  touchSession();
  currentPath = path;
  currentPathEnteredAt = Date.now();
  maxScrollDepth = 0;
  pageCount++;
  landingViewRecorded = false;
  firePageView(path);
  logSessionEvent('navigation', { to: path, funnelStage: getFunnelStage(path) });
}

/**
 * The visitor accepted the banner after the page had already loaded.
 *
 * Everything the mount pass tried to record was dropped by the consent guard
 * in queueEvent — session_start, the landing page_view, and the navigation
 * timeline entry — and nothing re-fires them, because neither effect in
 * VisitorTracker re-runs (pathname has not changed). Left alone, the visitor
 * shows up in the dashboard with resize/visibility events only and
 * "No page views", which is exactly what session s_mxjd7d7v7 was.
 *
 * Safe to call more than once: session_start is only queued while
 * sessionStartRecorded is false, and the page view only while the current path
 * has none.
 */
export function resumeAfterConsent(path: string): void {
  if (!isTrackable(path)) return;
  // Re-runs the parts of session start that the consent guard swallowed, and
  // re-arms scroll/mouse sampling (both starters are idempotent).
  startSession(path);
  if (!landingViewRecorded) {
    firePageView(path);
    logSessionEvent('navigation', { to: path, funnelStage: getFunnelStage(path) });
  }
}

function firePageView(path: string): boolean {
  const sessionId = getSessionId();
  const queued = queueEvent({
    type: 'page_view',
    sessionId,
    path,
    title: document.title || null,
    funnelStage: getFunnelStage(path),
  });
  if (queued) landingViewRecorded = true;
  return queued;
}

function firePageExit(path: string, exitType: string): void {
  const sessionId = getSessionId();
  const durationSec = Math.round((Date.now() - currentPathEnteredAt) / 1000);
  queueEvent({
    type: 'page_exit',
    sessionId,
    path,
    durationSec,
    scrollDepth: maxScrollDepth,
    exitType,
  });
}

export function endSession(): void {
  if (!sessionStarted) return;

  const sessionId = getSessionId();
  const durationSec = Math.round((Date.now() - sessionStartTime) / 1000);

  if (currentPath) firePageExit(currentPath, 'unload');

  queueEvent({
    type: 'session_end',
    sessionId,
    exitPath: currentPath,
    durationSec,
    pageCount,
    clickCount,
  });

  flushQueue(); // Force flush on unload — don't wait for timer
  sessionStarted = false;
}

/**
 * Opt-out must take effect immediately, not just for new sessions:
 *   - stop scroll and mouse intervals
 *   - discard anything not yet sent
 *   - clear pending flush timer
 *   - mark the session inactive so all event handlers become no-ops
 * No session_end is sent on opt-out — that would still be an event after
 * withdrawal of consent.
 */
function stopTrackingOnOptOut(): void {
  stopScrollTracking();
  stopMouseTracking();
  mouseSamples.length = 0;
  eventQueue.length = 0;
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
  sessionStarted = false;
  // Consent was withdrawn, so nothing has been recorded for this session. If
  // the visitor re-accepts later, the next startSession() must record
  // session_start again rather than assume it already did.
  sessionStartRecorded = false;
  landingViewRecorded = false;
}

if (typeof window !== 'undefined') {
  window.addEventListener(CONSENT_EVENT, (event) => {
    const detail = (event as CustomEvent<{ choice: string | null }>).detail;
    if (detail?.choice !== 'accepted') stopTrackingOnOptOut();
  });
}

// ── Click tracking ──────────────────────────────────────────────────────────
export function trackClick(e: MouseEvent): void {
  if (!sessionStarted) return;

  const target = e.target as HTMLElement;
  if (!target) return;

  const sessionId = getSessionId();
  const info = getElementInfo(target);
  clickCount++;

  const clickData = {
    type: 'click',
    sessionId,
    pagePath: currentPath,
    tagName: info.tag,
    elementText: info.text,
    elementId: info.id,
    elementClass: info.className,
    href: info.href,
    clickX: Math.round(e.clientX),
    clickY: Math.round(e.clientY),
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    scrollY: Math.round(e.clientY + window.scrollY),
    docScrollY: Math.round(window.scrollY),
    isInteractive: info.isInteractive,
  };

  queueEvent(clickData);
  logSessionEvent('click', {
    tag: info.tag,
    text: info.text?.slice(0, 40),
    x: Math.round(e.clientX),
    y: Math.round(e.clientY),
    interactive: info.isInteractive,
  });

  // ── Dead click detection ──────────────────────────────────────────────
  if (!info.isInteractive) {
    queueEvent({
      type: 'dead_click',
      sessionId,
      pagePath: currentPath,
      tagName: info.tag,
      elementText: info.text,
      elementClass: info.className,
      clickX: Math.round(e.clientX),
      clickY: Math.round(e.clientY),
    });
  }

  // ── Rage click detection ──────────────────────────────────────────────
  const now = Date.now();
  recentClicks.push({ x: Math.round(e.clientX), y: Math.round(e.clientY), t: now });
  // Keep only clicks from last 2 seconds
  while (recentClicks.length > 0 && now - recentClicks[0].t > 2000) {
    recentClicks.shift();
  }
  // 3+ clicks within 50px radius in 2 seconds = rage
  if (recentClicks.length >= 3) {
    const first = recentClicks[0];
    const last = recentClicks[recentClicks.length - 1];
    const dist = Math.sqrt((last.x - first.x) ** 2 + (last.y - first.y) ** 2);
    if (dist < 50) {
      queueEvent({
        type: 'rage_click',
        sessionId,
        pagePath: currentPath,
        elementTag: info.tag,
        elementText: info.text,
        clickCount: recentClicks.length,
        areaX: Math.round((first.x + last.x) / 2),
        areaY: Math.round((first.y + last.y) / 2),
      });
      // Clear to avoid re-firing for the same burst
      recentClicks.length = 0;
    }
  }
}

// ── Scroll tracking ─────────────────────────────────────────────────────────
function getScrollDepth(): number {
  const scrollTop = window.scrollY || document.documentElement.scrollTop;
  const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
  if (scrollHeight <= 0) return 100;
  return Math.min(100, Math.round((scrollTop / scrollHeight) * 100));
}

function startScrollTracking(): void {
  if (scrollCheckInterval) clearInterval(scrollCheckInterval);

  scrollCheckInterval = setInterval(() => {
    const depth = getScrollDepth();
    if (depth > maxScrollDepth) {
      maxScrollDepth = depth;

      // Send scroll update at milestones
      if ([25, 50, 75, 90, 100].includes(depth)) {
        const sessionId = getSessionId();
        queueEvent({
          type: 'scroll_update',
          sessionId,
          path: currentPath,
          scrollDepth: maxScrollDepth,
        });
        logSessionEvent('scroll', { depth: maxScrollDepth });
      }
    }
  }, 3000);
}

function stopScrollTracking(): void {
  if (scrollCheckInterval) { clearInterval(scrollCheckInterval); scrollCheckInterval = null; }
}

// ── Mouse movement sampling (for cursor heatmaps) ───────────────────────────
// Sample mouse position every 500ms — not every mousemove event (perf)
const mouseSamples: Array<{ x: number; y: number; t: number }> = [];
let lastMouseSampleAt = 0;

function startMouseTracking(): void {
  if (mouseTrackInterval) clearInterval(mouseTrackInterval);

  // Collect samples, flush them as a batch periodically
  mouseTrackInterval = setInterval(() => {
    if (mouseSamples.length === 0) return;
    const sessionId = getSessionId();
    const samples = mouseSamples.splice(0, mouseSamples.length);
    queueEvent({
      type: 'mouse_samples',
      sessionId,
      pagePath: currentPath,
      samples: samples.map(s => ({ x: s.x, y: s.y })),
    });
  }, 5000);
}

function stopMouseTracking(): void {
  if (mouseTrackInterval) { clearInterval(mouseTrackInterval); mouseTrackInterval = null; }
}

export function trackMouseMove(e: MouseEvent): void {
  if (!sessionStarted) return;
  const now = Date.now();
  // Throttle to max 1 sample per 200ms
  if (now - lastMouseSampleAt < 200) return;
  lastMouseSampleAt = now;
  mouseSamples.push({ x: Math.round(e.clientX), y: Math.round(e.clientY), t: now });
  // Cap samples to avoid memory blowup
  if (mouseSamples.length > 50) mouseSamples.shift();
}

// ── Visibility tracking ─────────────────────────────────────────────────────
export function handleVisibilityChange(): void {
  if (document.hidden) {
    if (currentPath) firePageExit(currentPath, 'hidden');
    stopScrollTracking();
    stopMouseTracking();
    logSessionEvent('visibility', { visible: false });
  } else {
    if (sessionStarted && currentPath) {
      currentPathEnteredAt = Date.now();
      maxScrollDepth = getScrollDepth();
      startScrollTracking();
      startMouseTracking();
      touchSession();
      logSessionEvent('visibility', { visible: true });
    }
  }
}

// ── Custom events (conversions, form submits, etc.) ────────────────────────
export function trackCustomEvent(name: string, data?: Record<string, unknown>): void {
  // Never record anything from the dashboard's heatmap preview iframe.
  if (!sessionStarted || isAnalyticsPreview()) return;

  const sessionId = getSessionId();
  queueEvent({
    type: 'custom_event',
    sessionId,
    eventName: name,
    pagePath: currentPath || window.location.pathname,
    metadata: data || null,
  });
  logSessionEvent('custom', { name, ...data });

  // If this is a conversion event, mark the session
  if (['order_placed', 'signup_completed', 'contact_form_submitted', 'waitlist_joined'].includes(name)) {
    queueEvent({
      type: 'conversion',
      sessionId,
      conversionEvent: name,
      pagePath: currentPath || window.location.pathname,
    });
  }
}

// ── Resize tracking ─────────────────────────────────────────────────────────
let resizeTimer: ReturnType<typeof setTimeout> | null = null;
export function trackResize(): void {
  if (!sessionStarted) return;
  if (resizeTimer) clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    logSessionEvent('resize', {
      width: window.innerWidth,
      height: window.innerHeight,
    });
  }, 500);
}
