import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { type EngineHandle } from '../engines';
import { probe } from '../probe';
import { pdfium } from './native';
import { Reader, readers, type ReaderId } from './Reader';
import { comparisonText, type Journal } from './report';
import { testDrawing, testMemory, testStability, testTime, type Stage } from './tests';

const steps = {
  dessin: { label: '1. Dessin', time: 'environ 4 minutes' },
  temps: { label: '2. Temps', time: 'environ 3 minutes' },
  a: { label: '3. Mémoire et stabilité, A', time: 'environ 6 minutes' },
  c: { label: '4. Mémoire et stabilité, C', time: 'environ 7 minutes' },
  p: { label: '5. Mémoire et stabilité, PDFium', time: 'environ 7 minutes' },
} as const;
type Step = keyof typeof steps;

const samples = {
  formulaire: 'Formulaire',
  annotations: 'Annotations',
  'audit-formulaire': 'Audit, formulaire',
  'audit-annotations': 'Audit, annotations',
  'pdfium-annotations-1': 'Autres annotations',
  'pdfium-polices': 'Polices non incluses',
  'pdfium-plan': 'Plan très détaillé',
  langues: 'Cinq langues',
  scan: '100 pages scannées',
  long: '1 000 pages',
} as const;

const empty: Journal = { drawing: null, timing: null, memory: {}, stability: {}, interrupted: [] };
const messageOf = (error: unknown) => (error as Error).message ?? String(error);

/** Reads the journal, and notes a step whose process ended before it was finished. */
function readJournal(): Journal {
  const journal: Journal = JSON.parse(pdfium.load('journal') ?? 'null') ?? empty;
  const running = JSON.parse(pdfium.load('running') ?? 'null') as { id: string; pid: number } | null;
  if (running && running.pid !== probe.process().pid) {
    journal.interrupted.push({ id: running.id, exit: probe.exitOf(running.pid) });
    pdfium.save('running', 'null');
    pdfium.save('journal', JSON.stringify(journal));
  }
  return journal;
}

function Button({ label, onPress, strong }: { label: string; onPress: () => void; strong?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.button, strong && styles.strong]}>
      <Text style={[styles.buttonText, strong && styles.strongText]}>{label}</Text>
    </Pressable>
  );
}

interface Shown {
  key: number;
  engine: ReaderId;
  name: string;
}

