// 测棋力：node node/arena.js 甲 乙 局数 甲每手模拟 乙每手模拟
// 选手可以是 权重文件（weights/w060.json）、random（随机）、mcts（不带网络的纯树搜索）、gnugo（需要装 GNU Go，数字是级别）
// 两边轮流执黑，中国规则贴 7.5。前 4 手里网络一方会按比例随机，避免每局都一样。
import fs from 'node:fs'; import { spawn } from 'node:child_process';
import { Net } from '../js/net.js'; import { Game, moveName } from '../js/rules.js'; import { Search, netEvaluator, rolloutEvaluator, argmax, sample } from '../js/search.js';

export function loadNet(file) { const net = new Net(9, 32, 4); const b = file.endsWith('.json') ? Buffer.from(JSON.parse(fs.readFileSync(file)).float32, 'base64') : fs.readFileSync(file); net.theta.set(new Float32Array(new Uint8Array(b).buffer)); return net; }

function player(kind, sims) {
  if (kind === 'random') return { start() {}, async move(g) { const L = g.legal(); return L.length > 1 ? L[Math.random() * (L.length - 1) | 0] : g.A; }, see() {} };
  if (kind === 'gnugo') {
    const p = spawn(process.env.GNUGO || '/usr/games/gnugo', ['--mode', 'gtp', '--level', String(sims), '--chinese-rules', '--capture-all-dead', '--positional-superko', '--seed', String(Math.random() * 1e6 | 0)]);
    let buf = '', wait; p.stdout.on('data', d => { buf += d; if (buf.endsWith('\n\n')) { const s = buf; buf = ''; wait(s); } });
    const ask = c => new Promise(r => { wait = s => { if (s[0] !== '=') throw Error(c + s); r(s.slice(1).trim()); }; p.stdin.write(c + '\n'); });
    let q = Promise.resolve(); const col = c => c > 0 ? 'black' : 'white', nm = a => a === 81 ? 'pass' : moveName(a, 9);
    return { kill: () => p.kill(), start() { q = q.then(() => ask('boardsize 9')).then(() => ask('clear_board')).then(() => ask('komi 7.5')); },
      async move(g) { await q; const s = (await ask(`genmove ${col(g.turn)}`)).toUpperCase(); this.mine = true; return s === 'PASS' || s === 'RESIGN' ? 81 : (9 - +s[1]) * 9 + 'ABCDEFGHJ'.indexOf(s[0]); },
      see(a, c) { if (this.mine) { this.mine = false; return; } q = q.then(() => ask(`play ${col(c)} ${nm(a)}`)); } };
  }
  const s = new Search(kind === 'mcts' ? rolloutEvaluator() : netEvaluator(loadNet(kind)));
  return { start() { s.root = null; }, async move(g) { const r = s.run(g, sims + (s.root ? 0 : 0)); return r.moves[g.t < 4 && kind !== 'mcts' ? sample(r.N) : argmax(r.N)]; }, see(a) { s.advance(a); } };
}

export async function match(A, B, games, sa, sb) {
  const pa = player(A, sa), pb = player(B, sb), res = { A, B, sa, sb, games, wins: 0, asBlack: 0, len: 0, list: [] };
  for (let k = 0; k < games; k++) {
    const g = new Game(9), ps = k % 2 ? [pb, pa] : [pa, pb], mv = []; pa.start(); pb.start();
    while (!g.over()) {
      const c = g.turn; let a = await ps[g.t % 2].move(g);
      if (!g.legal().includes(a)) { res.illegal = (res.illegal || 0) + 1; a = 81; }
      mv.push(a); g.play(a); pa.see(a, c); pb.see(a, c);
    }
    const win = (g.winner() > 0) === (k % 2 === 0); res.wins += win; res.asBlack += win && k % 2 === 0; res.len += g.t / games; res.list.push({ mv, score: g.score(), win });
  }
  pa.kill?.(); pb.kill?.(); return res;
}
if (process.argv[1].endsWith('arena.js')) {
  const [, , A, B, n, sa, sb, out] = process.argv, r = await match(A, B, +n, +sa, +sb);
  if (out) fs.writeFileSync(out, JSON.stringify(r));
  console.log(`${A}(${sa}) 对 ${B}(${sb})：${r.wins}/${r.games} 胜，执黑胜 ${r.asBlack}，平均 ${r.len.toFixed(0)} 手，净子 ${r.list.map(x => x.score).join(' ')}${r.illegal ? '，非法着法 ' + r.illegal : ''}`);
  process.exit();
}
