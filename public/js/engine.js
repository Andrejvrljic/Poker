/* Texas Hold'em (No-Limit) – Spielregeln, Handbewertung, Chips.
   Läuft im Browser (window.PokerEngine) und in Node (module.exports). */
(function (root) {
  'use strict';

  const RL = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K', 'A'];
  const RNAME = ['Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Bube', 'Dame', 'König', 'Ass'];
  const RPL = ['Zweien', 'Dreien', 'Vieren', 'Fünfen', 'Sechsen', 'Siebenen', 'Achten', 'Neunen', 'Zehnen', 'Buben', 'Damen', 'Könige', 'Asse'];
  const SUIT = ['♠', '♥', '♦', '♣'];
  const CAT = ['Höchste Karte', 'Ein Paar', 'Zwei Paare', 'Drilling', 'Straße', 'Flush', 'Full House', 'Vierling', 'Straight Flush', 'Royal Flush'];
  const rank = c => c >> 2;
  const suit = c => c & 3;

  function rnd(n) {
    const cr = root.crypto;
    if (cr && cr.getRandomValues) { const a = new Uint32Array(1); cr.getRandomValues(a); return a[0] % n; }
    return Math.floor(Math.random() * n);
  }
  function shuffledDeck() {
    const d = [];
    for (let i = 0; i < 52; i++) d.push(i);
    for (let i = 51; i > 0; i--) { const j = rnd(i + 1); const t = d[i]; d[i] = d[j]; d[j] = t; }
    return d;
  }

  /* ---------- Handbewertung ---------- */
  function describe(cat, tb) {
    switch (cat) {
      case 0: return 'Höchste Karte: ' + RNAME[tb[0]];
      case 1: return 'Paar ' + RPL[tb[0]];
      case 2: return 'Zwei Paare: ' + RPL[tb[0]] + ' & ' + RPL[tb[1]];
      case 3: return 'Drilling ' + RPL[tb[0]];
      case 4: return 'Straße bis ' + RNAME[tb[0]];
      case 5: return 'Flush, ' + RNAME[tb[0]] + ' hoch';
      case 6: return 'Full House: ' + RPL[tb[0]] + ' über ' + RPL[tb[1]];
      case 7: return 'Vierling ' + RPL[tb[0]];
      case 8: return 'Straight Flush bis ' + RNAME[tb[0]];
      default: return 'Royal Flush';
    }
  }

  // Bewertet bis zu 5 Karten. main = Karten, die die Hand bilden (werden markiert).
  function evalCards(cs) {
    const n = cs.length;
    const rs = cs.map(rank).sort((a, b) => b - a);
    const cnt = new Map();
    for (const r of rs) cnt.set(r, (cnt.get(r) || 0) + 1);
    const gr = Array.from(cnt).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const flush = n === 5 && cs.every(c => suit(c) === suit(cs[0]));
    let sh = -1;
    if (n === 5 && gr.length === 5) {
      if (rs[0] - rs[4] === 4) sh = rs[0];
      else if (rs[0] === 12 && rs[1] === 3) sh = 3; // A-2-3-4-5
    }
    const of = r => cs.filter(c => rank(c) === r);
    const g = gr.map(x => x[0]);
    let cat, tb, main;
    if (sh >= 0 && flush) { cat = sh === 12 ? 9 : 8; tb = [sh]; main = cs.slice(); }
    else if (gr[0][1] === 4) { cat = 7; tb = g; main = of(g[0]); }
    else if (gr[0][1] === 3 && gr[1] && gr[1][1] === 2) { cat = 6; tb = g; main = cs.slice(); }
    else if (flush) { cat = 5; tb = rs; main = cs.slice(); }
    else if (sh >= 0) { cat = 4; tb = [sh]; main = cs.slice(); }
    else if (gr[0][1] === 3) { cat = 3; tb = g; main = of(g[0]); }
    else if (gr[0][1] === 2 && gr[1] && gr[1][1] === 2) { cat = 2; tb = g; main = of(g[0]).concat(of(g[1])); }
    else if (gr[0][1] === 2) { cat = 1; tb = g; main = of(g[0]); }
    else { cat = 0; tb = rs; main = of(rs[0]).slice(0, 1); }
    let score = cat;
    for (let i = 0; i < 5; i++) score = score * 16 + (tb[i] !== undefined ? tb[i] : 0);
    return { cat, score, main, five: cs.slice(), name: CAT[cat], desc: describe(cat, tb) };
  }

  // Beste Hand aus 2–7 Karten.
  function best(cards) {
    if (!cards || cards.length === 0) return null;
    if (cards.length <= 5) return evalCards(cards);
    let top = null;
    const n = cards.length;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++)
      for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
        const r = evalCards([cards[a], cards[b], cards[c], cards[d], cards[e]]);
        if (!top || r.score > top.score) top = r;
      }
    return top;
  }

  /* ---------- Chips (Münzen) ---------- */
  // den: aufsteigende Werte, c: Anzahl je Wert (gleiche Reihenfolge)
  function val(den, c) { let s = 0; for (let i = 0; i < den.length; i++) s += den[i] * (c[i] || 0); return s; }
  function give(den, c, amt) {
    for (let j = den.length - 1; j >= 0; j--) { const n = Math.floor(amt / den[j]); c[j] += n; amt -= n * den[j]; }
    return amt;
  }
  function breakOne(den, c, k) {
    c[k]--;
    let a = den[k];
    for (let j = k - 1; j >= 0; j--) { const n = Math.floor(a / den[j]); c[j] += n; a -= n * den[j]; }
  }
  // Nimmt genau die gewünschten Münzen; wechselt größere automatisch. Mutiert c.
  function take(den, c, want) {
    for (let guard = 0; guard < 2000; guard++) {
      let j = -1;
      for (let i = den.length - 1; i >= 0; i--) if (c[i] < (want[i] || 0)) { j = i; break; }
      if (j < 0) { for (let i = 0; i < den.length; i++) c[i] -= (want[i] || 0); return true; }
      let k = -1;
      for (let i = j + 1; i < den.length; i++) if (c[i] > (want[i] || 0)) { k = i; break; }
      if (k < 0) return false;
      breakOne(den, c, k);
    }
    return false;
  }
  // Zahlt einen Betrag (Münzen werden passend gewählt, notfalls gewechselt). Mutiert c.
  function payAmount(den, c, amt) {
    if (amt <= 0) return den.map(() => 0);
    if (val(den, c) < amt) return null;
    for (let guard = 0; guard < 2000; guard++) {
      let rem = amt;
      const t = den.map(() => 0);
      for (let j = den.length - 1; j >= 0; j--) { const n = Math.min(c[j], Math.floor(rem / den[j])); t[j] = n; rem -= n * den[j]; }
      if (rem === 0) { for (let j = 0; j < den.length; j++) c[j] -= t[j]; return t; }
      let k = -1;
      for (let j = 1; j < den.length; j++) if (c[j] - t[j] > 0 && den[j] > rem) { k = j; break; }
      if (k < 0) for (let j = 1; j < den.length; j++) if (c[j] > 0) { k = j; break; }
      if (k < 0) return null;
      breakOne(den, c, k);
    }
    return null;
  }
  function breakdown(den, amt) { const c = den.map(() => 0); give(den, c, amt); return c; }

  /* ---------- Spielablauf ---------- */
  const clone = o => JSON.parse(JSON.stringify(o));
  const stackOf = (G, i) => val(G.cfg.den, G.P[i].ch);
  const isLive = p => p.st === 'in' || p.st === 'allin';
  function nextIdx(G, from, pred) {
    const n = G.P.length;
    for (let k = 1; k <= n; k++) { const j = (((from + k) % n) + n) % n; if (pred(G.P[j], j)) return j; }
    return -1;
  }
  function log(G, s) { G.log.push(s); if (G.log.length > 60) G.log.shift(); }

  // Freie Regel (Standard): setzen/erhöhen schon um die kleinste Münze.
  // Offizielle Regel (free:false): Mindesteinsatz = Big Blind, Mindesterhöhung = letzte Erhöhung.
  const isFree = G => G.cfg.free !== false;
  const minStep = G => (isFree(G) ? G.cfg.den[0] : G.cfg.bb);

  function newGame(cfg, players) {
    return {
      v: 1, ph: 'ready', hand: 0,
      cfg: { den: cfg.den.slice(), col: (cfg.col || []).slice(), sb: cfg.sb, bb: cfg.bb, ante: cfg.ante || 0, inc: cfg.inc || 0, free: cfg.free !== false },
      P: players.map(p => ({ id: p.id, name: p.name, ch: p.ch.slice(), bet: 0, tot: 0, st: 'in', acted: false, h: [], show: false, hn: '', last: '', lk: '' })),
      btn: -1, sbI: -1, bbI: -1, turn: -1, board: [], deck: [], curBet: 0, minR: 0, street: 0,
      res: null, log: [], us: -1, undo: null
    };
  }

  function pay(G, i, amt, ch, isBet) {
    const p = G.P[i];
    if (amt > 0) {
      if (ch) { if (!take(G.cfg.den, p.ch, ch)) return false; }
      else if (!payAmount(G.cfg.den, p.ch, amt)) return false;
    }
    p.tot += amt;
    if (isBet) p.bet += amt;
    if (stackOf(G, i) === 0 && isLive(p)) p.st = 'allin';
    return true;
  }

  function startHand(G) {
    const c = G.cfg;
    G.P.forEach((p, i) => {
      p.bet = 0; p.tot = 0; p.h = []; p.show = false; p.hn = ''; p.last = ''; p.lk = ''; p.acted = false;
      p.st = stackOf(G, i) > 0 ? 'in' : 'out';
    });
    const inP = p => p.st === 'in';
    const nAct = G.P.filter(inP).length;
    if (nAct < 2) { G.ph = 'over'; G.turn = -1; G.v++; return G; }
    G.hand++;
    if (G.nextCfg) { Object.assign(c, G.nextCfg); G.nextCfg = null; log(G, 'Neue Blinds: ' + c.sb + ' / ' + c.bb + (c.ante ? ' · Ante ' + c.ante : '')); }
    if (c.inc > 0 && G.hand > 1 && (G.hand - 1) % c.inc === 0) {
      c.sb *= 2; c.bb *= 2;
      log(G, 'Blinds steigen auf ' + c.sb + ' / ' + c.bb);
    }
    if (G.btn < 0) {
      const ids = G.P.map((p, i) => i).filter(i => G.P[i].st === 'in');
      G.btn = ids[rnd(ids.length)];
    } else G.btn = nextIdx(G, G.btn, inP);
    if (nAct === 2) { G.sbI = G.btn; G.bbI = nextIdx(G, G.btn, inP); }
    else { G.sbI = nextIdx(G, G.btn, inP); G.bbI = nextIdx(G, G.sbI, inP); }
    G.deck = shuffledDeck(); G.board = []; G.street = 0; G.res = null; G.us = -1; G.undo = null;
    for (let r = 0; r < 2; r++) {
      let i = G.btn;
      for (let k = 0; k < nAct; k++) { i = nextIdx(G, i, inP); G.P[i].h.push(G.deck.pop()); }
    }
    log(G, '— Hand ' + G.hand + ' · Blinds ' + c.sb + '/' + c.bb + ' —');
    if (c.ante > 0) G.P.forEach((p, i) => { if (p.st === 'in') pay(G, i, Math.min(c.ante, stackOf(G, i)), null, false); });
    const post = (i, amt, tag) => {
      const p = G.P[i];
      const a = Math.min(amt, stackOf(G, i));
      pay(G, i, a, null, true);
      p.last = tag + ' ' + a; p.lk = 'blind';
      log(G, p.name + ': ' + tag + ' ' + a);
    };
    post(G.sbI, c.sb, 'Small Blind');
    post(G.bbI, c.bb, 'Big Blind');
    G.curBet = c.bb; G.minR = minStep(G); G.ph = 'play'; G.la = null;
    G.turn = G.bbI;
    advance(G);
    G.v++;
    return G;
  }

  function dealStreet(G) {
    G.street++;
    G.deck.pop(); // Burn-Karte
    const n = G.street === 1 ? 3 : 1;
    for (let k = 0; k < n; k++) G.board.push(G.deck.pop());
    log(G, (G.street === 1 ? 'Flop' : G.street === 2 ? 'Turn' : 'River') + ': ' + G.board.map(cardText).join(' '));
  }

  function advance(G) {
    const live = [];
    G.P.forEach((p, i) => { if (isLive(p)) live.push(i); });
    if (live.length === 1) return winByFold(G, live[0]);
    const canAct = live.filter(i => G.P[i].st === 'in');
    const need = j => G.P[j].st === 'in' && (G.P[j].bet < G.curBet || (!G.P[j].acted && canAct.length > 1));
    const nx = nextIdx(G, G.turn, (p, j) => need(j));
    if (nx >= 0) { G.turn = nx; return; }
    // Setzrunde beendet
    G.P.forEach(p => { p.bet = 0; if (p.st === 'in') { p.acted = false; p.last = ''; p.lk = ''; } });
    G.curBet = 0; G.minR = minStep(G);
    if (G.street >= 3) return showdown(G);
    dealStreet(G);
    if (canAct.length <= 1) {
      G.runout = true;
      while (G.street < 3) dealStreet(G);
      return showdown(G);
    }
    G.turn = nextIdx(G, G.btn, (p, j) => need(j));
  }

  function splitPot(G, amt, winners) {
    const unit = G.cfg.den[0];
    const order = [];
    let i = G.btn;
    for (let k = 0; k < G.P.length; k++) { i = nextIdx(G, i, () => true); if (winners.indexOf(i) >= 0) order.push(i); }
    const share = Math.floor(amt / unit / order.length) * unit;
    let rest = amt - share * order.length;
    const out = {};
    order.forEach(w => { out[w] = share; });
    for (let k = 0; rest > 0; k = (k + 1) % order.length) { out[order[k]] += unit; rest -= unit; }
    return out;
  }

  function endHand(G) {
    G.ph = 'end'; G.turn = -1; G.us = -1; G.undo = null;
    G.P.forEach(p => { p.bet = 0; });
    const alive = G.P.filter((p, i) => stackOf(G, i) > 0);
    if (alive.length < 2) { G.res.over = 1; log(G, (alive[0] ? alive[0].name : '?') + ' gewinnt das Spiel!'); }
  }

  function winByFold(G, w) {
    const amt = G.P.reduce((s, p) => s + p.tot, 0);
    give(G.cfg.den, G.P[w].ch, amt);
    G.res = { sd: 0, pots: [{ a: amt, w: [w], n: '' }] };
    log(G, G.P[w].name + ' gewinnt ' + amt + ' (alle anderen ausgestiegen)');
    endHand(G);
  }

  function showdown(G) {
    G.street = 4; G.turn = -1;
    const sc = {};
    G.P.forEach((p, i) => {
      if (!isLive(p)) return;
      const b = best(p.h.concat(G.board));
      p.show = true; p.hn = b.desc; sc[i] = b.score;
    });
    // Haupt- und Nebenpots
    const liveIdx = Object.keys(sc).map(Number);
    const levels = Array.from(new Set(liveIdx.map(i => G.P[i].tot))).sort((a, b) => a - b);
    const pots = [];
    let prev = 0;
    levels.forEach(L => {
      let a = 0;
      G.P.forEach(p => { a += Math.max(0, Math.min(p.tot, L) - Math.min(p.tot, prev)); });
      const el = liveIdx.filter(i => G.P[i].tot >= L);
      if (a > 0) {
        const last = pots[pots.length - 1];
        if (last && last.el.join() === el.join()) last.a += a; else pots.push({ a, el });
      }
      prev = L;
    });
    let extra = 0;
    G.P.forEach(p => { extra += Math.max(0, p.tot - prev); });
    if (extra && pots.length) pots[pots.length - 1].a += extra;
    G.res = { sd: 1, pots: [] };
    pots.forEach((pt, k) => {
      const top = Math.max.apply(null, pt.el.map(i => sc[i]));
      const win = pt.el.filter(i => sc[i] === top);
      const parts = splitPot(G, pt.a, win);
      Object.keys(parts).forEach(w => give(G.cfg.den, G.P[w].ch, parts[w]));
      const ret = pt.el.length === 1;
      G.res.pots.push({ a: pt.a, w: win, n: ret ? '' : G.P[win[0]].hn, r: ret ? 1 : 0 });
      const label = ret ? 'bekommt zurück' : (k === 0 ? 'gewinnt' : 'gewinnt Nebenpot');
      log(G, win.map(i => G.P[i].name).join(' & ') + ' ' + label + ' ' + pt.a + (ret ? '' : ' mit ' + G.P[win[0]].hn));
    });
    // Nur Gewinner decken auf, Verlierer bleiben verdeckt (Muck).
    const shown = new Set();
    G.res.pots.forEach(pt => { if (!pt.r) pt.w.forEach(w => shown.add(w)); });
    G.P.forEach((p, i) => { if (!shown.has(i)) { p.show = false; p.hn = ''; } });
    endHand(G);
  }

  function canRaise(G, i) {
    const p = G.P[i];
    return G.ph === 'play' && G.turn === i && !p.acted && stackOf(G, i) > G.curBet - p.bet;
  }

  // Aktion ausführen. a = {t:'fold'|'check'|'call'|'allin'|'put', ch?:[...], amt?:n}
  function act(G, i, a) {
    if (G.ph !== 'play' || G.turn !== i) return 'Du bist nicht am Zug.';
    const p = G.P[i], den = G.cfg.den, s = stackOf(G, i), toCall = Math.max(0, G.curBet - p.bet);
    let amt = 0, ch = null, label = '', kind = '', by = 0;
    const before = G.curBet;
    const t = a.t;
    if (t === 'fold') { p.st = 'fold'; label = 'Fold'; kind = 'fold'; }
    else if (t === 'check') { if (toCall > 0) return 'Check nicht möglich – es liegt ein Einsatz.'; label = 'Check'; kind = 'check'; }
    else if (t === 'call') { if (toCall <= 0) return 'Nichts zum Mitgehen.'; amt = Math.min(toCall, s); }
    else if (t === 'allin') { amt = p.acted ? Math.min(toCall, s) : s; if (amt <= 0) return 'Nichts zu setzen.'; }
    else if (t === 'put') {
      if (Array.isArray(a.ch)) {
        ch = den.map((d, k) => Math.max(0, Math.floor(+a.ch[k] || 0)));
        amt = val(den, ch);
      } else amt = Math.floor(+a.amt || 0);
      if (amt === 0) {
        if (toCall > 0) return 'Lege Münzen auf den Tisch oder steige aus.';
        label = 'Check'; kind = 'check';
      }
    } else return 'Unbekannte Aktion.';
    if (amt > 0) {
      if (amt > s) return 'So viele Chips hast du nicht.';
      const nb = p.bet + amt, allin = amt === s;
      if (nb < G.curBet && !allin) return 'Zum Mitgehen fehlen noch ' + (G.curBet - nb) + '.';
      if (nb > G.curBet) {
        const rs = nb - G.curBet;
        if (p.acted) return 'Erhöhen ist hier nicht erlaubt (nur Mitgehen oder Aussteigen).';
        if (rs < G.minR && !allin) return 'Mindestens auf ' + (G.curBet + G.minR) + ' erhöhen.';
        if (ch) { const test = p.ch.slice(); if (!take(den, test, ch)) return 'Diese Münzen hast du nicht.'; }
        if (rs >= G.minR) { if (!isFree(G)) G.minR = rs; G.P.forEach((q, j) => { if (j !== i && q.st === 'in') q.acted = false; }); }
        by = nb - G.curBet;
        kind = allin ? 'allin' : (G.curBet === 0 ? 'bet' : 'raise');
        label = allin ? 'All-In ' + nb : (G.curBet === 0 ? 'Bet ' + nb : 'Raise auf ' + nb + ' (+' + by + ')');
        G.curBet = nb;
      } else {
        if (ch) { const test = p.ch.slice(); if (!take(den, test, ch)) return 'Diese Münzen hast du nicht.'; }
        kind = allin ? 'allin' : 'call';
        label = allin ? 'All-In ' + nb : 'Call ' + amt;
      }
      pay(G, i, amt, ch, true);
    }
    p.acted = true; p.last = label; p.lk = kind;
    G.la = { i, k: kind, amt, to: p.bet, by, from: before, s: G.street };
    log(G, p.name + ': ' + label);
    advance(G);
    return null;
  }

  // Aktion mit Rückgängig-Möglichkeit. Gibt {G, err} zurück.
  function apply(G, i, a) {
    if (a.t === 'undo') {
      if (!G.undo || G.undo.seat !== i) return { G, err: 'Rückgängig ist nicht mehr möglich.' };
      const back = G.undo.snap;
      back.v = G.v + 1; back.us = -1; back.undo = null;
      back.log = G.log.slice(); log(back, G.P[i].name + ' nimmt die Aktion zurück');
      return { G: back, err: null };
    }
    if (a.t === 'next') {
      if (G.ph !== 'end' && G.ph !== 'ready') return { G, err: 'Die Hand läuft noch.' };
      if (G.res && G.res.over) return { G, err: 'Das Spiel ist vorbei.' };
      startHand(G);
      return { G, err: null };
    }
    const snap = clone(Object.assign({}, G, { undo: null }));
    const st = G.street, hd = G.hand;
    const err = act(G, i, a);
    if (err) return { G, err };
    if (G.ph === 'play' && G.street === st && G.hand === hd && a.t !== 'fold') { G.undo = { seat: i, snap }; G.us = i; }
    else { G.undo = null; G.us = -1; }
    G.v++;
    return { G, err: null };
  }

  function addChips(G, i, ch) {
    const p = G.P[i];
    ch.forEach((n, k) => { p.ch[k] += Math.max(0, Math.floor(n || 0)); });
    log(G, p.name + ' bekommt ' + val(G.cfg.den, ch) + ' Chips nachgekauft');
    if (G.res) delete G.res.over;
    G.v++;
  }

  function cardText(c) { return RL[rank(c)] + SUIT[suit(c)]; }

  const api = {
    RL, RNAME, SUIT, CAT, rank, suit, best, evalCards, val, give, take, payAmount, breakdown,
    newGame, startHand, act, apply, canRaise, stackOf, addChips, cardText, isLive, clone
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PokerEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
