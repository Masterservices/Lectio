import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { GOOD_SCORE, type Check, type Day } from '@/core/stats';
import { useI18n } from '@/i18n';

const HEIGHT = 220;
const PLOT = { top: 18, bottom: 190, start: 34, end: 10 };

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current!;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

/** Round values for the vertical axis, about four of them. */
function ticksUpTo(highest: number): number[] {
  const step = [5, 10, 15, 20, 30, 60, 120, 240].find((value) => highest / value <= 4) ?? 480;
  return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, i) => i * step);
}

interface Tip {
  x: number;
  y: number;
  content: ReactNode;
}

/** The frame shared by both charts: size, arrow keys and the description of the current mark. */
function Plot({
  label,
  count,
  active,
  onActive,
  tip,
  children,
}: {
  label: string;
  count: number;
  active: number | null;
  onActive: (index: number | null) => void;
  tip: (width: number) => Tip | null;
  children: (width: number) => ReactNode;
}) {
  const { direction } = useI18n();
  const { ref, width } = useWidth();
  const move = (event: KeyboardEvent) => {
    const forward = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const back = direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    if (event.key !== forward && event.key !== back) return;
    event.preventDefault();
    const next = active === null ? count - 1 : active + (event.key === forward ? 1 : -1);
    onActive(Math.min(Math.max(next, 0), count - 1));
  };
  const shown = width > 0 ? tip(width) : null;
  return (
    <div
      ref={ref}
      className="plot"
      dir="ltr"
      role="group"
      aria-label={label}
      tabIndex={0}
      onKeyDown={move}
      onFocus={() => active === null && onActive(count - 1)}
      onBlur={() => onActive(null)}
      onPointerLeave={() => onActive(null)}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {children(width)}
        </svg>
      )}
      <div className="plot-live" role="status">
        {shown && (
          <div
            className="plot-tip"
            dir={direction}
            style={{ left: Math.min(Math.max(shown.x, 76), Math.max(width - 76, 76)), top: shown.y }}
          >
            {shown.content}
          </div>
        )}
      </div>
    </div>
  );
}

/** Minutes read each day, against the goal the reader has chosen. */
export function DaysChart({ days, goal }: { days: Day[]; goal: number }) {
  const { t, number, date, direction } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const rtl = direction === 'rtl';
  const ticks = ticksUpTo(Math.max(goal * 1.2, ...days.map((day) => day.minutes), 10));
  const highest = ticks[ticks.length - 1]!;
  const y = (minutes: number) => PLOT.bottom - (minutes / highest) * (PLOT.bottom - PLOT.top);
  const slot = (width: number) => (width - PLOT.start - PLOT.end) / days.length;
  const x = (i: number, width: number) => {
    const place = PLOT.start + slot(width) * (i + 0.5);
    return rtl ? width - place : place;
  };
  const side = (width: number) => (rtl ? width : 0);
  return (
    <Plot
      label={t('last14')}
      count={days.length}
      active={active}
      onActive={setActive}
      tip={(width) => {
        const day = active === null ? undefined : days[active];
        return day
          ? {
              x: x(active!, width),
              y: y(day.minutes) - 8,
              content: (
                <>
                  <strong className="numbers">{t('minutes', { n: Math.round(day.minutes) })}</strong>
                  <span>{date(day.date.getTime(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                </>
              ),
            }
          : null;
      }}
    >
      {(width) => {
        const thick = Math.min(slot(width) - 6, 24);
        const [from, to] = [rtl ? PLOT.end : PLOT.start, width - (rtl ? PLOT.start : PLOT.end)];
        return (
          <>
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={from} x2={to} y1={y(tick)} y2={y(tick)} className={tick === 0 ? 'axis' : 'grid'} />
                <text x={side(width)} y={y(tick) + 4} textAnchor={rtl ? 'end' : 'start'} className="tick">
                  {number(tick)}
                </text>
              </g>
            ))}
            {days.map((day, i) => {
              const height = Math.max(PLOT.bottom - y(day.minutes), day.minutes > 0 ? 2 : 0);
              const left = x(i, width) - thick / 2;
              const round = Math.min(4, height);
              const labelled = i % 2 === (days.length - 1) % 2;
              return (
                <g key={day.key}>
                  {height > 0 && (
                    <path
                      className={`column ${active === null || active === i ? '' : 'dim'}`}
                      d={`M${left} ${PLOT.bottom}v${-(height - round)}q0 ${-round} ${round} ${-round}h${thick - 2 * round}q${round} 0 ${round} ${round}v${height - round}Z`}
                    />
                  )}
                  {day.minutes >= goal && <circle cx={x(i, width)} cy={y(day.minutes) - 10} r="4.5" fill="var(--eye)" />}
                  {labelled && (
                    <text x={x(i, width)} y={PLOT.bottom + 20} textAnchor="middle" className="tick">
                      {date(day.date.getTime(), { day: 'numeric' })}
                    </text>
                  )}
                </g>
              );
            })}
            <line x1={from} x2={to} y1={y(goal)} y2={y(goal)} className="reference" />
            {days.map((day, i) => (
              <rect
                key={day.key}
                x={x(i, width) - slot(width) / 2}
                y={0}
                width={slot(width)}
                height={HEIGHT}
                fill="transparent"
                onPointerEnter={() => setActive(i)}
                onPointerDown={() => setActive(i)}
              />
            ))}
          </>
        );
      }}
    </Plot>
  );
}

