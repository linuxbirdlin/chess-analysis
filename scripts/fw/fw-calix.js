'use strict';
const fs = require('fs');
const path = require('path');

const jsonFile = path.resolve(__dirname, '../data/calix-analysis-results.json');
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
console.log(`WEAKNESS ANALYSIS — Marchand, Calix`);
console.log(`Mode: opponent-exploitation`);
console.log(`Source: ${games.length} games from calix-analysis-results.json`);
console.log(`Total critical moments: ${moments.length}`);
console.log(`Blunders: ${blunders.length} | Mistakes: ${mistakes.length}`);
console.log(`${'═'.repeat(60)}\n`);

console.log('--- All games ---');
games.forEach(g => {
  const skip = g.skipped ? ` [SKIPPED: ${g.skipped}]` : '';
  console.log(`  ${g.label} | color=${g.color} result=${g.result} acc=${g.acc} eco=${g.eco} oppElo=${g.oppElo}${skip}`);
});

// ─── Pattern C — decisive blunders ──────────────────────────────────────────
const patC = moments.filter(m =>
  !isNaN(m.evalBefore) && !isNaN(m.evalAfter) &&
  m.evalBefore > 0.5 && m.evalAfter < -0.5
);
const patCW = patC.filter(m => m.prColor === 'white');
const patCB = patC.filter(m => m.prColor === 'black');
const patCOut = { win:0, draw:0, loss:0, '?':0 };
patC.forEach(m => { patCOut[m.prResult||'?'] = (patCOut[m.prResult||'?']||0)+1; });
const patCPhase = { opening:0, transition:0, middlegame:0, endgame:0 };
patC.forEach(m => {
  if (m.moveNum<=15) patCPhase.opening++;
  else if (m.moveNum<=28) patCPhase.transition++;
  else if (m.moveNum<=40) patCPhase.middlegame++;
  else patCPhase.endgame++;
});
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN C — Decisive blunders (${patC.length} in ${new Set(patC.map(m=>m.game)).size} games)`);
console.log(`  Color: [W:${patCW.length} B:${patCB.length}]  Outcome: wins=${patCOut.win} draws=${patCOut.draw} losses=${patCOut.loss}`);
console.log(`  Phase: opening=${patCPhase.opening} transition=${patCPhase.transition} middlegame=${patCPhase.middlegame} endgame=${patCPhase.endgame}`);
patC.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} ${m.san} best=${m.bestMove} ${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}][${m.prColor}] ${m.eco}`));

// ─── Pattern A — Greek gift ──────────────────────────────────────────────────
const patA = moments.filter(m => m.bestMove && (m.bestMove.includes('h7') || m.bestMove.includes('h2')));
const patAOut = { win:0, draw:0, loss:0, '?':0 };
patA.forEach(m => { patAOut[m.prResult||'?'] = (patAOut[m.prResult||'?']||0)+1; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN A — Greek gift / h-file (${patA.length} instances)`);
console.log(`  Outcome: wins=${patAOut.win} draws=${patAOut.draw} losses=${patAOut.loss}`);
patA.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} ${m.san} best=${m.bestMove} ${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}]`));

// ─── Pattern B — missed forcing check ───────────────────────────────────────
const patB = moments.filter(m =>
  m.bestMove && m.bestMove.endsWith('+') &&
  !(m.san && m.san.endsWith('+')) && m.cpl >= 150
);
const patBOut = { win:0, draw:0, loss:0, '?':0 };
patB.forEach(m => { patBOut[m.prResult||'?'] = (patBOut[m.prResult||'?']||0)+1; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN B — Missed forcing check (${patB.length} instances)`);
console.log(`  Outcome: wins=${patBOut.win} draws=${patBOut.draw} losses=${patBOut.loss}`);
patB.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} ${m.san} best=${m.bestMove} ${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}][${m.prColor}]`));

// ─── Pattern D — won-position collapse ──────────────────────────────────────
const patD = moments.filter(m =>
  m.classification === 'blunder' &&
  !isNaN(m.evalBefore) && m.evalBefore >= 4.0 &&
  !isNaN(m.evalAfter) && m.evalAfter >= -0.5
);
const patDOut = { win:0, draw:0, loss:0, '?':0 };
patD.forEach(m => { patDOut[m.prResult||'?'] = (patDOut[m.prResult||'?']||0)+1; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN D — Won-position collapse (${patD.length} instances)`);
console.log(`  Outcome: wins=${patDOut.win} draws=${patDOut.draw} losses=${patDOut.loss}`);
patD.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} ${m.san} best=${m.bestMove} ${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}]`));

