'use strict';
const fs = require('fs');
const path = require('path');

const jsonFile = path.resolve(__dirname, '../data/sergey-analysis-results.json');
const raw = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));

function extractAllMoments(data) {
  const moments = [];
  function walk(obj, pathParts) {
    if (obj && obj.criticalMoments) {
      const label = pathParts.join(' / ') + (obj.opponent ? ' vs ' + obj.opponent : '');
      for (const m of obj.criticalMoments) {
        moments.push({
          game:          label,
          moveNum:       m.moveNum,
          san:           m.san,
          bestMove:      m.bestMove,
          cpl:           Math.abs(m.cpl || 0),
          classification: m.classification,
          evalBefore:    parseFloat(m.evalBefore),
          evalAfter:     parseFloat(m.evalAfter),
          evalBeforeRaw: m.evalBefore,
          evalAfterRaw:  m.evalAfter,
          prColor:       obj.prColor,
          prResult:      obj.prResult,
          oppElo:        obj.oppElo,
          prAccuracy:    obj.prAccuracy,
          eco:           obj.eco,
        });
      }
    } else if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'object' && !Array.isArray(v)) walk(v, [...pathParts, k]);
      }
    }
  }
  walk(data, []);
  return moments;
}

function countGames(data) {
  const games = [];
  function walk(obj, pathParts) {
    if (obj && obj.criticalMoments !== undefined && obj.prAccuracy !== undefined) {
      const label = pathParts.join(' / ') + (obj.opponent ? ' vs ' + obj.opponent : '');
      games.push({
        label, color: obj.prColor, result: obj.prResult,
        acc: obj.prAccuracy, oppElo: obj.oppElo, eco: obj.eco,
        skipped: obj.skipped,
      });
    } else if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'object' && !Array.isArray(v)) walk(v, [...pathParts, k]);
      }
    }
  }
  walk(data, []);
  return games;
}

const moments = extractAllMoments(raw);
const games   = countGames(raw);

const blunders = moments.filter(m => m.classification === 'blunder');
const mistakes = moments.filter(m => m.classification === 'mistake');

console.log(`\n${'═'.repeat(60)}`);
console.log(`WEAKNESS ANALYSIS — Sergey Lazarev`);
console.log(`Mode: opponent-exploitation`);
console.log(`Source: ${games.length} games from sergey-analysis-results.json`);
console.log(`Total critical moments: ${moments.length}`);
console.log(`Blunders: ${blunders.length} | Mistakes: ${mistakes.length}`);
console.log(`${'═'.repeat(60)}\n`);

console.log('--- All games ---');
games.forEach(g => {
  const skip = g.skipped ? ` [SKIPPED: ${g.skipped}]` : '';
  console.log(`  ${g.label} | color=${g.color} result=${g.result} acc=${g.acc} eco=${g.eco} oppElo=${g.oppElo}${skip}`);
});

// ─── Pattern C — decisive blunders (position flipped) ───────────────────────
const patC = moments.filter(m =>
  !isNaN(m.evalBefore) && !isNaN(m.evalAfter) &&
  m.evalBefore > 0.5 && m.evalAfter < -0.5
);
const patCCorrW = patC.filter(m => m.prColor === 'white');
const patCCorrB = patC.filter(m => m.prColor === 'black');
const patCOutcome = { win: 0, draw: 0, loss: 0, '?': 0 };
patC.forEach(m => { patCOutcome[m.prResult || '?'] = (patCOutcome[m.prResult || '?'] || 0) + 1; });
const patCPhase = { opening: 0, transition: 0, middlegame: 0, endgame: 0 };
patC.forEach(m => {
  if (m.moveNum <= 15) patCPhase.opening++;
  else if (m.moveNum <= 28) patCPhase.transition++;
  else if (m.moveNum <= 40) patCPhase.middlegame++;
  else patCPhase.endgame++;
});
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN C — Decisive blunders (${patC.length} instances in ${new Set(patC.map(m=>m.game)).size} games)`);
console.log(`  Color split: [W: ${patCCorrW.length} | B: ${patCCorrB.length}]`);
console.log(`  Outcome: [wins: ${patCOutcome.win} | draws: ${patCOutcome.draw} | losses: ${patCOutcome.loss}]`);
console.log(`  Phase: [opening: ${patCPhase.opening} | transition: ${patCPhase.transition} | middlegame: ${patCPhase.middlegame} | endgame: ${patCPhase.endgame}]`);
patC.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} played=${m.san} best=${m.bestMove} eval=${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}] [${m.prColor}] ${m.eco}`));

// ─── Pattern A — Greek gift (Bxh7+/Bxh2+) ──────────────────────────────────
const patA = moments.filter(m => m.bestMove && (m.bestMove.includes('h7') || m.bestMove.includes('h2')));
const patAOutcome = { win: 0, draw: 0, loss: 0, '?': 0 };
patA.forEach(m => { patAOutcome[m.prResult || '?'] = (patAOutcome[m.prResult || '?'] || 0) + 1; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN A — Greek gift / h-file (${patA.length} instances)`);
console.log(`  Outcome: [wins: ${patAOutcome.win} | draws: ${patAOutcome.draw} | losses: ${patAOutcome.loss}]`);
patA.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} played=${m.san} best=${m.bestMove} eval=${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}]`));