export interface CheckGroup {
  wpm: number;
  score: number;
  count: number;
}

/** Checks with the same speed and the same score are one mark: otherwise they would hide each other. */
export function groupChecks(checks: readonly Check[]): CheckGroup[] {
  const groups = new Map<string, CheckGroup>();
  for (const check of checks) {
    const score = check.correct / check.asked;
    const key = `${check.wpm}-${score.toFixed(3)}`;
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { wpm: check.wpm, score, count: 1 });
  }
  return [...groups.values()].sort((a, b) => a.wpm - b.wpm || a.score - b.score);
}

/** Every comprehension check: how fast, and how much was followed. */
export function ChecksChart({ groups }: { groups: CheckGroup[] }) {
  const { t, number, percent } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const speeds = groups.map((group) => group.wpm);
  const low = Math.floor((Math.min(...speeds, 200) - 1) / 100) * 100;
  const high = Math.ceil((Math.max(...speeds, 400) + 1) / 100) * 100;
  const start = 50;
  const x = (wpm: number, width: number) => start + ((wpm - low) / (high - low)) * (width - start - 18);
  const y = (score: number) => PLOT.bottom - 8 - score * (PLOT.bottom - PLOT.top - 16);
  const radius = (count: number) => Math.min(6 + Math.sqrt(count - 1) * 3.2, 16);
  return (
    <Plot
      label={t('speedAndUnderstanding')}
      count={groups.length}
      active={active}
      onActive={setActive}
      tip={(width) => {
        const group = active === null ? undefined : groups[active];
        return group
          ? {
              x: x(group.wpm, width),
              y: y(group.score) - radius(group.count) - 6,
              content: (
                <>
                  <strong className="numbers">{percent(group.score)}</strong>
                  <span className="numbers">{t('wpm', { n: group.wpm })}</span>
                  <span className="numbers">{t('checks', { n: group.count })}</span>
                </>
              ),
            }
          : null;
      }}
    >
      {(width) => (
        <>
          {[0, 0.25, 0.5, 0.75, 1].map((score) => (
            <g key={score}>
              {score !== GOOD_SCORE && <line x1={start - 8} x2={width} y1={y(score)} y2={y(score)} className="grid" />}
              <text x="0" y={y(score) + 4} className="tick">
                {percent(score)}
              </text>
            </g>
          ))}
          {Array.from({ length: (high - low) / 100 + 1 }, (_, i) => low + i * 100).map((wpm) => (
            <text key={wpm} x={x(wpm, width)} y={PLOT.bottom + 20} textAnchor="middle" className="tick">
              {number(wpm)}
            </text>
          ))}
          <line x1={start - 8} x2={width} y1={y(GOOD_SCORE)} y2={y(GOOD_SCORE)} className="reference" />
          <text x={width} y={y(GOOD_SCORE) - 6} textAnchor="end" className="reference-label">
            {t('bestSpeedLine', { score: percent(GOOD_SCORE) })}
          </text>
          {groups.map((group, i) => (
            <g key={`${group.wpm}-${group.score}`}>
              <circle
                className={`dot ${active === null || active === i ? '' : 'dim'}`}
                cx={x(group.wpm, width)}
                cy={y(group.score)}
                r={radius(group.count)}
              />
              <circle
                cx={x(group.wpm, width)}
                cy={y(group.score)}
                r={Math.max(radius(group.count), 16)}
                fill="transparent"
                onPointerEnter={() => setActive(i)}
                onPointerDown={() => setActive(i)}
              />
            </g>
          ))}
        </>
      )}
    </Plot>
  );
}
