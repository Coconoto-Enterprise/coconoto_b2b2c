/**
 * HeatmapOverlay — click heatmap drawn on top of the real page.
 *
 * HOW IT WORKS
 * ------------
 * The dashboard embeds the live site in an iframe and renders the heat blobs
 * INTO THAT IFRAME'S OWN DOCUMENT (via a React portal). Because the overlay
 * lives in the same scrolling document as the page, the two can never drift
 * apart — there is exactly one scroll surface, so no sticky-frame syncing and
 * no duplicate scrollbars.
 *
 * The embedded page is loaded with `?__analytics_preview=1`, which the tracker
 * reads (see isAnalyticsPreview() in src/lib/visitorTracking.ts) so that
 * viewing a heatmap never records a session of its own.
 *
 * COORDINATES
 * -----------
 * Clicks are stored viewport-relative (clientX/clientY) plus the document
 * scroll offset at click time. The API normalizes x/y against each click's
 * own viewport into nx/ny (0..1). A blob's document position is:
 *
 *     left = nx × viewportWidth
 *     top  = scrollY + ny × viewportHeight
 *
 * in the iframe's unscaled coordinate space. The iframe itself is CSS-scaled
 * to fit the panel, so the overlay scales with it automatically.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const GREEN = '#17AD10';

// Viewport size per device class — matches what real visitors' browsers
// report. The iframe is rendered at this size so the page lays out the way it
// did for them.
const DEVICE_VIEWPORT: Record<string, { w: number; h: number; label: string }> = {
  desktop: { w: 1440, h: 900, label: 'Desktop' },
  mobile: { w: 390, h: 844, label: 'Mobile' },
  tablet: { w: 820, h: 1180, label: 'Tablet' },
};

// A heatmap is only meaningful within one viewport: clicks from a 390px phone
// and a 1440px desktop occupy different coordinate spaces. There is deliberately
// no "All" mode — mixing them is what put blobs below the footer on blank white.
type DeviceKey = 'desktop' | 'mobile' | 'tablet';

type Click = {
  x: number; y: number; vw: number; vh: number;
  nx: number; ny: number; sy: number;
  device: string;
  interactive: boolean;
  tag: string; text: string; id: string; href: string;
  at: string;
};

type Element = {
  key: string; tag: string; text: string; id: string; href: string;
  count: number; interactiveCount: number; linkCount: number;
  nx: number; ny: number; sy: number;
  deviceCounts: Record<string, number>;
};

type ElementBox = {
  key: string;
  label: string;
  count: number;
  x: number;   // document coordinates INSIDE the iframe, unscaled
  y: number;
  w: number;
  h: number;
  precise: boolean; // true = matched a real DOM node, false = recorded centroid
};

const JUNK_TAGS = new Set(['body', 'html', 'canvas', 'svg', 'line', 'path', 'g', 'img', 'br', 'script', 'style']);
const NON_LATIN = /[^\u0000-\u00ff]/;

function normalizeHref(raw: string): string {
  if (!raw) return '';
  try {
    const u = new URL(raw, 'https://www.coconoto.africa');
    return u.pathname + u.search;
  } catch {
    return raw;
  }
}

/**
 * Resolve recorded click targets against the LIVE page in the iframe.
 *
 * Recorded clicks only carry a tag, some text, an href and a viewport-relative
 * position. Drawing a box at the average click position is wrong: the same nav
 * link was clicked at 1272px, 1500px, 1536px and 1920px wide, so its "average"
 * position matches no real layout. The live iframe already has the real DOM,
 * so look the element up by href/text and use its actual bounding rect.
 */