// ─── Pattern B — missed forcing check ───────────────────────────────────────
const patB = moments.filter(m =>
  m.bestMove && m.bestMove.endsWith('+') &&
  !(m.san && m.san.endsWith('+')) && m.cpl >= 150
);
const patBOutcome = { win: 0, draw: 0, loss: 0, '?': 0 };
patB.forEach(m => { patBOutcome[m.prResult || '?'] = (patBOutcome[m.prResult || '?'] || 0) + 1; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN B — Missed forcing check (${patB.length} instances)`);
console.log(`  Outcome: [wins: ${patBOutcome.win} | draws: ${patBOutcome.draw} | losses: ${patBOutcome.loss}]`);
patB.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} played=${m.san} best=${m.bestMove} eval=${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}] [${m.prColor}]`));

// ─── Pattern D — won-position collapse (non-decisive) ───────────────────────
const patD = moments.filter(m =>
  m.classification === 'blunder' &&
  !isNaN(m.evalBefore) && m.evalBefore >= 4.0 &&
  !isNaN(m.evalAfter) && m.evalAfter >= -0.5
);
const patDOutcome = { win: 0, draw: 0, loss: 0, '?': 0 };
patD.forEach(m => { patDOutcome[m.prResult || '?'] = (patDOutcome[m.prResult || '?'] || 0) + 1; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN D — Won-position collapse (${patD.length} instances)`);
console.log(`  Outcome: [wins: ${patDOutcome.win} | draws: ${patDOutcome.draw} | losses: ${patDOutcome.loss}]`);
patD.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} played=${m.san} best=${m.bestMove} eval=${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}]`));

// ─── Pattern E — king navigation errors ─────────────────────────────────────
const patE = moments.filter(m => m.san && m.san.startsWith('K') && m.cpl >= 300);
const patEOutcome = { win: 0, draw: 0, loss: 0, '?': 0 };
patE.forEach(m => { patEOutcome[m.prResult || '?'] = (patEOutcome[m.prResult || '?'] || 0) + 1; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN E — King navigation errors (${patE.length} instances)`);
console.log(`  Outcome: [wins: ${patEOutcome.win} | draws: ${patEOutcome.draw} | losses: ${patEOutcome.loss}]`);
patE.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} played=${m.san} best=${m.bestMove} eval=${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}]`));

// ─── Pattern F — preparation boundary (moves 12–28, equal position) ─────────
const patF = moments.filter(m =>
  m.moveNum >= 12 && m.moveNum <= 28 &&
  (m.classification === 'blunder' || m.classification === 'mistake') &&
  !isNaN(m.evalBefore) && m.evalBefore > -1.5 && m.evalBefore < 1.5
);
const patFOutcome = { win: 0, draw: 0, loss: 0, '?': 0 };
patF.forEach(m => { patFOutcome[m.prResult || '?'] = (patFOutcome[m.prResult || '?'] || 0) + 1; });
const patFPhase = { 'opening(12-15)': 0, 'transition(16-28)': 0 };
patF.forEach(m => { if (m.moveNum <= 15) patFPhase['opening(12-15)']++; else patFPhase['transition(16-28)']++; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN F — Preparation boundary errors (${patF.length} instances, moves 12–28, equal pos)`);
console.log(`  Outcome: [wins: ${patFOutcome.win} | draws: ${patFOutcome.draw} | losses: ${patFOutcome.loss}]`);
console.log(`  Phase: ${JSON.stringify(patFPhase)}`);
patF.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} played=${m.san} best=${m.bestMove} eval=${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}] [${m.prColor}]`));

// ─── Pattern G — R/Q errors in equal positions ───────────────────────────────
const patG = moments.filter(m =>
  m.san && (m.san.startsWith('R') || m.san.startsWith('Q')) &&
  !isNaN(m.evalBefore) && m.evalBefore > -1.5 && m.evalBefore < 2.0 &&
  (m.classification === 'blunder' || m.classification === 'mistake') &&
  m.cpl >= 150
);
const patGOutcome = { win: 0, draw: 0, loss: 0, '?': 0 };
patG.forEach(m => { patGOutcome[m.prResult || '?'] = (patGOutcome[m.prResult || '?'] || 0) + 1; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN G — R/Q errors in equal positions (${patG.length} instances)`);
console.log(`  Outcome: [wins: ${patGOutcome.win} | draws: ${patGOutcome.draw} | losses: ${patGOutcome.loss}]`);
patG.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} played=${m.san} best=${m.bestMove} eval=${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}] [${m.prColor}]`));

// ─── Pattern H — kingside pawn structure errors ───────────────────────────────
const patH = moments.filter(m =>
  m.san && /^[fgh]/.test(m.san) && !m.san.includes('x') &&
  !isNaN(m.evalBefore) && m.evalBefore > -1.0 && m.evalBefore < 2.0 &&
  m.cpl >= 150 && m.moveNum <= 40
);
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN H — Kingside pawn errors (${patH.length} instances)`);
patH.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} played=${m.san} best=${m.bestMove} eval=${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}]`));

// ─── Summary stats ────────────────────────────────────────────────────────────
const wonPosBlunders = blunders.filter(m => !isNaN(m.evalBefore) && m.evalBefore >= 4.0);
const decisiveBlunders = moments.filter(m =>
  !isNaN(m.evalBefore) && !isNaN(m.evalAfter) &&
  m.evalBefore > 0.5 && m.evalAfter < -0.5
);
console.log(`\n${'═'.repeat(60)}`);
console.log(`STATS: ${games.length} games · ${blunders.length} blunders (${decisiveBlunders.length} decisive) · ${wonPosBlunders.length} won-position blunders (eval ≥ +4)`);
console.log(`Pattern summary: C=${patC.length} decisive | A=${patA.length} greek | B=${patB.length} missed-check | D=${patD.length} won-collapse | E=${patE.length} king | F=${patF.length} prep-boundary | G=${patG.length} RQ-equal | H=${patH.length} ks-pawn`);
console.log(`${'═'.repeat(60)}`);
