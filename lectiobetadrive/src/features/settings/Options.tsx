import { Download, FlaskConical, Minus, MonitorSmartphone, Moon, Plus, Sun, Trash2, Upload } from 'lucide-react';
import { createElement, useRef, useState } from 'react';

import { embedded, saveFile } from '@/app/host';
import { eraseEverything, makeBackup, restoreBackup, useLibrary } from '@/app/library';
import { prefs, usePrefs } from '@/app/prefs';
import { dayKey } from '@/core/stats';
import { AdaptiveSettings, ComfortSettings, FingerSettings, LensSettings, modeIcons, modes, PageSettings, Profiles } from '@/features/reader/ReadingSettings';
import { setLanguage, useI18n } from '@/i18n';
import { locales } from '@/i18n/locales';
import { Segments } from '@/ui/controls';
import { Logo } from '@/ui/Logo';
import { Sheet } from '@/ui/Sheet';
import { toast } from '@/ui/toast';

import './options.css';

const goals = [5, 10, 15, 20, 30, 45, 60, 90, 120];

export function Options() {
  const { t, locale } = useI18n();
  const p = usePrefs();
  const at = goals.findIndex((value) => value >= p.goalMinutes);
  const step = (by: number) => prefs.set({ goalMinutes: goals[Math.min(Math.max(at + by, 0), goals.length - 1)]! });

  return (
    <div className="page options">
      <h1 className="page-title">{t('options')}</h1>
      <div className="options-grid">
        <div>
          <section className="card">
            <h2 className="section-title">{t('appearance')}</h2>
            <h3>{t('language')}</h3>
            <div className="language-list" role="group" aria-label={t('language')}>
              {locales.map(({ code, name }) => (
                <button key={code} type="button" lang={code} aria-pressed={locale === code} onClick={() => void setLanguage(code)}>
                  {name}
                </button>
              ))}
            </div>
            <h3>{t('themeName')}</h3>
            <Segments
              soft
              label={t('themeName')}
              value={p.theme}
              onChange={(theme) => prefs.set({ theme })}
              options={[
                { value: 'auto', label: t('themeAutoName'), icon: <MonitorSmartphone size={20} /> },
                { value: 'light', label: t('themeLightName'), icon: <Sun size={20} /> },
                { value: 'dark', label: t('themeDarkName'), icon: <Moon size={20} /> },
              ]}
            />
          </section>

          <section className="card">
            <h2 className="section-title">{t('dailyGoal')}</h2>
            <div className="goal">
              <button type="button" className="icon-button" aria-label={`${t('dailyGoal')} −`} disabled={at <= 0} onClick={() => step(-1)}>
                <Minus size={22} />
              </button>
              <strong className="numbers" aria-live="polite">
                {t('minutesPerDay', { n: p.goalMinutes })}
              </strong>
              <button
                type="button"
                className="icon-button"
                aria-label={`${t('dailyGoal')} +`}
                disabled={at === goals.length - 1}
                onClick={() => step(1)}
              >
                <Plus size={22} />
              </button>
            </div>
          </section>

          <MyData />

          <section className="card research">
            <h2 className="section-title">
              <FlaskConical size={22} aria-hidden="true" /> {t('honest')}
            </h2>
            <p>{t('honest1')}</p>
            <p>{t('honest2')}</p>
            <p>{t('honest3')}</p>
            <p>{t('honest4')}</p>
          </section>
        </div>

        <div>
          <section className="card">
            <h2 className="section-title">{t('readingSettings')}</h2>
            <h3>{t('profile')}</h3>
            <Profiles />
            <h3>{t('readingMode')}</h3>
            <div className="mode-list" role="group" aria-label={t('readingMode')}>
              {modes.map(({ value, label, detail }) => {
                const Icon = modeIcons[value];
                return (
                  <button key={value} type="button" aria-pressed={p.mode === value} onClick={() => prefs.set({ mode: value })}>
                    <Icon size={22} aria-hidden="true" />
                    <span>
                      <strong>{t(label)}</strong>
                      <small>{t(detail)}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <FingerSettings />
            <LensSettings />
            <AdaptiveSettings details />
            <PageSettings />
            <ComfortSettings />
          </section>

          <section className="card about">
            <Logo />
            <p>{t('aboutDetail')}</p>
            {/* Embedded, the host draws its own "Share" and "Comment" buttons here. */}
            {embedded ? ['claude-share', 'claude-comment'].map((tag) => createElement(tag, { key: tag })) : <p className="muted">{t('install')}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}

function MyData() {
  const { t } = useI18n();
  const books = useLibrary((state) => state.books.length);
  const lasting = useLibrary((state) => state.lasting);
  const [asking, setAsking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const backup = async () => {
    try {
      const name = `lectio-${dayKey(new Date())}.json`;
      if ((await saveFile(name, await makeBackup(), 'application/json')) === 'elsewhere') toast(t('backupElsewhere'));
    } catch {
      toast(t('backupFailed'));
    }
  };
  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      toast(t('restored', { n: await restoreBackup(await file.text()) }));
    } catch {
      toast(t('restoreFailed'));
    }
  };

  return (
    <section className="card">
      <h2 className="section-title">{t('myData')}</h2>
      <p className="muted">{lasting ? t('storage', { n: books }) : t('notKept')}</p>
      <button type="button" className="menu-item" disabled={books === 0} onClick={() => void backup()}>
        <Download size={22} />
        <span>
          {t('backup')}
          <small className="muted">{t('backupDetail')}</small>
        </span>
      </button>
      <button type="button" className="menu-item" onClick={() => input.current!.click()}>
        <Upload size={22} /> {t('restore')}
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          void restore(file);
        }}
      />
      <button type="button" className="menu-item danger" onClick={() => setAsking(true)}>
        <Trash2 size={22} /> {t('erase')}
      </button>
      {asking && (
        <Sheet
          title={t('eraseTitle')}
          onClose={() => setAsking(false)}
          foot={
            <>
              <button type="button" className="button" onClick={() => setAsking(false)}>
                {t('cancel')}
              </button>
              <button
                type="button"
                className="button danger"
                onClick={() => {
                  setAsking(false);
                  void eraseEverything().then(() => toast(t('erased')));
                }}
              >
                {t('erase')}
              </button>
            </>
          }
        >
          <p>{t('eraseDetail')}</p>
        </Sheet>
      )}
    </section>
  );
}
