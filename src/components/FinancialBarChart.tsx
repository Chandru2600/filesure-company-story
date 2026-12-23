import { useEffect, useMemo, useRef, useState } from 'react';
import { computeBarRect, computeLinearScale, valueToY } from '../data/chartScale';
import { formatCompactInr, formatInr } from '../data/format';
import type { FinancialYearSummary } from '../data/types';

export type ChartMode = 'revenue' | 'profit';

interface FinancialBarChartProps {
  title: string;
  subtitle: string;
  mode: ChartMode;
  years: FinancialYearSummary[];
  latestFy: string | null;
  activeFy: string | null;
  pinnedFy: string | null;
  onHoverFy: (fy: string | null) => void;
  onTogglePinFy: (fy: string) => void;
}

function splitFyCompact(fy: string): [string, string] {
  const parts = fy.split('-');
  if (parts.length !== 2) return [fy, ''];
  return [`'${parts[0].slice(2)}`, `–${parts[1]}`];
}

function shortFy(fy: string): string {
  const parts = fy.split('-');
  if (parts.length !== 2) return fy;
  return `${parts[0].slice(2)}–${parts[1]}`;
}

export function FinancialBarChart({
  title,
  subtitle,
  mode,
  years,
  latestFy,
  activeFy,
  pinnedFy,
  onHoverFy,
  onTogglePinFy,
}: FinancialBarChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const next = Math.floor(el.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };
    update();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isCompact = width < 520;
  const isVeryNarrow = width < 400;
  const marginTop = 30;
  const marginBottom = isCompact ? 50 : 42;
  const marginLeft = isVeryNarrow ? 50 : isCompact ? 56 : 64;
  const marginRight = isCompact ? 6 : 14;
  const plotHeight = mode === 'profit' ? (isCompact ? 186 : 190) : (isCompact ? 176 : 182);
  const totalHeight = marginTop + plotHeight + marginBottom;
  const plotWidth = Math.max(120, width - marginLeft - marginRight);

  const values = useMemo(
    () =>
      years.map((y) => {
        if (!y.hasAccounts) return null;
        return mode === 'revenue' ? y.revenueInr : y.profitInr;
      }),
    [years, mode],
  );

  const overflowYears = useMemo(
    () =>
      years.filter((y) => {
        if (!y.hasAccounts) return false;
        const val = mode === 'revenue' ? y.revenueInr : y.profitInr;
        const exact = mode === 'revenue' ? y.revenueExactRupees : y.profitExactRupees;
        return val === null && exact !== null;
      }),
    [years, mode],
  );

  const hasSafeNumericData = values.some((v) => v !== null);
  const scale = useMemo(
    () => computeLinearScale(values, mode === 'profit' ? 5 : 4),
    [values, mode],
  );

  const slotCount = Math.max(1, years.length);
  const slotWidth = plotWidth / slotCount;
  const barWidth = Math.min(isCompact ? 22 : 44, Math.max(10, slotWidth * 0.56));
  const zeroY = valueToY(0, scale, marginTop, plotHeight);

  const ariaSummary = useMemo(() => {
    if (years.length === 0) return `${title}: no financial years present.`;
    const parts = years.map((y) => {
      if (!y.hasAccounts) return `FY ${y.financialYear}: no data`;
      const exact = mode === 'revenue' ? y.revenueExactRupees : y.profitExactRupees;
      const inr = mode === 'revenue' ? y.revenueInr : y.profitInr;
      const tag = y.isFlagged ? ' (flagged)' : y.isRevised ? ' (revised)' : y.financialYear === latestFy ? ' (latest)' : '';
      return `FY ${y.financialYear}: ${formatInr(exact ?? inr)}${tag}`;
    });
    return `${title} (linear INR scale). ${parts.join('; ')}.`;
  }, [title, years, mode, latestFy]);

  return (
    <figure className="print-avoid-break m-0" aria-label={title}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-2.5">
        <h3 className="font-sans text-[14px] font-semibold text-ink">{title}</h3>
        <span className="text-[12px] text-ink-muted">{subtitle}</span>
      </figcaption>

      {overflowYears.length > 0 && (
        <p className="mb-2 border-l-2 border-warning-icon pl-3 text-[12.5px] text-warning-fg">
          {overflowYears.length === 1
            ? `FY ${overflowYears[0].financialYear} exceeds linear chart numeric precision and is shown accurately in the table below.`
            : `${overflowYears.length} years exceed linear chart numeric precision and are shown accurately in the table below.`}
        </p>
      )}

      <div
        ref={containerRef}
        className="w-full border-t border-b border-border bg-surface py-2 print:border-slate-300 print:py-1"
      >
        {!hasSafeNumericData ? (
          <div className="flex h-36 items-center justify-center px-4 text-center text-[13.5px] text-ink-muted">
            {overflowYears.length > 0
              ? 'Exact values are too large for a linear chart axis. Inspect the table below.'
              : 'No annual figures available to plot for this dataset.'}
          </div>
        ) : (
          <svg
            width={width}
            height={totalHeight}
            viewBox={`0 0 ${width} ${totalHeight}`}
            role="img"
            aria-label={ariaSummary}
            className="block w-full select-none overflow-visible print:max-h-[215px]"
            onMouseLeave={() => onHoverFy(null)}
          >
            {/* Horizontal gridlines and y-axis labels */}
            {scale.ticks.map((tick) => {
              const y = valueToY(tick, scale, marginTop, plotHeight);
              const isZero = tick === 0;
              return (
                <g key={tick}>
                  <line
                    x1={marginLeft}
                    x2={width - marginRight}
                    y1={y}
                    y2={y}
                    stroke={isZero ? '#64748B' : '#E2E8F0'}
                    strokeWidth={isZero ? 1.25 : 1}
                    strokeDasharray={isZero ? undefined : '2 3'}
                  />
                  <text
                    x={marginLeft - 8}
                    y={y}
                    textAnchor="end"
                    dominantBaseline="central"
                    className="fill-ink-muted tabular-nums"
                    fontSize={isVeryNarrow ? 10 : 11}
                    fontWeight={isZero ? 600 : 400}
                  >
                    {formatCompactInr(tick)}
                  </text>
                </g>
              );
            })}

            {/* Per-FY slots: bars, gaps, markers, aligned labels, and full-column hit targets */}
            {years.map((year, idx) => {
              const slotX = marginLeft + idx * slotWidth;
              const centerX = slotX + slotWidth / 2;
              const isLatest = year.financialYear === latestFy;
              const isActive = activeFy === year.financialYear;
              const isPinned = pinnedFy === year.financialYear;
              const value = mode === 'revenue' ? year.revenueInr : year.profitInr;
              const exact = mode === 'revenue' ? year.revenueExactRupees : year.profitExactRupees;
              const isOverflow = value === null && exact !== null;

              const barFill = (() => {
                if (year.isFlagged) return '#B45309';
                if (mode === 'revenue') return isLatest ? '#1B365D' : '#435D7C';
                if (value !== null && value < 0) return '#B91C1C';
                return isLatest ? '#0F766E' : '#3A7D77';
              })();

              const rect = value !== null ? computeBarRect(value, scale, marginTop, plotHeight) : null;
              const [fyLine1, fyLine2] = splitFyCompact(year.financialYear);

              const ariaLabel = !year.hasAccounts
                ? `FY ${year.financialYear}: No Accounts filing in this dataset`
                : `${title} FY ${year.financialYear}: ${formatInr(exact ?? value)}${
                    year.isFlagged ? ' — flagged, possible unit mismatch' : ''
                  }${year.isRevised ? ' — revised filing' : ''}${isLatest ? ' — latest reported year' : ''}`;

              // Position of micro-label above a flagged or tiny bar (stays honest: actual rect height untouched!)
              const flaggedMarkerY = Math.max(marginTop + 6, (rect ? rect.y : zeroY) - 18);

              return (
                <g
                  key={year.financialYear}
                  role="button"
                  tabIndex={0}
                  aria-label={ariaLabel}
                  aria-pressed={isPinned}
                  className="cursor-pointer focus:outline-none group"
                  onMouseEnter={() => onHoverFy(year.financialYear)}
                  onFocus={() => onHoverFy(year.financialYear)}
                  onBlur={() => onHoverFy(null)}
                  onClick={() => onTogglePinFy(year.financialYear)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onTogglePinFy(year.financialYear);
                    }
                  }}
                >
                  {/* Coordinated hover/focus column wash */}
                  {isActive && (
                    <rect
                      x={slotX + 1}
                      y={marginTop - 4}
                      width={Math.max(2, slotWidth - 2)}
                      height={plotHeight + 8}
                      rx={3}
                      fill={year.isFlagged ? '#FEF3C7' : '#F1F5F9'}
                      opacity={year.isFlagged ? 0.75 : 0.9}
                    />
                  )}

                  {/* Soft amber column wash on flagged FY (never disguised as a bar) */}
                  {year.isFlagged && !isActive && (
                    <rect
                      x={slotX + Math.max(2, slotWidth * 0.14)}
                      y={marginTop}
                      width={Math.max(4, slotWidth * 0.72)}
                      height={plotHeight}
                      rx={2}
                      fill="#FEF3C7"
                      opacity={0.45}
                    />
                  )}

                  {/* Keyboard focus ring around the full FY slot */}
                  <rect
                    x={slotX + 2}
                    y={marginTop - 4}
                    width={Math.max(2, slotWidth - 4)}
                    height={plotHeight + 8}
                    rx={3}
                    fill="none"
                    stroke="#1B365D"
                    strokeWidth={1.75}
                    className="opacity-0 group-focus-visible:opacity-100"
                  />

                  {/* Empty missing FY slot with clear "No data" label (no bar-shaped box) */}
                  {!year.hasAccounts && (
                    <g>
                      {isCompact ? (
                        <text
                          x={centerX}
                          y={zeroY - 18}
                          textAnchor="middle"
                          fontSize={9}
                          fontWeight={500}
                          className="fill-ink-muted"
                        >
                          <tspan x={centerX} dy={0}>No</tspan>
                          <tspan x={centerX} dy={10}>data</tspan>
                        </text>
                      ) : (
                        <text
                          x={centerX}
                          y={zeroY - 12}
                          textAnchor="middle"
                          fontSize={10.5}
                          fontWeight={500}
                          className="fill-ink-muted"
                        >
                          No data
                        </text>
                      )}
                    </g>
                  )}

                  {/* Overflow indicator when value exceeds safe integer chart precision */}
                  {isOverflow && (
                    <text
                      x={centerX}
                      y={zeroY - 12}
                      textAnchor="middle"
                      fontSize={9.5}
                      fontWeight={600}
                      fill="#92400E"
                    >
                      &gt;max
                    </text>
                  )}

                  {/* True proportional linear bar — NO minimum height exaggeration */}
                  {rect && (
                    <>
                      <rect
                        x={centerX - barWidth / 2}
                        y={rect.y}
                        width={barWidth}
                        height={rect.height}
                        rx={rect.height >= 4 ? 1.5 : 0}
                        fill={barFill}
                      />
                      {/* Tiny hairline tick strictly on the exact edge if bar < 1.5px so position stays discoverable without exaggerating height */}
                      {value !== 0 && rect.height < 1.5 && (
                        <line
                          x1={centerX - barWidth / 2}
                          x2={centerX + barWidth / 2}
                          y1={rect.isNegative ? rect.y + rect.height : rect.y}
                          y2={rect.isNegative ? rect.y + rect.height : rect.y}
                          stroke={barFill}
                          strokeWidth={1}
                        />
                      )}
                      {/* Exact zero dot cue when revenue or profit is literally ₹0 */}
                      {value === 0 && (
                        <circle cx={centerX} cy={zeroY} r={2.25} fill="#475569" />
                      )}
                    </>
                  )}

                  {/* Latest year crisp indicator label above the bar */}
                  {isLatest && rect && !year.isFlagged && !isCompact && (
                    <text
                      x={centerX}
                      y={Math.max(marginTop - 10, (rect.isNegative ? rect.y + rect.height + 14 : rect.y - 8))}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={600}
                      fill={mode === 'revenue' ? '#1B365D' : '#0F766E'}
                    >
                      Latest
                    </text>
                  )}

                  {/* Flagged FY warning triangle strictly centered on slotCenterX(i) */}
                  {year.isFlagged && (
                    <g transform={`translate(${centerX}, ${flaggedMarkerY})`}>
                      <path
                        d="M0,-8 L7,5 L-7,5 Z"
                        fill="#FEF3C7"
                        stroke="#B45309"
                        strokeWidth={1.35}
                        strokeLinejoin="round"
                      />
                      <text
                        x={0}
                        y={2}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={8.5}
                        fontWeight={700}
                        fill="#92400E"
                      >
                        !
                      </text>
                      {!isCompact && (
                        <text
                          x={0}
                          y={-13}
                          textAnchor="middle"
                          fontSize={9.5}
                          fontWeight={600}
                          fill="#92400E"
                          className="tabular-nums"
                        >
                          {formatCompactInr(value)}
                        </text>
                      )}
                    </g>
                  )}

                  {/* X-axis FY label — strictly aligned at slotCenterX(i) */}
                  {isCompact ? (
                    <text
                      x={centerX}
                      y={marginTop + plotHeight + 16}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={isLatest || isActive ? 600 : 400}
                      fill={isLatest || isActive ? '#111827' : '#475569'}
                      className="tabular-nums"
                    >
                      <tspan x={centerX} dy={0}>
                        {fyLine1}
                      </tspan>
                      <tspan x={centerX} dy={12}>
                        {fyLine2}
                      </tspan>
                    </text>
                  ) : (
                    <text
                      x={centerX}
                      y={marginTop + plotHeight + 18}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={isLatest || isActive ? 600 : 400}
                      fill={isLatest || isActive ? '#111827' : '#475569'}
                      className="tabular-nums"
                    >
                      {shortFy(year.financialYear)}
                    </text>
                  )}

                  {/* Revised (R) marker strictly centered beneath the FY label */}
                  {year.isRevised && (
                    <g transform={`translate(${centerX}, ${marginTop + plotHeight + (isCompact ? 41 : 34)})`}>
                      <rect
                        x={-8}
                        y={-6.5}
                        width={16}
                        height={13}
                        rx={2.5}
                        fill="#EFF6FF"
                        stroke="#1E3A8A"
                        strokeWidth={0.9}
                      />
                      <text
                        x={0}
                        y={0.5}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={8.5}
                        fontWeight={600}
                        fill="#1E3A8A"
                      >
                        R
                      </text>
                    </g>
                  )}

                  {/* Full-column transparent hit target for reliable hover/tap on tiny bars */}
                  <rect
                    x={slotX}
                    y={marginTop - 4}
                    width={slotWidth}
                    height={plotHeight + marginBottom}
                    fill="transparent"
                  />
                </g>
              );
            })}

            {/* Zero-only honest explanatory annotation */}
            {scale.isZeroOnly && (
              <text
                x={marginLeft + plotWidth / 2}
                y={zeroY - 14}
                textAnchor="middle"
                fontSize={11}
                className="fill-ink-muted"
              >
                All reported values are ₹0
              </text>
            )}
          </svg>
        )}
      </div>
    </figure>
  );
}
