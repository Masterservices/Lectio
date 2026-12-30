import { ArrowLeft, ChevronLeft, ChevronRight, Circle, Maximize, Minimize, Minus, Plus, RectangleHorizontal, ZoomIn } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';

import { originalFile, type BookMeta } from '@/app/library';
import { onBack } from '@/app/navigation';
import { prefs, usePref } from '@/app/prefs';
import { keepPassword, passwordOf } from '@/app/scans';
import { glassSteps, nextStep, pageTyped, zoomSteps } from '@/core/view';
import { useFullscreen, useWakeLock } from '@/features/reader/device';
import { useI18n } from '@/i18n';
import type { PageViewer } from '@/import/pdf';
import { Segments, Slider } from '@/ui/controls';
import { PasswordForm } from '@/ui/PasswordForm';

import { PageDesk } from './PageDesk';

import './pages.css';

/** Time on a page, in ms, after which it is the place of the reader. */
const STAY = 400;

interface Props {
  book: BookMeta;
  /** The first page to show. */
  start: number;
  /** The chapter of a page. */
  chapter?: (page: number) => string;
  /** The reader stays on another page. */
  onPage: (page: number) => void;
  onClose: () => void;
  /** What can be done from this page. */
  action?: { icon: ReactNode; short: string; label: string; last: number; run: () => void };
}

interface Ask {
  wrong: boolean;
  answer: (password: string | null) => void;
}

