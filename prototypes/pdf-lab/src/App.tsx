import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { auditDrawing, auditMemory, auditText, native, type AuditJournal, type Away } from './audit';
import { engines, EngineView, type EngineHandle, type EngineId } from './engines';
import { checkThumbnails, measureMemory, missingZones, type Stage } from './measure';
import { probe, type Memory } from './probe';
import { reportText, type Journal } from './report';

/** The second pass is reversed, to notice an effect of the order or of heat. */
const plan = [
  { id: 'A, passage 1', engine: 'a' },
  { id: 'C, passage 1', engine: 'c' },
  { id: 'C, passage 2', engine: 'c' },
  { id: 'A, passage 2', engine: 'a' },
  { id: 'Miniatures', engine: null },
] as const;

const samples = {
  langues: 'Cinq langues',
  arabe: 'Arabe',
  formulaire: 'Formulaire',
  annotations: 'Annotations',
  transparence: 'Transparence',
  'scans-varies': 'Scans variés',
  scan: '100 pages scannées',
  long: '1 000 pages',
  'audit-formulaire': 'Audit, formulaire',
  'audit-annotations': 'Audit, annotations',
} as const;

interface Shown {
  key: number;
  engine: EngineId;
  name: string;
}

const empty: Journal = { plan: 0, memory: [], thumbnails: null, endings: {}, interrupted: [] };
const readAudit = (): AuditJournal => JSON.parse(native.load('journal') ?? 'null') ?? { drawing: null, memory: null };
const readAway = (): Away[] => JSON.parse(native.load('away') ?? '[]');
const messageOf = (error: unknown) => (error as Error).message ?? String(error);

/** Reads the journal and completes it with what Android says about the previous process. */
function readJournal(): Journal {
  const journal: Journal = JSON.parse(probe.load('journal') ?? 'null') ?? empty;
  const { pid } = probe.process();
  const running = JSON.parse(probe.load('running') ?? 'null') as { id: string; pid: number } | null;
  if (running && running.pid !== pid) {
    journal.interrupted.push({ id: running.id, exit: probe.exitOf(running.pid) });
    probe.save('running', 'null');
  }
  const left = JSON.parse(probe.load('left') ?? 'null') as { id: string; pid: number } | null;
  if (left && left.pid !== pid) {
    const alive = JSON.parse(probe.load('alive') ?? 'null') as (Partial<Memory> & { pid: number; seconds: number }) | null;
    journal.endings[left.id] = {
      pid: left.pid,
      alive: alive?.pid === left.pid ? alive : null,
      exit: probe.exitOf(left.pid),
    };
    probe.save('left', 'null');
    probe.log(JSON.stringify({ ending: left.id, ...journal.endings[left.id] }));
  }
  probe.save('journal', JSON.stringify(journal));
  return journal;
}

function Button({ label, onPress, strong }: { label: string; onPress: () => void; strong?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.button, strong && styles.strong]}>
      <Text style={[styles.buttonText, strong && styles.strongText]}>{label}</Text>
    </Pressable>
  );
}