function resolveElementBoxes(
  doc: Document,
  elements: Element[],
  renderWidth: number,
  renderHeight: number,
): ElementBox[] {
  const scrollY = doc.defaultView?.scrollY || 0;
  const candidates = Array.from(
    doc.querySelectorAll('a, button, input, select, textarea, h1, h2, h3, h4, p, label, [role="button"]'),
  ).filter((n) => !n.closest('[aria-hidden="true"]')) as HTMLElement[];

  const textOf = (n: HTMLElement) => (n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();

  const boxes: ElementBox[] = [];
  for (const e of elements) {
    const tag = (e.tag || '').toLowerCase();
    if (JUNK_TAGS.has(tag)) continue;

    const rawText = (e.text || '').replace(/\s+/g, ' ').trim();
    // Multi-line dumps (the hidden SEO nav) and translated foreign text
    // cannot be matched to the English page — they only produce noise.
    if (rawText.includes('\n')) continue;
    if (!rawText && !e.href) continue;
    if (!rawText && NON_LATIN.test(e.text || '')) continue;
    if (!/[A-Za-z0-9]/.test(rawText) && !e.href) continue;

    const label = rawText.length > 34 ? `${rawText.slice(0, 33)}…` : (rawText || tag);
    const needle = rawText.slice(0, 40).toLowerCase();
    const href = normalizeHref(e.href);

    let node: HTMLElement | null = null;
    if (href) {
      const links = candidates.filter((n) => {
        if (n.tagName.toLowerCase() !== 'a') return false;
        return normalizeHref(n.getAttribute('href') || '') === href;
      });
      // Prefer the link whose visible text also matches; several links can
      // share a destination (logo + "Home", nav + footer).
      node = links.find((n) => needle && textOf(n).startsWith(needle)) || links[0] || null;
    }
    if (!node && needle) {
      node = candidates.find((n) => textOf(n).startsWith(needle)) || null;
    }

    const base = { key: e.key, label, count: e.count };
    if (node) {
      const r = node.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        boxes.push({
          ...base,
          x: Math.round(r.left + r.width / 2),
          y: Math.round(scrollY + r.top + r.height / 2),
          w: Math.round(Math.min(300, Math.max(36, r.width))),
          h: Math.round(Math.min(80, Math.max(20, r.height))),
          precise: true,
        });
        continue;
      }
    }
    // A generic container with no href that cannot be matched is just noise
    // (e.g. a div whose text is the whole hidden SEO nav). Drop it.
    if (!href && (tag === 'div' || tag === 'span')) continue;

    // Honest fallback: the recorded centroid, clearly marked as approximate.
    const w = Math.min(240, Math.max(70, label.length * 7 + 18));
    boxes.push({
      ...base,
      x: Math.min(renderWidth - w / 2 - 8, Math.max(w / 2 + 8, Math.round(e.nx * renderWidth))),
      y: Math.round(e.sy + e.ny * renderHeight),
      w,
      h: 24,
      precise: false,
    });
  }

  // Highest count first, then nudge overlapping approximate boxes downward.
  boxes.sort((a, b) => b.count - a.count || a.y - b.y);
  const placed: ElementBox[] = [];
  for (const b of boxes) {
    let tries = 0;
    while (
      tries < 5 &&
      !b.precise &&
      placed.some((p) => Math.abs(p.x - b.x) < (p.w + b.w) / 2 + 6 && Math.abs(p.y - b.y) < (p.h + b.h) / 2 + 6)
    ) {
      b.y += 30;
      tries++;
    }
    // Precise boxes must stay on their element; drop only overlapping ones.
    if (placed.some((p) => Math.abs(p.x - b.x) < (p.w + b.w) / 2 + 4 && Math.abs(p.y - b.y) < (p.h + b.h) / 2 + 4)) continue;
    placed.push(b);
  }
  return placed;
}

/**
 * Blend a heat value (0..1) into the classic heat colour ramp:
 * blue (cool) → green → yellow → orange → red (hot).
 */
function heatColor(t: number): string {
  const stops: Array<[number, [number, number, number]]> = [
    [0.00, [59, 130, 246]],
    [0.25, [34, 197, 94]],
    [0.50, [250, 204, 21]],
    [0.75, [249, 115, 22]],
    [1.00, [220, 38, 38]],
  ];
  const v = Math.max(0, Math.min(1, t));
  for (let i = 0; i < stops.length - 1; i++) {
    const [p0, c0] = stops[i];
    const [p1, c1] = stops[i + 1];
    if (v >= p0 && v <= p1) {
      const f = (v - p0) / (p1 - p0 || 1);
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * f);
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * f);
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * f);
      return `rgb(${r}, ${g}, ${b})`;
    }
  }
  return 'rgb(220, 38, 38)';
}

/**
 * Aggregate raw clicks into density blobs. A single click is not a hotspot —
 * a hundred clicks in the same 40px circle is. Grid the page, count per cell,
 * then merge neighbouring hot cells into one blob.
 */