/** The pages of a PDF as they were printed, turned by hand, with a zoom or a magnifying glass. */
export function PagesView({ book, start, chapter, onPage, onClose, action }: Props) {
  const { t, number } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLElement>(null);
  const foot = useRef<HTMLElement>(null);
  const desk = useRef<PageDesk | null>(null);
  const [page, setPage] = useState(start);
  const [zoom, setZoom] = useState(1);
  const [bars, setBars] = useState(true);
  const tool = usePref('enlarge');
  const power = usePref('glassPower');
  const shape = usePref('glassShape');
  const fullscreen = useFullscreen();
  const { viewer, failed, ask } = useViewer(book.id);
  const rtl = book.direction === 'rtl';
  useWakeLock(true);

  const latest = useRef({ onPage, onClose });
  useEffect(() => {
    latest.current = { onPage, onClose };
  });
  useEffect(() => onBack(() => latest.current.onClose()), []);
  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
    root.current!.focus();
    return () => element.close();
  }, []);

  // Pages that only go by do not move the place in the book.
  const place = useRef(start);
  useEffect(() => {
    if (page === place.current) return;
    const timer = window.setTimeout(() => {
      place.current = page;
      latest.current.onPage(page);
    }, STAY);
    return () => window.clearTimeout(timer);
  }, [page]);
  /** Before leaving: the page on the screen is the place, even if it has just come. */
  const settle = () => {
    if (page !== place.current) onPage(page);
    place.current = page;
  };

  const room = useCallback(
    () => (bars ? { top: top.current!.offsetHeight, bottom: foot.current!.offsetHeight } : { top: 0, bottom: 0 }),
    [bars],
  );
  const first = useRef({ page: start, room });
  useLayoutEffect(() => {
    if (!viewer) return;
    const { page: from, room: free } = first.current;
    const events = { page: setPage, zoom: setZoom, tap: () => setBars((on) => !on) };
    const made = new PageDesk(root.current!, viewer, { page: from, rtl, bars: free() }, events);
    desk.current = made;
    return () => {
      desk.current = null;
      made.destroy();
    };
  }, [viewer, rtl]);
  useLayoutEffect(() => desk.current?.enlargeWith({ tool, power, shape }), [viewer, rtl, tool, power, shape]);
  useLayoutEffect(() => {
    const update = () => desk.current?.setBars(room());
    update();
    const observer = new ResizeObserver(update);
    observer.observe(top.current!);
    observer.observe(foot.current!);
    return () => observer.disconnect();
  }, [room]);

  const glass = tool === 'glass';
  const enlarge = (direction: 1 | -1) => {
    if (glass) prefs.set({ glassPower: nextStep(glassSteps, power, direction) });
    else desk.current?.zoomTo(nextStep(zoomSteps, zoom, direction));
  };
  const most = glass ? power >= glassSteps[glassSteps.length - 1]! : zoom >= zoomSteps[zoomSteps.length - 1]! * 0.97;
  const least = glass ? power <= glassSteps[0]! : zoom <= 1.02;

  const press = (event: KeyboardEvent) => {
    const target = event.target as Element;
    if (event.ctrlKey || event.metaKey || event.altKey || target.closest('input, [role="radiogroup"]')) return;
    if (event.key === ' ' && target.closest('button')) return;
    const now = desk.current;
    const height = root.current!.clientHeight;
    const run: Record<string, () => unknown> = {
      ArrowRight: () => now?.turn(rtl ? -1 : 1),
      ArrowLeft: () => now?.turn(rtl ? 1 : -1),
      ArrowDown: () => now?.pan(0, -90),
      ArrowUp: () => now?.pan(0, 90),
      // Through a page that is taller than the screen first, then to the next one.
      PageDown: () => now?.pan(0, -height * 0.7) || now?.turn(1),
      PageUp: () => now?.pan(0, height * 0.7) || now?.turn(-1),
      ' ': () => now?.pan(0, -height * 0.7) || now?.turn(1),
      Home: () => now?.jump(1),
      End: () => now?.jump(book.pages),
      '+': () => enlarge(1),
      '=': () => enlarge(1),
      '-': () => enlarge(-1),
      '0': () => now?.zoomTo(1),
    };
    // The place of the key, not its letter, as in the reader.
    const letters: Record<string, () => unknown> = {
      KeyL: () => prefs.set({ enlarge: glass ? 'zoom' : 'glass' }),
      KeyF: fullscreen.toggle,
    };
    const act = run[event.key] ?? letters[event.code];
    if (!act) return;
    event.preventDefault();
    act();
  };

  const label = t('pageOf', { page, total: book.pages });
  const leave = () => {
    settle();
    onClose();
  };
  return (
    <dialog
      ref={dialog}
      className="pages"
      aria-label={t('originalPages')}
      data-bars={bars || undefined}
      onKeyDown={press}
      onCancel={(event) => {
        event.preventDefault();
        leave();
      }}
    >
      <div ref={root} className="desk" data-tool={tool} data-grown={zoom > 1.04 || undefined} role="img" aria-label={label} tabIndex={-1} />
      {failed ? (
        <p className="pages-message empty-note">{t('noOriginal')}</p>
      ) : ask ? (
        <div className="pages-message card">
          <PasswordForm wrong={ask.wrong} onAnswer={ask.answer} />
        </div>
      ) : (
        !viewer && <p className="pages-message empty-note">{t('opening')}</p>
      )}

      <header ref={top} className="pages-top">
        <button type="button" className="icon-button" aria-label={t('back')} onClick={leave}>
          <ArrowLeft size={23} className="flip" />
        </button>
        <div className="pages-name">
          <h1 className="truncate" dir="auto">
            {book.title}
          </h1>
          {chapter && (
            <p className="truncate" dir="auto">
              {chapter(page)}
            </p>
          )}
        </div>
        {action && (
          <button
            type="button"
            className="button primary small"
            aria-label={action.label}
            disabled={page > action.last}
            title={action.label}
            onClick={() => {
              settle();
              action.run();
            }}
          >
            {action.icon}
            {action.short}
          </button>
        )}
        {fullscreen.available && (
          <button type="button" className="icon-button" aria-label={t(fullscreen.on ? 'leaveFullscreen' : 'fullscreen')} onClick={fullscreen.toggle}>
            {fullscreen.on ? <Minimize size={22} /> : <Maximize size={22} />}
          </button>
        )}
      </header>

      <footer ref={foot} className="pages-foot">
        {/* Says once what the fingers can do, then goes. */}
        <p key={tool} className="pages-hint chip" role="status">
          {t(glass ? 'glassHint' : 'pagesHint')}
        </p>
        <div className="pages-pager" dir={rtl ? 'rtl' : 'ltr'}>
          <button type="button" className="icon-button" aria-label={t('previousPage')} disabled={page <= 1} onClick={() => desk.current?.turn(-1)}>
            <ChevronLeft size={26} className="flip" />
          </button>
          {book.pages > 1 && (
            <Slider label={t('position')} value={page} min={1} max={book.pages} step={1} text={label} onChange={(to) => desk.current?.jump(to, true)} />
          )}
          <button type="button" className="icon-button" aria-label={t('nextPage')} disabled={page >= book.pages} onClick={() => desk.current?.turn(1)}>
            <ChevronRight size={26} className="flip" />
          </button>
          <PageNumber page={page} pages={book.pages} onGo={(to) => desk.current?.jump(to)} />
        </div>
        <div className="pages-tools">
          <Segments
            soft
            label={t('enlarge')}
            value={tool}
            onChange={(value) => prefs.set({ enlarge: value })}
            options={[
              { value: 'zoom', label: t('plainZoom'), icon: <ZoomIn size={19} aria-hidden="true" /> },
              { value: 'glass', label: t('glass'), icon: <GlassIcon /> },
            ]}
          />
          <div className="pages-power">
            <button type="button" className="icon-button" aria-label={t('zoomOut')} disabled={least} onClick={() => enlarge(-1)}>
              <Minus size={20} />
            </button>
            {glass ? (
              <output className="numbers">×{number(power)}</output>
            ) : (
              <button type="button" className="numbers" aria-label={t('zoomWhole')} disabled={Math.abs(zoom - 1) < 0.02} onClick={() => desk.current?.zoomTo(1)}>
                ×{number(Math.round(zoom * 10) / 10)}
              </button>
            )}
            <button type="button" className="icon-button" aria-label={t('zoomIn')} disabled={most} onClick={() => enlarge(1)}>
              <Plus size={20} />
            </button>
          </div>
          {glass && (
            <button
              type="button"
              className="icon-button pages-shape"
              aria-label={t(shape === 'round' ? 'glassWide' : 'glassRound')}
              title={t(shape === 'round' ? 'glassWide' : 'glassRound')}
              onClick={() => prefs.set({ glassShape: shape === 'round' ? 'wide' : 'round' })}
            >
              {shape === 'round' ? <RectangleHorizontal size={22} /> : <Circle size={20} />}
            </button>
          )}
        </div>
      </footer>
      {!bars && (
        <button type="button" className="pages-pill numbers" dir="ltr" aria-label={`${label}. ${t('showControls')}`} onClick={() => setBars(true)}>
          {number(page)} / {number(book.pages)}
        </button>
      )}
    </dialog>
  );
}

