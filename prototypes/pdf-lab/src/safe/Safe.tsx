import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { type EngineHandle } from '../engines';
import type { LifeCycle } from '../final/tests';
import { pdfium } from '../pdfium/native';
import { Reader, readers, type ReaderId } from '../pdfium/Reader';
import type { Stage } from '../pdfium/tests';
import { probe } from '../probe';
import { safe } from './native';
import { safeText, type Journal } from './report';
import { SafeReader } from './SafeReader';
import { testIsolation, testSafeCycle } from './tests';

type AnyReader = ReaderId | 's';
const labels: Record<AnyReader, string> = { ...readers, s: 'S. PDFium isolé' };

const steps = {
  isolement: { label: '1. Isolement, polices et temps', time: 'environ 3 minutes' },
  cycle: { label: '2. Cycle de vie, PDFium isolé', time: 'environ 7 minutes' },
  piege: { label: '3. PDF piège avec le moteur Android', time: 'environ 1 minute' },
} as const;
type Step = keyof typeof steps;

const samples = {
  langues: 'Cinq langues',
  scan: 'Livre scanné, 100 pages',
  'final-formulaire': 'Formulaire, cas réels',
  'final-polices': 'Polices absentes du fichier',
  'arabe-sans-police': 'Arabe, police absente',
  'asie-sans-police': 'Chinois, japonais, coréen',
  'pdfium-plan': 'Plan très détaillé',
} as const;
type Sample = keyof typeof samples;

const empty: Journal = { isolation: null, cycle: null, platformTrap: null, interrupted: [] };
/** Any of the four readers. */
function Shown({ engine, ...props }: Omit<Parameters<typeof Reader>[0], 'engine'> & { engine: AnyReader }) {
  return engine === 's' ? <SafeReader {...props} /> : <Reader engine={engine} {...props} />;
}

const messageOf = (error: unknown) => (error as Error).message ?? String(error);

