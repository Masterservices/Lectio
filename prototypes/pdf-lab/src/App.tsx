import { File, Paths } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { engines, EngineView, thumbnailers, type EngineHandle, type EngineId, type ThumbnailMethod } from './engines';
import { probe } from './probe';
import { reportText } from './report';
import { steps, type Result, type Stage } from './steps';

interface Shown {
  key: number;
  engine: EngineId;
  path: string;
  settle: (outcome: { pages?: number; error?: string }) => void;
}

/** Saved before each step, so a crash is recorded instead of being lost. */
interface Journal {
  run: string;
  filter: string;
  index: number;
  running: boolean;
  results: Result[];
}

const samples = {
  langues: 'Cinq langues',
  long: '1 000 pages',
  scan: '100 pages scannées, 70 Mo',
  mixte: 'Formats mélangés',
  geante: 'Page géante',
  'pages-abimees': 'Pages abîmées',
  tronque: 'Fichier coupé',
  protege: 'Mot de passe',
} as const;

const selected = (filter: string) =>
  steps.filter(({ id }) => !filter || filter.split(',').some((part) => id.startsWith(part)));
const readJournal = (): Journal | null => JSON.parse(probe.load('journal') ?? 'null');
const readNotes = (): string[] => JSON.parse(probe.load('notes') ?? '[]');
const messageOf = (error: unknown) =>
  (error as { code?: string }).code ?? (error as Error).message ?? String(error);

function Button({ label, onPress, strong }: { label: string; onPress: () => void; strong?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.button, strong && styles.strong]}>
      <Text style={[styles.buttonText, strong && styles.strongText]}>{label}</Text>
    </Pressable>
  );
}

