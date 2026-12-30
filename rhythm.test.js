const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const VexFlow = require('./vendor/vexflow/vexflow-bravura.js');

VexFlow.Element.setTextMeasurementCanvas({
  getContext: () => ({
    measureText: text => ({ width: text.length * 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 })
  })
});

const script = readFileSync('index.html', 'utf8')
  .match(/<script>([\s\S]*?)<\/script>/)[1]
  .replace(/\n    generate\(\);\s*$/, '');
const controls = {
  score: {},
  difficulty: { value: '35', addEventListener() {} },
  'difficulty-value': {},
  generate: { addEventListener() {} }
};
const context = vm.createContext({
  VexFlow,
  document: {
    getElementById: id => controls[id],
    createElementNS: () => ({ setAttribute() {} })
  }
});
vm.runInContext(script, context);

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

test('a held syncopated note is tied at beat boundaries', () => {
  const hits = Array.from({ length: 16 }, (_, i) => i === 1 || i === 8);
  const holds = Array(16).fill(1);
  assert.deepEqual(plain(context.notate(context.makeEvents(hits, holds))), [
    { start: 0, duration: 1, hit: false, tieFromPrevious: false },
    { start: 1, duration: 1, hit: true, tieFromPrevious: false },
    { start: 2, duration: 2, hit: true, tieFromPrevious: true },
    { start: 4, duration: 4, hit: true, tieFromPrevious: true },
    { start: 8, duration: 8, hit: true, tieFromPrevious: false }
  ]);
});

test('rests are combined and dotted eighths are used on beats', () => {
  const hits = Array.from({ length: 16 }, (_, i) => i === 4 || i === 7);
  const holds = Array(16).fill(0);
  holds[4] = 1;
  assert.deepEqual(plain(context.notate(context.makeEvents(hits, holds))), [
    { start: 0, duration: 4, hit: false, tieFromPrevious: false },
    { start: 4, duration: 3, hit: true, tieFromPrevious: false },
    { start: 7, duration: 1, hit: true, tieFromPrevious: false },
    { start: 8, duration: 8, hit: false, tieFromPrevious: false }
  ]);
});

test('VexFlow notes preserve durations, rests, and dotted eighths', () => {
  const symbols = [1, 2, 3, 4, 8, 16].map((duration, index) => ({
    start: 0, duration, hit: index !== 1, tieFromPrevious: false
  }));
  const notes = context.makeStaveNotes(symbols);
  assert.deepEqual(plain(notes.map(note => note.getTicks().value())), [1024, 2048, 3072, 4096, 8192, 16384]);
  assert.deepEqual(plain(notes.map(note => note.isRest())), [false, true, false, false, false, false]);
  assert.equal(VexFlow.Dot.getDots(notes[2]).length, 1);
  assert.equal(notes[0].getKeyProps()[0].code, VexFlow.Glyphs.noteheadXBlack);
  assert.equal(notes[4].getKeyProps()[0].code, VexFlow.Glyphs.noteheadXHalf);
  assert.equal(notes[5].getKeyProps()[0].code, VexFlow.Glyphs.noteheadXWhole);
});

test('VexFlow beams span interior rests but stop at beat boundaries and notes', () => {
  const symbols = [false, true, false, true, true, false, false, true].map((hit, start) => ({
    start, duration: 1, hit, tieFromPrevious: false
  }));
  const notes = context.makeStaveNotes(symbols);
  const beams = context.makeBeams(symbols, notes);
  assert.equal(beams.length, 2);
  assert.deepEqual(plain(beams.map(beam => beam.getNotes().map(note => notes.indexOf(note)))), [
    [1, 2, 3], [4, 5, 6, 7]
  ]);
});

test('isolated notes next to multiple rests keep their flags', () => {
  for (const hits of [[true, false, false, false], [false, false, false, true], [false, true, false, false]]) {
    const symbols = hits.map((hit, start) => ({ start, duration: 1, hit, tieFromPrevious: false }));
    const notes = context.makeStaveNotes(symbols);
    assert.equal(context.makeBeams(symbols, notes).length, 0);
    assert.equal(notes.find(note => !note.isRest()).hasBeam(), false);
  }
});

test('beams do not extend into multiple rests at either end of a beat', () => {
  for (const [hits, expected] of [
    [[true, true, false, false], [0, 1]],
    [[false, false, true, true], [2, 3]]
  ]) {
    const symbols = hits.map((hit, start) => ({ start, duration: 1, hit, tieFromPrevious: false }));
    const notes = context.makeStaveNotes(symbols);
    const beams = context.makeBeams(symbols, notes);
    assert.equal(beams.length, 1);
    assert.deepEqual(plain(beams[0].getNotes().map(note => notes.indexOf(note))), expected);
  }
});

test('mixed eighth and sixteenth notes form one beam in a beat', () => {
  const symbols = [
    { start: 0, duration: 2, hit: true },
    { start: 2, duration: 1, hit: true },
    { start: 3, duration: 1, hit: true }
  ];
  const notes = context.makeStaveNotes(symbols);
  const beams = context.makeBeams(symbols, notes);
  assert.equal(beams.length, 1);
  assert.equal(beams[0].getBeamCount(), 2);
  assert.deepEqual(plain(beams[0].getNotes().map(note => notes.indexOf(note))), [0, 1, 2]);
});

test('notation preserves the attacks and duration of generated bars', () => {
  for (let trial = 0; trial < 1000; trial++) {
    const hits = Array.from({ length: 16 }, () => Math.random() < 0.4);
    const holds = Array.from({ length: 16 }, () => Math.random());
    const events = context.makeEvents(hits, holds);
    const symbols = context.notate(events);
    let position = 0;
    for (const symbol of symbols) {
      assert.equal(symbol.start, position);
      if (symbol.hit && !symbol.tieFromPrevious) assert.equal(hits[position], true);
      if (symbol.hit && symbol.tieFromPrevious) assert.equal(hits[position], false);
      if (!symbol.hit) {
        assert.ok(!hits.slice(position, position + symbol.duration).some(Boolean));
      }
      position += symbol.duration;
    }
    assert.equal(position, 16);
    assert.deepEqual(
      plain(symbols.filter(symbol => symbol.hit && !symbol.tieFromPrevious).map(symbol => symbol.start)),
      hits.flatMap((hit, i) => hit ? [i] : [])
    );
    for (const event of events) {
      const portions = symbols.filter(symbol => symbol.start >= event.start && symbol.start < event.start + event.duration);
      assert.equal(portions.reduce((sum, symbol) => sum + symbol.duration, 0), event.duration);
      assert.ok(portions.every(symbol => symbol.hit === event.hit));
    }
  }
});
