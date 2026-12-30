import {
  AArrowDown,
  AArrowUp,
  AudioWaveform,
  Baseline,
  BookOpen,
  Coffee,
  Crosshair,
  Droplet,
  Eye,
  Focus,
  Gauge,
  Hand,
  LayoutGrid,
  Palette,
  PanelTop,
  Puzzle,
  Waves,
  Zap,
  ZoomIn,
} from 'lucide-react';

import {
  currentProfile,
  FASTEST,
  prefs,
  profiles,
  SLOWEST,
  usePrefs,
  type Handwriting,
  type Marker,
  type Paper,
  type Prefs,
  type ProfileName,
} from '@/app/prefs';
import type { ReadingMode } from '@/core/types';
import { useI18n, type MessageKey } from '@/i18n';
import { Segments, Slider, SwitchRow } from '@/ui/controls';

import './settings.css';

export const modeIcons = { classic: BookOpen, rsvp: Eye, groups: LayoutGrid, wave: Waves, finger: Hand, lens: ZoomIn };
export const modes: { value: ReadingMode; label: MessageKey; detail: MessageKey }[] = [
  { value: 'classic', label: 'classic', detail: 'classicDetail' },
  { value: 'rsvp', label: 'rsvp', detail: 'rsvpDetail' },
  { value: 'groups', label: 'groupsMode', detail: 'groupsDetail' },
  { value: 'wave', label: 'wave', detail: 'waveDetail' },
  { value: 'finger', label: 'finger', detail: 'fingerDetail' },
  { value: 'lens', label: 'lens', detail: 'lensDetail' },
];

const set = (patch: Partial<Prefs>) => prefs.set(patch);

export function ModeTabs() {
  const { t } = useI18n();
  const { mode } = usePrefs();
  return (
    <Segments
      label={t('readingMode')}
      className="mode-tabs"
      value={mode}
      onChange={(value) => set({ mode: value })}
      options={modes.map(({ value, label }) => {
        const Icon = modeIcons[value];
        return { value, label: t(label), icon: <Icon size={19} /> };
      })}
    />
  );
}

export function SpeedSlider() {
  const { t, number } = useI18n();
  const { wpm } = usePrefs();
  return (
    <div className="speed-slider">
      <Slider
        label={t('speed')}
        value={wpm}
        min={SLOWEST}
        max={FASTEST}
        step={5}
        text={t('wpm', { n: wpm })}
        onChange={(value) => set({ wpm: value })}
      />
      <div className="row between numbers muted" aria-hidden="true">
        <span>{number(SLOWEST)}</span>
        <span>{number(FASTEST)}</span>
      </div>
    </div>
  );
}

const profileNames: { value: ProfileName; label: MessageKey; detail: MessageKey }[] = [
  { value: 'study', label: 'study', detail: 'studyDetail' },
  { value: 'comfort', label: 'comfort', detail: 'comfortDetail' },
  { value: 'fast', label: 'fast', detail: 'fastDetail' },
  { value: 'skim', label: 'skim', detail: 'skimDetail' },
];

/** Four starting points, from slow reading to skimming. */
export function Profiles() {
  const { t, number } = useI18n();
  const current = currentProfile(usePrefs());
  return (
    <div className="profiles" role="group" aria-label={t('profile')}>
      {profileNames.map(({ value, label, detail }) => (
        <button key={value} type="button" className="profile" aria-pressed={current === value} onClick={() => set(profiles[value])}>
          <strong>{t(label)}</strong>
          <span className="numbers">{number(profiles[value].wpm)}</span>
          <small>{t(detail)}</small>
        </button>
      ))}
    </div>
  );
}

