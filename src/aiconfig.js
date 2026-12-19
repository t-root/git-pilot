// Cấu hình AI dùng chung cho mọi dự án (nhà cung cấp, API key, model, vòng lặp gọi API, quyền của agent, giọng nói...). Lưu ở localStorage, không cấu hình riêng từng dự án.
export const AI_PROVIDER = 'hino-git-ai-provider';
export const AI_KEY = 'hino-git-ai-key';
export const AI_MODEL = 'hino-git-ai-model';
const AUTO = 'hino-git-auto';
const VOICE = 'hino-git-voice';
const CFG = 'hino-git-ai-cfg';

export const PROVIDERS = {
  gemini: {
    name: 'Google AI Studio (Gemini)',
    keyLabel: 'API key Google AI Studio',
    keyPlaceholder: 'AIza...',
    keyUrl: 'https://aistudio.google.com/api-keys',
    defaultModel: 'gemini-3.5-flash-lite',
    models: ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.5-pro', 'gemini-3-flash', 'gemini-3-pro'],
  },
  anthropic: {
    name: 'Anthropic (Claude)',
    keyLabel: 'API key Anthropic',
    keyPlaceholder: 'sk-ant-...',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    defaultModel: 'claude-sonnet-5-5',
    models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'],
  },
};

export const getProvider = () => (localStorage.getItem(AI_PROVIDER) === 'anthropic' ? 'anthropic' : 'gemini');
export const getModel = () => {
  const p = getProvider();
  const saved = (localStorage.getItem(AI_MODEL) || '').trim();
  if (!saved) return PROVIDERS[p].defaultModel;
  // tránh gửi nhầm tên model của nhà cung cấp cũ hoặc model 2.5 đã ngừng cấp cho người dùng mới
  if (p === 'gemini' && (saved.startsWith('claude-') || saved === 'gemini-2.5-flash' || saved === 'gemini-2.0-flash')) return PROVIDERS.gemini.defaultModel;
  if (p === 'anthropic' && saved.startsWith('gemini-')) return PROVIDERS.anthropic.defaultModel;
  return saved;
};
export const isAuto = () => localStorage.getItem(AUTO) === '1';
export const setAuto = (on) => { localStorage.setItem(AUTO, on ? '1' : '0'); window.dispatchEvent(new CustomEvent('hg-auto', { detail: !!on })); };
export const isVoice = () => localStorage.getItem(VOICE) === '1';

// Thiết lập chi tiết của agent. type: num | bool | select | text. Mỗi mục có mô tả ngắn hiện ngay dưới ô.
export const SCHEMA = [
  { title: 'Vòng lặp gọi API' },
  { k: 'maxSteps', type: 'num', min: 1, max: 200, def: 40, label: 'Số vòng gọi API tối đa mỗi lượt', hint: 'Mỗi vòng = một lần gọi AI + chạy các công cụ nó yêu cầu. Hết số vòng thì dừng.' },
  { k: 'maxTokens', type: 'num', min: 256, max: 64000, def: 8192, label: 'max_tokens mỗi lần gọi', hint: 'Giới hạn độ dài một câu trả lời. File lớn cần số cao hơn.' },
  { k: 'stream', type: 'bool', def: true, label: 'Hiện chữ khi đang trả lời (streaming)' },
  { k: 'cache', type: 'bool', def: true, label: 'Prompt caching', hint: 'Rẻ và nhanh hơn khi hội thoại dài.' },
  { k: 'retries', type: 'num', min: 0, max: 8, def: 3, label: 'Số lần tự thử lại khi API quá tải / giới hạn tốc độ' },
  { k: 'trimOld', type: 'bool', def: true, label: 'Lược bớt kết quả công cụ cũ khỏi lịch sử', hint: 'Giảm token: kết quả đọc file/log cũ bị cắt ngắn, vẫn giữ các lượt gần nhất.' },
  { title: 'Quyền của agent' },
  { k: 'approveWrites', type: 'bool', def: false, label: 'Hỏi duyệt trước khi ghi / sửa file', hint: 'Tắt = tự commit khi viết xong. "Tự duyệt" ở trên vẫn bỏ qua câu hỏi.' },
  { k: 'workBranch', type: 'select', def: 'agent', opts: [['agent', 'Tạo nhánh agent/… (an toàn)'], ['default', 'Commit thẳng nhánh mặc định']], label: 'Nơi commit' },
  { k: 'allowDelete', type: 'bool', def: true, label: 'Cho phép xoá file' },
  { k: 'allowWorkflow', type: 'bool', def: true, label: 'Cho phép chạy GitHub Actions / mở PR' },
  { title: 'Giới hạn đọc / tìm' },
  { k: 'readLimit', type: 'num', min: 2000, max: 400000, def: 40000, label: 'Số ký tự tối đa mỗi kết quả công cụ' },
  { k: 'listLimit', type: 'num', min: 50, max: 5000, def: 500, label: 'Số file tối đa khi liệt kê' },
  { k: 'searchLimit', type: 'num', min: 5, max: 500, def: 60, label: 'Số dòng khớp tối đa khi tìm' },
  { k: 'searchFiles', type: 'num', min: 20, max: 2000, def: 300, label: 'Số file tối đa quét khi tìm trong nội dung', hint: 'Mỗi file chưa quét tốn 1 lượt gọi GitHub API (có nhớ đệm).' },
  { title: 'Chỉ dẫn thêm' },
  { k: 'extra', type: 'text', def: '', label: 'Chỉ dẫn riêng cho HINO (nối vào system prompt)', hint: 'Ví dụ: quy ước đặt tên, ngôn ngữ commit, thư mục không được đụng.' },
];
export const DEFAULTS = Object.fromEntries(SCHEMA.filter((f) => f.k).map((f) => [f.k, f.def]));

