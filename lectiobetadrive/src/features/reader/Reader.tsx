import {
  AlignLeft,
  ArrowLeft,
  Bookmark as BookmarkIcon,
  BookmarkPlus,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  EllipsisVertical,
  FileText,
  Hand,
  Info,
  List,
  ListChecks,
  Maximize,
  Minimize,
  Play,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { bookOf, openBook, opened, readyPages, readyShare, useLibrary, type BookMeta, type OpenBook } from '@/app/library';
import { go, goBack } from '@/app/navigation';
import { prefs, usePrefs, type Prefs } from '@/app/prefs';
import { followReader } from '@/app/scans';
import { useMode } from '@/app/theme';
import { ReadingEngine, type EngineSettings } from '@/core/engine';
import { passageKind, type PassageKind } from '@/core/passage';
import { pageOf, wordAt, wordOnPage } from '@/core/tokenize';
import { useI18n, type MessageKey } from '@/i18n';
import { useImport } from '@/features/importer/importer';
import { DetailsSheet } from '@/features/library/DetailsSheet';
import { ScanWait } from '@/features/scan/ScanWait';
import { LogoMark } from '@/ui/Logo';
import { Sheet } from '@/ui/Sheet';
import { toast } from '@/ui/toast';

import { addBookmark, BookmarksSheet } from './BookmarksSheet';
import { Contents, sectionTitle } from './Contents';
import { Around, ContextCard, StepChoice, StepNext } from './ContextCard';
import { createControls, type Controls } from './controls';
import { useFullscreen, useWakeLock } from './device';
import { FingerNote } from './FingerNote';
import { lineGradient } from './gradient';
import { BreakCard, EndCard, WaitCard, WholeCard } from './HaltCards';
import { guides, PageStage } from './PageStage';
import { QuizSheet } from './QuizSheet';
import { AdaptiveSettings, ComfortSettings, FingerSettings, LensSettings, modes, ModeTabs, PageSettings, Profiles, SpeedSlider } from './ReadingSettings';
import { RiverStage } from './RiverStage';
import { SearchSheet } from './SearchSheet';
import { ShortcutsSheet } from './ShortcutsSheet';
import { HOLD, Stage } from './Stage';
import { scoreOf, StatsSheet } from './StatsSheet';
import { Timeline } from './Timeline';
import { Transport } from './Transport';
import { useClock, useEngine, useModel } from './useEngine';
import { useSession } from './useSession';
import { WordStage } from './WordStage';

import './Reader.css';

const PagesView = lazy(() => import('@/features/pages/PagesView').then((module) => ({ default: module.PagesView })));

type Panel =
  | 'contents'
  | 'search'
  | 'settings'
  | 'speed'
  | 'more'
  | 'bookmarks'
  | 'stats'
  | 'quiz'
  | 'shortcuts'
  | 'pages'
  | 'details';

export function Reader({ id }: { id: string }) {
  const { t } = useI18n();
  const book = useLibrary((state) => state.books.find((entry) => entry.id === id));
  const furniture = book?.furniture;
  const [open, setOpen] = useState<OpenBook | null | undefined>(undefined);
  // The text of a scan can come while its pages are looked at: they stay until the reader closes them.
  const [looking, setLooking] = useState(false);
  useEffect(() => {
    let current = true;
    void openBook(id).then((value) => current && setOpen(value));
    // The text of a scan comes, then grows, while the book is on the screen.
    const stop = opened.subscribe(() => {
      const { book: latest } = opened.get();
      if (latest?.meta.id === id) setOpen(latest);
    });
    return () => {
      current = false;
      stop();
    };
  }, [id, furniture]);

  if (open && book?.scan && (looking || open.model.words.length === 0)) return <ScanWait book={book} looking={looking} onLook={setLooking} />;
  if (open) return <Reading key={`${open.meta.id}-${open.meta.furniture}`} open={open} />;
  return (
    <main className="reader-message">
      <LogoMark size={56} />
      <p>{t(open === null ? 'bookMissing' : 'opening')}</p>
      {open === null && (
        <button type="button" className="button primary" onClick={() => go('library')}>
          {t('backToLibrary')}
        </button>
      )}
    </main>
  );
}

const engineSettings = (p: Prefs, hurry = false): EngineSettings => ({
  mode: p.mode,
  wpm: hurry ? p.wpm * 1.5 : p.wpm,
  adaptive: p.tempo,
  join: p.groups,
  breaks: p.breaks,
});

const passageNames: Record<PassageKind, MessageKey> = {
  heading: 'kindHeading',
  dialogue: 'kindDialogue',
  figures: 'kindFigures',
  dense: 'kindDense',
  list: 'kindList',
  quote: 'kindQuote',
  verse: 'kindVerse',
  whole: 'kindWhole',
  prose: 'kindProse',
};

/** Longest wait for the next pages, in ms, after which the reading does not start again by itself. */
const PATIENCE = 20_000;

function Reading({ open }: { open: OpenBook }) {
  const i18n = useI18n();
  const { t } = i18n;
  const p = usePrefs();
  const book = useLibrary((state) => state.books.find((entry) => entry.id === open.meta.id)) ?? open.meta;
  const [engine] = useState(() => {
    const now = bookOf(open.meta.id) ?? open.meta;
    // A finished book opens again at its first page.
    const start = now.progress >= 1 ? 0 : wordAt(open.model, now.position);
    return new ReadingEngine(open.model, open.content.toc, engineSettings(prefs.get()), start, readyShare(now));
  });
  const { direction } = useModel(engine);
  const controls = useMemo(() => createControls(engine), [engine]);
  const [hurry, setHurry] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const playing = useEngine(engine, (e) => e.playing);
  // Between two lines the finger leaves the page for a moment.
  const led = useLinger(useEngine(engine, (e) => e.led), 1800);
  const { checks, addCheck } = useSession(engine, book, playing || led);
  const halt = useEngine(engine, (e) => e.halt);
  const active = playing || led;
  useGrowingText(engine, open, readyShare(book), active);
  const fullscreen = useFullscreen();
  const guide = p.mode === 'rsvp' || p.mode === 'wave' ? null : guides[p.mode];
  const paged = guide !== null;

  useClock(engine);
  useWakeLock(active);
  useLayoutEffect(() => engine.configure(engineSettings(p, hurry)), [engine, p, hurry]);

  const show = useCallback(
    (next: Panel) => {
      engine.pause(performance.now());
      setPanel(next);
    },
    [engine],
  );
  const close = () => setPanel(null);

  // Holding the finger or the space bar reads faster, from a pause as well.
  const wasPlaying = useRef(false);
  const onHurry = useCallback(
    (on: boolean) => {
      setHurry(on);
      if (on) {
        wasPlaying.current = engine.playing;
        controls.play();
      } else if (!wasPlaying.current) {
        controls.pause();
      }
    },
    [engine, controls],
  );

  useShortcuts({ controls, onHurry, show, fullscreen: fullscreen.toggle, mark: () => addBookmark(engine, book), blocked: panel !== null });
  const quiet = useQuiet(active && p.focus);

  // A question of the import covers the page.
  const asked = useImport().step !== 'idle';
  useEffect(() => {
    if (asked) engine.pause(performance.now());
  }, [engine, asked]);

  // The paper decides the colours of the whole reader.
  const theme = useMode();
  const mode = p.paper === 'auto' ? theme : p.paper === 'night' ? 'dark' : 'light';
  const root = useRef<HTMLDivElement>(null);
  const [gradient, setGradient] = useState('none');
  useLayoutEffect(() => {
    const style = getComputedStyle(root.current!);
    const color = (name: string) => style.getPropertyValue(name).trim();
    setGradient(lineGradient(color('--gradient-a'), color('--gradient-b'), direction === 'rtl'));
  }, [mode, p.paper, direction]);

  const card = { engine, book, controls, onCheck: () => show('quiz') };
  const words = { engine, handwriting: p.handwriting, pivot: p.pivot, trail: p.trail, wordStarts: p.wordStarts, spotlight: p.spotlight };
  return (
    <div
      ref={root}
      className={`reader mode-${p.mode} ${paged ? 'paged' : 'words'}`}
      data-mode={mode}
      data-paper={p.paper === 'auto' ? undefined : p.paper}
      onMouseDown={(event) => {
        // A click leaves the focus where it was, so Space and the arrows still drive the reading.
        if ((event.target as Element).closest('button')) event.preventDefault();
      }}
      data-quiet={quiet || undefined}
      data-playing={playing || undefined}
      style={{ '--scale': p.textSize / 20 } as React.CSSProperties}
    >
      <header className="reader-top fades">
        <button type="button" className="icon-button" aria-label={t('back')} onClick={() => goBack('library')}>
          <ArrowLeft size={23} className="flip" />
        </button>
        <h1 className="reader-title truncate" dir="auto">
          {book.title}
        </h1>
        <PageStepper engine={engine} book={book} />
        <span className="reader-tools">
          <IconButton label={t('contents')} onClick={() => show('contents')} className="short">
            <List size={22} />
          </IconButton>
          <IconButton label={t('search')} onClick={() => show('search')} className="desktop short">
            <Search size={22} />
          </IconButton>
          <IconButton label={t('addBookmark')} onClick={() => addBookmark(engine, book)}>
            <BookmarkPlus size={22} />
          </IconButton>
          {book.hasFile && (
            <IconButton label={t('originalPages')} onClick={() => show('pages')} className="desktop short">
              <FileText size={22} />
            </IconButton>
          )}
          {fullscreen.available && (
            <IconButton label={t(fullscreen.on ? 'leaveFullscreen' : 'fullscreen')} onClick={fullscreen.toggle} className="wide-only">
              {fullscreen.on ? <Minimize size={22} /> : <Maximize size={22} />}
            </IconButton>
          )}
          <IconButton label={t('statistics')} onClick={() => show('stats')} className="desktop">
            <ChartNoAxesColumn size={22} />
          </IconButton>
          <IconButton label={t('tune')} onClick={() => show('settings')} className="short">
            <SlidersHorizontal size={22} />
          </IconButton>
          <IconButton label={t('more')} onClick={() => show('more')} className="desktop short">
            <EllipsisVertical size={22} />
          </IconButton>
        </span>
      </header>

      <aside className="reader-side contents fades" aria-label={t('contents')}>
        <h2>{t('contents')}</h2>
        <Contents engine={engine} />
      </aside>

      <main className="reader-main">
        <div className="fades">
          <ModeTabs />
        </div>
        <Stage engine={engine} controls={controls} paged={paged} finger={p.mode === 'finger'} onHurry={onHurry}>
          {!paged && halt === null && <StageChip engine={engine} />}
          {guide ? (
            <PageStage
              engine={engine}
              guide={guide}
              textSize={p.textSize}
              spacing={p.spacing}
              pivot={p.pivot}
              trail={p.trail}
              rise={guide === 'marker' ? p.fingerRise : p.rise}
              marker={p.marker}
              lensPower={p.lensPower}
              wordStarts={p.wordStarts}
              gradient={p.gradient}
              spotlight={p.spotlight}
              colors={gradient}
            />
          ) : halt === 'whole' ? (
            <WholeCard engine={engine} controls={controls} />
          ) : p.mode === 'rsvp' ? (
            <>
              <WordStage {...words} />
              {!playing && halt === null && <Around engine={engine} />}
            </>
          ) : (
            <RiverStage {...words} />
          )}
          {halt === 'break' && <BreakCard {...card} />}
          {halt === 'end' && <EndCard {...card} />}
          {halt === 'wait' && <WaitCard book={book} />}
          {guide === 'marker'
            ? halt === null && <FingerNote engine={engine} />
            : p.mode !== 'rsvp' &&
              !playing &&
              halt === null && (
                <div className="step-float" data-still>
                  <StepChoice engine={engine} />
                  <StepNext engine={engine} />
                </div>
              )}
          {hurry && <div className="stage-note">{t('hurry')}</div>}
        </Stage>
        <div className="reader-foot">
          <Timeline engine={engine} book={book} />
          <Transport engine={engine} controls={controls} onSpeed={() => show('speed')} />
          {p.mode === 'rsvp' && halt === null && <ContextCard engine={engine} />}
        </div>
      </main>

      <aside className="reader-side settings fades" aria-label={t('adaptive')}>
        <h2>{t('adaptive')}</h2>
        <AdaptiveSettings />
        <FingerSettings />
        <LensSettings />
        <button type="button" className="link" onClick={() => show('settings')}>
          <SlidersHorizontal size={18} /> {t('readingSettings')}
        </button>
      </aside>

      <StatusBar engine={engine} score={scoreOf(checks)} onCheck={() => show('quiz')} />

      <nav className="reader-tabs fades" aria-label={t('more')}>
        <Tab icon={<List size={22} />} label={t('contents')} onClick={() => show('contents')} />
        <Tab icon={<Search size={22} />} label={t('search')} onClick={() => show('search')} />
        {book.hasFile && <Tab icon={<FileText size={22} />} label={t('pagesTab')} onClick={() => show('pages')} />}
        <Tab icon={<SlidersHorizontal size={22} />} label={t('tune')} onClick={() => show('settings')} />
        <Tab icon={<EllipsisVertical size={22} />} label={t('more')} onClick={() => show('more')} />
      </nav>

      {panel === 'contents' && (
        <Sheet title={t('contents')} onClose={close}>
          <Contents engine={engine} onChoose={close} />
        </Sheet>
      )}
      {panel === 'search' && <SearchSheet engine={engine} book={book} onClose={close} />}
      {panel === 'speed' && (
        <Sheet title={t('speed')} onClose={close}>
          <p className="speed-now numbers">{t('wpm', { n: p.wpm })}</p>
          <SpeedSlider />
          <Profiles />
        </Sheet>
      )}
      {panel === 'settings' && (
        <Sheet title={t('readingSettings')} onClose={close}>
          <Profiles />
          <FingerSettings />
          <LensSettings />
          <AdaptiveSettings details />
          <PageSettings />
          <ComfortSettings />
        </Sheet>
      )}
      {panel === 'bookmarks' && <BookmarksSheet engine={engine} book={book} onClose={close} />}
      {panel === 'stats' && <StatsSheet engine={engine} book={book} checks={checks} onCheck={() => setPanel('quiz')} onClose={close} />}
      {panel === 'quiz' && (
        <QuizSheet
          engine={engine}
          onClose={close}
          onDone={(check) => {
            addCheck(check);
            // The next check covers what is read from now on.
            engine.runStart = engine.word;
          }}
        />
      )}
      {panel === 'shortcuts' && <ShortcutsSheet onClose={close} />}
      {panel === 'details' && <DetailsSheet book={book} onClose={close} />}
      {panel === 'pages' && (
        <Suspense fallback={null}>
          <BookPages engine={engine} book={book} controls={controls} onClose={close} />
        </Suspense>
      )}
      {panel === 'more' && (
        <Sheet title={t('more')} onClose={close}>
          <MenuItem icon={<BookmarkIcon size={22} />} label={t('bookmarks')} onClick={() => setPanel('bookmarks')} />
          <MenuItem icon={<ListChecks size={22} />} label={t('check')} onClick={() => setPanel('quiz')} />
          <MenuItem icon={<ChartNoAxesColumn size={22} />} label={t('statistics')} onClick={() => setPanel('stats')} />
          <MenuItem icon={<Info size={22} />} label={t('details')} onClick={() => setPanel('details')} />
          <MenuItem icon={<Hand size={22} />} label={t('shortcuts')} onClick={() => setPanel('shortcuts')} />
        </Sheet>
      )}
    </div>
  );
}

/** The pages as they were printed. Turning them moves the place in the text. */
function BookPages({ engine, book, controls, onClose }: { engine: ReadingEngine; book: BookMeta; controls: Controls; onClose: () => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const [start] = useState(() => ({ word: engine.word, page: engine.page }));
  const last = readyPages(book);
  const move = (page: number) => {
    // The text of the last pages of a scan can still be missing.
    if (page <= last) engine.seek(page === start.page ? start.word : wordOnPage(engine.model, page), performance.now());
  };
  return (
    <PagesView
      book={book}
      start={start.page}
      chapter={(page) => {
        const section = page <= last ? engine.sections[engine.sectionAt(wordOnPage(engine.model, page))] : undefined;
        return section ? sectionTitle(section, engine, i18n) : '';
      }}
      onPage={move}
      onClose={() => {
        onClose();
        if (engine.page === start.page) return;
        const back = () => engine.seek(start.word, performance.now());
        toast(t('placeMoved', { page: engine.page }), { label: t('placeBack', { page: start.page }), run: back });
      }}
      action={{
        icon: <Play size={16} className="flip" fill="currentColor" strokeWidth={0} aria-hidden="true" />,
        short: t('play'),
        label: t('readFromHere'),
        last,
        run: () => {
          onClose();
          // With the finger, the finger starts.
          if (prefs.get().mode !== 'finger') controls.play();
        },
      }}
    />
  );
}

function IconButton({ label, className = '', onClick, children }: { label: string; className?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={`icon-button ${className}`} aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  );
}

function Tab({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-haspopup="dialog" onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function MenuItem({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" className="menu-item" onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function PageStepper({ engine, book }: { engine: ReadingEngine; book: BookMeta }) {
  const { t, number } = useI18n();
  const page = useEngine(engine, (e) => pageOf(e.model, e.word));
  const turn = (to: number) => engine.seek(wordOnPage(engine.model, to), performance.now());
  return (
    <div className="page-stepper desktop">
      <button type="button" className="icon-button" aria-label={t('previousPage')} disabled={page <= 1} onClick={() => turn(page - 1)}>
        <ChevronLeft size={22} className="flip" />
      </button>
      <span className="numbers" dir="ltr">
        <strong>{number(page)}</strong> / {number(book.pages)}
      </span>
      <button type="button" className="icon-button" aria-label={t('nextPage')} disabled={page >= readyPages(book)} onClick={() => turn(page + 1)}>
        <ChevronRight size={22} className="flip" />
      </button>
    </div>
  );
}

/** Says why the tempo changes: a dialogue is not read like a dense passage. */
function StageChip({ engine }: { engine: ReadingEngine }) {
  const { t } = useI18n();
  const block = useEngine(engine, (e) => e.block);
  const playing = useEngine(engine, (e) => e.playing);
  const kind = useMemo(() => passageKind(engine.model, block), [engine.model, block]);
  if (!playing) {
    const fresh = engine.wordsRead === 0;
    return (
      <span className={`chip stage-chip ${fresh ? '' : 'resting'}`} role="status">
        {t(fresh ? 'tapToStart' : 'paused')}
      </span>
    );
  }
  return (
    <span className="chip stage-chip">
      <AlignLeft size={16} className="flip" aria-hidden="true" /> {t(passageNames[kind])}
    </span>
  );
}

function StatusBar({ engine, score, onCheck }: { engine: ReadingEngine; score: number | null; onCheck: () => void }) {
  const { t, number, percent, duration, minutes } = useI18n();
  // Follows every step of the reading.
  useEngine(engine, (e) => e.unit);
  const seconds = useEngine(engine, (e) => Math.floor(e.elapsedMs / 1000));
  const real = engine.realSpeed;
  return (
    <footer className="reader-status fades">
      <button type="button" className={score === null ? '' : 'good'} onClick={onCheck}>
        <span>{t('comprehension')}</span>
        <strong className="numbers">{score === null ? t('notMeasured') : percent(score)}</strong>
      </button>
      <div>
        <span>{t('readingTime')}</span>
        <strong className="numbers">{duration(seconds * 1000)}</strong>
      </div>
      <div>
        <span>{t('wordsRead')}</span>
        <strong className="numbers">{number(engine.wordsRead)}</strong>
      </div>
      <div>
        <span>{t('realSpeed')}</span>
        <strong className="numbers">{real === null ? '—' : t('wpm', { n: Math.round(real) })}</strong>
      </div>
      <p className="muted">{t('leftInBook', { time: minutes(engine.timeLeft) })}</p>
    </footer>
  );
}

/**
 * The pages of a scan that have been recognised join the text during pauses, never under the eyes.
 * A reader who was waiting for them goes on at once.
 */
function useGrowingText(engine: ReadingEngine, { meta, content, model }: OpenBook, share: number, active: boolean) {
  const waiting = useEngine(engine, (e) => e.halt === 'wait');
  const since = useRef(0);
  useEffect(() => {
    if (waiting) since.current = performance.now();
  }, [waiting]);
  useEffect(() => followReader(meta.id, active ? 'reading' : waiting ? 'waiting' : 'resting'), [meta.id, active, waiting]);
  useLayoutEffect(() => {
    if (active || engine.model === model) return;
    engine.replace(model, content.toc, share);
    const now = performance.now();
    if (waiting && engine.halt === null && prefs.get().mode !== 'finger' && now - since.current < PATIENCE && !document.hidden) engine.play(now);
  }, [engine, model, content, share, active, waiting]);
}

/** Stays true for a while once `active` has ended. */
function useLinger(active: boolean, delay: number): boolean {
  const [late, setLate] = useState(active);
  if (active && !late) setLate(true);
  useEffect(() => {
    if (active || !late) return;
    const timer = window.setTimeout(() => setLate(false), delay);
    return () => window.clearTimeout(timer);
  }, [active, late, delay]);
  return active || late;
}

/** While the text moves, everything else steps back. Moving the mouse brings it back. */
function useQuiet(active: boolean): boolean {
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (!active) return;
    let timer = 0;
    const wake = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || (event.movementX === 0 && event.movementY === 0)) return;
      setAwake(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setAwake(false), 2200);
    };
    window.addEventListener('pointermove', wake);
    return () => {
      window.removeEventListener('pointermove', wake);
      window.clearTimeout(timer);
      setAwake(false);
    };
  }, [active]);
  return active && !awake;
}

interface Shortcuts {
  controls: Controls;
  onHurry: (on: boolean) => void;
  show: (panel: Panel) => void;
  fullscreen: () => void;
  mark: () => void;
  /** A panel is open: the keys belong to it. */
  blocked: boolean;
}

function useShortcuts(actions: Shortcuts) {
  const latest = useRef(actions);
  useEffect(() => {
    latest.current = actions;
  });
  useEffect(() => {
    let timer = 0;
    let pressed = false;
    let held = false;
    const free = (event: KeyboardEvent) => {
      if (latest.current.blocked || event.ctrlKey || event.metaKey || event.altKey) return false;
      const target = event.target as Element;
      if (target.closest('input, textarea, select, [contenteditable]')) return false;
      // Enter and Space keep their usual meaning on every button but Play.
      return !(event.key === ' ' && target.closest('button:not([data-play]), a, [role="slider"]'));
    };
    const down = (event: KeyboardEvent) => {
      if (!free(event)) return;
      const { controls, onHurry, show, fullscreen, mark } = latest.current;
      const side = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (event.key === ' ') {
        event.preventDefault();
        if (event.repeat || pressed) return;
        pressed = true;
        held = false;
        timer = window.setTimeout(() => {
          held = true;
          onHurry(true);
        }, HOLD);
      } else if (side) {
        event.preventDefault();
        const rtl = document.documentElement.dir === 'rtl';
        controls.move((rtl ? -side : side) as 1 | -1, event.shiftKey ? 'paragraph' : 'sentence');
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        controls.changeSpeed(event.key === 'ArrowUp' ? 25 : -25);
      } else if (event.key === '?') {
        show('shortcuts');
      } else {
        // The place of the key, not its letter: it also works with Russian and Arabic layouts.
        const run = {
          KeyM: () => {
            const at = modes.findIndex(({ value }) => value === prefs.get().mode);
            prefs.set({ mode: modes[(at + 1) % modes.length]!.value });
          },
          KeyB: mark,
          KeyS: () => show('search'),
          KeyF: fullscreen,
        }[event.code];
        if (!run || event.repeat) return;
        event.preventDefault();
        run();
      }
    };
    const up = (event: KeyboardEvent) => {
      if (event.key !== ' ' || !pressed) return;
      event.preventDefault();
      pressed = false;
      window.clearTimeout(timer);
      if (held) latest.current.onHurry(false);
      else latest.current.controls.toggle();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);
}
