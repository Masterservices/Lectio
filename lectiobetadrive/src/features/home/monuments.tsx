import type { ReactNode } from 'react';

import type { Locale } from '@/i18n/locales';

/*
 * One monument for each language of Lectio, drawn with plain shapes. Every drawing stands on
 * y = 0 and is centred on x = 0. Colours come from the sky of the scene: --m1 is the body, --m2
 * the shade, --m3 the light.
 */

const body = 'var(--m1)';
const shade = 'var(--m2)';
const light = 'var(--m3)';

const mirror = (points: [number, number][]) =>
  `M${points.map(([x, y]) => `${x} ${y}`).join('L')}L${[...points].reverse().map(([x, y]) => `${-x} ${y}`).join('L')}Z`;

function EiffelTower() {
  // Half-width of the tower at each height: the famous curve.
  const width = (y: number) => 78 * Math.exp(-0.0125 * y) + 3.2;
  const outline: [number, number][] = [];
  for (let y = 0; y <= 288; y += 9) outline.push([+width(y).toFixed(1), -y]);
  const inner = (y: number) => Math.max(width(y) - 27 * Math.exp(-0.0075 * y), 0);
  const gap: [number, number][] = [];
  for (let y = 66; y <= 112; y += 6) gap.push([+inner(y).toFixed(1), -y]);
  const upper: [number, number][] = [];
  for (let y = 122; y <= 190; y += 8) upper.push([+(inner(y) * 0.92).toFixed(1), -y]);
  const braces: string[] = [];
  for (let y = 4; y < 262; ) {
    const step = Math.max(13 - y * 0.03, 6);
    const [a, b] = [width(y) - 1.5, width(y + step) - 1.5];
    braces.push(`M${-a} ${-y}L${b} ${-(y + step)}M${a} ${-y}L${-b} ${-(y + step)}`);
    y += step;
  }
  return (
    <g>
      <path
        fillRule="evenodd"
        fill={body}
        d={`${mirror(outline)}M-49 0C-47 -34 -27 -50 0 -50S47 -34 49 0Z${mirror(gap)}${mirror(upper)}`}
      />
      <g fill="none" stroke={light} strokeWidth="0.9" strokeOpacity="0.5">
        <path d="M-76 -2L-52 -34M-52 -2L-60 -30M76 -2L52 -34M52 -2L60 -30M-57 -30L-38 -58M57 -30L38 -58" />
        {braces.slice(8).map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <path d="M-49 0C-47 -34 -27 -50 0 -50S47 -34 49 0" fill="none" stroke={light} strokeOpacity="0.55" strokeWidth="2" />
      <g fill={shade}>
        <rect x="-44" y="-65" width="88" height="8" rx="1.5" />
        <rect x="-24" y="-121" width="48" height="6.5" rx="1.5" />
        <rect x="-7" y="-277" width="14" height="6" rx="1.5" />
      </g>
      <path d="M-3.4 -285L-1.2 -322H1.2L3.4 -285Z" fill={body} />
    </g>
  );
}

function BigBen() {
  const lines = [-17, -8.5, 0, 8.5, 17];
  return (
    <g>
      {/* Westminster, behind the tower. */}
      <path d="M30 0V-58H190V0Z" fill={shade} />
      <path
        d="M34 -58v-12l3 -8 3 8v12zM62 -58v-12l3 -8 3 8v12zM90 -58v-12l3 -8 3 8v12zM118 -58v-12l3 -8 3 8v12zM146 -58v-12l3 -8 3 8v12zM174 -58v-12l3 -8 3 8v12z"
        fill={shade}
      />
      <g fill={light} fillOpacity="0.28">
        {[44, 58, 72, 86, 100, 114, 128, 142, 156, 170].map((x) => (
          <path key={x} d={`M${x} -12V-34Q${x + 3.5} -43 ${x + 7} -34V-12Z`} />
        ))}
      </g>
      <path d="M-24 0V-176H24V0Z" fill={body} />
      <path d="M-29 -176V-226H29V-176Z" fill={body} />
      <path d="M-27 -226L-20 -246H20L27 -226Z" fill={shade} />
      <path d="M-19 -246V-262H19V-246Z" fill={body} />
      <path d="M-22 -262L-5 -302H5L22 -262Z" fill={shade} />
      <path d="M-4 -302V-311H4V-302ZM-4.5 -311L0 -334L4.5 -311Z" fill={body} />
      <g stroke={light} strokeOpacity="0.4" strokeWidth="1.6">
        {lines.map((x) => (
          <path key={x} d={`M${x} -4V-168`} />
        ))}
        <path d="M-24 -40H24M-24 -84H24M-24 -128H24M-29 -176H29M-29 -226H29" strokeWidth="2.2" />
      </g>
      <g fill={light} fillOpacity="0.45">
        {[-13, -4.5, 4, 12.5].map((x) => (
          <rect key={x} x={x - 2} y="-259" width="4" height="10" rx="2" />
        ))}
      </g>
      <circle cy="-201" r="19" fill={light} />
      <circle cy="-201" r="19" fill="none" stroke={shade} strokeWidth="2.4" />
      <path d="M0 -201V-214M0 -201L9 -195" stroke={shade} strokeWidth="2.6" strokeLinecap="round" />
    </g>
  );
}

/** Outline of an onion dome, resting on y. */
const onion = (x: number, y: number, w: number, h: number) =>
  `M${x - w * 0.36} ${y}C${x - w * 0.62} ${y - h * 0.16} ${x - w * 0.6} ${y - h * 0.5} ${x - w * 0.2} ${y - h * 0.72}C${x - w * 0.07} ${y - h * 0.8} ${x - w * 0.02} ${y - h * 0.9} ${x} ${y - h}C${x + w * 0.02} ${y - h * 0.9} ${x + w * 0.07} ${y - h * 0.8} ${x + w * 0.2} ${y - h * 0.72}C${x + w * 0.6} ${y - h * 0.5} ${x + w * 0.62} ${y - h * 0.16} ${x + w * 0.36} ${y}Z`;

function Tower({ x, h, w, dome, pattern }: { x: number; h: number; w: number; dome: number; pattern: 'swirl' | 'bands' | 'scales' }) {
  const wide = w * 1.18;
  const top = -h - 9;
  const curves =
    pattern === 'swirl'
      ? [-0.42, -0.2, 0.02, 0.24, 0.46].map((s) => `M${x + wide * (s - 0.2)} ${top}C${x + wide * (s + 0.05)} ${top - dome * 0.25} ${x + wide * (s + 0.12)} ${top - dome * 0.45} ${x + wide * s * 0.2} ${top - dome * 0.78}`)
      : pattern === 'bands'
        ? [0.14, 0.3, 0.46, 0.62].map((s) => `M${x - wide * 0.62} ${top - dome * s}Q${x} ${top - dome * (s - 0.09)} ${x + wide * 0.62} ${top - dome * s}`)
        : [-0.3, 0, 0.3].flatMap((s) => [
            `M${x + wide * (s - 0.4)} ${top}L${x + wide * (s + 0.15)} ${top - dome * 0.7}`,
            `M${x + wide * (s + 0.4)} ${top}L${x + wide * (s - 0.15)} ${top - dome * 0.7}`,
          ]);
  const clip = `dome-${x}-${h}`.replace(/[.-]+/g, '_');
  return (
    <g>
      <path d={`M${x - w / 2} 0V${-h}H${x + w / 2}V0Z`} fill={body} />
      <path d={`M${x} 0V${-h}H${x + w / 2}V0Z`} fill={shade} fillOpacity="0.5" />
      <g fill={light} fillOpacity="0.5">
        {[-0.26, 0.02, 0.28].map((s) => (
          <path key={s} d={`M${x + w * s - w * 0.07} ${-h + 24}V${-h + 11}Q${x + w * s} ${-h + 5} ${x + w * s + w * 0.07} ${-h + 11}V${-h + 24}Z`} />
        ))}
      </g>
      <path d={`M${x - w * 0.6} ${-h}H${x + w * 0.6}L${x + w * 0.44} ${top}H${x - w * 0.44}Z`} fill={shade} />
      <clipPath id={clip}>
        <path d={onion(x, top, wide, dome)} />
      </clipPath>
      <path d={onion(x, top, wide, dome)} fill={body} />
      <g clipPath={`url(#${clip})`}>
        <path d={`M${x + wide * 0.12} ${top}C${x + wide * 0.5} ${top - dome * 0.3} ${x + wide * 0.3} ${top - dome * 0.6} ${x} ${top - dome}H${x + wide}V${top}Z`} fill={shade} fillOpacity="0.55" />
        <path d={curves.join('')} fill="none" stroke={light} strokeOpacity="0.62" strokeWidth={Math.max(w * 0.07, 1.8)} />
      </g>
      <path d={`M${x} ${top - dome}v-13M${x - 3.6} ${top - dome - 8.5}h7.2`} stroke={body} strokeWidth="2" />
    </g>
  );
}

function SaintBasil() {
  return (
    <g>
      <path d="M-112 0V-34H112V0Z" fill={shade} />
      <Tower x={-88} h={74} w={27} dome={36} pattern="scales" />
      <Tower x={88} h={82} w={27} dome={37} pattern="swirl" />
      <Tower x={-52} h={118} w={34} dome={47} pattern="swirl" />
      <Tower x={55} h={112} w={34} dome={47} pattern="bands" />
      {/* The tent in the middle, with its small dome. */}
      <path d="M-26 0V-138H26V0Z" fill={body} />
      <path d="M0 0V-138H26V0Z" fill={shade} fillOpacity="0.5" />
      <path d="M-31 -138H31L25 -152H-25Z" fill={shade} />
      <path d="M-24 -152L-7 -238H7L24 -152Z" fill={body} />
      <path d="M0 -152V-238H7L24 -152Z" fill={shade} fillOpacity="0.55" />
      <path d="M-19 -168H19M-15.5 -188H15.5M-11.5 -208H11.5" stroke={light} strokeOpacity="0.55" strokeWidth="3" />
      <path d={onion(0, -240, 24, 33)} fill={body} />
      <path d={`M4 -240C15 -250 11 -262 0 -273C4 -262 10 -258 4 -240Z`} fill={light} fillOpacity="0.5" />
      <path d="M0 -273v-17M-4.5 -283h9" stroke={body} strokeWidth="2.2" />
      <Tower x={-20} h={62} w={25} dome={33} pattern="bands" />
      <Tower x={24} h={56} w={25} dome={33} pattern="scales" />
      <g fill={light} fillOpacity="0.34">
        {[-104, -86, -68, -50, -32, -14, 4, 22, 40, 58, 76, 94].map((x) => (
          <path key={x} d={`M${x} 0V-14Q${x + 5} -23 ${x + 10} -14V0Z`} />
        ))}
      </g>
    </g>
  );
}

function Mosque() {
  const minaret = (x: number) => (
    <g key={x}>
      <path d={`M${x - 8} 0V-150H${x + 8}V0Z`} fill={body} />
      <path d={`M${x} 0V-150H${x + 8}V0Z`} fill={shade} fillOpacity="0.5" />
      <path d={`M${x - 13} -150H${x + 13}L${x + 9} -159H${x - 9}ZM${x - 11} -92H${x + 11}L${x + 8} -99H${x - 8}Z`} fill={shade} />
      <path d={`M${x - 6.5} -159V-196H${x + 6.5}V-159Z`} fill={body} />
      <path d={`M${x - 10} -196H${x + 10}L${x + 6} -203H${x - 6}Z`} fill={shade} />
      <path d={onion(x, -203, 15, 22)} fill={body} />
      <path d={`M${x} -225V-240`} stroke={body} strokeWidth="1.8" />
      <path d={`M${x + 3.6} -247.5a5 5 0 1 0 0 6.5a4.2 4.2 0 1 1 0 -6.5Z`} fill={body} />
      <path d={`M${x - 2.5} -174V-184Q${x} -189 ${x + 2.5} -184V-174ZM${x - 2.5} -112V-126Q${x} -131 ${x + 2.5} -126V-112Z`} fill={light} fillOpacity="0.55" />
    </g>
  );
  const dome = (x: number, y: number, r: number) =>
    `M${x - r} ${y}C${x - r * 1.12} ${y - r * 0.72} ${x - r * 0.5} ${y - r * 1.06} ${x} ${y - r * 1.36}C${x + r * 0.5} ${y - r * 1.06} ${x + r * 1.12} ${y - r * 0.72} ${x + r} ${y}Z`;
  return (
    <g>
      {[-124, 124].map(minaret)}
      <path d="M-104 0V-58H104V0Z" fill={body} />
      <path d="M-104 -58H104V-64H-104Z" fill={shade} />
      {[-74, 74].map((x) => (
        <g key={x}>
          <path d={`M${x - 20} -64V-72H${x + 20}V-64Z`} fill={shade} />
          <path d={dome(x, -72, 19)} fill={body} />
          <path d={`M${x} -98V-108`} stroke={body} strokeWidth="1.8" />
        </g>
      ))}
      <path d="M-47 -64V-92H47V-64Z" fill={shade} />
      <g fill={light} fillOpacity="0.55">
        {[-38, -25, -12, 1, 14, 27].map((x) => (
          <path key={x} d={`M${x} -70V-80Q${x + 5} -87 ${x + 10} -80V-70Z`} />
        ))}
      </g>
      <path d={dome(0, -92, 45)} fill={body} />
      <path d="M9 -92C40 -100 38 -132 3 -152C22 -136 54 -128 45 -92Z" fill={shade} fillOpacity="0.55" />
      <path d="M-30 -96C-32 -118 -18 -136 -5 -146M-13 -95C-15 -118 -8 -136 -1 -150" fill="none" stroke={light} strokeOpacity="0.45" strokeWidth="2" />
      <path d="M0 -152V-172" stroke={body} strokeWidth="2.4" />
      <path d="M5.4 -182a7.5 7.5 0 1 0 0 9.8a6.3 6.3 0 1 1 0 -9.8Z" fill={body} />
      <g fill={light} fillOpacity="0.4">
        {[-94, -70, -46, 34, 58, 82].map((x) => (
          <path key={x} d={`M${x} -4V-30C${x} -40 ${x + 6} -44 ${x + 7.5} -47C${x + 9} -44 ${x + 15} -40 ${x + 15} -30V-4Z`} />
        ))}
      </g>
      <path d="M-22 0V-60H22V0Z" fill={shade} />
      <path d="M-14 0V-32C-14 -44 -3 -48 0 -53C3 -48 14 -44 14 -32V0Z" fill={light} fillOpacity="0.6" />
    </g>
  );
}

function Berlin() {
  return (
    <g>
      {/* Television tower. */}
      <g transform="translate(-104 0)">
        <path d="M-7.5 0L-3.2 -188H3.2L7.5 0Z" fill={shade} />
        <path d="M-3 -200L-1.1 -318H1.1L3 -200Z" fill={shade} />
        <path d="M-2.6 -236H2.6M-2.2 -262H2.2M-1.8 -286H1.8" stroke={light} strokeWidth="5" strokeOpacity="0.7" />
        <circle cy="-196" r="19" fill={body} />
        <path d="M-18.4 -201A19 19 0 0 1 18.4 -201Q0 -207 -18.4 -201Z" fill={light} fillOpacity="0.45" />
        <path d="M-19 -196H19" stroke={light} strokeOpacity="0.75" strokeWidth="3.2" />
      </g>
      {/* Brandenburg Gate. */}
      <path d="M-86 0V-8H86V0Z" fill={shade} />
      {[-74, -44, -14, 14, 44, 74].map((x) => (
        <g key={x}>
          <path d={`M${x - 6.5} -8L${x - 5.2} -86H${x + 5.2}L${x + 6.5} -8Z`} fill={body} />
          <path d={`M${x} -8V-86H${x + 5.2}L${x + 6.5} -8Z`} fill={shade} fillOpacity="0.55" />
          <path d={`M${x - 8.5} -86H${x + 8.5}V-91H${x - 8.5}Z`} fill={shade} />
        </g>
      ))}
      <path d="M-88 -91H88V-101H-88Z" fill={body} />
      <path d="M-84 -101H84V-117H-84Z" fill={shade} />
      <path d="M-91 -117H91V-122H-91Z" fill={body} />
      <g fill={light} fillOpacity="0.4">
        {[-76, -54, -32, -10, 12, 34, 56].map((x) => (
          <rect key={x} x={x} y="-114" width="15" height="10" />
        ))}
      </g>
      <path d="M-48 -122H48L42 -138H-42Z" fill={body} />
      <path d="M-24 -138H24V-143H-24Z" fill={shade} />
      {/* The four horses and the winged figure. */}
      <path
        d="M-25 -143c0 -8 2 -11 5 -12l-2 -6 4 -5 5 3 -1 4 -3 0 1 5c4 1 5 5 5 11zM-11 -143c0 -9 2 -12 5 -13l-2 -7 4 -5 5 3 -1 4 -3 0 1 6c4 1 5 5 5 12zM5 -143c0 -9 2 -12 5 -13l-2 -7 4 -5 5 3 -1 4 -3 0 1 6c4 1 5 5 5 12z"
        fill={shade}
      />
      <path d="M22 -143c0 -14 1 -18 3 -20a3.5 3.5 0 1 1 4 0c5 4 6 10 5 20zM28 -161l13 -9 -4 14zM24 -160l-9 -11 -1 0 0 -8 2 0 0 7 11 9z" fill={body} />
    </g>
  );
}

/** How far each drawing goes from its axis, towards the sun and away from it. */
export const monuments: Record<Locale, { near: number; far: number; draw: () => ReactNode }> = {
  fr: { near: 84, far: 84, draw: EiffelTower },
  en: { near: 34, far: 190, draw: BigBen },
  ar: { near: 136, far: 136, draw: Mosque },
  ru: { near: 114, far: 114, draw: SaintBasil },
  de: { near: 116, far: 116, draw: Berlin },
};
