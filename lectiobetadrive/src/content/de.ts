import type { Content } from './types';

export const content: Content = {
  demo: {
    title: 'Neurowissenschaften — Eine Einführung',
    text: `
# 1. Die Grundlagen des Gehirns
## 1.1 Allgemeiner Aufbau
Ihr Gehirn wiegt etwa 1,4 Kilogramm, ungefähr so viel wie eine große Melone. Es macht nur 2 % Ihres Körpers aus, verbraucht aber in Ruhe fast 20 % Ihrer Energie.
Seine gefaltete Oberfläche heißt Kortex. Ausgebreitet würde sie etwa eine große Zeitungsseite bedecken. Die Falten sind kein Fehler: Sie bringen viel Fläche in einem kleinen Schädel unter.
Unter dem Kortex liegen ältere Regionen. Das Kleinhirn stimmt die Bewegungen ab. Der Hirnstamm hält Atmung und Herzschlag in Gang, ohne Sie jemals nach Ihrer Meinung zu fragen.
## 1.2 Die Neuronen
Das menschliche Gehirn enthält etwa 86 Milliarden Neuronen. Jedes ähnelt einem Baum: Äste, die Dendriten, empfangen Nachrichten; ein Stamm, das Axon, leitet sie weiter.
Ein Neuron spricht in elektrischen Impulsen. Jeder Impuls dauert kaum eine Tausendstelsekunde. Nicht seine Stärke trägt die Nachricht, sondern sein Rhythmus: wenige Impulse pro Sekunde für ein Flüstern, mehrere Hundert für einen Schrei.
Der Elektromagnetismus ist ein grundlegendes Gebiet der Physik, das die Wechselwirkungen zwischen elektrischen Ladungen und Magnetfeldern untersucht. Dank ihm kann man Neuronen von außen belauschen: Die Aktivität von Millionen Zellen erzeugt ein sehr schwaches Feld, das Sensoren rund um den Kopf messen können.
## 1.3 Die Synapsen
Zwei Neuronen berühren sich fast nie. Zwischen ihnen bleibt ein winziger Spalt, die Synapse, tausendfach dünner als ein Haar.
Um ihn zu überqueren, ändert die Nachricht ihre Natur. Der elektrische Impuls setzt Moleküle frei, die Neurotransmitter, die den Spalt durchqueren und das nächste Neuron wecken.
Ein einziges Neuron kann Tausende Synapsen bilden. Insgesamt sind es wahrscheinlich mehr als hundert Billionen.
# 2. Die Funktionsweise
## 2.1 Die Weitergabe von Informationen
Zellen erzeugen Energie mithilfe der Mitochondrien. Neuronen verbrauchen besonders viel davon, denn sie müssen sich nach jeder Nachricht neu aufladen.
Nicht alle Leitungen sind gleich schnell. Ein nacktes Axon überträgt mit etwa einem Meter pro Sekunde, im Tempo eines Spaziergängers. Ein von Myelin umhülltes Axon kann hundert Meter pro Sekunde überschreiten, also 360 km/h.
Während Sie diesen Satz lesen, verlässt das Bild des Wortes Ihre Augen, erreicht den hinteren Teil des Kopfes und dann die Sprachregionen. Der ganze Weg dauert nur den Bruchteil einer Sekunde.
## 2.2 Plastizität des Gehirns
Ihr Gehirn ist nicht in Stein gemeißelt. Alles, was Sie lernen, verändert die Stärke bestimmter Verbindungen: Häufig genutzte werden stärker, die anderen schwächer. Das nennt man Plastizität.
In London mussten Taxifahrer Tausende Straßen auswendig lernen. Als Forscher ihre Gehirne untersuchten, fanden sie, dass ein Teil des Hippocampus, einer für die Orientierung wichtigen Region, größer war als bei anderen Menschen.
Diese Beweglichkeit verschwindet nicht mit dem Alter. Sie lässt nach, aber auch Erwachsene können eine Sprache, ein Instrument oder eine neue Art zu lesen lernen.
## 2.3 Gedächtnis und Lernen
Wiederholtes Lesen gibt das Gefühl, etwas zu wissen. Wirklich lernt man, indem man sich selbst prüft. Dieser gut untersuchte Unterschied heißt Testeffekt.
Das Gedächtnis mag auch Abstände. Vier Einheiten von fünfzehn Minuten, über eine Woche verteilt, hinterlassen oft mehr Spuren als eine einzige Stunde.
Schließlich sortiert der Schlaf. In der Nacht spielt das Gehirn einen Teil des Erlebten erneut ab und festigt die nützlichen Erinnerungen.
# 3. Anwendungen
## 3.1 Künstliche Intelligenz
Künstliche neuronale Netze sind nur entfernt vom Gehirn inspiriert. Sie verbinden einfache Recheneinheiten und passen die Stärke ihrer Verbindungen anhand von Beispielen an.
Die Ähnlichkeit endet schnell. Ein Gehirn lernt aus wenigen Beispielen und braucht etwa zwanzig Watt, so viel wie eine kleine Glühbirne. Große Computermodelle brauchen weit mehr Beispiele und weit mehr Energie.
## 3.2 Moderne Medizin
Wer die Schaltkreise des Gehirns versteht, kann schon heute helfen. Bei der Parkinson-Krankheit können feine, tief eingesetzte Elektroden das Zittern verringern.
Ein Cochlea-Implantat verwandelt Töne in elektrische Signale und leitet sie direkt an den Hörnerv. Gehörlose Menschen können so Sprache wahrnehmen.
Andere, noch experimentelle Geräte übersetzen die Aktivität des Gehirns in Bewegungen eines Roboterarms oder in Wörter auf einem Bildschirm. Diesmal läuft das Lesen in die andere Richtung.`,
  },
  test: {
    title: 'Das stille Lesen',
    text: `
Lange Zeit bedeutete Lesen, laut zu lesen. In antiken Bibliotheken murmelte man, sprach jedes Wort aus oder ließ sich vorlesen. Ende des vierten Jahrhunderts besuchte Augustinus den Bischof Ambrosius in Mailand und staunte: Dessen Augen wanderten über die Seite, doch Stimme und Zunge ruhten.
Die Texte jener Zeit halfen nicht. Die Wörter wurden oft ohne Zwischenraum geschrieben, eines am anderen. Man musste sie aussprechen, um sie zu trennen. Ab dem siebten Jahrhundert begannen irische Mönche, zwischen den Wörtern eine Lücke zu lassen. Die Änderung wirkt winzig. Sie war gewaltig: Das Auge konnte ein Wort nun auf einen Blick erkennen.
Nach und nach wurde das Lesen privat. Man las allein, schneller, manchmal heimlich. Bibliotheken verlangten Stille, und Leser begannen, Notizen in ihre Bücher zu schreiben.
Heute liest ein Erwachsener still auf Englisch, der am besten untersuchten Sprache, etwa 240 Wörter pro Minute, viel schneller als laut. Doch diese Zahl schwankt stark, je nach Text, Müdigkeit und Lust. Die richtige Geschwindigkeit ist die, bei der die Geschichte klar bleibt.`,
    questions: [
      { ask: 'Was erstaunt Augustinus an Ambrosius?', right: 'Er liest, ohne zu sprechen', wrong: ['Er liest im Stehen', 'Er liest sehr langsam'] },
      { ask: 'Warum musste man alte Texte aussprechen?', right: 'Die Wörter waren nicht getrennt', wrong: ['Die Tinte verblasste', 'Die Sprache war vergessen'] },
      { ask: 'Wer begann, zwischen Wörtern eine Lücke zu lassen?', right: 'Irische Mönche', wrong: ['Venezianische Drucker', 'Griechische Philosophen'] },
      { ask: 'Welche Geschwindigkeit ist laut Text die richtige?', right: 'Die, bei der die Geschichte klar bleibt', wrong: ['Die schnellstmögliche', 'Die der lauten Stimme'] },
    ],
  },
  hero: ['Ihre', 'Bücher,', 'im', 'Tempo', 'Ihrer', 'Augen.'],
};
