// Sternzeichen aus Tag und Monat, dazu ein augenzwinkerndes Mini-Horoskop zum Geburtstag.
// Das Horoskop wird aus festen Bausteinen zusammengesetzt (kein Internet nötig) und hängt nur vom
// Sternzeichen und vom Geburtstagsdatum ab: Bis zum Geburtstag bleibt es gleich, jedes Jahr gibt es ein neues.

// [Name, Symbol, Element, ab Monat, ab Tag, Eigenschaft]
const Z = [
  ['Steinbock', '♑', 'Erde', 12, 22, 'zielstrebig, geduldig und heimlich sehr witzig'],
  ['Wassermann', '♒', 'Luft', 1, 20, 'eigenwillig, erfinderisch und immer für eine Überraschung gut'],
  ['Fische', '♓', 'Wasser', 2, 19, 'einfühlsam, verträumt und voller Fantasie'],
  ['Widder', '♈', 'Feuer', 3, 21, 'mutig, spontan und immer zuerst an der Startlinie'],
  ['Stier', '♉', 'Erde', 4, 20, 'gemütlich, treu und ein Genussmensch durch und durch'],
  ['Zwillinge', '♊', 'Luft', 5, 21, 'neugierig, gesprächig und nie um eine Idee verlegen'],
  ['Krebs', '♋', 'Wasser', 6, 21, 'fürsorglich, gefühlvoll und am liebsten mit allen zu Hause'],
  ['Löwe', '♌', 'Feuer', 7, 23, 'großherzig, strahlend und gern im Mittelpunkt'],
  ['Jungfrau', '♍', 'Erde', 8, 23, 'ordentlich, hilfsbereit und mit Blick fürs Detail'],
  ['Waage', '♎', 'Luft', 9, 23, 'charmant, gerecht und ein Fan von Harmonie'],
  ['Skorpion', '♏', 'Wasser', 10, 23, 'leidenschaftlich, loyal und schwer zu durchschauen'],
  ['Schütze', '♐', 'Feuer', 11, 22, 'abenteuerlustig, optimistisch und reisefreudig']
];

export function sternzeichen(tag, monat) {
  const t = +tag,
    m = +monat;
  if (!t || !m) return null;
  // Rückwärts suchen: das letzte Zeichen, dessen Beginn vor dem Datum liegt
  let z = Z[0];
  for (const x of Z.slice(1)) if (m > x[3] || (m === x[3] && t >= x[4])) z = x;
  if (m === 12 && t >= 22) z = Z[0];
  const [name, sym, element, , , art] = z;
  // \uFE0E: Symbol als Schriftzeichen, nicht als buntes Emoji (iPhone)
  return { name, sym: sym + '\uFE0E', element, art };
}

const LAUNE = [
  'Die Sterne stehen auf Feiern: Der Tag hat mehr gute Laune im Gepäck als gedacht.',
  'Ein Anruf von jemand Liebem bringt den Tag zum Leuchten.',
  'Kuchen zählt heute offiziell als Hauptmahlzeit. Die Sterne bestehen darauf.',
  'Eine kleine Überraschung wartet dort, wo sie niemand vermutet.',
  'Das neue Lebensjahr beginnt mit Rückenwind. Einfach mitsegeln.',
  'Ein altes Lachen kehrt zurück: Jemand erzählt die Geschichte von damals.',
  'Mars sorgt für Schwung, Venus für Herzlichkeit. Eine gute Mischung für den Ehrentag.',
  'Heute klappt fast alles beim ersten Versuch, sogar das Auspusten der Kerzen.',
  'Der Mond empfiehlt: Handy weglegen und die Gäste genießen.',
  'Ein Kompliment kommt genau im richtigen Moment.',
  'Jupiter verteilt Extraportionen Glück. Ruhig ein zweites Stück nehmen.',
  'Ein Plan, der lange gewartet hat, bekommt endlich grünes Licht.'
];
const TIPP = [
  'Tipp der Sterne: Einen Spaziergang an der frischen Luft einbauen.',
  'Tipp der Sterne: Einen Wunsch laut aussprechen, er hört besser zu.',
  'Tipp der Sterne: Die Lieblingsmusik etwas lauter drehen als sonst.',
  'Tipp der Sterne: Ein Foto mit allen machen, bevor der Kuchen weg ist.',
  'Tipp der Sterne: Heute darf jemand anderes abwaschen.',
  'Tipp der Sterne: Einen Moment innehalten und das Jahr kurz feiern.',
  'Tipp der Sterne: Eine Karte schreiben, die erst nächstes Jahr geöffnet wird.',
  'Tipp der Sterne: Ja sagen, wenn jemand eine Runde Gesellschaftsspiel vorschlägt.'
];
const GLUECK = ['ein rotes Band', 'eine Tasse Kakao', 'ein Regenschirm', 'ein Stück Schokolade', 'ein Lieblingslied', 'eine Kerze', 'ein Spaziergang', 'ein Brief'];

// Kleiner fester Zufall aus einem Text (gleicher Text = gleiche Zahl)
const hash = s => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
// d: Datum des Geburtstags (JJJJ-MM-TT)
export function miniHoroskop(z, d) {
  if (!z) return null;
  const h = hash(z.name + d),
    pick = (a, n) => a[Math.floor(h / n) % a.length];
  return {
    art: `Typisch ${z.name}: ${z.art}.`,
    laune: pick(LAUNE, 1),
    tipp: pick(TIPP, 13),
    zahl: (h % 49) + 1,
    glueck: pick(GLUECK, 101)
  };
}