// ─── Pattern E — king navigation errors ─────────────────────────────────────
const patE = moments.filter(m => m.san && m.san.startsWith('K') && m.cpl >= 300);
const patEOut = { win:0, draw:0, loss:0, '?':0 };
patE.forEach(m => { patEOut[m.prResult||'?'] = (patEOut[m.prResult||'?']||0)+1; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN E — King navigation errors (${patE.length} instances)`);
console.log(`  Outcome: wins=${patEOut.win} draws=${patEOut.draw} losses=${patEOut.loss}`);
patE.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} ${m.san} best=${m.bestMove} ${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}]`));

// ─── Pattern F — preparation boundary ───────────────────────────────────────
const patF = moments.filter(m =>
  m.moveNum >= 12 && m.moveNum <= 28 &&
  (m.classification === 'blunder' || m.classification === 'mistake') &&
  !isNaN(m.evalBefore) && m.evalBefore > -1.5 && m.evalBefore < 1.5
);
const patFOut = { win:0, draw:0, loss:0, '?':0 };
patF.forEach(m => { patFOut[m.prResult||'?'] = (patFOut[m.prResult||'?']||0)+1; });
const patFPhase = { 'early(12-15)':0, 'transition(16-28)':0 };
patF.forEach(m => { if (m.moveNum<=15) patFPhase['early(12-15)']++; else patFPhase['transition(16-28)']++; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN F — Preparation boundary (${patF.length} instances, moves 12–28, equal pos)`);
console.log(`  Outcome: wins=${patFOut.win} draws=${patFOut.draw} losses=${patFOut.loss}  Phase: ${JSON.stringify(patFPhase)}`);
patF.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} ${m.san} best=${m.bestMove} ${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}][${m.prColor}] ${m.eco}`));

// ─── Pattern G — R/Q errors in equal positions ───────────────────────────────
const patG = moments.filter(m =>
  m.san && (m.san.startsWith('R') || m.san.startsWith('Q')) &&
  !isNaN(m.evalBefore) && m.evalBefore > -1.5 && m.evalBefore < 2.0 &&
  (m.classification === 'blunder' || m.classification === 'mistake') &&
  m.cpl >= 150
);
const patGOut = { win:0, draw:0, loss:0, '?':0 };
patG.forEach(m => { patGOut[m.prResult||'?'] = (patGOut[m.prResult||'?']||0)+1; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN G — R/Q errors in equal positions (${patG.length} instances)`);
console.log(`  Outcome: wins=${patGOut.win} draws=${patGOut.draw} losses=${patGOut.loss}`);
patG.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} ${m.san} best=${m.bestMove} ${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}][${m.prColor}] ${m.eco}`));

// ─── Pattern H — kingside pawn structure errors ───────────────────────────────
const patH = moments.filter(m =>
  m.san && /^[fgh]/.test(m.san) && !m.san.includes('x') &&
  !isNaN(m.evalBefore) && m.evalBefore > -1.0 && m.evalBefore < 2.0 &&
  m.cpl >= 150 && m.moveNum <= 40
);
const patHOut = { win:0, draw:0, loss:0, '?':0 };
patH.forEach(m => { patHOut[m.prResult||'?'] = (patHOut[m.prResult||'?']||0)+1; });
console.log(`\n${'─'.repeat(60)}`);
console.log(`PATTERN H — Kingside pawn errors (${patH.length} instances)`);
console.log(`  Outcome: wins=${patHOut.win} draws=${patHOut.draw} losses=${patHOut.loss}`);
patH.forEach(m => console.log(`  [${m.game}] mv#${m.moveNum} ${m.san} best=${m.bestMove} ${m.evalBeforeRaw}->${m.evalAfterRaw} cpl=${m.cpl} [${m.prResult}]`));

// ─── Summary ─────────────────────────────────────────────────────────────────
const wonPos = blunders.filter(m => !isNaN(m.evalBefore) && m.evalBefore >= 4.0);
const decisive = moments.filter(m =>
  !isNaN(m.evalBefore) && !isNaN(m.evalAfter) &&
  m.evalBefore > 0.5 && m.evalAfter < -0.5
);
console.log(`\n${'═'.repeat(60)}`);
console.log(`STATS: ${games.length} games · ${blunders.length} blunders (${decisive.length} decisive) · ${wonPos.length} won-pos blunders (≥+4)`);
console.log(`Pattern summary: C=${patC.length} | A=${patA.length} | B=${patB.length} | D=${patD.length} | E=${patE.length} | F=${patF.length} | G=${patG.length} | H=${patH.length}`);
console.log(`${'═'.repeat(60)}`);