function buildBlobs(clicks: Click[], gridSize: number) {
  const cells = new Map<string, { nx: number; ny: number; sy: number; count: number; clicks: Click[] }>();

  clicks.forEach((c) => {
    const gx = Math.floor(c.nx * gridSize);
    const gy = Math.floor(c.ny * gridSize);
    const key = `${gx}:${gy}`;
    if (!cells.has(key)) cells.set(key, { nx: 0, ny: 0, sy: 0, count: 0, clicks: [] });
    const cell = cells.get(key)!;
    cell.count++;
    cell.nx += c.nx;
    cell.ny += c.ny;
    cell.sy += c.sy || 0;
    cell.clicks.push(c);
  });

  const raw = Array.from(cells.values()).map((cell) => ({
    nx: cell.nx / cell.count,
    ny: cell.ny / cell.count,
    sy: cell.sy / cell.count,
    count: cell.count,
    clicks: cell.clicks,
  }));

  const max = Math.max(1, ...raw.map((r) => r.count));
  const merged: typeof raw = [];
  const used = new Set<number>();

  raw
    .map((r, i) => ({ r, i }))
    .sort((a, b) => b.r.count - a.r.count)
    .forEach(({ r, i }) => {
      if (used.has(i)) return;
      used.add(i);
      const group = { ...r, clicks: [...r.clicks] };
      raw.forEach((other, j) => {
        if (used.has(j)) return;
        if (other.count / max < 0.25) return;
        const dx = Math.abs(other.nx - group.nx);
        const dy = Math.abs(other.ny - group.ny);
        if (dx < 1.15 / gridSize && dy < 1.15 / gridSize) {
          used.add(j);
          group.clicks.push(...other.clicks);
          group.count += other.count;
          group.nx = group.clicks.reduce((a, c) => a + c.nx, 0) / group.clicks.length;
          group.ny = group.clicks.reduce((a, c) => a + c.ny, 0) / group.clicks.length;
          group.sy = group.clicks.reduce((a, c) => a + (c.sy || 0), 0) / group.clicks.length;
        }
      });
      merged.push(group);
    });

  return merged.map((g) => ({
    ...g,
    intensity: g.count / max,
    label: g.clicks[0]?.text || g.clicks[0]?.tag || '',
  }));
}

export type HeatmapData = {
  success: boolean;
  path: string;
  device: string;
  clicks: Click[];
  elements: Element[];
  scroll_buckets: Array<{ bucket: number; reach_count: number }>;
  click_count: number;
  device_counts: Record<string, number>;
  above_fold_count: number;
  below_fold_count: number;
  viewports: string[];
};

type Props = {
  data: HeatmapData | null;
  device: DeviceKey;
  onDeviceChange: (d: DeviceKey) => void;
  loading: boolean;
};

