// Nhập chữ bằng mã 6-bit (ngón cái chạm ngón khác) — port từ hand_control/handcontrol/textinput/*
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); // dùng khoảng cách 2D giống ngón trỏ (engine.js): ổn định hơn z của MediaPipe và nhạy đều cả 3 ngón

// ---------- Bảng mã 6-bit: 0-25 a-z | 26-51 A-Z | 52-61 0-9 | 62 VI | 63 EN ----------
export function decode(code) {
  if (code < 26) return ['char', String.fromCharCode(97 + code)];
  if (code < 52) return ['char', String.fromCharCode(65 + code - 26)];
  if (code < 62) return ['char', String(code - 52)];
  return ['lang', code === 62 ? 'vi' : 'en'];
}

// ---------- Telex tiếng Việt ----------
const VOWELS = 'aeiouy';
const TONES = { s: '́', f: '̀', r: '̉', x: '̃', j: '̣' };
const MARKS = { '^': '̂', '(': '̆', '+': '̛' };
const MODIFIED = ['^', '(', '+'];

const isVowel = (chars, i) => {
  const b = chars[i][0];
  if (!VOWELS.includes(b)) return false;
  if (b === 'u' && i > 0 && chars[i - 1][0] === 'q') return false;
  if (b === 'i' && i > 0 && chars[i - 1][0] === 'g' && chars.slice(i + 1).some((c) => VOWELS.includes(c[0]))) return false;
  return true;
};
const hasVowel = (chars) => chars.some((_, i) => isVowel(chars, i));

function tonePos(chars) {
  const idx = chars.map((_, i) => i).filter((i) => isVowel(chars, i));
  if (!idx.length) return null;
  const run = [idx[0]];
  for (const i of idx.slice(1)) { if (i === run[run.length - 1] + 1) run.push(i); else break; }
  const marked = run.filter((i) => MODIFIED.includes(chars[i][1]));
  if (marked.length) return marked[marked.length - 1];
  if (run.length === 1) return run[0];
  if (run.length === 2) {
    if (run[1] < chars.length - 1) return run[1];
    return ['oa', 'oe', 'uy'].includes(chars[run[0]][0] + chars[run[1]][0]) ? run[1] : run[0];
  }
  return run[1];
}

function render(chars, tone) {
  const pos = tone ? tonePos(chars) : null;
  return chars.map(([b, m, up], i) => {
    let s;
    if (b === 'd' && m === '-') s = 'đ';
    else { s = b + (MARKS[m] || ''); if (i === pos) s += tone; s = s.normalize('NFC'); }
    return up ? s.toUpperCase() : s;
  }).join('');
}

export function compose(raw) {
  const chars = [];
  let tone = null;
  for (const ch of raw) {
    const k = ch.toLowerCase(), up = ch !== k;
    const last = chars[chars.length - 1];
    if (TONES[k] && hasVowel(chars)) {
      if (tone === TONES[k]) { tone = null; chars.push([k, '', up]); } else tone = TONES[k];
      continue;
    }
    if ('aeo'.includes(k) && last && last[0] === k) {
      if (last[1] === '') { last[1] = '^'; continue; }
      if (last[1] === '^') { last[1] = ''; chars.push([k, '', up]); continue; }
    }
    if (k === 'd' && last && last[0] === 'd') {
      if (last[1] === '') { last[1] = '-'; continue; }
      if (last[1] === '-') { last[1] = ''; chars.push([k, '', up]); continue; }
    }
    if (k === 'w' && last) {
      const [b, m] = last;
      if (b === 'a' && m === '') { last[1] = '('; continue; }
      if ((b === 'o' || b === 'u') && m === '') {
        last[1] = '+';
        if (b === 'o' && chars.length >= 2 && chars[chars.length - 2][0] === 'u' && chars[chars.length - 2][1] === '' && !(chars.length >= 3 && chars[chars.length - 3][0] === 'q')) chars[chars.length - 2][1] = '+';
        continue;
      }
      if ((m === '(' || m === '+') && 'aou'.includes(b)) { last[1] = ''; chars.push([k, '', up]); continue; }
    }
    chars.push([k, '', up]);
  }
  return render(chars, tone);
}

// ---------- Bộ đệm văn bản ----------
const PROCESSORS = { en: (r) => r, vi: compose };
export class TextBuffer {
  constructor(lang = 'en') { this.committed = ''; this.raw = ''; this.lang = lang; }
  get composing() { return PROCESSORS[this.lang](this.raw); }
  get text() { return this.committed + this.composing; }
  inputChar(c) { if (this.lang === 'en') this.committed += c; else this.raw += c; }
  commit() { this.committed += this.composing; this.raw = ''; }
  space() { this.commit(); this.committed += ' '; }
  setLang(l) { if (PROCESSORS[l] && l !== this.lang) { this.commit(); this.lang = l; } }
  backspace() { if (this.raw) this.raw = this.raw.slice(0, -1); else this.committed = this.committed.slice(0, -1); }
  clear() { this.committed = this.raw = ''; }
}