export function getCfg() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(CFG) || '{}'); } catch { /* hỏng thì dùng mặc định */ }
  const out = { ...DEFAULTS };
  for (const f of SCHEMA.filter((x) => x.k)) {
    const v = s[f.k];
    if (v === undefined) continue;
    if (f.type === 'num') out[f.k] = Math.min(f.max, Math.max(f.min, Math.round(Number(v)) || f.def));
    else if (f.type === 'bool') out[f.k] = !!v;
    else if (f.type === 'select') out[f.k] = f.opts.some(([o]) => o === v) ? v : f.def;
    else out[f.k] = String(v);
  }
  return out;
}
const setCfg = (k, v) => { let s = {}; try { s = JSON.parse(localStorage.getItem(CFG) || '{}'); } catch { /* bỏ qua */ } s[k] = v; localStorage.setItem(CFG, JSON.stringify(s)); };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Nút "AI" + khung cấu hình bật/tắt. Dùng chung một cái duy nhất, nằm cạnh nút điều khiển tay.
export function createAiConfig() {
  const wrap = document.createElement('div');
  wrap.className = 'ai-cfg';
  const fields = SCHEMA.map((f) => {
    if (f.title) return `<h4 class="ai-h">${esc(f.title)}</h4>`;
    const hint = f.hint ? `<small>${esc(f.hint)}</small>` : '';
    if (f.type === 'bool') return `<label class="chk"><input type="checkbox" data-k="${f.k}" /> ${esc(f.label)}</label>${hint}`;
    if (f.type === 'select') return `<label>${esc(f.label)}<select data-k="${f.k}">${f.opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select></label>${hint}`;
    if (f.type === 'text') return `<label>${esc(f.label)}<textarea data-k="${f.k}" rows="3" spellcheck="false"></textarea></label>${hint}`;
    return `<label>${esc(f.label)}<input type="number" data-k="${f.k}" min="${f.min}" max="${f.max}" step="1" /></label>${hint}`;
  }).join('');
  wrap.innerHTML = `
    <button type="button" class="ai-btn" title="Cấu hình AI cho mọi dự án">AI</button>
    <div class="ai-pop" hidden>
      <button type="button" id="ai-close">← Quay lại menu</button>
      <label>Nhà cung cấp AI<select id="ai-provider">${Object.entries(PROVIDERS).map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join('')}</select></label>
      <label><span><span id="ai-key-lbl">API key Google AI Studio</span> (<a id="ai-key-link" target="_blank" rel="noopener" href="https://aistudio.google.com/api-keys">Lấy key</a>)</span><input type="password" id="ai-key" autocomplete="off" spellcheck="false" /></label>
      <label>Model<input id="ai-model" list="ai-models" spellcheck="false" /></label>
      <datalist id="ai-models"></datalist>
      <label class="chk"><input type="checkbox" id="ai-auto" /> Tự duyệt thay đổi (không cần bấm Duyệt)</label>
      <label class="chk"><input type="checkbox" id="ai-voice" /> HINO đọc to câu trả lời</label>
      ${fields}
      <button type="button" id="ai-reset">Đặt lại thiết lập chi tiết về mặc định</button>
      <small>Áp dụng cho mọi dự án. Chỉ lưu trong trình duyệt của bạn.</small>
    </div>`;
  const pop = wrap.querySelector('.ai-pop');
  const prov = wrap.querySelector('#ai-provider'), keyLbl = wrap.querySelector('#ai-key-lbl'), keyLink = wrap.querySelector('#ai-key-link');
  const key = wrap.querySelector('#ai-key'), model = wrap.querySelector('#ai-model'), modelList = wrap.querySelector('#ai-models');
  const auto = wrap.querySelector('#ai-auto'), voice = wrap.querySelector('#ai-voice');
  const inputs = [...wrap.querySelectorAll('[data-k]')];
  let loadedModelsKey = '';
  const loadGeminiModels = async () => {
    const k = localStorage.getItem(AI_KEY) || '';
    if (getProvider() !== 'gemini' || !k || k === loadedModelsKey) return;
    loadedModelsKey = k;
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', { headers: { 'x-goog-api-key': k } });
      if (!r.ok) return;
      const list = ((await r.json()).models || [])
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && /gemini/i.test(m.name))
        .map((m) => m.name.replace(/^models\//, ''));
      if (list.length && getProvider() === 'gemini') modelList.innerHTML = list.map((m) => `<option value="${esc(m)}">`).join('');
    } catch { /* giữ danh sách mặc định */ }
  };
  const syncProviderUI = () => {
    const p = PROVIDERS[getProvider()];
    prov.value = getProvider();
    keyLbl.textContent = p.keyLabel;
    keyLink.href = p.keyUrl;
    key.placeholder = localStorage.getItem(AI_KEY) ? 'Đã lưu (nhập để thay)' : p.keyPlaceholder;
    modelList.innerHTML = p.models.map((m) => `<option value="${esc(m)}">`).join('');
    model.value = getModel();
    loadGeminiModels();
  };
  const fill = () => {
    key.value = '';
    syncProviderUI();
    auto.checked = isAuto();
    voice.checked = isVoice();
    const c = getCfg();
    inputs.forEach((el) => { const v = c[el.dataset.k]; if (el.type === 'checkbox') el.checked = v; else el.value = v; });
  };
  wrap.querySelector('.ai-btn').onclick = () => { pop.hidden = !pop.hidden; if (!pop.hidden) fill(); };
  wrap.querySelector('#ai-close').onclick = () => { pop.hidden = true; };
  wrap.querySelector('#ai-reset').onclick = () => { localStorage.removeItem(CFG); fill(); };
  prov.onchange = () => {
    const p = prov.value === 'anthropic' ? 'anthropic' : 'gemini';
    localStorage.setItem(AI_PROVIDER, p);
    localStorage.setItem(AI_MODEL, PROVIDERS[p].defaultModel);
    syncProviderUI();
  };
  key.onchange = () => { const k = key.value.trim(); if (k) { localStorage.setItem(AI_KEY, k); key.value = ''; key.placeholder = 'Đã lưu (nhập để thay)'; loadGeminiModels(); } };
  model.onchange = () => localStorage.setItem(AI_MODEL, model.value.trim() || PROVIDERS[getProvider()].defaultModel);
  auto.onchange = () => setAuto(auto.checked);
  window.addEventListener('hg-auto', () => { auto.checked = isAuto(); });
  voice.onchange = () => { localStorage.setItem(VOICE, voice.checked ? '1' : '0'); if (!voice.checked) window.speechSynthesis?.cancel(); };
  inputs.forEach((el) => {
    el.onchange = () => {
      setCfg(el.dataset.k, el.type === 'checkbox' ? el.checked : el.value);
      const v = getCfg()[el.dataset.k]; // hiện lại giá trị đã được ép về khoảng hợp lệ
      if (el.type !== 'checkbox') el.value = v;
    };
  });
  if (!wrap.closest('.hino-menu')) addEventListener('pointerdown', (e) => { if (!pop.hidden && !wrap.contains(e.target)) pop.hidden = true; }); // trong menu HINO thì menu tự quản lý đóng popup (Esc / bấm ra ngoài)
  return wrap;
}