export default function HeatmapOverlay({ data, device, onDeviceChange, loading }: Props) {
  const [opacity, setOpacity] = useState(0.75);
  const [blobSize, setBlobSize] = useState(1);
  const [mode, setMode] = useState<'density' | 'dots'>('density');
  const [showElements, setShowElements] = useState(false);
  const [hovered, setHovered] = useState<{ x: number; y: number; sy: number; label: string; count: number } | null>(null);
  const [iframeReady, setIframeReady] = useState(false);
  const [scale, setScale] = useState(1);
  const [docHeight, setDocHeight] = useState(0);
  const [iframeBody, setIframeBody] = useState<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const clicks = data?.clicks || [];
  const deviceCounts = data?.device_counts || {};

  const viewport = DEVICE_VIEWPORT[device] || DEVICE_VIEWPORT.desktop;

  const iframeSrc = useMemo(() => {
    const path = data?.path || '/';
    const sep = path.includes('?') ? '&' : '?';
    return `${path}${sep}__analytics_preview=1`;
  }, [data?.path]);

  useEffect(() => {
    setIframeReady(false);
    setIframeBody(null);
    setDocHeight(0);
  }, [iframeSrc]);

  // Fit the iframe (rendered at the true viewport size) into the panel. Cap
  // the displayed height so a tall phone viewport does not take over the page.
  const MAX_H = 700;
  useEffect(() => {
    const compute = () => {
      const el = panelRef.current;
      if (!el) return;
      const availW = el.clientWidth;
      const s = Math.min(availW / viewport.w, MAX_H / viewport.h, 1);
      setScale(s > 0 ? s : 1);
    };
    compute();
    const ro = new ResizeObserver(compute);
    if (panelRef.current) ro.observe(panelRef.current);
    return () => ro.disconnect();
  }, [viewport.w, viewport.h]);

  // ── Prepare the embedded document ───────────────────────────────────────
  // 1. Hide the iframe's native scrollbar (wheel scrolling still works).
  // 2. Neutralise navigation so clicking around the preview cannot take the
  //    dashboard somewhere else.
  // 3. Keep a reference to <body> so the heat layer can be portalled into it.
  const onIframeLoad = () => {
    const frame = frameRef.current;
    const doc = frame?.contentDocument;
    if (!doc?.head || !doc.body) return;

    if (!doc.getElementById('__heatmap_preview_style')) {
      const style = doc.createElement('style');
      style.id = '__heatmap_preview_style';
      style.textContent =
        'html,body{scrollbar-width:none!important;-ms-overflow-style:none!important;}' +
        'html::-webkit-scrollbar,body::-webkit-scrollbar{display:none!important;}';
      doc.head.appendChild(style);
    }
    if (!(doc as any).__heatmapClickBlocked) {
      doc.addEventListener('click', (e) => e.preventDefault(), true);
      (doc as any).__heatmapClickBlocked = true;
    }
    setIframeBody(doc.body);
    setIframeReady(true);
  };

  // Measure the full document height after images and lazy sections settle.
  useEffect(() => {
    if (!iframeReady) return;
    let cancelled = false;
    const measure = () => {
      const doc = frameRef.current?.contentDocument;
      // Measure the site's own root, NOT documentElement.scrollHeight: the
      // portal heat layer is appended to <body> and would otherwise inflate
      // that number, extending the page with blank white space.
      const root = doc?.getElementById('root');
      const h = root ? root.getBoundingClientRect().height : (doc?.documentElement?.scrollHeight || viewport.h);
      if (!cancelled) setDocHeight(Math.max(h, viewport.h));
    };
    measure();
    const t1 = setTimeout(measure, 700);
    const t2 = setTimeout(measure, 2000);
    return () => { cancelled = true; clearTimeout(t1); clearTimeout(t2); };
  }, [iframeReady, viewport.h, iframeSrc]);

  const blobs = useMemo(() => {
    if (mode !== 'density' || !clicks.length) return [];
    return buildBlobs(clicks, 24);
  }, [clicks, mode]);

  const renderWidth = viewport.w;
  const renderHeight = viewport.h;
  const scaledWidth = renderWidth * scale;
  const panelHeight = renderHeight * scale;

  // Re-resolve when the iframe document changes (page/path/device switch).
  const [domVersion, setDomVersion] = useState(0);
  useEffect(() => { setDomVersion((v) => v + 1); }, [iframeBody, docHeight]);

  const elementBoxes = useMemo(() => {
    if (!showElements || !iframeBody) return [];
    const doc = iframeBody.ownerDocument;
    if (!doc) return [];
    return resolveElementBoxes(doc, data?.elements || [], renderWidth, renderHeight);
  }, [showElements, iframeBody, data, renderWidth, renderHeight, domVersion]);

  const interactiveClicks = clicks.filter((c) => c.interactive).length;

  // ── Heat layer, rendered INSIDE the iframe document ─────────────────────
  // One scroll surface means the blobs scroll with the page automatically.
  const heatLayer = iframeBody ? createPortal(
    <div
      id="__heatmap_layer"
      style={{
        position: 'absolute', top: 0, left: 0, width: '100%',
        height: Math.max(docHeight, renderHeight),
        // Anything recorded beyond the page (stale data from a taller layout)
        // is clipped instead of painting onto blank white below the footer.
        overflow: 'hidden',
        pointerEvents: 'none', zIndex: 2147483000,
      }}
    >
      {mode === 'density' && blobs.map((b, i) => {
        const radius = 46 * blobSize;
        const size = radius * 2;
        const colour = heatColor(b.intensity);
        const rgba = (a: number) => colour.replace('rgb', 'rgba').replace(')', `, ${a})`);
        return (
          <div
            key={`b${i}`}
            style={{
              position: 'absolute',
              left: `${b.nx * 100}%`,
              top: b.sy + b.ny * renderHeight,
              width: size,
              height: size,
              borderRadius: '50%',
              transform: 'translate(-50%, -50%)',
              background: `radial-gradient(circle, ${rgba(0.55 * opacity)} 0%, ${rgba(0.18 * opacity)} 45%, transparent 72%)`,
              boxShadow: `0 0 ${radius * 0.5}px ${rgba(0.3 * opacity)}`,
            }}
          />
        );
      })}

      {mode === 'dots' && clicks.map((c, i) => (
        <div
          key={`d${i}`}
          style={{
            position: 'absolute',
            left: `${c.nx * 100}%`,
            top: c.sy + c.ny * renderHeight,
            width: 9, height: 9,
            borderRadius: '50%',
            transform: 'translate(-50%, -50%)',
            background: c.interactive ? 'rgba(220,38,38,0.85)' : 'rgba(245,158,11,0.85)',
            border: '1px solid rgba(255,255,255,0.7)',
          }}
        />
      ))}

      {showElements && elementBoxes.map((b) => (
        <div
          key={b.key}
          title={b.precise ? `${b.count}× ${b.label} — matched on the live page` : `${b.count}× ${b.label} — approximate position`}
          style={{
            position: 'absolute',
            left: b.x,
            top: b.y,
            width: b.w,
            height: b.h,
            transform: 'translate(-50%, -50%)',
            border: `2px ${b.precise ? 'solid' : 'dashed'} rgba(23,173,16,0.9)`,
            background: 'rgba(23,173,16,0.10)',
            borderRadius: 4,
          }}
        >
          <span style={{
            position: 'absolute', top: -17, left: 0,
            padding: '1px 5px', borderRadius: 3,
            background: GREEN, color: '#fff',
            fontSize: 11, fontFamily: 'sans-serif',
            whiteSpace: 'nowrap', maxWidth: 260,
            overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            {b.count}× {b.label}{b.precise ? '' : ' (approx.)'}
          </span>
        </div>
      ))}

      {hovered && (
        <div style={{
          position: 'absolute',
          left: `${hovered.x * 100}%`,
          top: hovered.sy + hovered.y * renderHeight,
          transform: 'translate(-50%, -160%)',
          padding: '3px 7px', borderRadius: 4,
          background: 'rgba(17,24,39,0.92)', color: '#fff',
          fontSize: 11, fontFamily: 'sans-serif', whiteSpace: 'nowrap',
        }}>
          {hovered.count}× {hovered.label}
        </div>
      )}
    </div>,
    iframeBody,
  ) : null;

  return (
    <div className="space-y-3">
      {/* ── Controls ───────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex rounded-lg border border-gray-200 overflow-hidden">
          {(['desktop', 'mobile', 'tablet'] as DeviceKey[]).map((d) => {
            const active = device === d;
            const label = DEVICE_VIEWPORT[d].label;
            const count = deviceCounts[d] ?? 0;
            return (
              <button
                key={d}
                onClick={() => onDeviceChange(d)}
                className={`px-3 py-1.5 text-xs font-medium border-r border-gray-200 last:border-r-0 transition-colors ${
                  active ? 'text-white' : 'text-gray-600 hover:bg-gray-50'
                }`}
                style={active ? { backgroundColor: GREEN } : undefined}
              >
                {label}
                <span className={`ml-1.5 ${active ? 'text-white/80' : 'text-gray-400'}`}>{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex rounded-lg border border-gray-200 overflow-hidden">
          {([['density', 'Density'], ['dots', 'Raw dots']] as const).map(([m, label]) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-3 py-1.5 text-xs font-medium border-r border-gray-200 last:border-r-0 ${
                mode === m ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:bg-gray-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs text-gray-600">
          Opacity
          <input type="range" min={0} max={100} value={Math.round(opacity * 100)}
            onChange={(e) => setOpacity(Number(e.target.value) / 100)}
            className="w-24 accent-green-600" />
          <span className="w-8 text-gray-400 tabular-nums">{Math.round(opacity * 100)}%</span>
        </label>

        <label className="flex items-center gap-2 text-xs text-gray-600">
          Blob size
          <input type="range" min={50} max={250} value={Math.round(blobSize * 100)}
            onChange={(e) => setBlobSize(Number(e.target.value) / 100)}
            className="w-24 accent-green-600" />
          <span className="w-8 text-gray-400 tabular-nums">{blobSize.toFixed(1)}×</span>
        </label>

        <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
          <input type="checkbox" checked={showElements}
            onChange={(e) => setShowElements(e.target.checked)}
            className="accent-green-600" />
          Show element boxes
        </label>
      </div>

      {/* ── Legend ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-500">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full" style={{ background: 'rgb(59,130,246)' }} />Few clicks
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full" style={{ background: 'rgb(250,204,21)' }} />Medium
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full" style={{ background: 'rgb(220,38,38)' }} />Most clicks
        </span>
        <span className="text-gray-400">
          {DEVICE_VIEWPORT[device].label} · {clicks.length} clicks · {interactiveClicks} on interactive elements ·{' '}
          {data?.above_fold_count ?? 0} above the fold
        </span>
      </div>

      {/* ── The page + its own heat layer (ONE scroll surface) ──────────── */}
      {/* The outer div measures available width; the inner panel is sized to
          the scaled page itself so a narrow phone preview isn't surrounded by
          a large empty grey area. */}
      <div ref={panelRef} className="w-full">
        <div className="relative rounded-lg border border-gray-300 bg-gray-100 overflow-hidden mx-auto"
          // +2px for the 1px borders so clientHeight exactly fits the scaled page
          // and the panel itself never becomes a second scroll surface.
          style={{ width: scaledWidth + 2, height: panelHeight + 2 }}>
          {!iframeReady && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-500 z-20 bg-gray-100">
              Loading {data?.path || '/'}…
            </div>
          )}
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-500 z-20 bg-gray-50/80">
              Refreshing…
            </div>
          )}
          {clicks.length === 0 && iframeReady && !loading && (
            <div className="absolute bottom-2 left-2 z-20 px-2 py-1 rounded text-[11px] text-gray-600 bg-white/85">
              No clicks on this page yet in the selected range.
            </div>
          )}

          <div
            className="absolute top-0 left-0"
            style={{
              width: renderWidth,
              height: renderHeight,
              transformOrigin: 'top left',
              transform: `scale(${scale})`,
            }}
          >
            <iframe
              ref={frameRef}
              src={iframeSrc}
              title={`Heatmap preview of ${data?.path || '/'}`}
              onLoad={onIframeLoad}
              className="border-0 bg-white"
              style={{ width: renderWidth, height: renderHeight }}
              sandbox="allow-scripts allow-same-origin allow-popups"
            />
          </div>
        </div>
      </div>

      {heatLayer}

      <div className="text-[11px] text-gray-400">
        {DEVICE_VIEWPORT[device].label} · {renderWidth}×{renderHeight} viewport · full page{' '}
        {Math.round(docHeight || renderHeight).toLocaleString()}px tall · scroll inside the preview
        <span className="block mt-0.5">
          Each device is a separate view — phone and desktop clicks use different coordinates and are never mixed.
        </span>
      </div>

      {/* ── Element ranking ────────────────────────────────────────────── */}
      {(data?.elements || []).length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b">
            <h4 className="text-sm font-semibold text-gray-800">What they click most</h4>
            <p className="text-xs text-gray-500 mt-0.5">
              Ranked by click count on this page. Hover a row to jump to it in the preview above.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 border-b">
                  <th className="pb-2 px-4">Element</th>
                  <th className="pb-2 text-right">Clicks</th>
                  <th className="pb-2 text-right">Share</th>
                  <th className="pb-2 text-right pr-4">Devices</th>
                </tr>
              </thead>
              <tbody>
                {(data?.elements || []).slice(0, 15).map((e, i) => {
                  const share = Math.round((e.count / (data?.click_count || 1)) * 100);
                  // "No link tag" describes the DOM node the tracker saw — not
                  // whether the visitor could click it (React handlers, tel:,
                  // mailto: and text selection all count as real clicks).
                  const noLink = e.linkCount === 0 && e.interactiveCount === 0;
                  const docY = e.sy + e.ny * renderHeight;
                  return (
                    <tr
                      key={e.key}
                      className="border-b border-gray-50 last:border-0 hover:bg-gray-50 cursor-pointer"
                      onMouseEnter={() => {
                        setHovered({ x: e.nx, y: e.ny, sy: e.sy, label: e.text || e.tag, count: e.count });
                        frameRef.current?.contentWindow?.scrollTo(0, Math.max(0, docY - 200));
                      }}
                      onMouseLeave={() => setHovered(null)}
                    >
                      <td className="py-2 px-4">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-gray-400 w-5 tabular-nums">{i + 1}</span>
                          <span className="font-medium text-gray-800 truncate max-w-[260px]">
                            {e.text || e.tag}
                          </span>
                          {noLink && (
                            <span
                              title="No <a> or <button> was found at this spot. The element may still be clickable through a JavaScript handler."
                              className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 whitespace-nowrap"
                            >
                              no link tag
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-gray-400 ml-7 truncate">
                          &lt;{e.tag}&gt;{e.id ? ` #${e.id}` : ''}{e.href ? ` → ${e.href}` : ''}
                        </div>
                      </td>
                      <td className="py-2 text-right font-medium tabular-nums">{e.count}</td>
                      <td className="py-2 text-right text-gray-600 tabular-nums">{share}%</td>
                      <td className="py-2 pr-4 text-right text-xs text-gray-500 whitespace-nowrap">
                        {Object.entries(e.deviceCounts).map(([d, n]) => `${n} ${d}`).join(' · ')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