function Lab() {
  const [documents, setDocuments] = useState<Record<string, string> | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [manual, setManual] = useState<{ title: string; path: string } | null>(null);
  const [status, setStatus] = useState('Préparation des documents de test…');
  const [testing, setTesting] = useState(false);
  const [journal, setJournal] = useState(readJournal);
  const [notes, setNotes] = useState(readNotes);
  const handle = useRef<EngineHandle>(null);
  const key = useRef(0);
  const busy = useRef(false);

  const save = (next: Journal) => {
    probe.save('journal', JSON.stringify(next));
    setJournal({ ...next });
  };

  const show = (engine: EngineId, path: string) => {
    let settle: Shown['settle'] = () => {};
    const outcome = new Promise<{ pages?: number; error?: string }>((resolve) => (settle = resolve));
    const since = probe.now();
    setShown({ key: ++key.current, engine, path, settle });
    return { since, outcome };
  };

  const runAll = async (files: Record<string, string>, start: Journal) => {
    if (busy.current) return;
    busy.current = true;
    setManual(null);
    setTesting(true);
    const stage: Stage = {
      documents: files,
      open: (engine, file) => show(engine, files[file]!),
      close: async () => {
        setShown(null);
        await new Promise((resolve) => setTimeout(resolve, 250));
      },
      jump: (page) => handle.current?.jump(page),
    };
    const list = selected(start.filter);
    const state = { ...start };
    const add = (result: Result) => {
      state.results = [...state.results, result];
      probe.log(JSON.stringify(result));
    };
    if (state.running && list[state.index]) {
      add({ id: list[state.index]!.id, ok: false, crash: true, phase: probe.load('phase') });
      state.index++;
    }
    while (state.index < list.length) {
      const step = list[state.index]!;
      setStatus(`${state.index + 1} sur ${list.length} : ${step.title}`);
      probe.save('phase', '');
      save({ ...state, running: true });
      try {
        add({ id: step.id, ...(await step.run(stage)) });
      } catch (error) {
        add({ id: step.id, ok: false, thrown: messageOf(error) });
      }
      await stage.close();
      state.index++;
      save({ ...state, running: false });
    }
    probe.log(JSON.stringify({ done: true, count: state.results.length, device: probe.device() }));
    setStatus(`Terminé : ${state.results.filter(({ ok }) => ok).length} sur ${state.results.length} réussis`);
    setTesting(false);
    busy.current = false;
  };

  const fresh = (filter = '', run = String(Date.now())): Journal => ({
    run,
    filter,
    index: 0,
    running: false,
    results: [],
  });

  const openManually = async (title: string, path: string, engine: EngineId = 'a') => {
    setManual({ title, path });
    const { since, outcome } = show(engine, path);
    setStatus('Ouverture…');
    const { pages, error } = await outcome;
    const ms = Math.round(probe.now() - since);
    setStatus(error ? `Refusé : ${error}` : `${pages} pages, prêt en ${ms} ms`);
  };

  const closeManual = () => {
    setShown(null);
    setManual(null);
    setStatus('');
  };

  const addNote = (note: string) => {
    const next = [...notes, note];
    probe.save('notes', JSON.stringify(next));
    setNotes(next);
  };

  /** Tries what L2a would do: Android's picker, a private copy, a fingerprint, a thumbnail. */
  const pick = async () => {
    try {
      const picked = await File.pickFileAsync({ mimeTypes: 'application/pdf' });
      if (picked.canceled) return setStatus('Sélection annulée');
      setStatus('Copie…');
      const copy = new File(Paths.cache, 'choisi.pdf');
      let start = probe.now();
      await picked.result.copy(copy, { overwrite: true });
      const copied = Math.round(probe.now() - start);
      start = probe.now();
      await copy.digest('SHA-256');
      const digested = Math.round(probe.now() - start);
      const path = decodeURIComponent(copy.uri.replace(/^file:\/+/, '/'));
      const times = [];
      for (const method of Object.keys(thumbnailers) as ThumbnailMethod[]) {
        start = probe.now();
        const outcome = await thumbnailers[method](path, 1, 480).then(
          () => `${Math.round(probe.now() - start)} ms`,
          messageOf,
        );
        times.push(`${method} ${outcome}`);
      }
      const pages = await probe.platformInfo(path).then((info) => info.pages, messageOf);
      addNote(
        `PDF choisi : ${(copy.size / 1048576).toFixed(1)} Mo, pages ${pages}, copie ${copied} ms, empreinte ${digested} ms, miniature ${times.join(', ')}`,
      );
      await openManually('Mon PDF', path);
    } catch (error) {
      setStatus(`Échec : ${messageOf(error)}`);
      addNote(`PDF choisi : échec ${messageOf(error)}`);
    }
  };

  const command = (url: string | null | undefined, files: Record<string, string>) => {
    const [, action, query = ''] = url?.match(/^pdflab:\/\/(\w+)\??(.*)$/) ?? [];
    const values = Object.fromEntries(query.split('&').map((pair) => pair.split('=').map(decodeURIComponent)));
    if (action === 'auto') {
      const saved = readJournal();
      void runAll(files, saved?.run === values.run ? saved! : fresh(values.filter, values.run));
    } else if (action === 'view') {
      void openManually(values.doc!, files[`${values.doc}.pdf`]!, values.engine as EngineId);
    }
  };

  useEffect(() => {
    let active = true;
    probe.prepareDocuments().then(
      async (files) => {
        if (!active) return;
        setDocuments(files);
        setStatus('');
        command(await Linking.getInitialURL(), files);
      },
      (error) => active && setStatus(`Préparation impossible : ${messageOf(error)}`),
    );
    return () => {
      active = false;
    };
    // Runs once; the link that started the app cannot change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const viewer = shown && (
    <EngineView
      key={shown.key}
      ref={handle}
      engine={shown.engine}
      source={shown.path}
      onReady={(pages) => shown.settle({ pages })}
      onError={(error) => {
        shown.settle({ error });
        if (manual) setStatus(`Erreur : ${error}`);
      }}
      onPage={(page, pages) => manual && setStatus(`Page ${page} sur ${pages}`)}
    />
  );

  if (testing || manual) {
    return (
      <View style={styles.screen}>
        <View style={styles.bar}>
          <Text style={styles.status} accessibilityLiveRegion="polite">
            {testing ? `Test en cours, ne touchez pas l’écran. ${status}` : `${manual?.title}. ${status}`}
          </Text>
          {manual && (
            <View style={styles.row}>
              {(Object.keys(engines) as EngineId[]).map((id) => (
                <Button
                  key={id}
                  label={id.toUpperCase()}
                  strong={shown?.engine === id}
                  onPress={() => void openManually(manual.title, manual.path, id)}
                />
              ))}
              <Button label="Fermer" onPress={closeManual} />
            </View>
          )}
        </View>
        <View style={styles.viewer}>{viewer}</View>
      </View>
    );
  }

  const unfinished = journal && journal.index < selected(journal.filter).length;
  const done = journal?.results ?? [];
  return (
    <ScrollView contentContainerStyle={styles.home}>
      <Text style={styles.title}>Labo PDF Lectio</Text>
      <Text style={styles.text}>
        Application d’essai, séparée de Lectio. Aucun accès à Internet : vos documents restent sur le téléphone.
      </Text>
      {!!status && <Text style={styles.status}>{status}</Text>}
      {documents && (
        <>
          <Text style={styles.heading}>1. Tests automatiques</Text>
          <Text style={styles.text}>
            Environ 10 minutes. Ne touchez pas l’écran. Si l’application se ferme toute seule, rouvrez-la et
            touchez « Reprendre » : c’est un résultat utile.
          </Text>
          {unfinished && (
            <Button
              strong
              label={journal.running ? 'Reprendre après la fermeture' : 'Reprendre les tests'}
              onPress={() => void runAll(documents, journal)}
            />
          )}
          <Button strong={!unfinished} label="Lancer tous les tests" onPress={() => void runAll(documents, fresh())} />

          <Text style={styles.heading}>2. Essai à la main</Text>
          <Text style={styles.text}>
            Ouvrez un document, puis comparez A, B et C : défilement, netteté, zoom avec deux doigts.
          </Text>
          {Object.entries(engines).map(([id, { detail }]) => (
            <Text key={id} style={styles.text}>{`${id.toUpperCase()} : ${detail}`}</Text>
          ))}
          <Button label="Choisir un de mes PDF" onPress={() => void pick()} />
          {Object.entries(samples).map(([name, label]) => (
            <Button key={name} label={label} onPress={() => void openManually(label, documents[`${name}.pdf`]!)} />
          ))}

          <Text style={styles.heading}>3. Résultats</Text>
          <Text style={styles.text}>
            {done.length ? `${done.filter(({ ok }) => ok).length} sur ${done.length} réussis` : 'Aucun résultat'}
          </Text>
          {(done.length > 0 || notes.length > 0) && (
            <>
              <Button strong label="Partager les résultats" onPress={() => void Share.share({ message: reportText(done, notes) })} />
              <Text selectable style={styles.report}>
                {reportText(done, notes)}
              </Text>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <Lab />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  home: { padding: 20, gap: 10 },
  bar: { paddingHorizontal: 20, paddingVertical: 8, gap: 8, borderBottomWidth: 1, borderColor: '#DDDDDD' },
  viewer: { flex: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  title: { fontSize: 26, fontWeight: '700', color: '#1C1826' },
  heading: { fontSize: 19, fontWeight: '700', color: '#1C1826', marginTop: 14 },
  text: { fontSize: 15, lineHeight: 21, color: '#4A4556' },
  status: { fontSize: 15, lineHeight: 21, color: '#1C1826' },
  report: { fontSize: 12, lineHeight: 18, color: '#1C1826' },
  button: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#5F3DC4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  strong: { backgroundColor: '#5F3DC4' },
  buttonText: { fontSize: 16, color: '#5F3DC4', textAlign: 'center' },
  strongText: { color: '#FFFFFF' },
});