/** Opens the file of a book, and asks for its password when it has one. */
function useViewer(id: string): { viewer: PageViewer | null; failed: boolean; ask: Ask | null } {
  const [viewer, setViewer] = useState<PageViewer | null>(null);
  const [failed, setFailed] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => {
    let current = true;
    let opened: PageViewer | null = null;
    let giveUp: (() => void) | null = null;
    const password = (wrong: boolean) => {
      const known = passwordOf(id);
      if (known && !wrong) return Promise.resolve(known);
      return new Promise<string | null>((resolve) => {
        giveUp = () => resolve(null);
        const answer = (value: string | null) => {
          setAsk(null);
          if (value) keepPassword(id, value);
          resolve(value);
        };
        if (current) setAsk({ wrong, answer });
        else resolve(null);
      });
    };
    void (async () => {
      try {
        const bytes = await originalFile(id);
        if (!bytes) throw new Error('No file');
        const { openViewer } = await import('@/import/pdf');
        opened = await openViewer(bytes, password);
        if (current) setViewer(opened);
        else opened.close();
      } catch {
        if (current) setFailed(true);
      }
    })();
    return () => {
      current = false;
      giveUp?.();
      opened?.close();
    };
  }, [id]);
  return { viewer, failed, ask };
}

/** The number of the page. Pressed, it becomes a field for another one. */
function PageNumber({ page, pages, onGo }: { page: number; pages: number; onGo: (page: number) => void }) {
  const { t, number } = useI18n();
  const [typing, setTyping] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (typing) field.current!.focus();
  }, [typing]);
  if (!typing) {
    return (
      <button type="button" className="pages-number numbers" dir="ltr" title={t('goToPage')} aria-label={`${t('pageOf', { page, total: pages })}. ${t('goToPage')}`} onClick={() => setTyping(true)}>
        <strong>{number(page)}</strong> / {number(pages)}
      </button>
    );
  }
  const go = (event: FormEvent) => {
    event.preventDefault();
    const typed = pageTyped(field.current!.value, pages);
    if (typed === null) return field.current!.select();
    setTyping(false);
    onGo(typed);
  };
  return (
    <form className="pages-number numbers" dir="ltr" onSubmit={go}>
      <input ref={field} type="text" inputMode="numeric" enterKeyHint="go" autoComplete="off" aria-label={t('goToPage')} placeholder={number(page)} maxLength={6} onBlur={() => setTyping(false)} />
      <span>/ {number(pages)}</span>
    </form>
  );
}

/** The same glass as the one on the page, with its handle under it. */
function GlassIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8.5" r="6.5" />
      <path d="M12 15v7" strokeWidth="3" />
      <path d="M9.4 8.5h5.2" />
    </svg>
  );
}
