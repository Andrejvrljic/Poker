/* Tests der Spielregeln: node tests/engine.test.js */
const assert = require('assert');
const E = require('../public/js/engine.js');
const c = s => '23456789TJQKA'.indexOf(s[0]) * 4 + 'shdc'.indexOf(s[1]);
const H = s => s.split(' ').map(c);
const den = [1, 5, 25, 100, 500];

// Handbewertung
[['As Ks Qs Js Ts 2d 3c', 'Royal Flush'], ['9h 8h 7h 6h 5h Ad Ac', 'Straight Flush'], ['Ah 2d 3c 4s 5h Kd Kc', 'Straße'],
 ['Ah Ad Ac As 5h Kd Kc', 'Vierling'], ['Ah Ad Ac Ks Kh 2d 3c', 'Full House'], ['2h 7h 9h Jh Kh Ad Ac', 'Flush'],
 ['Ah Ad 2c 2s 5h 9d Kc', 'Zwei Paare'], ['Ah Ad Ac 2s 5h 9d Kc', 'Drilling'], ['Ah Ad 3c 2s 5h 9d Kc', 'Ein Paar'],
 ['Ah Jd 3c 2s 5h 9d Kc', 'Höchste Karte'], ['Qs Qd', 'Ein Paar']
].forEach(([h, n]) => assert.strictEqual(E.best(H(h)).name, n, h));
const sc = h => E.best(H(h)).score;
assert(sc('Ah Ad Kc Qs 5h 9d 2c') > sc('Ah Ad Kc Js 5h 9d 2c'), 'Beikarte');
assert(sc('2h 3d 4c 5s 6h Kd Qc') > sc('Ah 2d 3c 4s 5h Kd Qc'), 'Wheel ist kleinste Straße');

// Münzen wechseln
let ch = [0, 0, 0, 0, 1];
assert.deepStrictEqual(E.payAmount(den, ch, 7), [2, 1, 0, 0, 0]);
assert.strictEqual(E.val(den, ch), 493);
ch = [0, 0, 0, 1, 0];
assert(E.take(den, ch, [0, 3, 0, 0, 0]));
assert.strictEqual(E.val(den, ch), 85);

// Heads-up: Dealer ist Small Blind und beginnt vor dem Flop, Big Blind hat Option
const mk = chs => E.newGame({ den, sb: 5, bb: 10 }, chs.map((x, i) => ({ id: 'p' + i, name: 'P' + i, ch: x })));
let G = mk([[0, 0, 0, 10, 0], [0, 0, 0, 10, 0]]); E.startHand(G);
assert.strictEqual(G.sbI, G.btn); assert.strictEqual(G.turn, G.btn);
G = E.apply(G, G.turn, { t: 'call' }).G;
assert.strictEqual(G.turn, G.bbI); assert.strictEqual(G.street, 0);
G = E.apply(G, G.turn, { t: 'check' }).G;
assert.strictEqual(G.street, 1); assert.strictEqual(G.turn, G.bbI);
// Rückgängig
const who = G.turn;
G = E.apply(G, who, { t: 'put', ch: [0, 4, 0, 0, 0] }).G;
assert.strictEqual(G.curBet, 20); assert.strictEqual(G.us, who);
G = E.apply(G, who, { t: 'undo' }).G;
assert.strictEqual(G.curBet, 0); assert.strictEqual(G.turn, who);

// Nebenpot
G = mk([[0, 0, 0, 1, 0], [0, 0, 0, 5, 0], [0, 0, 0, 5, 0]]); E.startHand(G);
for (let k = 0; G.ph === 'play' && k < 20; k++) { let r = E.apply(G, G.turn, { t: 'allin' }); if (r.err) r = E.apply(G, G.turn, { t: 'call' }); G = r.G; }
assert.deepStrictEqual(G.res.pots.map(p => p.a), [300, 800]);

// Zufallspartien: keine Chips dürfen verschwinden
for (let k = 0; k < 300; k++) {
  const n = 2 + k % 5;
  const counts = [[10, 8, 6, 3, 1], [3, 2, 1, 0, 0], [20, 5, 0, 2, 0], [1, 1, 1, 1, 1], [0, 0, 0, 0, 2], [10, 8, 6, 3, 1]];
  G = E.newGame({ den, sb: 5, bb: 10, ante: k % 3 ? 0 : 1, inc: k % 2 ? 5 : 0 }, Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, ch: counts[i] })));
  const T = G.P.reduce((s, p, i) => s + E.stackOf(G, i), 0);
  E.startHand(G);
  for (let step = 0; step < 3000 && G.ph !== 'over'; step++) {
    if (G.ph === 'end') { if (G.res.over) break; G = E.apply(G, 0, { t: 'next' }).G; continue; }
    const i = G.turn, p = G.P[i], toCall = G.curBet - p.bet, x = Math.random();
    let a = x < 0.12 ? { t: 'fold' } : x < 0.5 ? { t: toCall > 0 ? 'call' : 'check' } : x < 0.58 ? { t: 'allin' } : x < 0.66 ? { t: 'undo' } : { t: 'put', amt: Math.min(toCall + G.minR, E.stackOf(G, i)) };
    let r = E.apply(G, i, a);
    if (r.err) r = E.apply(G, i, { t: toCall > 0 ? 'call' : 'check' });
    assert(!r.err, r.err);
    G = r.G;
    const tot = G.P.reduce((s, q, j) => s + E.stackOf(G, j) + (G.ph === 'play' ? q.tot : 0), 0);
    assert.strictEqual(tot, T, 'Chips verloren');
    assert(G.P.every(q => q.ch.every(v => v >= 0)), 'negative Münzen');
  }
}
console.log('Alle Tests bestanden.');

