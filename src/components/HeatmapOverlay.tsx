/**
 * HeatmapOverlay — click heatmap drawn on top of the real page.
 *
 * HOW IT WORKS
 * ------------
 * The dashboard embeds the live site in an iframe and draws the heat blobs on
 * top of it. Because the iframe IS the real page, the overlay always matches
 * the current design — there is no stored screenshot to go stale.
 *
 * The embedded page is loaded with `?__analytics_preview=1`, which the tracker
 * reads (see isAnalyticsPreview() in src/lib/visitorTracking.ts) so that
 * viewing a heatmap never records a session of its own.
 *
 * COORDINATES
 * -----------
 * Clicks are stored viewport-relative (clientX/clientY) together with the
 * viewport size they happened at. The API normalizes each click against its
 * OWN viewport into nx/ny (0..1). That is what makes a phone click and a
 * desktop click comparable: `nx` means "how far across the page" regardless
 * of how wide the screen was.
 *
 * The iframe is sized to the device class being viewed (e.g. 390x844 for
 * mobile, 1440x900 for desktop) so the page renders at the same width real
 * visitors saw, and nx/ny map directly onto the iframe's content box.
 */

import { useEffect, useMemo, useRef, useState, type UIEvent } from 'react';

const GREEN = '#17AD10';

// Viewport size per device class — matches what real visitors' browsers
// report. The iframe is rendered at this size so the page lays out the way
// it did for them.
const DEVICE_VIEWPORT: Record<string, { w: number; h: number; label: string }> = {
  desktop: { w: 1440, h: 900, label: 'Desktop' },
  mobile: { w: 390, h: 844, label: 'Mobile' },
  tablet: { w: 820, h: 1180, label: 'Tablet' },
};

type DeviceKey = 'desktop' | 'mobile' | 'tablet' | 'all';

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