// ---------- Nhận diện chạm ngón ----------
const FINGERS = { middle: 12, ring: 16, pinky: 20 }; // đầu ngón giữa / áp út / út — cùng cách đo với ngón trỏ (pinchOn 0.32 / pinchOff 0.42)
const ACTIONS = { middle: 'bit1', ring: 'bit0', pinky: 'del' };
const TC = { on: 0.34, off: 0.44, deep: 0.25, frames: 2, holdOk: 0.7 }; // ngưỡng gọn (chênh 0.10 như ngón trỏ) để chạm nhả liên tiếp nhạy; chạm sâu (<0.25) nhận ngay không rớt nhịp khi fps thấp

export class TouchRecognizer {
  constructor() { this.reset(); }
  reset() { this.touch = { middle: false, ring: false, pinky: false }; this.cand = null; this.cnt = 0; this.armed = true; this.hold = false; this.holdT0 = 0; }
  update(rawHands, now, immediateDel = false) {
    if (!rawHands.length) { this.touch = { middle: false, ring: false, pinky: false }; this.cand = null; this.cnt = 0; this.hold = false; return []; }
    const lm = rawHands[0];
    const size = Math.max(dist(lm[0], lm[9]), 1e-6);
    const rIndex = dist(lm[4], lm[8]) / size;
    const ratio = {};
    for (const [f, id] of Object.entries(FINGERS)) ratio[f] = dist(lm[4], lm[id]) / size;
    this.dbg = ratio; // số liệu để hiển thị gỡ lỗi
    for (const f of Object.keys(FINGERS)) this.touch[f] = ratio[f] < (this.touch[f] ? TC.off : TC.on);
    const touching = Object.keys(FINGERS).filter((f) => this.touch[f]).sort((a, b) => ratio[a] - ratio[b]);
    if (!touching.length) {
      const out = this.hold ? ['del'] : [];
      this.armed = true; this.cand = null; this.cnt = 0; this.hold = false;
      return out;
    }
    const f = touching[0];
    if (rIndex < TC.deep && rIndex * 1.4 < ratio[f]) { this.cand = null; this.cnt = 0; return []; } // đang chụm thật sự vào ngón trỏ: không nhận nhầm sang ngón khác
    this.cnt = f === this.cand ? this.cnt + 1 : 1;
    this.cand = f;
    if (this.armed && (this.cnt >= TC.frames || ratio[f] < TC.deep)) {
      this.armed = false;
      if (f === 'pinky' && !immediateDel) { this.hold = true; this.holdT0 = now; return []; }
      return [ACTIONS[f]];
    }
    if (this.hold) {
      if (f !== 'pinky') this.hold = false;
      else if (now - this.holdT0 >= TC.holdOk) { this.hold = false; return ['ok']; }
    }
    return [];
  }
}

// ---------- Phiên nhập ----------
export class TextInputSession {
  constructor() { this.recognizer = new TouchRecognizer(); this.bits = []; this.buffer = new TextBuffer(); this.last = '-'; }
  get bitsText() { return this.bits.join('').padEnd(6, '_'); }
  update(hands, now) {
    const acts = this.recognizer.update(hands, now, this.bits.length > 0);
    acts.forEach((a) => this.apply(a));
    if (import.meta.env?.DEV && acts.length) fetch('/__tl', { method: 'POST', body: JSON.stringify([{ t: +now.toFixed(3), act: acts, bits: this.bits.join('') }]) }).catch(() => {}); // TẠM
    return acts;
  }
  apply(a) {
    if (a === 'bit1' || a === 'bit0') {
      this.bits.push(a === 'bit1' ? 1 : 0);
      if (this.bits.length === 6) {
        const code = this.bits.reduce((s, b) => (s << 1) | b, 0);
        this.bits = [];
        const [kind, v] = decode(code);
        if (kind === 'char') { this.buffer.inputChar(v); this.last = v; } else { this.buffer.setLang(v); this.last = v.toUpperCase(); }
      }
    } else if (a === 'ok') {
      if (!this.bits.length) { this.buffer.space(); this.last = 'OK'; }
    } else if (a === 'del') {
      if (this.bits.length) this.bits.pop(); else { this.buffer.backspace(); this.last = 'DEL'; }
    }
  }
  newContext() { this.bits = []; this.buffer.commit(); this.buffer.clear(); }
  clear() { this.bits = []; this.buffer.clear(); this.last = 'CLEAR'; }
}
