const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const script = readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const score = { appendChild() {}, querySelectorAll: () => [] };
const controls = {
  score,
  difficulty: { value: '35', addEventListener() {} },
  'difficulty-value': {},
  generate: { addEventListener() {} }
};
const context = vm.createContext({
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

test('mixed eighth and sixteenth notes have the correct beams and flags', () => {
  const drawn = [];
  const original = context.element;
  context.element = (name, attributes) => drawn.push({ name, ...attributes });
  try {
    context.beamGroup([
      { x: 10, duration: 2 },
      { x: 38, duration: 1 },
      { x: 52, duration: 1 }
    ], 100);
    assert.deepEqual(plain(drawn), [
      { name: 'rect', x: 14, y: 60, width: 42, height: 3, class: 'beam' },
      { name: 'rect', x: 42, y: 67, width: 14, height: 3, class: 'beam' }
    ]);
    drawn.length = 0;
    context.beamGroup([{ x: 10, duration: 1 }, { x: 24, duration: 2 }], 100);
    assert.equal(drawn[1].width, 6);
    drawn.length = 0;
    context.beamGroup([{ x: 10, duration: 2 }], 100);
    assert.equal(drawn.length, 1);
    context.beamGroup([{ x: 10, duration: 1 }], 100);
    assert.equal(drawn.length, 3);
  } finally {
    context.element = original;
  }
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
