import { useId } from 'react';

/** An open book whose lines are waves, under the point where the eye rests. */
export function LogoMark({ size = 36 }: { size?: number }) {
  const gradient = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--primary-2)" />
          <stop offset="1" stopColor="var(--primary)" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="6.6" r="4.1" fill="var(--eye)" />
      <path
        d="M22.8 17.2C18 13.2 11.6 12.2 4.2 13.9c-.7.2-1.2.8-1.2 1.5V37c0 1 .9 1.7 1.9 1.5 7.1-1.4 13 -.4 17.9 3.6z"
        fill={`url(#${gradient})`}
      />
      <path
        d="M25.2 17.2c4.8-4 11.2-5 18.6-3.3.7.2 1.2.8 1.2 1.5V37c0 1-.9 1.7-1.9 1.5-7.1-1.4-13-.4-17.9 3.6z"
        fill={`url(#${gradient})`}
      />
      <path
        d="M8 22.4c3.6-2.6 7 2.3 10.6-.2M8 29.4c3.6-2.6 7 2.3 10.6-.2M29.4 22.2c3.6 2.5 7-2.4 10.6.2M29.4 29.2c3.6 2.5 7-2.4 10.6.2"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.72"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** "beta drive" is the name of this edition, written by hand next to the logo. */
export function Logo({ size = 36, edition = true }: { size?: number; edition?: boolean }) {
  return (
    <span className="logo" dir="ltr">
      <LogoMark size={size} />
      <span className="logo-name">Lectio</span>
      {edition && <span className="logo-edition">beta drive</span>}
    </span>
  );
}