/** Reads the journal, and notes a step whose process ended before it was finished. */
function readJournal(): Journal {
  const journal: Journal = JSON.parse(safe.load('journal') ?? 'null') ?? empty;
  const running = JSON.parse(safe.load('running') ?? 'null') as { id: string; pid: number } | null;
  if (running && running.pid !== probe.process().pid) {
    journal.interrupted.push({ id: running.id, exit: probe.exitOf(running.pid) });
    safe.save('running', 'null');
    safe.save('journal', JSON.stringify(journal));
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

export function Safe({ onFinal }: { onFinal: () => void }) {
  const [documents, setDocuments] = useState<Record<string, string> | null>(null);
  const [journal, setJournal] = useState(readJournal);
  const [shown, setShown] = useState<{ key: number; engine: AnyReader; name: string } | null>(null);
  const [manual, setManual] = useState<string | null>(null);
  const [running, setRunning] = useState<Step | null>(null);
  const [used, setUsed] = useState(true);
  const [status, setStatus] = useState('Préparation des documents de test…');
  const handle = useRef<EngineHandle>(null);
  const outcome = useRef<string | null>(null);
  const key = useRef(0);

  const show = (engine: AnyReader, name: string) => {
    outcome.current = null;
    setShown({ key: ++key.current, engine, name });
  };

  const run = async (files: Record<string, string>, step: Step) => {
    // One step per process: a process that has already worked cannot give a clean measurement.
    if (probe.process().used) return setUsed(true);
    probe.markUsed();
    setRunning(step);
    safe.save('running', JSON.stringify({ id: step, pid: probe.process().pid }));
    const stage: Stage = {
      documents: files,
      // The earlier tests ask for direct PDFium: this trial answers with the isolated one.
      open: (_, name) => show('s', name),
      close: () => setShown(null),
      jump: (page) => handle.current?.jump(page),
      outcome: () => outcome.current,
      status: setStatus,
    };
    const log = (value: object) => probe.log(JSON.stringify(value));
    const before = readJournal();
    try {
      let next: Journal;
      if (step === 'isolement') {
        const isolation = await testIsolation(stage);
        next = { ...before, isolation };
        for (const [name, value] of Object.entries(isolation)) log({ part: name, value });
      } else if (step === 'cycle') {
        const cycle: LifeCycle = await testSafeCycle(stage);
        next = { ...before, cycle };
        cycle.passes.forEach((states, index) => states.forEach((value) => log({ pass: index + 1, engine: 's', ...value })));
        log({ cycle: { ...cycle, engine: 's', passes: undefined } });
      } else {
        stage.status('Le moteur Android dessine le PDF piège. Attente de 20 secondes au plus');
        const platformTrap = await safe.trapPlatform(files.piege!, 20);
        next = { ...before, platformTrap };
        log({ platformTrap });
      }
      safe.save('journal', JSON.stringify(next));
      setJournal(next);
      log({ done: step, device: probe.device() });
      setStatus('');
    } catch (error) {
      setStatus(`Échec : ${messageOf(error)}`);
      log({ failed: step, error: messageOf(error) });
    }
    safe.save('running', 'null');
    setShown(null);
    setUsed(true);
    setRunning(null);
  };

  const look = (name: string, engine: AnyReader = 's') => {
    probe.markUsed();
    setUsed(true);
    setManual(name);
    setStatus('Ouverture…');
    show(engine, name);
  };

  useEffect(() => {
    let active = true;
    Promise.all([probe.prepareDocuments(), pdfium.prepareDocuments(), safe.prepareDocuments()]).then(
      async ([earlier, added, own]) => {
        if (!active) return;
        const files = { ...earlier, ...added, ...own };
        setUsed(probe.process().used);
        setDocuments(files);
        setStatus('');
        const url = await Linking.getInitialURL();
        // For the tests on an emulator: any document of the lab, named in the link, and the engine if it is not S.
        const [, name, engine] = url?.match(/^pdflab:\/\/isole\?voir=([\w-]+?)(?:\.([acp]))?$/) ?? [];
        if (name && files[name]) {
          safe.watchMain();
          return look(name, (engine ?? 's') as AnyReader);
        }
        const step = url?.match(/^pdflab:\/\/isole\?(\w*)$/)?.[1];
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
            {manual ? `${samples[manual as Sample] ?? manual}. ${status}` : `Ne touchez pas l’écran. ${status}`}
          </Text>
          {manual && (
            <View style={styles.row}>
              {(['a', 'c', 'p', 's'] as AnyReader[]).map((id) => (
                <Button
                  key={id}
                  label={id.toUpperCase()}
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
            <Shown
              key={shown.key}
              ref={handle}
              engine={shown.engine}
              source={documents[shown.name]!}
              onReady={(pages) => {
                outcome.current ??= `${pages} pages`;
                if (manual) setStatus(`${pages} pages, ${labels[shown.engine]}`);
              }}
              onError={(error) => {
                // A page may fail after the document has opened: that is the answer that counts.
                outcome.current = error;
                if (manual) setStatus(`Erreur : ${error}`);
              }}
            />
          )}
        </View>
      </View>
    );
  }

  const finished = (step: Step) => !!{ isolement: journal.isolation, cycle: journal.cycle, piege: journal.platformTrap }[step];
  const next = (Object.keys(steps) as Step[]).find((step) => !finished(step));
  return (
    <ScrollView contentContainerStyle={styles.home}>
      <Text style={styles.title}>PDFium isolé 0.3.3, essai</Text>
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
          {(journal.isolation || journal.cycle || journal.platformTrap) && (
            <>
              <Text style={styles.heading}>Résultats</Text>
              <Button
                strong={!next}
                label="Partager l’essai isolé"
                onPress={() => void Share.share({ message: safeText(journal) })}
              />
            </>
          )}
          {journal.interrupted.map(({ id, exit }, index) => (
            <Text key={index} style={styles.text}>{`Étape interrompue : ${id}, ${exit?.reason ?? 'raison inconnue'}`}</Text>
          ))}

          <Text style={styles.heading}>Regarder un document</Text>
          <Text style={styles.text}>De préférence après les tests. A et C : moteurs Android. P : PDFium direct. S : PDFium isolé.</Text>
          {(Object.keys(samples) as Sample[]).map((name) => (
            <Button key={name} label={samples[name]} onPress={() => look(name)} />
          ))}

          {journal.isolation?.sheets.map((sheet) => (
            <View key={sheet.label} style={styles.pair}>
              <Text style={styles.status}>{sheet.label}</Text>
              <ScrollView horizontal>
                <Image style={styles.sheet} resizeMode="contain" source={{ uri: `file://${sheet.path}` }} />
              </ScrollView>
            </View>
          ))}

          <Text style={styles.heading}>Versions précédentes</Text>
          <Text style={styles.text}>Leurs résultats sont conservés.</Text>
          <Button label="Ouvrir l’audit 0.3.1" onPress={onFinal} />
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
  sheet: { width: 900, height: 460 },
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