function Lab() {
  const [documents, setDocuments] = useState<Record<string, string> | null>(null);
  const [journal, setJournal] = useState(readJournal);
  const [shown, setShown] = useState<Shown | null>(null);
  const [manual, setManual] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [audit, setAudit] = useState(readAudit);
  const [auditing, setAuditing] = useState(false);
  const [grid, setGrid] = useState<string[] | null>(null);
  const [used, setUsed] = useState(true);
  const [status, setStatus] = useState('Préparation des documents de test…');
  const handle = useRef<EngineHandle>(null);
  const key = useRef(0);
  const busy = useRef(false);

  const save = (next: Journal) => {
    probe.save('journal', JSON.stringify(next));
    setJournal(next);
  };

  const run = async (files: Record<string, string>, current: Journal) => {
    const step = plan[current.plan];
    if (busy.current || !step) return;
    // One engine per process: a process that has already worked cannot give a clean measurement.
    if (probe.process().used) return setUsed(true);
    busy.current = true;
    setTesting(true);
    const { pid } = probe.process();
    probe.save('running', JSON.stringify({ id: step.id, pid }));
    const stage: Stage = {
      documents: files,
      open: (engine, name) => setShown({ key: ++key.current, engine, name }),
      close: () => setShown(null),
      jump: (page) => handle.current?.jump(page),
      status: setStatus,
    };
    try {
      const next = { ...current, plan: current.plan + 1 };
      if (step.engine) {
        const result = await measureMemory(stage, step.engine, step.id);
        probe.log(JSON.stringify({ memory: result }));
        next.memory = [...current.memory, result];
      } else {
        next.thumbnails = await checkThumbnails(stage, step.id);
        probe.log(JSON.stringify({ device: probe.device(), thumbnails: { ...next.thumbnails, pages: undefined } }));
        next.thumbnails.pages.forEach((page) =>
          probe.log(JSON.stringify({ page: { ...page, missing: missingZones(page) } })),
        );
      }
      save(next);
      probe.save('left', JSON.stringify({ id: step.id, pid }));
      probe.log(JSON.stringify({ done: step.id, pid }));
      setStatus('');
    } catch (error) {
      setStatus(`Échec : ${messageOf(error)}`);
      probe.log(JSON.stringify({ failed: step.id, error: messageOf(error) }));
    }
    probe.save('running', 'null');
    setShown(null);
    setUsed(true);
    setTesting(false);
    busy.current = false;
  };

  /** Separate from the plan above: it neither changes nor repeats the results of version 0.2.0. */
  const runAudit = async (files: Record<string, string>, kind: 'dessin' | 'memoire') => {
    if (busy.current) return;
    if (probe.process().used) return setUsed(true);
    busy.current = true;
    setAuditing(true);
    const stage: Stage = {
      documents: files,
      open: (engine, name) => setShown({ key: ++key.current, engine, name }),
      close: () => setShown(null),
      jump: (page) => handle.current?.jump(page),
      status: setStatus,
    };
    try {
      const current = readAudit();
      const next =
        kind === 'dessin'
          ? { ...current, drawing: await auditDrawing(stage) }
          : { ...current, memory: await auditMemory(stage, setGrid) };
      native.save('journal', JSON.stringify(next));
      setAudit(next);
      if (kind === 'dessin') {
        next.drawing?.results.forEach((result) => probe.log(JSON.stringify({ drawing: result })));
        probe.log(JSON.stringify({ edit: next.drawing?.edit ?? null }));
      } else {
        const { cycles = [], controls, ...rest } = next.memory ?? {};
        for (const [name, values] of Object.entries(controls ?? {})) {
          const series = values.map(({ total, nativeUsed }) => [total, nativeUsed]);
          probe.log(JSON.stringify({ control: name, series }));
        }
        cycles.forEach((cycle, index) => probe.log(JSON.stringify({ cycle: index + 1, ...cycle })));
        probe.log(JSON.stringify({ rest }));
        native.save('away', '[]');
      }
      probe.log(JSON.stringify({ done: kind, device: probe.device() }));
      setStatus('');
      if (kind === 'memoire') await native.leaveAndWatch([10, 30, 60, 120]);
    } catch (error) {
      setStatus(`Échec : ${messageOf(error)}`);
      probe.log(JSON.stringify({ failed: kind, error: messageOf(error) }));
    }
    setShown(null);
    setGrid(null);
    setUsed(true);
    setAuditing(false);
    busy.current = false;
  };

  const look = (name: string, engine: EngineId = 'c') => {
    probe.markUsed();
    setUsed(true);
    setManual(name);
    setStatus('Ouverture…');
    setShown({ key: ++key.current, engine, name });
  };

  useEffect(() => {
    let active = true;
    probe.prepareDocuments().then(
      async (files) => {
        if (!active) return;
        const first = probe.process().used;
        setUsed(first);
        setDocuments(files);
        setStatus('');
        const url = await Linking.getInitialURL();
        const [, action, query = ''] = url?.match(/^pdflab:\/\/(\w+)\??(.*)$/) ?? [];
        if (action === 'auto') {
          // Used by the emulator script: choose a step of the plan, or only prepare.
          if (!query) probe.log(JSON.stringify({ prepared: true }));
          else if (query === 'dessin' || query === 'memoire') void runAudit(files, query);
          else void run(files, { ...journal, plan: Number(query) });
        }
      },
      (error) => active && setStatus(`Préparation impossible : ${messageOf(error)}`),
    );
    return () => {
      active = false;
    };
    // Runs once; the link that started the app cannot change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (grid) {
    return (
      <View style={styles.screen}>
        <Text style={styles.status}>{status}</Text>
        <View style={styles.grid}>
          {grid.map((file) => (
            <Image key={file} style={styles.cover} source={{ uri: `file://${file}` }} />
          ))}
        </View>
      </View>
    );
  }

  if (testing || auditing || manual) {
    return (
      <View style={styles.screen}>
        <View style={styles.bar}>
          <Text style={styles.status}>
            {auditing
              ? `Audit. Ne touchez pas l’écran. ${status}`
              : testing
              ? `${plan[journal.plan]?.id}. Ne touchez pas l’écran. ${status}`
              : `${samples[manual as keyof typeof samples]}. ${status}`}
          </Text>
          {manual && (
            <View style={styles.row}>
              {(Object.keys(engines) as EngineId[]).map((id) => (
                <Button key={id} label={id.toUpperCase()} strong={shown?.engine === id} onPress={() => look(manual, id)} />
              ))}
              <Button
                label="Fermer"
                onPress={() => {
                  setShown(null);
                  setManual(null);
                  setStatus('');
                }}
              />
            </View>
          )}
        </View>
        <View style={styles.viewer}>
          {shown && documents && (
            <EngineView
              key={shown.key}
              ref={handle}
              engine={shown.engine}
              source={documents[shown.name]!}
              onReady={(pages) => manual && setStatus(`${pages} pages`)}
              onError={(error) => setStatus(`Erreur : ${error}`)}
              onPage={manual ? (page, pages) => setStatus(`Page ${page} sur ${pages}`) : undefined}
            />
          )}
        </View>
      </View>
    );
  }

  const next = plan[journal.plan];
  return (
    <ScrollView contentContainerStyle={styles.home}>
      <Text style={styles.title}>Labo PDF Lectio 0.2</Text>
      <Text style={styles.text}>Application d’essai, séparée de Lectio et sans accès à Internet.</Text>
      {!!status && <Text style={styles.status}>{status}</Text>}
      {documents && (
        <>
          <Text style={styles.heading}>1. Tests isolés</Text>
          <Text style={styles.text}>
            {`${journal.plan} étapes terminées sur ${plan.length}. Chaque étape demande une application fraîchement ouverte.`}
          </Text>
          {next && !used && (
            <>
              <Text style={styles.text}>
                {next.engine ? 'Environ 6 minutes. Ne touchez pas l’écran.' : 'Environ 1 minute. Ne touchez pas l’écran.'}
              </Text>
              <Button strong label={`Lancer : ${next.id}`} onPress={() => void run(documents, journal)} />
            </>
          )}
          {used && (
            <>
              <Text style={styles.text}>
                {next
                  ? 'Fermez l’application avec ce bouton, attendez 15 secondes, puis rouvrez-la pour l’étape suivante. Si ce bouton est encore là à la réouverture, touchez-le une seconde fois.'
                  : 'Tout est terminé. Fermez avec ce bouton, attendez 15 secondes et rouvrez : la dernière fermeture sera ajoutée aux résultats.'}
              </Text>
              <Button strong label="Fermer l’application" onPress={() => void probe.leave(8)} />
            </>
          )}

          {journal.thumbnails && (
            <>
              <Text style={styles.heading}>2. Miniatures à comparer</Text>
              <Text style={styles.text}>À gauche la référence, puis le moteur Android, puis sa version enrichie si le téléphone la possède.</Text>
              {journal.thumbnails.pages.map((page) => (
                <View key={page.title} style={styles.pair}>
                  <Text style={styles.status}>
                    {page.title}
                    {missingZones(page).length ? ` : il manque ${missingZones(page).join(', ')}` : ' : conforme'}
                  </Text>
                  <View style={styles.images}>
                    <Image style={styles.image} source={{ uri: `file://${page.comparison.reference}` }} />
                    <Image style={styles.image} source={{ uri: `file://${page.image}` }} />
                    {page.enriched && <Image style={styles.image} source={{ uri: `file://${page.enriched.image}` }} />}
                  </View>
                </View>
              ))}
            </>
          )}

          <Text style={styles.heading}>{journal.thumbnails ? '3. Résultats' : '2. Résultats'}</Text>
          {journal.plan > 0 || journal.interrupted.length > 0 ? (
            <>
              <Button
                strong={!next}
                label="Partager les résultats"
                onPress={() => void Share.share({ message: reportText(journal) })}
              />
              <Text selectable style={styles.report}>
                {reportText(journal)}
              </Text>
            </>
          ) : (
            <Text style={styles.text}>Aucun résultat</Text>
          )}

          <Text style={styles.heading}>Audit des miniatures et de la mémoire</Text>
          {used ? (
            <>
              <Text style={styles.text}>Chaque audit demande une application fraîchement ouverte.</Text>
              <Button label="Fermer pour lancer un audit" onPress={() => void probe.leave(8)} />
            </>
          ) : (
            <>
              <Text style={styles.text}>Formulaires et annotations : environ 1 minute.</Text>
              <Button label="Lancer l’audit du dessin" onPress={() => void runAudit(documents, 'dessin')} />
              <Text style={styles.text}>
                Mémoire : environ 6 minutes. L’application se ferme ensuite seule. Attendez 3 minutes avant de la
                rouvrir.
              </Text>
              <Button label="Lancer l’audit de la mémoire" onPress={() => void runAudit(documents, 'memoire')} />
            </>
          )}
          {(audit.drawing || audit.memory) && (
            <Button
              strong
              label="Partager l’audit"
              onPress={() => void Share.share({ message: auditText(audit, readAway()) })}
            />
          )}
          {audit.drawing?.sheets.map((sheet) => (
            <View key={sheet.label} style={styles.pair}>
              <Text style={styles.status}>{sheet.label}</Text>
              <ScrollView horizontal>
                <Image style={styles.sheet} resizeMode="contain" source={{ uri: `file://${sheet.path}` }} />
              </ScrollView>
            </View>
          ))}

          <Text style={styles.heading}>Regarder un document</Text>
          <Text style={styles.text}>À faire après les tests. A et C au choix.</Text>
          {Object.entries(samples).map(([name, label]) => (
            <Button key={name} label={label} onPress={() => look(name)} />
          ))}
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
  row: { flexDirection: 'row', gap: 8 },
  title: { fontSize: 26, fontWeight: '700', color: '#1C1826' },
  heading: { fontSize: 19, fontWeight: '700', color: '#1C1826', marginTop: 14 },
  text: { fontSize: 15, lineHeight: 21, color: '#4A4556' },
  status: { fontSize: 15, lineHeight: 21, color: '#1C1826' },
  report: { fontSize: 12, lineHeight: 18, color: '#1C1826' },
  pair: { gap: 6, marginTop: 8 },
  images: { flexDirection: 'row', gap: 8 },
  sheet: { width: 1260, height: 384 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 8 },
  cover: { width: 100, height: 141 },
  image: { flex: 1, aspectRatio: 595 / 842, borderWidth: 1, borderColor: '#999999' },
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
