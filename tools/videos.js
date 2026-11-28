// =========================================================
// 動画URLを一覧表（CSV）でまとめて管理するスクリプト
//
//   書き出し：node tools/videos.js export          → videos.csv を作る
//   確認だけ：node tools/videos.js import --check  → まちがいを調べる（保存しない）
//   取り込み：node tools/videos.js import          → skills-data.js の videos を書きかえる
//
// videos.csv の列：id, 種目, ★, 技名, ラベル, URL
//   ・1行 = 動画1本。同じ技に2本以上入れるときは、その技の行をコピーして増やす。
//   ・URL が空の行は無視する（まだ探していない技）。
//   ・id 列は変えない（技名・種目・★の列は見やすくするためだけのもの）。
//   ・表にある技の videos は、表の内容で置きかわる。表から消した技はそのまま。
// =========================================================
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'skills-data.js');
const args = process.argv.slice(2);
const cmd = args[0];
const flags = new Set(args.slice(1).filter(a => a.startsWith('--')));
const fileArg = args.slice(1).find(a => !a.startsWith('--'));
const CSV = path.resolve(ROOT, fileArg || 'videos.csv');

const HEADER = ['id', '種目', '★', '技名', 'ラベル', 'URL'];
const CAT = { mat: 'マット', vault: 'とび箱', bar: '鉄棒' };
const CAT_ORDER = { mat: 0, vault: 1, bar: 2 };

// gym-ref.html の parseVideoSource と同じ判定
function videoType(url) {
  if (/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/.test(url)) return 'youtube';
  if (/^https?:\/\/.+\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url)) return 'direct';
  if (/^https?:\/\//i.test(url)) return 'external';
  return 'invalid';
}
function youtubeId(url) {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : null;
}

function loadData() {
  const text = fs.readFileSync(DATA, 'utf8');
  const at = text.indexOf('window.GYM_SKILLS = ');
  if (at < 0) throw new Error('skills-data.js に window.GYM_SKILLS が見つかりません');
  const ctx = { window: {} };
  vm.runInNewContext(text, ctx);
  return { header: text.slice(0, at), skills: ctx.window.GYM_SKILLS };
}

function plainName(s) { return String(s || '').replace(/\{[^{}]*\}/g, ''); }
function levelLabel(l) { return l === 0 ? 'キッズ' : '★'.repeat(l); }

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

// Excel で「CSV（コンマ区切り）」で保存すると Shift_JIS になるので、両方読めるようにする
function readCsvText(file) {
  const buf = fs.readFileSync(file);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, '');
  } catch (e) {
    return new TextDecoder('shift_jis').decode(buf);
  }
}

function sortedSkills(skills) {
  return skills
    .map((s, i) => ({ s, i }))
    .sort((a, b) =>
      (CAT_ORDER[a.s.category] ?? 9) - (CAT_ORDER[b.s.category] ?? 9) ||
      (a.s.level ?? 0) - (b.s.level ?? 0) || a.i - b.i)
    .map(x => x.s);
}

function doExport() {
  if (fs.existsSync(CSV) && !flags.has('--force')) {
    console.error(`${path.basename(CSV)} はもうあります。書きかけの内容を消さないよう、止めました。`);
    console.error('作り直すときは --force を付けてください：node tools/videos.js export --force');
    process.exit(1);
  }
  const { skills } = loadData();
  const lines = [HEADER.map(csvCell).join(',')];
  let nVideos = 0;
  for (const s of sortedSkills(skills)) {
    const base = [s.id, CAT[s.category] || s.category, levelLabel(s.level), plainName(s.name)];
    const vids = Array.isArray(s.videos) && s.videos.length ? s.videos : [{ label: '', url: '' }];
    for (const v of vids) {
      if (v.url) nVideos++;
      lines.push([...base, v.label || '', v.url || ''].map(csvCell).join(','));
    }
  }
  fs.writeFileSync(CSV, '﻿' + lines.join('\r\n') + '\r\n', 'utf8');
  console.log(`${path.relative(ROOT, CSV)} を作りました（${skills.length}技、登録ずみ動画 ${nVideos}本）。`);
}

