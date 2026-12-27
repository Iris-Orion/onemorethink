// 在命令行训练：node node/train.js 分钟数 [输出目录]
// 1 个学习线程 + 若干自我对弈线程，用的就是网页里那份 js/ 代码。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { Net, Adam } from '../js/net.js'; import { selfplay, Learner } from '../js/learn.js';
const CFG = { n: 9, C: 32, K: 4 };

if (!isMainThread) {
  const net = new Net(CFG.n, CFG.C, CFG.K), w = new Float32Array(workerData.weights); let r = 0;
  for (;;) { net.theta.set(w); parentPort.postMessage(selfplay(net, workerData.opts)); }
} else {
  const minutes = +process.argv[2] || 10, out = process.argv[3] || 'runs/a'; fs.mkdirSync(out, { recursive: true });
  const net = new Net(CFG.n, CFG.C, CFG.K, 64, true), opt = new Adam(net, 2e-3), learner = new Learner(net, opt);
  const sab = new SharedArrayBuffer(net.size * 4), shared = new Float32Array(sab); shared.set(opt.avg);
  const t0 = Date.now(), log = [], marks = [0, 1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 40, 50, 60, 75, 90, 105, 120]; let games = 0, moves = 0, sims = 0, black = 0, steps = 0, acc = null, k = 0, last = null;
  const mins = () => (Date.now() - t0) / 6e4;
  const save = m => { fs.writeFileSync(`${out}/w${String(m).padStart(3, '0')}.bin`, Buffer.from(opt.avg.buffer.slice(0))); };
  const workers = Array.from({ length: +process.env.PLAYERS || Math.max(1, os.cpus().length) }, () => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { weights: sab, opts: {} } });
    w.on('message', g => { learner.add(g.data); games++; moves += g.moves.length; sims += g.sims; black += g.black > 0; last = g; });
    w.on('error', e => { throw e; });
    return w;
  });
  const REUSE = 6; let lt = 0;                 // 每个样本平均训练 6 次，学得太快会死记硬背
  (function loop() {
    const m = mins();
    if (m >= marks[k]) { save(marks[k]); k++; }
    if (m - lt >= 1) {
      lt = m; const e = { min: +m.toFixed(1), games, len: +(moves / games).toFixed(1), simsPerSec: Math.round(sims / m / 60), black: +(black / games).toFixed(3), steps, lr: opt.lr, ...(acc && Object.fromEntries(Object.entries(acc.l).map(([a, v]) => [a, +(v / acc.n).toFixed(3)]))), score: last?.score };
      log.push(e); console.log(JSON.stringify(e)); fs.writeFileSync(`${out}/log.json`, JSON.stringify(log)); fs.writeFileSync(`${out}/last.json`, JSON.stringify({ moves: last.moves, score: last.score })); acc = null;
    }
    if (m >= minutes) { save(Math.round(minutes)); workers.forEach(w => w.terminate()); return; }
    opt.lr = m < minutes * .6 ? 2e-3 : m < minutes * .85 ? 7e-4 : 2e-4;
    let did = 0;
    while (learner.total > 500 && steps * net.B < learner.total * REUSE && did < 4) {
      const l = learner.step(); steps++; did++; acc ||= { n: 0, l: {} }; acc.n++; for (const a in l) acc.l[a] = (acc.l[a] || 0) + l[a];
    }
    if (did) shared.set(opt.avg);
    setTimeout(loop, did ? 0 : 20);
  })();
}