/**
 * Blend a heat value (0..1) into the classic Clarity colour ramp:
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
 * Aggregate raw clicks into density blobs.
 *
 * A single click is not a hotspot — a hundred clicks in the same 40px circle
 * is. We grid the page into cells, count clicks per cell, then merge
 * neighbouring hot cells into one blob whose intensity is the cell count
 * relative to the hottest cell.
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

  // Merge cells that are adjacent AND both reasonably hot — this turns a
  // scattered set of 1-click cells into a few meaningful regions instead of
  // a field of tiny dots.
  const merged: typeof raw = [];
  const used = new Set<number>();

  raw
    .map((r, i) => ({ r, i }))
    .sort((a, b) => b.r.count - a.r.count)
    .forEach(({ r, i }) => {
      if (used.has(i)) return;
      used.add(i);
      const group = { ...r, clicks: [...r.clicks] };
      // Absorb neighbours within one grid cell that are at least 25% hot.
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
  const [panelWidth, setPanelWidth] = useState(0);
  const [docHeight, setDocHeight] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const clicks = data?.clicks || [];
  const deviceCounts = data?.device_counts || {};

  // Which viewport the iframe should render at. For "all" we use the most
  // common desktop size so the combined overlay still looks like a page.
  const viewport = DEVICE_VIEWPORT[device === 'all' ? 'desktop' : device] || DEVICE_VIEWPORT.desktop;

  // The iframe URL: the real page, with the tracker opt-out flag so viewing
  // a heatmap never creates a session.
  const iframeSrc = useMemo(() => {
    const path = data?.path || '/';
    const sep = path.includes('?') ? '&' : '?';
    return `${path}${sep}__analytics_preview=1`;
  }, [data?.path]);

  // Reset ready state when we navigate to a different page.
  useEffect(() => {
    setIframeReady(false);
    setDocHeight(0);
  }, [iframeSrc]);

  // ── Fit the real viewport into the panel ────────────────────────────────
  // Width is constrained by the panel; height is NOT — the page is allowed to
  // be as tall as it really is and the preview scrolls. This shows the whole
  // page instead of only the first screen.
  const PANEL_H = 560;
  useEffect(() => {
    const compute = () => {
      const el = panelRef.current;
      if (!el) return;
      const availW = el.clientWidth;
      const s = Math.min(availW / viewport.w, 1);
      setScale(s > 0 ? s : 1);
      setPanelWidth(availW);
    };
    compute();
    const ro = new ResizeObserver(compute);
    if (panelRef.current) ro.observe(panelRef.current);
    return () => ro.disconnect();
  }, [viewport.w, viewport.h]);

  // ── Measure the embedded page's FULL height ─────────────────────────────
  // The iframe runs at a real viewport height (e.g. 900px) so the layout is
  // identical to a visitor's screen. Its document is often much taller; we
  // read scrollHeight (same-origin iframe) and give the scroll container that
  // full height, scaled down by the same factor as the width.
  useEffect(() => {
    if (!iframeReady) return;
    let cancelled = false;
    const measure = () => {
      const frame = frameRef.current;
      if (!frame?.contentDocument) return;
      const h = frame.contentDocument.documentElement?.scrollHeight || viewport.h;
      if (!cancelled) setDocHeight(Math.max(h, viewport.h));
    };
    measure();
    // Lazy images and async sections grow the page after first paint.
    const t1 = setTimeout(measure, 700);
    const t2 = setTimeout(measure, 2000);
    return () => { cancelled = true; clearTimeout(t1); clearTimeout(t2); };
  }, [iframeReady, viewport.h, iframeSrc]);

  // Keep the iframe's internal scroll in sync with the outer preview scroll.
  // The iframe itself is pointer-events:none, so the only way to move through
  // the page is this outer container.
  // Deliberately no scrollTop state: re-rendering thousands of blobs on every
  // scroll event would stutter. The sticky iframe already shows where you are.
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const top = e.currentTarget.scrollTop;
    const frame = frameRef.current;
    if (frame?.contentWindow) frame.contentWindow.scrollTo(0, top / scale);
  };

  const blobs = useMemo(() => {
    if (mode !== 'density' || !clicks.length) return [];
    return buildBlobs(clicks, 24);
  }, [clicks, mode]);

  const renderWidth = viewport.w;
  const renderHeight = viewport.h;
  // Centre the scaled page inside the panel. Using `translateX(-50%)` here
  // would be wrong: the percentage is of the *unscaled* 1440px width, so the
  // page would over-shift left.
  const scaledWidth = renderWidth * scale;
  const leftOffset = Math.max(0, (panelWidth - scaledWidth) / 2);
  const fullHeightPx = Math.max(docHeight || renderHeight, renderHeight) * scale;

  const interactiveClicks = clicks.filter(c => c.interactive).length;

  return (
    <div className="space-y-3">
      {/* ── Controls ───────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {/* Device tabs */}
        <div className="flex rounded-lg border border-gray-200 overflow-hidden">
          {(['desktop', 'mobile', 'tablet', 'all'] as DeviceKey[]).map((d) => {
            const active = device === d;
            const label = d === 'all' ? 'All' : DEVICE_VIEWPORT[d].label;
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

        {/* Mode toggle */}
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

        {/* Sliders */}
        <label className="flex items-center gap-2 text-xs text-gray-600">
          Opacity
          <input
            type="range" min={0} max={100} value={Math.round(opacity * 100)}
            onChange={(e) => setOpacity(Number(e.target.value) / 100)}
            className="w-24 accent-green-600"
          />
          <span className="w-8 text-gray-400 tabular-nums">{Math.round(opacity * 100)}%</span>
        </label>

        <label className="flex items-center gap-2 text-xs text-gray-600">
          Blob size
          <input
            type="range" min={50} max={250} value={Math.round(blobSize * 100)}
            onChange={(e) => setBlobSize(Number(e.target.value) / 100)}
            className="w-24 accent-green-600"
          />
          <span className="w-8 text-gray-400 tabular-nums">{blobSize.toFixed(1)}×</span>
        </label>

        {/* Element boxes toggle */}
        <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showElements}
            onChange={(e) => setShowElements(e.target.checked)}
            className="accent-green-600"
          />
          Show element boxes
        </label>
      </div>

      {/* ── Legend ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-500">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full" style={{ background: 'rgb(59,130,246)' }} />
          Few clicks
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full" style={{ background: 'rgb(250,204,21)' }} />
          Medium
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full" style={{ background: 'rgb(220,38,38)' }} />
          Most clicks
        </span>
        <span className="text-gray-400">
          {clicks.length} clicks · {interactiveClicks} on interactive elements ·{' '}
          {data?.above_fold_count ?? 0} above the fold
        </span>
      </div>

      {/* ── The page + overlay (full document, scrollable) ─────────────── */}
      <div
        ref={panelRef}
        onScroll={onScroll}
        className="relative rounded-lg border border-gray-300 bg-gray-100"
        style={{ height: PANEL_H, overflowY: 'auto', overflowX: 'hidden' }}
      >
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

        {/* Full document height, scaled to the same factor as the width. */}
        <div className="relative" style={{ height: fullHeightPx, width: '100%' }}>
          {/* Sticky viewport: the iframe stays pinned while the outer container
              scrolls, and its own content is scrolled in sync by onScroll(). */}
          <div
            className="sticky top-0 overflow-hidden"
            style={{ left: leftOffset, width: scaledWidth, height: renderHeight * scale, marginLeft: leftOffset }}
          >
            <div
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
                onLoad={() => setIframeReady(true)}
                className="border-0 bg-white pointer-events-none"
                style={{ width: renderWidth, height: renderHeight }}
                // The preview must never be interactive: a click inside it would
                // navigate the embedded page and break the overlay. `allow-scripts`
                // is needed so the SPA boots; `allow-same-origin` lets it load its
                // assets and lets us read scrollHeight. No top-navigation.
                sandbox="allow-scripts allow-same-origin allow-popups"
              />
            </div>
          </div>

          {/* ── Heat overlay across the WHOLE document ──
              A click's real page position is sy (page scroll at click time)
              + ny × viewport height. Both are in unscaled px; multiply by the
              same `scale` as the iframe so blobs land on the right element. */}
          <div
            className="absolute pointer-events-none"
            style={{ top: 0, left: leftOffset, width: scaledWidth, height: fullHeightPx }}
          >
            {mode === 'density' && blobs.map((b, i) => {
              const radius = 46 * blobSize;
              const size = radius * 2;
              const colour = heatColor(b.intensity);
              const rgba = (a: number) => colour.replace('rgb', 'rgba').replace(')', `, ${a})`);
              return (
                <div
                  key={`b${i}`}
                  className="absolute rounded-full"
                  style={{
                    left: `${b.nx * 100}%`,
                    top: (b.sy + b.ny * renderHeight) * scale,
                    width: size,
                    height: size,
                    transform: 'translate(-50%, -50%)',
                    background: `radial-gradient(circle, ${rgba(0.55 * opacity)} 0%, ${rgba(0.18 * opacity)} 45%, transparent 72%)`,
                    boxShadow: `0 0 ${radius * 0.5}px ${rgba(0.3 * opacity)}`,
                    zIndex: 2,
                  }}
                />
              );
            })}

            {mode === 'dots' && clicks.map((c, i) => (
              <div
                key={`d${i}`}
                className="absolute rounded-full"
                style={{
                  left: `${c.nx * 100}%`,
                  top: (c.sy + c.ny * renderHeight) * scale,
                  width: 9, height: 9,
                  transform: 'translate(-50%, -50%)',
                  background: c.interactive ? 'rgba(220,38,38,0.85)' : 'rgba(245,158,11,0.85)',
                  border: '1px solid rgba(255,255,255,0.7)',
                  zIndex: 3,
                }}
              />
            ))}

            {/* ── Element boxes ── */}
            {showElements && (data?.elements || []).slice(0, 25).map((e, i) => {
              const w = 190 * blobSize;
              const h = 26 * blobSize;
              return (
                <div
                  key={`e${i}`}
                  className="absolute rounded"
                  style={{
                    left: `${e.nx * 100}%`,
                    top: (e.sy + e.ny * renderHeight) * scale,
                    width: w,
                    height: h,
                    transform: 'translate(-50%, -50%)',
                    border: '2px solid rgba(23,173,16,0.9)',
                    background: 'rgba(23,173,16,0.10)',
                    zIndex: 4,
                  }}
                >
                  <span
                    className="absolute -top-4 left-0 px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap"
                    style={{ backgroundColor: GREEN, color: '#fff' }}
                  >
                    {e.count}× {e.text || e.tag || e.key}
                  </span>
                </div>
              );
            })}

            {/* Hover readout — positioned in document space too. */}
            {hovered && (
              <div
                className="absolute z-10 px-2 py-1 rounded text-[11px] whitespace-nowrap pointer-events-none"
                style={{
                  left: `${hovered.x * 100}%`,
                  top: (hovered.sy + hovered.y * renderHeight) * scale,
                  transform: 'translate(-50%, -160%)',
                  background: 'rgba(17,24,39,0.92)',
                  color: '#fff',
                }}
              >
                {hovered.count}× {hovered.label}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="text-[11px] text-gray-400">
        Full page · {Math.round(docHeight || renderHeight).toLocaleString()}px tall · scroll to see clicks further down
      </div>

      {/* ── Element ranking (the actionable readout) ───────────────────── */}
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
                  const total = data?.click_count || 1;
                  const share = Math.round((e.count / total) * 100);
                  // "No link tag" is a statement about the DOM element the
                  // tracker saw — NOT about whether the visitor could click it.
                  // Text can be selectable, or a React handler can sit on an
                  // ancestor with no <a>/<button> in sight.
                  const noLink = e.linkCount === 0 && e.interactiveCount === 0;
                  const docY = (e.sy + e.ny * renderHeight) * scale;
                  return (
                    <tr
                      key={e.key}
                      className="border-b border-gray-50 last:border-0 hover:bg-gray-50 cursor-pointer"
                      onMouseEnter={() => {
                        setHovered({ x: e.nx, y: e.ny, sy: e.sy, label: e.text || e.tag, count: e.count });
                        const el = panelRef.current;
                        if (el) el.scrollTo({ top: Math.max(0, docY - PANEL_H / 3), behavior: 'smooth' });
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
                              title="The tracker did not find an <a> or <button> at this spot. The element may still be clickable via a JavaScript handler."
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