function doImport() {
  if (!fs.existsSync(CSV)) {
    console.error(`${path.basename(CSV)} がありません。先に node tools/videos.js export を実行してください。`);
    process.exit(1);
  }
  const { header, skills } = loadData();
  const byId = new Map(skills.map(s => [s.id, s]));
  const rows = parseCsv(readCsvText(CSV));
  const head = rows.shift() || [];
  const col = name => head.findIndex(h => h.trim() === name);
  const iId = col('id'), iName = col('技名'), iLabel = col('ラベル'), iUrl = col('URL');
  if (iId < 0 || iUrl < 0) {
    console.error('1行目に「id」と「URL」の列が見つかりません。1行目（見出し）は消さないでください。');
    process.exit(1);
  }

  const errors = [], warns = [];
  const next = new Map(); // id -> videos[]
  const seenUrl = new Map(); // 動画のキー -> 最初に出た場所
  rows.forEach((r, k) => {
    const line = k + 2;
    const id = (r[iId] || '').trim();
    const label = iLabel >= 0 ? (r[iLabel] || '').trim() : '';
    const url = (r[iUrl] || '').trim();
    const skill = byId.get(id);
    if (!id) { if (url || label) errors.push(`${line}行目：id が空です`); return; }
    if (!skill) { errors.push(`${line}行目：id「${id}」の技がありません`); return; }
    const where = `${line}行目（${plainName(skill.name)}）`;
    if (iName >= 0) {
      const nm = (r[iName] || '').trim();
      if (nm && nm !== plainName(skill.name)) warns.push(`${where}：技名の列が「${nm}」になっています。id のほうを使います`);
    }
    if (!next.has(id)) next.set(id, []);
    if (!url) { if (label) warns.push(`${where}：ラベルだけで URL がないので、無視します`); return; }
    const type = videoType(url);
    if (type === 'invalid') { errors.push(`${where}：URL がまちがっています → ${url}`); return; }
    if (type === 'external') warns.push(`${where}：YouTube でも動画ファイルでもない URL です。アプリの中では再生できません → ${url}`);
    const key = youtubeId(url) ? 'yt:' + youtubeId(url) : url;
    if (seenUrl.has(key)) warns.push(`${where}：同じ動画が ${seenUrl.get(key)} にもあります`);
    else seenUrl.set(key, where);
    next.get(id).push({ label, url });
  });
  const missing = skills.filter(s => !next.has(s.id)).map(s => plainName(s.name));
  if (missing.length) warns.push(`表に行がない ${missing.length}技は、今の動画のままにします：${missing.slice(0, 5).join('、')}${missing.length > 5 ? ' ほか' : ''}`);

  // 変わる技を数える
  const changed = [];
  let total = 0;
  for (const s of skills) {
    const v = next.has(s.id) ? next.get(s.id) : (s.videos || []);
    total += v.length;
    if (JSON.stringify(v) !== JSON.stringify(s.videos || [])) changed.push(`  ${plainName(s.name)}：${(s.videos || []).length}本 → ${v.length}本`);
  }

  warns.forEach(w => console.log('注意  ' + w));
  errors.forEach(e => console.log('エラー ' + e));
  const withVideo = skills.filter(s => (next.has(s.id) ? next.get(s.id) : (s.videos || [])).length > 0).length;
  console.log(`\n動画あり ${withVideo} / ${skills.length}技、動画 合計${total}本。変わる技：${changed.length}`);
  changed.forEach(c => console.log(c));

  if (errors.length) { console.log('\nエラーがあるので、skills-data.js は書きかえていません。'); process.exit(1); }
  if (flags.has('--check')) { console.log('\n（確認だけなので、skills-data.js は書きかえていません）'); return; }
  if (!changed.length) { console.log('\n変更はありません。'); return; }

  for (const s of skills) if (next.has(s.id)) s.videos = next.get(s.id);
  fs.writeFileSync(DATA, header + 'window.GYM_SKILLS = ' + JSON.stringify(skills, null, 2) + ';\n', 'utf8');
  console.log('\nskills-data.js を書きかえました。');
}

if (cmd === 'export') doExport();
else if (cmd === 'import') doImport();
else {
  console.log('使い方：');
  console.log('  node tools/videos.js export          videos.csv を作る');
  console.log('  node tools/videos.js import --check  まちがいを調べる（保存しない）');
  console.log('  node tools/videos.js import          skills-data.js に取り込む');
  process.exit(cmd ? 1 : 0);
}