/** The panel "Lecture adaptative" of the mockups. */
export function AdaptiveSettings({ details = false }: { details?: boolean }) {
  const { t, direction } = useI18n();
  const p = usePrefs();
  const help = (key: MessageKey) => (details ? t(key) : undefined);
  const samples: { value: Handwriting; label: MessageKey }[] = [
    { value: 'off', label: 'handOff' },
    { value: 'light', label: 'handLight' },
    { value: 'medium', label: 'handMedium' },
    { value: 'strong', label: 'handStrong' },
  ];
  return (
    <>
      <SwitchRow icon={<Zap size={21} />} label={t('tempo')} detail={help('tempoDetail')} checked={p.tempo} onChange={(tempo) => set({ tempo })} />
      <SwitchRow icon={<Crosshair size={21} />} label={t('pivot')} detail={help('pivotDetail')} checked={p.pivot} onChange={(pivot) => set({ pivot })} />
      <SwitchRow icon={<AudioWaveform size={21} />} label={t('trail')} detail={help('trailDetail')} checked={p.trail} onChange={(trail) => set({ trail })} />
      <SwitchRow icon={<Puzzle size={21} />} label={t('phraseGroups')} detail={help('phraseGroupsDetail')} checked={p.groups} onChange={(groups) => set({ groups })} />
      <SwitchRow icon={<PanelTop size={21} />} label={t('spotlight')} detail={help('spotlightDetail')} checked={p.spotlight} onChange={(spotlight) => set({ spotlight })} />
      <SwitchRow icon={<Droplet size={21} />} label={t('gradient')} detail={help('gradientDetail')} checked={p.gradient} onChange={(gradient) => set({ gradient })} />
      <SwitchRow icon={<Baseline size={21} />} label={t('wordStarts')} detail={help('wordStartsDetail')} checked={p.wordStarts} onChange={(wordStarts) => set({ wordStarts })} />

      <div className="settings-block">
        <h3 className="settings-title">
          <Gauge size={21} /> {t('speed')} <span className="grow" /> <span className="numbers">{t('wpm', { n: p.wpm })}</span>
        </h3>
        <SpeedSlider />
      </div>

      <div className="settings-block">
        <h3 className="settings-title">
          <Palette size={21} /> {t('handwriting')}
        </h3>
        {details && <p className="muted settings-help">{t('handwritingDetail')}</p>}
        <div className="hand-samples" role="group" aria-label={t('handwriting')}>
          {samples.map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={p.handwriting === value} onClick={() => set({ handwriting: value })}>
              <span className={`hand-sample hand-${value}`} aria-hidden="true">
                {direction === 'rtl' ? 'أب' : 'Aa'}
              </span>
              <small>{t(label)}</small>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

const markers: { value: Marker; label: MessageKey }[] = [
  { value: 'yellow', label: 'markerYellow' },
  { value: 'green', label: 'markerGreen' },
  { value: 'pink', label: 'markerPink' },
  { value: 'blue', label: 'markerBlue' },
];

/** What only reading with a finger uses. */
export function FingerSettings() {
  const { t } = useI18n();
  const { mode, marker } = usePrefs();
  if (mode !== 'finger') return null;
  return (
    <div className="settings-block">
      <h3 className="settings-title">
        <Hand size={21} /> {t('marker')}
      </h3>
      <div className="papers" role="group" aria-label={t('marker')}>
        {markers.map(({ value, label }) => (
          <button key={value} type="button" data-marker={value} aria-pressed={marker === value} onClick={() => set({ marker: value })}>
            {t(label)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** What only reading with the glass uses. */
export function LensSettings() {
  const { t, number } = useI18n();
  const { mode, lensPower } = usePrefs();
  if (mode !== 'lens') return null;
  return (
    <div className="settings-block">
      <h3 className="settings-title">
        <ZoomIn size={21} /> {t('lensPower')}
      </h3>
      <Segments
        soft
        label={t('lensPower')}
        value={String(lensPower)}
        onChange={(power) => set({ lensPower: Number(power) })}
        options={[1.5, 1.75, 2, 2.5].map((power) => ({ value: String(power), label: `×${number(power)}` }))}
      />
    </div>
  );
}

export function PageSettings() {
  const { t } = useI18n();
  const p = usePrefs();
  // A finger comes down with the lines; the guide does not have to.
  const rise = p.mode === 'finger' ? 'fingerRise' : 'rise';
  const size = (step: number) => set({ textSize: Math.min(Math.max(p.textSize + step, 14), 40) });
  return (
    <div className="settings-block">
      <h3 className="settings-title">
        <BookOpen size={21} /> {t('pageSection')}
      </h3>
      <div className="setting">
        <span className="grow">{t('textSize')}</span>
        <button type="button" className="icon-button" aria-label={t('smaller')} disabled={p.textSize <= 14} onClick={() => size(-2)}>
          <AArrowDown size={23} />
        </button>
        <span className="numbers" aria-live="polite">
          {p.textSize}
        </span>
        <button type="button" className="icon-button" aria-label={t('larger')} disabled={p.textSize >= 40} onClick={() => size(2)}>
          <AArrowUp size={23} />
        </button>
      </div>
      <span className="settings-label">{t('spacing')}</span>
      <Segments
        soft
        label={t('spacing')}
        value={p.spacing}
        onChange={(spacing) => set({ spacing })}
        options={[
          { value: 'compact', label: t('spacingCompact') },
          { value: 'normal', label: t('spacingNormal') },
          { value: 'airy', label: t('spacingAiry') },
        ]}
      />
      <span className="settings-label">{t('rise')}</span>
      <Segments
        soft
        label={t('rise')}
        value={String(p[rise]) as '1' | '3'}
        onChange={(lines) => set({ [rise]: Number(lines) })}
        options={[
          { value: '1', label: t('riseOne') },
          { value: '3', label: t('riseThree') },
        ]}
      />
      <span className="settings-label">{t('paper')}</span>
      <div className="papers" role="group" aria-label={t('paper')}>
        {(['auto', 'white', 'sepia', 'night'] as Paper[]).map((paper) => (
          <button key={paper} type="button" data-sample={paper} aria-pressed={p.paper === paper} onClick={() => set({ paper })}>
            {t(({ auto: 'paperAuto', white: 'paperWhite', sepia: 'paperSepia', night: 'paperNight' } as const)[paper])}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ComfortSettings() {
  const { t } = useI18n();
  const p = usePrefs();
  return (
    <div className="settings-block">
      <SwitchRow icon={<Focus size={21} />} label={t('focus')} checked={p.focus} onChange={(focus) => set({ focus })} />
      <SwitchRow icon={<Coffee size={21} />} label={t('breaks')} checked={p.breaks} onChange={(breaks) => set({ breaks })} />
    </div>
  );
}
