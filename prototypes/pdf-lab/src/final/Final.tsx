import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { type EngineHandle } from '../engines';
import { pdfium } from '../pdfium/native';
import { Reader, readers, type ReaderId } from '../pdfium/Reader';
import type { Stage } from '../pdfium/tests';
import { probe } from '../probe';
import { final } from './native';
import { finalText, type Journal } from './report';
import { testDetails, testLifeCycle } from './tests';

const steps = {
  details: { label: '1. Réglages, formulaires et temps', time: 'environ 4 minutes' },
  p: { label: '2. Cycle de vie, PDFium', time: 'environ 6 minutes' },
  c: { label: '3. Cycle de vie, C', time: 'environ 6 minutes' },
  a: { label: '4. Cycle de vie, A', time: 'environ 6 minutes' },
} as const;
type Step = keyof typeof steps;

const samples = {
  'final-formulaire': 'Formulaire, cas réels',
  'final-annotations': 'Annotations, cas réels',
  'final-polices': 'Polices absentes du fichier',
  arabe: 'Arabe',
  'pdfium-plan': 'Plan très détaillé',
} as const;
type Sample = keyof typeof samples;

const empty: Journal = { details: null, cycles: {}, interrupted: [] };
const messageOf = (error: unknown) => (error as Error).message ?? String(error);

/** Reads the journal, and notes a step whose process ended before it was finished. */
function readJournal(): Journal {
  const journal: Journal = JSON.parse(final.load('journal') ?? 'null') ?? empty;
  const running = JSON.parse(final.load('running') ?? 'null') as { id: string; pid: number } | null;
  if (running && running.pid !== probe.process().pid) {
    journal.interrupted.push({ id: running.id, exit: probe.exitOf(running.pid) });
    final.save('running', 'null');
    final.save('journal', JSON.stringify(journal));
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

export function Final({ onComparison, onEarlier }: { onComparison: () => void; onEarlier: () => void }) {
  const [documents, setDocuments] = useState<Record<string, string> | null>(null);
  const [journal, setJournal] = useState(readJournal);
  const [shown, setShown] = useState<{ key: number; engine: ReaderId; name: string } | null>(null);
  const [manual, setManual] = useState<Sample | null>(null);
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
    final.save('running', JSON.stringify({ id: step, pid: probe.process().pid }));
    const stage: Stage = {
      documents: files,
      open: show,
      close: () => setShown(null),
      jump: (page) => handle.current?.jump(page),
      outcome: () => outcome.current,
      status: setStatus,
    };
    const log = (value: object) => probe.log(JSON.stringify(value));
    const before = readJournal();
    try {
      let next: Journal;
      if (step === 'details') {
        const details = await testDetails(stage);
        next = { ...before, details };
        log({ start: details.start });
        details.settings.forEach((value) => log({ setting: value }));
        details.explained.forEach((value) => log({ explained: value }));
        details.cases.forEach((value) => log({ case: value }));
        details.hidden.forEach((value) => log({ hidden: value }));
        details.phases.forEach(({ rounds, ...value }) => rounds.forEach((round) => log({ phases: { ...value, round } })));
      } else {
        const cycle = await testLifeCycle(stage, step);
        next = { ...before, cycles: { ...before.cycles, [step]: cycle } };
        cycle.passes.forEach((states, index) => states.forEach((value) => log({ pass: index + 1, engine: step, ...value })));
        log({ cycle: { ...cycle, passes: undefined } });
      }
      final.save('journal', JSON.stringify(next));
      setJournal(next);
      log({ done: step, device: probe.device() });
      setStatus('');
    } catch (error) {
      setStatus(`Échec : ${messageOf(error)}`);
      log({ failed: step, error: messageOf(error) });
    }
    final.save('running', 'null');
    setShown(null);
    setUsed(true);
    setRunning(null);
  };

  const look = (name: Sample, engine: ReaderId = 'p') => {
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
        const step = (await Linking.getInitialURL())?.match(/^pdflab:\/\/final\?(\w*)$/)?.[1];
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
            {manual ? `${samples[manual]}. ${status}` : `Ne touchez pas l’écran. ${status}`}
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
                outcome.current ??= error;
                if (manual) setStatus(`Erreur : ${error}`);
              }}
            />
          )}
        </View>
      </View>
    );
  }

  const finished = (step: Step) => (step === 'details' ? !!journal.details : !!journal.cycles[step]);
  const next = (Object.keys(steps) as Step[]).find((step) => !finished(step));
  return (
    <ScrollView contentContainerStyle={styles.home}>
      <Text style={styles.title}>Audit final PDFium 0.3.1</Text>
      <Text style={styles.text}>Laboratoire séparé de Lectio, sans accès à Internet. Rien n’est intégré dans l’application.</Text>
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
          {(!!journal.details || Object.keys(journal.cycles).length > 0) && (
            <>
              <Text style={styles.heading}>Résultats</Text>
              <Button
                strong={!next}
                label="Partager l’audit final"
                onPress={() => void Share.share({ message: finalText(journal) })}
              />
            </>
          )}
          {journal.interrupted.map(({ id, exit }, index) => (
            <Text key={index} style={styles.text}>{`Étape interrompue : ${id}, ${exit?.reason ?? 'raison inconnue'}`}</Text>
          ))}

          <Text style={styles.heading}>Regarder un document</Text>
          <Text style={styles.text}>De préférence après les tests. A, C et PDFium au choix.</Text>
          {(Object.keys(samples) as Sample[]).map((name) => (
            <Button key={name} label={samples[name]} onPress={() => look(name)} />
          ))}

          {journal.details?.sheets.map((sheet) => (
            <View key={sheet.label} style={styles.pair}>
              <Text style={styles.status}>{sheet.label}</Text>
              <ScrollView horizontal>
                <Image style={styles.sheet} resizeMode="contain" source={{ uri: `file://${sheet.path}` }} />
              </ScrollView>
            </View>
          ))}

          <Text style={styles.heading}>Versions précédentes</Text>
          <Text style={styles.text}>Leurs résultats sont conservés.</Text>
          <Button label="Ouvrir la comparaison 0.3.0" onPress={onComparison} />
          <Button label="Ouvrir les tests 0.2.0" onPress={onEarlier} />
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
  sheet: { width: 2016, height: 384 },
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