// Beim Showdown decken nur Gewinner auf
{
  let g = E.newGame({ den, sb: 5, bb: 10 }, [0, 1].map(i => ({ id: 'p' + i, name: 'P' + i, ch: [0, 0, 0, 10, 0] })));
  E.startHand(g);
  for (let k = 0; g.ph === 'play' && k < 20; k++) { let r = E.apply(g, g.turn, { t: 'check' }); if (r.err) r = E.apply(g, g.turn, { t: 'call' }); g = r.G; }
  const winners = new Set(); g.res.pots.forEach(pt => pt.w.forEach(w => winners.add(w)));
  g.P.forEach((p, i) => assert.strictEqual(p.show, winners.has(i), 'nur Gewinner zeigen'));
  console.log('Showdown-Test bestanden.');
}

// Freie Regel: nach dem Flop reicht die kleinste Münze zum Setzen und zum Erhöhen
{
  const d10 = [10, 50, 100, 500];
  let g = E.newGame({ den: d10, sb: 10, bb: 20 }, [0, 1].map(i => ({ id: 'p' + i, name: 'P' + i, ch: [10, 10, 10, 2] })));
  E.startHand(g);
  g = E.apply(g, g.turn, { t: 'call' }).G; g = E.apply(g, g.turn, { t: 'check' }).G; // Flop
  assert.strictEqual(g.street, 1);
  let r = E.apply(g, g.turn, { t: 'put', ch: [1, 0, 0, 0] }); assert(!r.err, r.err); g = r.G; // setzt 10
  r = E.apply(g, g.turn, { t: 'put', ch: [2, 0, 0, 0] }); assert(!r.err, r.err); g = r.G;   // erhöht auf 20
  assert.strictEqual(g.curBet, 20);
  // 500 gesetzt -> Gegner darf auf 510 erhöhen
  g = E.apply(g, g.turn, { t: 'put', ch: [1, 0, 0, 1] }).G; // 10 + 500 = auf 520
  r = E.apply(g, g.turn, { t: 'put', ch: [1, 0, 0, 1] }); assert(!r.err, r.err); // mitgehen 500 + 10 mehr
  assert.strictEqual(r.G.curBet, 530);
  console.log('Freie-Regel-Test bestanden.');
}
// Offizielle Regel bleibt verfügbar
{
  let g = E.newGame({ den, sb: 5, bb: 10, free: false }, [0, 1].map(i => ({ id: 'p' + i, name: 'P' + i, ch: [0, 0, 0, 10, 0] })));
  E.startHand(g);
  g = E.apply(g, g.turn, { t: 'call' }).G; g = E.apply(g, g.turn, { t: 'check' }).G;
  assert(E.apply(E.clone(g), g.turn, { t: 'put', ch: [5, 0, 0, 0, 0] }).err, 'Einsatz unter Big Blind muss verboten sein');
  console.log('Offizielle-Regel-Test bestanden.');
}
// Letzte Aktion (für die Anzeige Check / Call / Raise / Fold)
{
  const d10 = [10, 50, 100, 500];
  let g = E.newGame({ den: d10, sb: 10, bb: 20 }, [0, 1].map(i => ({ id: 'p' + i, name: 'P' + i, ch: [10, 10, 10, 2] })));
  E.startHand(g);
  assert.strictEqual(g.la, null);
  const a = g.turn;
  g = E.apply(g, a, { t: 'call' }).G; assert.deepStrictEqual([g.la.i, g.la.k, g.la.amt], [a, 'call', 10]);
  g = E.apply(g, g.turn, { t: 'check' }).G; assert.strictEqual(g.la.k, 'check');
  g = E.apply(g, g.turn, { t: 'put', ch: [0, 1, 0, 0] }).G; assert.deepStrictEqual([g.la.k, g.la.to], ['bet', 50]);
  g = E.apply(g, g.turn, { t: 'put', ch: [0, 1, 1, 0] }).G; assert.deepStrictEqual([g.la.k, g.la.to, g.la.by, g.la.from], ['raise', 150, 100, 50]);
  assert.strictEqual(g.P[g.la.i].lk, 'raise');
  g = E.apply(g, g.turn, { t: 'fold' }).G; assert.strictEqual(g.la.k, 'fold');
  console.log('Aktions-Anzeige-Test bestanden.');
}