export function Comparison({ onEarlier }: { onEarlier: () => void }) {
  const [documents, setDocuments] = useState<Record<string, string> | null>(null);
  const [journal, setJournal] = useState(readJournal);
  const [shown, setShown] = useState<Shown | null>(null);
  const [manual, setManual] = useState<string | null>(null);
  const [running, setRunning] = useState<Step | null>(null);
  const [used, setUsed] = useState(true);
  const [status, setStatus] = useState('Préparation des documents de test…');
  const handle = useRef<EngineHandle>(null);
  const outcome = useRef<string | null>(null);
  const key = useRef(0);

  const show = (engine: ReaderId, name: string) => {
    outcome.current = null;
    setShown({ key: ++key.current, engine, name });
  };

  const run = async (files: Record<string, string>, step: Step) => {
    // One step per process: a process that has already worked cannot give a clean measurement.
    if (probe.process().used) return setUsed(true);
    probe.markUsed();
    setRunning(step);
    pdfium.save('running', JSON.stringify({ id: step, pid: probe.process().pid }));
    const stage: Stage = {
      documents: files,
      open: show,
      close: () => setShown(null),
      jump: (page) => handle.current?.jump(page),
      outcome: () => outcome.current,
      status: setStatus,
    };
    const log = (value: object) => probe.log(JSON.stringify(value));
    let next = readJournal();
    // Saved at once: a crash of the stability test must not lose the memory already measured.
    const keep = (part: Partial<Journal>) => {
      next = { ...next, ...part };
      pdfium.save('journal', JSON.stringify(next));
      setJournal(next);
    };
    try {
      if (step === 'dessin') {
        const drawing = await testDrawing(stage);
        keep({ drawing });
        drawing.cases.forEach((value) => log({ case: value }));
        drawing.reading.forEach(({ document, engine, result: { pixels, cells, mean, top, width } }) =>
          log({ reading: { document, engine, pixels, cells, mean, top, width } }),
        );
        drawing.thumbnails.forEach((value) => log({ thumbnail: value }));
      } else if (step === 'temps') {
        const timing = await testTime(stage);
        keep({ timing });
        timing.screen.forEach((value) => log({ screen: value }));
        timing.drawing.forEach((value) => log({ alone: value }));
      } else {
        const memory = await testMemory(stage, step);
        keep({ memory: { ...next.memory, [step]: memory } });
        const { cycles, thumbnails, after, ...rest } = memory;
        log({ memory: rest });
        log({ after });
        for (const [name, list] of Object.entries({ cycles, thumbnails: thumbnails?.cycles ?? [] })) {
          log({ series: name, engine: step, values: list.map(({ total, nativeUsed, pdfs }) => [total, nativeUsed, pdfs]) });
        }
        log({ thumbnails: thumbnails && { ...thumbnails, cycles: undefined } });
        const stability = await testStability(stage, step);
        keep({ stability: { ...next.stability, [step]: stability } });
        const { sweeps, ...result } = stability;
        log({ stability: result });
        Object.entries(sweeps ?? {}).forEach(([name, value]) => log({ sweep: name, engine: step, ...value }));
      }
      log({ done: step, device: probe.device() });
      setStatus('');
    } catch (error) {
      setStatus(`Échec : ${messageOf(error)}`);
      log({ failed: step, error: messageOf(error) });
    }
    pdfium.save('running', 'null');
    setShown(null);
    setUsed(true);
    setRunning(null);
  };

  const look = (name: string, engine: ReaderId = 'p') => {
    probe.markUsed();
    setUsed(true);
    setManual(name);
    setStatus('Ouverture…');
    show(engine, name);
  };

  useEffect(() => {
    let active = true;
    Promise.all([probe.prepareDocuments(), pdfium.prepareDocuments()]).then(
      async ([earlier, added]) => {
        if (!active) return;
        const files = { ...earlier, ...added };
        setUsed(probe.process().used);
        setDocuments(files);
        setStatus('');
        const url = await Linking.getInitialURL();
        const step = url?.match(/^pdflab:\/\/comparer\?(\w*)$/)?.[1];
        if (step === '') probe.log(JSON.stringify({ prepared: true }));
        else if (step && step in steps) void run(files, step as Step);
      },
      (error) => active && setStatus(`Préparation impossible : ${messageOf(error)}`),
    );
    return () => {
      active = false;
    };
    // Runs once; the link that started the app cannot change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (running || manual) {
    return (
      <View style={styles.screen}>
        <View style={styles.bar}>
          <Text style={styles.text} numberOfLines={1}>
            {running
              ? `Ne touchez pas l’écran. ${status}`
              : `${samples[manual as keyof typeof samples]}. ${status}`}
          </Text>
          {manual && (
            <View style={styles.row}>
              {(Object.keys(readers) as ReaderId[]).map((id) => (
                <Button
                  key={id}
                  label={id === 'p' ? 'PDFium' : id.toUpperCase()}
                  strong={shown?.engine === id}
                  onPress={() => look(manual, id)}
                />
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
            <Reader
              key={shown.key}
              ref={handle}
              engine={shown.engine}
              source={documents[shown.name]!}
              onReady={(pages) => {
                outcome.current ??= `${pages} pages`;
                if (manual) setStatus(`${pages} pages`);
              }}
              onError={(error) => {
                outcome.current = outcome.current ? `${outcome.current}, ${error}` : error;
                if (manual) setStatus(`Erreur : ${error}`);
              }}
            />
          )}
        </View>
      </View>
    );
  }

  const finished = (step: Step) =>
    step === 'dessin' ? !!journal.drawing : step === 'temps' ? !!journal.timing : !!journal.stability[step];
  const next = (Object.keys(steps) as Step[]).find((step) => !finished(step));
  return (
    <ScrollView contentContainerStyle={styles.home}>
      <Text style={styles.title}>Comparaison PDFium 0.3</Text>
      <Text style={styles.text}>
        Laboratoire séparé de Lectio, sans accès à Internet. A, C et PDFium direct sur les mêmes documents.
      </Text>
      {!!status && <Text style={styles.status}>{status}</Text>}
      {documents && (
        <>
          <Text style={styles.heading}>Tests</Text>
          {(Object.keys(steps) as Step[]).map((step) => (
            <Text key={step} style={styles.text}>{`${finished(step) ? '✓' : '○'} ${steps[step].label}`}</Text>
          ))}
          {used ? (
            <>
              <Text style={styles.text}>
                {next
                  ? 'Fermez avec ce bouton, attendez 15 secondes, puis rouvrez pour l’étape suivante.'
                  : 'Tout est terminé. Partagez les résultats.'}
              </Text>
              <Button strong={!!next} label="Fermer le labo" onPress={() => void probe.leave(8)} />
            </>
          ) : (
            next && (
              <>
                <Text style={styles.text}>{`${steps[next].time}. Ne touchez pas l’écran.`}</Text>
                <Button strong label={`Lancer : ${steps[next].label}`} onPress={() => void run(documents, next)} />
              </>
            )
          )}
          {(!!journal.drawing || !!journal.timing || Object.keys(journal.memory).length > 0) && (
            <>
              <Text style={styles.heading}>Résultats</Text>
              <Button
                strong={!next}
                label="Partager la comparaison"
                onPress={() => void Share.share({ message: comparisonText(journal) })}
              />
            </>
          )}
          {journal.interrupted.map(({ id, exit }, index) => (
            <Text key={index} style={styles.text}>{`Étape interrompue : ${id}, ${exit?.reason ?? 'raison inconnue'}`}</Text>
          ))}

          <Text style={styles.heading}>Regarder un document</Text>
          <Text style={styles.text}>De préférence après les tests. A, C et PDFium au choix.</Text>
          {Object.entries(samples).map(([name, label]) => (
            <Button key={name} label={label} onPress={() => look(name)} />
          ))}

          {journal.drawing && (
            <>
              <Text style={styles.heading}>Images comparées</Text>
              <Text style={styles.text}>Faites glisser de côté. Le rouge montre les différences avec la référence.</Text>
              {journal.drawing.sheets.map((sheet) => (
                <View key={sheet.label} style={styles.pair}>
                  <Text style={styles.status}>{sheet.label}</Text>
                  <ScrollView horizontal>
                    <Image style={styles.sheet} resizeMode="contain" source={{ uri: `file://${sheet.path}` }} />
                  </ScrollView>
                </View>
              ))}
            </>
          )}

          <Text style={styles.heading}>Versions précédentes</Text>
          <Text style={styles.text}>Tests 0.2.0 et audit. Leurs résultats sont conservés.</Text>
          <Button label="Ouvrir les tests précédents" onPress={onEarlier} />
        </>
      )}
    </ScrollView>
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
  pair: { gap: 6, marginTop: 8 },
  sheet: { width: 1764, height: 384 },
  button: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 14,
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
