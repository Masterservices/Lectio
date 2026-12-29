import { ChartNoAxesColumn, ChevronDown, House, LibraryBig, Moon, Settings, Sun } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';

import { go, navigation, type Screen } from '@/app/navigation';
import { prefs } from '@/app/prefs';
import { useStore } from '@/app/store';
import { useMode } from '@/app/theme';
import { skyAt } from '@/features/home/Hero';
import { Home } from '@/features/home/Home';
import { Importer } from '@/features/importer/Importer';
import { Library } from '@/features/library/Library';
import { setLanguage, useI18n, type MessageKey } from '@/i18n';
import { locales, type Locale } from '@/i18n/locales';
import { Logo } from '@/ui/Logo';
import { Toasts } from '@/ui/toast';

import './App.css';

const loadReader = () => import('@/features/reader/Reader');
const Reader = lazy(() => loadReader().then((module) => ({ default: module.Reader })));
const Progress = lazy(() => import('@/features/progress/Progress').then((module) => ({ default: module.Progress })));
const Options = lazy(() => import('@/features/settings/Options').then((module) => ({ default: module.Options })));
const SpeedTest = lazy(() => import('@/features/speedtest/SpeedTest').then((module) => ({ default: module.SpeedTest })));

const tabs: { screen: Screen; label: MessageKey; icon: typeof House }[] = [
  { screen: 'home', label: 'home', icon: House },
  { screen: 'library', label: 'library', icon: LibraryBig },
  { screen: 'progress', label: 'progress', icon: ChartNoAxesColumn },
  { screen: 'options', label: 'options', icon: Settings },
];

export function App() {
  const { screen, book } = useStore(navigation, (state) => state);
  // The reader is needed next: fetch it while the reader of the book looks at the first page.
  useEffect(() => {
    const timer = window.setTimeout(() => void loadReader(), 1200);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <>
      <Suspense fallback={null}>
        {screen === 'read' && book ? (
          <Reader key={book} id={book} />
        ) : screen === 'test' ? (
          <SpeedTest />
        ) : (
          <div className={`shell on-${screen}`}>
            <Header screen={screen} />
            <main>
              {screen === 'library' ? <Library /> : screen === 'progress' ? <Progress /> : screen === 'options' ? <Options /> : <Home />}
            </main>
            <Tabs screen={screen} className="bottom-tabs" />
          </div>
        )}
      </Suspense>
      <Importer />
      <Toasts />
    </>
  );
}

function Tabs({ screen, className }: { screen: Screen; className: string }) {
  const { t } = useI18n();
  return (
    <nav className={className}>
      {tabs.map(({ screen: target, label, icon: Icon }) => (
        <a
          key={target}
          href={`#${target}`}
          aria-current={screen === target ? 'page' : undefined}
          onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey) return;
            event.preventDefault();
            go(target);
          }}
        >
          <Icon size={23} strokeWidth={screen === target ? 2.3 : 1.9} aria-hidden="true" />
          <span>{t(label)}</span>
        </a>
      ))}
    </nav>
  );
}

function Header({ screen }: { screen: Screen }) {
  const { t, locale } = useI18n();
  const dark = useMode() === 'dark';
  // In the evening and at night, the sky behind the header is dark whatever the theme.
  const darkSky = screen === 'home' && ['dusk', 'night'].includes(skyAt(new Date().getHours()));
  return (
    <header className="header" data-mode={darkSky ? 'dark' : undefined}>
      <a
        href="#home"
        aria-label="Lectio"
        onClick={(event) => {
          event.preventDefault();
          go('home');
        }}
      >
        <Logo />
      </a>
      <Tabs screen={screen} className="top-tabs" />
      <div className="header-tools">
        <div className="languages" role="group" aria-label={t('language')}>
          {locales.map(({ code, name }) => (
            <button key={code} type="button" lang={code} title={name} aria-label={name} aria-pressed={locale === code} onClick={() => void setLanguage(code)}>
              {code.toUpperCase()}
            </button>
          ))}
        </div>
        <label className="language-select">
          <span aria-hidden="true">{locale.toUpperCase()}</span>
          <ChevronDown size={17} aria-hidden="true" />
          <select aria-label={t('language')} value={locale} onChange={(event) => void setLanguage(event.target.value as Locale)}>
            {locales.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="icon-button"
          aria-label={t(dark ? 'themeLight' : 'themeDark')}
          onClick={() => prefs.set({ theme: dark ? 'light' : 'dark' })}
        >
          {dark ? <Sun size={22} /> : <Moon size={22} />}
        </button>
      </div>
    </header>
  );
}
