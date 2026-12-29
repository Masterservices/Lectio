import { useId, type CSSProperties, type ReactNode } from 'react';

import type { Locale } from '@/i18n/locales';

import { monuments } from './monuments';

import './Hero.css';

export type Sky = 'dawn' | 'day' | 'dusk' | 'night';

export function skyAt(hour: number): Sky {
  if (hour >= 5 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 17) return 'day';
  if (hour >= 17 && hour < 21) return 'dusk';
  return 'night';
}

const WIDTH = 2400;
const HORIZON = 420;

/** The five monuments around the sun. The one of the chosen language stands closest to it. */
function skyline(locale: Locale) {
  const others = (['fr', 'en', 'ar', 'ru', 'de'] as Locale[]).filter((code) => code !== locale);
  const row = (codes: Locale[], side: 1 | -1) => {
    let edge = 80;
    return codes.map((code) => {
      const { near, far } = monuments[code];
      const axis = Math.max(edge + near, 170);
      edge = axis + far + 60;
      // On the left, a lopsided monument is turned around, so that it never hides the sun.
      return { code, x: axis * side, turned: side < 0 && near !== far };
    });
  };
  return [...row([others[0]!, others[2]!], 1), ...row([locale, others[1]!, others[3]!], -1)];
}

const wave = (y: number, height: number, length: number, phase: number) => {
  let path = `M${-length} ${y}`;
  for (let x = -length; x < WIDTH + length; x += length / 2) {
    const up = Math.round(x / (length / 2) + phase) % 2 === 0 ? -height : height;
    path += `q${length / 4} ${up} ${length / 2} 0`;
  }
  return `${path}V900H${-length}Z`;
};

const waves = [
  { d: wave(HORIZON + 14, 13, 480, 0), name: 'one' },
  { d: wave(HORIZON + 44, 17, 620, 1), name: 'two' },
  { d: wave(HORIZON + 82, 19, 560, 0), name: 'three' },
];

interface Props {
  sky: Sky;
  locale: Locale;
  /** Height of the sun, from 0 on the horizon to 1. */
  sun: number;
  children: ReactNode;
}

/**
 * The scene above the home page. The sun is the point of Lectio: where the eye rests, and how far
 * the reader is from the goal of the day.
 */
export function Hero({ sky, locale, sun, children }: Props) {
  const id = useId();
  const city = skyline(locale);
  const rise = Math.min(Math.max(sun, 0), 1);
  return (
    <section className="hero" data-sky={sky}>
      <svg
        className="hero-scene"
        viewBox={`0 0 ${WIDTH} 640`}
        aria-hidden="true"
        style={{ '--rise': `${-rise * 236}px` } as CSSProperties}
      >
        <defs>
          <radialGradient id={`${id}glow`}>
            <stop offset="0" stopColor="var(--eye)" stopOpacity="0.62" />
            <stop offset="0.35" stopColor="var(--eye)" stopOpacity="0.2" />
            <stop offset="1" stopColor="var(--eye)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}fade`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.32" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id={`${id}water`}>
            <rect y={HORIZON} width={WIDTH} height="150" fill={`url(#${id}fade)`} />
          </mask>
          <g id={`${id}city`}>
            {city.map(({ code, x, turned }) => {
              const Monument = monuments[code].draw;
              return (
                <g key={code} transform={`translate(${WIDTH / 2 + x} ${HORIZON})${turned ? ' scale(-1 1)' : ''}`}>
                  <Monument />
                </g>
              );
            })}
          </g>
        </defs>

        <g className="stars" fill="#fff">
          {stars.map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
          ))}
        </g>

        <g className="sun">
          <circle cx={WIDTH / 2} cy={HORIZON - 22} r="170" fill={`url(#${id}glow)`} />
          <circle cx={WIDTH / 2} cy={HORIZON - 22} r="25" fill="var(--eye)" />
        </g>

        {/* Hills and roofs far away. They open on the sea, where the sun rises. */}
        <path
          className="far"
          d={`M0 ${HORIZON}V350l60 -16 90 10 70 -30 60 0 0 -22 34 0 0 22 90 14 60 -28 80 6 50 -34 44 0 8 -30 8 30 40 0 0 26 96 4 70 -26 70 20 60 14 44 40 40 22 36 16V${HORIZON}ZM${WIDTH} ${HORIZON}V344l-90 -14 -66 20 -90 -18 -80 24 -50 -14 -70 20 -88 -28 -60 14 0 -30 -46 0 0 30 -76 -20 -90 24 -74 -8 -20 -30 -20 30 -60 12 -52 34 -42 26 -40 14V${HORIZON}Z`}
        />
        <use href={`#${id}city`} />
        <rect y={HORIZON} width={WIDTH} height="260" className="water" />
        <g mask={`url(#${id}water)`}>
          <use href={`#${id}city`} transform={`translate(0 ${HORIZON * 1.46}) scale(1 -0.46)`} />
        </g>
        <g className="glitter" fill="var(--eye)">
          {glitter.map(([y, half, opacity]) => (
            <ellipse key={y} cx={WIDTH / 2} cy={HORIZON + y} rx={half} ry="2.6" fillOpacity={opacity} />
          ))}
        </g>
        {waves.map(({ d, name }) => (
          <path key={name} d={d} className={`water-${name}`} />
        ))}
      </svg>
      <div className="hero-content">{children}</div>
    </section>
  );
}

/** The sun on the water: the fading tail of the reading mark. */
const glitter: [y: number, half: number, opacity: number][] = [
  [5, 25, 0.9], [13, 20, 0.8], [21, 23, 0.68], [30, 15, 0.56], [39, 18, 0.45], [49, 11, 0.34], [59, 13, 0.24], [70, 7, 0.16],
];

const stars: [number, number, number][] = [
  [90, 60, 1.6], [210, 150, 1.2], [330, 40, 1.9], [420, 190, 1.1], [510, 90, 1.5], [620, 30, 1.2], [700, 150, 1.8],
  [790, 70, 1.1], [860, 210, 1.4], [930, 40, 1.7], [1010, 120, 1.2], [1090, 60, 1.6], [1160, 180, 1.1], [1270, 90, 1.8],
  [1350, 30, 1.2], [1430, 160, 1.5], [1520, 70, 1.2], [1600, 200, 1.7], [1690, 50, 1.3], [1780, 130, 1.6],
  [1880, 40, 1.1], [1960, 180, 1.8], [2070, 90, 1.3], [2170, 30, 1.6], [2260, 150, 1.2], [2340, 70, 1.7],
];
