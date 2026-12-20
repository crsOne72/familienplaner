import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faellig, berlin, beginntAm } from './plan.mjs';

const at = (d, t) => berlin(d, t);

test('Ortszeit Winter und Sommer', () => {
  assert.equal(new Date(berlin('2026-12-09', '08:00')).toISOString(), '2026-12-09T07:00:00.000Z');
  assert.equal(new Date(berlin('2027-07-01', '08:00')).toISOString(), '2027-07-01T06:00:00.000Z');
  assert.equal(new Date(berlin('2027-03-28', '12:00')).toISOString(), '2027-03-28T10:00:00.000Z'); // Tag der Zeitumstellung
});

test('Termin 1 Stunde vorher', () => {
  const termine = [{ id: 'a', titel: 'Zahnarzt', datum: '2026-12-10', zeit: '14:30', wer: ['christian'], push: '60', ort: 'Praxis' }];
  assert.equal(faellig({ termine }, at('2026-12-10', '13:20')).length, 0);
  const m = faellig({ termine }, at('2026-12-10', '13:35'));
  assert.equal(m.length, 1);
  assert.deepEqual(m[0].personen, ['christian']);
  assert.equal(m[0].text, 'Heute um 14:30 (in einer Stunde) · Praxis');
  assert.equal(faellig({ termine }, at('2026-12-10', '15:05')).length, 0); // längst angefangen
});

test('Termin „zum Beginn“ überlebt den 15-Minuten-Takt', () => {
  const termine = [{ id: 'z', titel: 'Training', datum: '2026-12-10', zeit: '10:05', push: '0' }];
  assert.equal(faellig({ termine }, at('2026-12-10', '10:00')).length, 0);
  assert.equal(faellig({ termine }, at('2026-12-10', '10:15'))[0].text, 'Heute um 10:05');
});

test('Termin ohne push-Feld bekommt keine Nachricht', () => {
  assert.equal(faellig({ termine: [{ id: 'a', titel: 'X', datum: '2026-12-10', zeit: '10:00' }] }, at('2026-12-10', '10:00')).length, 0);
});

test('Ganztägig am Vortag 18 Uhr, wöchentlich', () => {
  const termine = [{ id: 'b', titel: 'Müll raus', datum: '2026-11-05', ganz: true, wdh: 'woche', push: 'vortag' }]; // Donnerstag
  const m = faellig({ termine }, at('2026-12-09', '18:10')); // Mittwoch
  assert.equal(m.length, 1);
  assert.equal(m[0].key, 't_b_2026-12-10_vortag');
  assert.equal(m[0].text, 'Morgen');
});

test('Mehrtägiger Termin nur am ersten Tag', () => {
  assert.ok(beginntAm({ datum: '2026-12-10', bis: '2026-12-12' }, '2026-12-10'));
  assert.ok(!beginntAm({ datum: '2026-12-10', bis: '2026-12-12' }, '2026-12-11'));
});

test('Erinnerung um 8 Uhr, mit Uhrzeit, erledigt, verspätet', () => {
  const r = { id: 'r', text: 'Kfz-Versicherung', faellig: '2026-12-10', wer: '' };
  assert.equal(faellig({ erinnerungen: [r] }, at('2026-12-10', '07:55')).length, 0);
  const m = faellig({ erinnerungen: [r] }, at('2026-12-10', '08:05'));
  assert.equal(m.length, 1); assert.deepEqual(m[0].personen, []);
  assert.equal(faellig({ erinnerungen: [{ ...r, zeit: '19:00' }] }, at('2026-12-10', '08:05')).length, 0);
  assert.equal(faellig({ erinnerungen: [{ ...r, erledigt: true }] }, at('2026-12-10', '08:05')).length, 0);
  assert.equal(faellig({ erinnerungen: [r] }, at('2026-12-10', '12:00')).length, 0); // zu lange her
});

test('Ganztägig mit Minutenangabe kommt um 8 Uhr', () => {
  const termine = [{ id: 'c', titel: 'Geburtstag Oma', datum: '2026-12-10', ganz: true, push: '60' }];
  assert.equal(faellig({ termine }, at('2026-12-10', '07:30')).length, 0);
  assert.equal(faellig({ termine }, at('2026-12-10', '08:10'))[0].text, 'Heute');
});

test('Geburtstag: 7 Tage vorher und am Tag, an alle', () => {
  const geburtstage = [{ id: 'g', name: 'Oma Gisela', tag: 3, monat: 1, jahr: 1947, push: '7', ideen: 'Gartenschere' }];
  assert.equal(faellig({ geburtstage }, at('2026-12-27', '07:50')).length, 0);
  const m = faellig({ geburtstage }, at('2026-12-27', '08:10'));
  assert.equal(m.length, 1);
  assert.deepEqual(m[0].personen, []);
  assert.equal(m[0].key, 'g_g_2027-01-03_7');
  assert.equal(m[0].text, 'Oma Gisela wird 80 (So, 3.1.) · Geschenkidee: Gartenschere');
  const h = faellig({ geburtstage }, at('2027-01-03', '08:05'));
  assert.equal(h.length, 1);
  assert.equal(h[0].text, 'Oma Gisela wird heute 80. Gratulieren nicht vergessen!');
  assert.equal(faellig({ geburtstage: [{ ...geburtstage[0], push: '' }] }, at('2027-01-03', '08:05')).length, 0);
  assert.equal(faellig({ geburtstage }, at('2027-01-03', '12:00')).length, 0); // zu lange her
});

test('Geburtstag am 29. Februar ohne Jahr', () => {
  const geburtstage = [{ id: 'f', name: 'Paul', tag: 29, monat: 2, push: '0' }];
  const m = faellig({ geburtstage }, at('2027-02-28', '08:05'));
  assert.equal(m.length, 1);
  assert.equal(m[0].text, 'Paul hat heute Geburtstag. Gratulieren nicht vergessen!');
});
