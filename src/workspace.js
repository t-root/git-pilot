// Không gian làm việc một dự án: cây file đầy đủ | xem/sửa code | agent AI (HINO)
import { mountAgent } from './chat.js';
import { uiAlert } from './modal.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64enc = (s) => btoa(unescape(encodeURIComponent(s)));
const b64dec = (s) => decodeURIComponent(escape(atob(s.replace(/\n/g, ''))));

// panel holo trong không gian 3D: thanh tiêu đề (bấm vào thanh tiêu đề để camera bay tới nhìn rõ 1:1) + thân
let holoIdx = 0;
function holo(title, w, h, node) {
  const el = document.createElement('div');
  el.className = 'holo pn-in'; // hiện dần từng panel, từ trên xuống
  el.style.setProperty('--pd', `${0.15 + holoIdx++ * 0.35}s`);
  el.style.width = `${w}px`; el.style.height = `${h}px`;
  el.innerHTML = `<div class="holo-bar"><span>${esc(title)}</span></div><div class="holo-body"></div>`;
  el.querySelector('.holo-body').appendChild(node);
  return el;
}

// u: vũ trụ 3D, pos: vị trí dự án trong không gian. Mọi thứ là panel 3D quanh dự án, kéo chuột để xoay quanh, cuộn để lại gần/ra xa.
export function openWorkspace(u, pos, repo, gh, hooks) {
  holoIdx = 0;
  let rp = `/repos/${repo.full_name}`;
  const main = repo.default_branch;
  const st = { files: [], shas: {}, open: [], active: null, open_dirs: new Set(['']), shut: new Set(), all: false, multi: true, filter: '', truncated: false, branch: main, pr: '' };

  const host = document.createElement('div');
  host.innerHTML = `
    <header class="ws-head">
      <button id="ws-back">Dự án</button>
      <button id="ws-openall" title="Mở mọi file đang hiện trong cây thư mục (tối đa 12)">Mở hết</button>

      <h1>${esc(repo.full_name)}</h1><div class="ws-br-wrap"><button type="button" id="ws-branch" class="ws-br" title="Chọn nhánh làm việc"></button><div id="ws-branch-menu" class="ws-br-menu" hidden></div></div><button id="ws-main" style="display:none">main</button>
      <span id="ws-run" class="muted"></span><span id="ws-pr"></span>
      <span class="grow"></span>
    </header>
    <aside class="ws-tree"><input id="ws-filter" placeholder="Lọc file..." /><div id="ws-files" class="files"></div><div id="ws-agent" class="ws-agent"></div><svg class="ws-link"><path class="lk-base" id="ws-link-b"/><path class="lk-pulse" id="ws-link-p"/></svg></aside>
    <section class="ws-edit">
      <div id="ws-tabs" class="tabs"></div>
      <div id="ws-bar" class="bar"></div>
      <div id="ws-code" class="codewrap"><div class="empty"></div></div>
    </section>`;
  const S = 0.03; // 1px = 0.03 đơn vị thế giới
  const sp = u.openSpace([62, 33], [0, 0, 0]); // không gian riêng của dự án (vũ trụ ẩn đi): cây thư mục | code | HINO
  const els = [];
  // thả khung ra: nếu đè lên khung khác (kể cả danh sách file) thì tự trượt sang chỗ trống gần nhất, không chồng nhau
  const GAPW = 1.2;
  function settle(o) {
    const half = (p) => ({ w: (p.element.offsetWidth * p.scale.x) / 2, h: (p.element.offsetHeight * p.scale.y) / 2 });
    const all = [...filePanels.values()].map((f) => f.o).concat([filesPanel]);
    const to = o.position.clone(), a = half(o);
    for (let it = 0; it < 12; it++) {
      let moved = false;
      for (const q of all) {
        if (q === o) continue;
        const b = half(q);
        const dx = to.x - q.position.x, dy = to.y - q.position.y;
        const ox = a.w + b.w + GAPW - Math.abs(dx), oy = a.h + b.h + GAPW - Math.abs(dy);
        if (ox > 0 && oy > 0) { // chồng nhau: đẩy ra theo hướng ít phải dời nhất
          if (ox < oy) to.x += (dx >= 0 ? 1 : -1) * ox; else to.y += (dy >= 0 ? 1 : -1) * oy;
          moved = true;
        }
      }
      if (!moved) break;
    }
    const from = o.position.clone(), t0 = performance.now();
    const step = () => { // trượt mượt
      const k = Math.min(1, (performance.now() - t0) / 220), e = 1 - (1 - k) ** 3;
      o.position.x = from.x + (to.x - from.x) * e; o.position.y = from.y + (to.y - from.y) * e;
      if (k < 1) requestAnimationFrame(step);
    };
    if (Math.abs(to.x - from.x) + Math.abs(to.y - from.y) > 0.01) requestAnimationFrame(step);
  }
  const mkPanel = (title, w, h, node, opts) => {
    const el = holo(title, w, h, node);
    els.push(el);
    const o = sp.addPanel(el, { scale: S, ...opts });
    u.makeDraggable(o, el.querySelector('.holo-bar'), null, () => settle(o));
    // panel của dự án chưa active: bấm vào đâu cũng bay tới dự án đó
    el.addEventListener('click', (e) => { if (!sp.isActive()) { e.preventDefault(); e.stopPropagation(); hooks.onActivate(); } }, true);
    return o;
  };
  // HINO nằm ngay trong panel FILES (dưới cây thư mục), có đường nối trực tiếp tới file đang thao tác
  host.querySelector('.ws-tree').prepend(host.querySelector('.ws-head')); // thanh dự án + danh sách file + HINO là MỘT khối
  const filesPanel = mkPanel('PROJECT · FILES · H.I.N.O', 480, 920, host.querySelector('.ws-tree'), { pos: [-30, 0, 0.6] });
  const $ = (sel) => els.map((e) => e.querySelector(sel)).find(Boolean);
  filesPanel.element.querySelector('.holo-bar').insertAdjacentHTML('beforeend', '<b class="grow"></b><b id="ws-close" data-x style="cursor:pointer;padding:0 4px" title="Đóng">×</b>'); // nút đóng: dấu ✕ ở góc phải thanh tiêu đề khung
  let closed = false;
  const close = () => { if (closed) return; closed = true; window.removeEventListener('pointermove', onHover); window.removeEventListener('pointerdown', closeBrMenu); window.removeEventListener('resize', refitView); window.removeEventListener('hc-back', leave); sp.close(); };
  const leave = () => { if (!sp.isActive()) return; sp.deactivate(); hooks.onBack(); };
  window.addEventListener('hc-back', leave);
  $('#ws-back').onclick = leave;
  $('#ws-close').onclick = () => { close(); hooks.onClose(); };
  st.branches = [main];
  const brBtn = $('#ws-branch'), brMenu = $('#ws-branch-menu');
  function renderBranch() {
    const on = st.branch !== main;
    const list = st.branches.includes(st.branch) ? st.branches : [st.branch, ...st.branches];
    brBtn.textContent = st.branch;
    brBtn.classList.toggle('agentb', on);
    brMenu.innerHTML = list.map((b) => `<div class="ws-br-opt${b === st.branch ? ' on' : ''}" data-b="${esc(b)}">${esc(b)}</div>`).join('');
    brMenu.querySelectorAll('.ws-br-opt').forEach((el) => {
      el.onclick = () => { brMenu.hidden = true; switchBranch(el.dataset.b); };
    });
    $('#ws-main').style.display = 'none';
    $('#ws-pr').innerHTML = st.pr ? `<a target="_blank" rel="noopener" href="${esc(st.pr)}">Pull Request</a>` : '';
  }
  brBtn.onclick = (e) => { e.stopPropagation(); brMenu.hidden = !brMenu.hidden; if (!brMenu.hidden) loadBranches(); };
  const closeBrMenu = (e) => { if (!brMenu.hidden && !brBtn.parentElement.contains(e.target)) brMenu.hidden = true; };
  window.addEventListener('pointerdown', closeBrMenu);
  async function loadBranches() {
    try {
      const bs = await gh(`${rp}/branches?per_page=100`);
      st.branches = bs.map((b) => b.name);
      if (!st.branches.includes(main) && st.branches.length) st.branches.unshift(main);
      renderBranch();
    } catch { /* giữ danh sách hiện có */ }
  }
  let agent = null;
  function switchBranch(name, { fromAgent = false } = {}) {
    if (!name || name === st.branch) { agent?.onBranchChange(st.branch, fromAgent); return; }
    st.branch = name;
    renderBranch();
    agent?.onBranchChange(name, fromAgent);
    loadTree().then(() => {
      st.open.forEach((t) => reloadFile(t.path));
      for (const f of filePanels.values()) loadPanel(f);
    });
    refreshRun();
  }
  $('#ws-main').onclick = () => switchBranch(main);
  $('#ws-filter').oninput = (e) => { st.filter = e.target.value.toLowerCase(); renderTree(); };

  // ---------- cây file ----------
  async function loadTree() {
    $('#ws-files').innerHTML = '<p class="muted">Đang tải cây file...</p>';
    try {
      const t = await gh(`${rp}/git/trees/${encodeURIComponent(st.branch)}?recursive=1`);
      st.truncated = t.truncated;
      st.files = t.tree.filter((x) => x.type === 'blob');
      st.shas = Object.fromEntries(st.files.map((f) => [f.path, f.sha]));
      renderTree();
    } catch (e) {
      $('#ws-files').innerHTML = `<p class="err">${esc(e.message)}${e.message.startsWith('409') ? ' (repo trống?)' : ''}</p>`;
    }
  }

  const filePanels = new Map(); // path -> { o, el, tab }  (chế độ nhiều file: mỗi file một khung 3D)
  function buildNested(paths) {
    const rootN = { dirs: {}, files: [] };
    for (const p of paths) {
      const parts = p.split('/');
      let n = rootN;
      parts.slice(0, -1).forEach((d) => { n = n.dirs[d] ||= { dirs: {}, files: [] }; });
      n.files.push(p);
    }
    return rootN;
  }
  const isAct = (f) => (st.multi ? filePanels.has(f) : st.active === f);
  let rowI = 0;
  function renderNode(n, prefix, depth, force) {
    let h = '';
    for (const d of Object.keys(n.dirs).sort()) {
      const path = prefix + d;
      const open = force || st.open_dirs.has(path);
      h += `<div class="fn dir" style="--i:${Math.min(rowI++, 45)};padding-left:${depth * 14 + 8}px" data-dir="${esc(path)}">${open ? '▾' : '▸'} ${esc(d)}</div>`;
      if (open) h += renderNode(n.dirs[d], path + '/', depth + 1, force);
    }
    for (const f of n.files.sort()) {
      h += `<div class="fn file ${isAct(f) ? 'act' : ''}" style="--i:${Math.min(rowI++, 45)};padding-left:${depth * 14 + 8}px${filePanels.get(f)?.color ? ';--wc:' + filePanels.get(f).color : ''}" data-file="${esc(f)}">${esc(f.split('/').pop())}</div>`;
    }
    return h;
  }
  function renderTree() {
    const q = st.filter;
    const paths = st.files.map((f) => f.path).filter((p) => !q || p.toLowerCase().includes(q));
    rowI = 0;
    const html = renderNode(buildNested(paths), '', 0, !!q);
    const first = !st.treeShown && paths.length > 0; // lần đầu: các dòng hiện lần lượt như đang viết ra
    if (paths.length) st.treeShown = true;
    $('#ws-files').classList.toggle('fresh', first);
    if (first) setTimeout(() => $('#ws-files')?.classList.remove('fresh'), 2800);
    $('#ws-files').innerHTML = (html || '<p class="muted">Không có file.</p>') + (st.truncated ? '<p class="err">Cây quá lớn, chỉ hiện một phần.</p>' : '');
    $('#ws-files').querySelectorAll('.dir').forEach((el) => (el.onclick = () => {
      const d = el.dataset.dir;
      st.open_dirs.has(d) ? st.open_dirs.delete(d) : st.open_dirs.add(d);
      renderTree();
    }));
    $('#ws-files').querySelectorAll('.file').forEach((el) => (el.onclick = () => (st.multi ? openFilePanel(el.dataset.file) : openFile(el.dataset.file))));
  }

  // ---------- chế độ nhiều file: mỗi file một khung code 3D, mở cùng lúc ----------
  // mỗi file một khung độc lập, rải thoải mái trong không gian 3D: cung cong hướng về phía người xem, nhiều hàng khi nhiều file
  // FILES (danh sách + HINO) nằm GIỮA; các khung file mở lần lượt: 1 phải, 2 trái, 3 trên, 4 dưới, rồi 4 góc (phải-trên, trái-trên, phải-dưới, trái-dưới), rồi các vòng ngoài
  const CELL_X = 27, CELL_Y = 27;
  const SLOT_CELLS = (() => {
    const prio = (i, j) => (j === 0 ? (i > 0 ? 0 : 1) : i === 0 ? (j > 0 ? 2 : 3) : 4 + (i > 0 ? 0 : 1) + (j > 0 ? 0 : 2));
    const cells = [];
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (i || j) cells.push([i, j]);
    cells.sort((a, b) => Math.max(Math.abs(a[0]), Math.abs(a[1])) - Math.max(Math.abs(b[0]), Math.abs(b[1])) || Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]) || prio(...a) - prio(...b) || a[0] - b[0] || a[1] - b[1]);
    return cells.map(([i, j]) => [i * CELL_X, j * CELL_Y]);
  })();
  const PAL = ['#00ff66']; // một màu duy nhất (màu chủ đề) cho mọi khung file và dây nối
  let fitKey = '';
  function layout() {
    // mỗi file giữ một ô (slot) cố định: mở file mới không làm các khung cũ xê dịch hay vẽ lại
    const fps = [...filePanels.values()], used = new Set(fps.map((f) => f.slot).filter((x) => x != null));
    for (const f of fps) if (f.slot == null) { let k = 0; while (used.has(k)) k++; f.slot = k; used.add(k); }
    const pos = (k) => SLOT_CELLS[k % SLOT_CELLS.length];
    for (const f of fps) {
      f.color = PAL[f.slot % PAL.length];
      f.el.style.borderColor = f.color; f.el.style.setProperty('--wc', f.color);
      if (f.o.userData.moved) continue; // panel người dùng đã tự kéo: giữ nguyên chỗ
      const [x, y] = pos(f.slot);
      f.o.position.set(x, y, f.o.position.z || 0.6);
      f.o.rotation.y = 0;
    }
    if (!filesPanel.userData.moved) filesPanel.position.set(0, 0, filesPanel.position.z || 0.6);
    const xs = [...used].map((k) => pos(k)), ext = Math.max(11, ...xs.map((c) => Math.abs(c[0]) + 10)), T = Math.max(15, ...xs.map((c) => c[1] + 12)), B = Math.min(-15, ...xs.map((c) => c[1] - 12));
    const key = ext + ':' + T + ':' + B;
    if (key !== fitKey) { // chỉ chỉnh camera khi phạm vi các khung đổi
      fitKey = key;
      sp.refit([2 * ext + 8, T - B + 6], [0, (T + B) / 2, 0]);
    }
    paintRows();
  }
  function paintRows() {
    const el = $('#ws-files'); if (!el) return;
    el.querySelectorAll('.fn.file').forEach((r) => { const c = filePanels.get(r.dataset.file)?.color; if (c) r.style.setProperty('--wc', c); else r.style.removeProperty('--wc'); });
  }
  function paintPanel(fp) {
    const { tab, el } = fp;
    const bar = el.querySelector('.bar'), wrap = el.querySelector('.codewrap');
    if (tab.loading) { bar.innerHTML = ''; wrap.innerHTML = '<div class="empty">Đang tải...</div>'; return; }
    if (tab.error) { bar.innerHTML = ''; wrap.innerHTML = `<div class="empty err">${esc(tab.error)}</div>`; return; }
    if (tab.binary) { bar.innerHTML = ''; wrap.innerHTML = tab.image ? `<div class="imgview"><img src="${tab.image}" alt="${esc(tab.path)}" draggable="false"></div>` : `<div class="empty">File nhị phân (${tab.size} byte), không xem được.</div>`; return; }
    bar.innerHTML = `<span class="muted grow">${tab.text.split('\n').length} dòng</span><input data-msg value="Update ${esc(tab.path)}" /><button class="primary" data-commit ${tab.text === tab.orig ? 'disabled' : ''}>Commit &amp; push</button>`;
    const lines = () => Array.from({ length: tab.text.split('\n').length }, (_, i) => i + 1).join('\n');
    wrap.innerHTML = '<pre class="ln"></pre><textarea spellcheck="false" wrap="off"></textarea>';
    const ta = wrap.querySelector('textarea'), ln = wrap.querySelector('.ln'), btn = bar.querySelector('[data-commit]');
    ta.value = tab.text; ln.textContent = lines();
    ta.onscroll = () => (ln.scrollTop = ta.scrollTop);
    ta.oninput = () => { tab.text = ta.value; ln.textContent = lines(); btn.disabled = tab.text === tab.orig; };
    ta.onkeydown = (e) => { if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); ta.oninput(); } };
    btn.onclick = async () => {
      btn.disabled = true; btn.textContent = 'Đang push...';
      try {
        const r = await gh(`${rp}/contents/${tab.path}`, { method: 'PUT', body: JSON.stringify({ message: bar.querySelector('[data-msg]').value || `Update ${tab.path}`, content: b64enc(tab.text), sha: st.shas[tab.path], branch: st.branch }) });
        st.shas[tab.path] = r.content.sha; tab.orig = tab.text; refreshRun();
      } catch (e) { await uiAlert('Lỗi commit', e.message); }
      paintPanel(fp);
    };
  }
  async function loadPanel(fp) {
    try { Object.assign(fp.tab, await fetchContent(fp.tab.path), { loading: false, error: null }); fp.tab.orig = fp.tab.text; } catch (e) { Object.assign(fp.tab, { loading: false, error: e.message }); }
    paintPanel(fp);
  }
  function openFilePanel(path) {
    const had = filePanels.get(path);
    if (had) { u.raisePanel(had.o); return; }
    const body = document.createElement('div');
    body.className = 'ws-edit';
    body.innerHTML = '<div class="bar"></div><div class="codewrap"><div class="empty">Đang tải...</div></div>';
    const o = mkPanel(path.split('/').pop(), 600, 700, body, { pos: [0, 0, 0] });
    const el = o.element;
    const fp = { o, el, tab: { path, loading: true }, revealed: false, born: performance.now() };
    el.classList.remove('pn-in'); el.classList.add('pn-wait'); // dây chạy ra trước, xong mới hiện khung
    filePanels.set(path, fp);
    el.querySelector('.holo-bar').insertAdjacentHTML('beforeend', '<b class="grow"></b><b data-x style="cursor:pointer;padding:0 4px" title="Đóng">×</b>');
    el.querySelector('[data-x]').onclick = (e) => { e.stopPropagation(); closeFilePanel(path); };
    layout();
    paintPanel(fp); renderTree();
    return loadPanel(fp);
  }
  function closeFilePanel(path) {
    const fp = filePanels.get(path);
    if (!fp) return;
    fp.wire?.remove(); fp.stub?.remove(); fp.pulse?.remove(); fp.pulseStub?.remove(); sp.removePanel(fp.o); els.splice(els.indexOf(fp.el), 1);
    filePanels.delete(path);
    layout(); // xếp lại cho khít
    renderTree();
  }
  $('#ws-openall').onclick = () => {
    [...$('#ws-files').querySelectorAll('.file')].map((e) => e.dataset.file).slice(0, 12).forEach(openFilePanel);
  };

  // ---------- file / tab ----------
  async function fetchContent(path) {
    const sha = st.shas[path];
    if (!sha) throw new Error('file không tồn tại');
    const b = await gh(`${rp}/git/blobs/${sha}`);
    const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', ico: 'image/x-icon', avif: 'image/avif' }[path.split('.').pop().toLowerCase()];
    if (mime) return { binary: true, size: b.size, image: `data:${mime};base64,${b.content.replace(/\s/g, '')}`, sha }; // ảnh: hiển thị trực tiếp từ nội dung base64 của blob
    let text;
    try { text = b64dec(b.content); } catch { return { binary: true, image: null, size: b.size }; }
    if (text.includes('\u0000')) return { binary: true, image: null, size: b.size };
    return { text, sha, binary: false, image: null };
  }

  async function openFile(path) {
    let tab = st.open.find((t) => t.path === path);
    if (!tab) {
      tab = { path, loading: true };
      st.open.push(tab);
    }
    st.active = path;
    renderTabs(); renderTree(); renderCode();
    if (tab.loading) {
      try { Object.assign(tab, await fetchContent(path), { loading: false }); tab.orig = tab.text; } catch (e) { Object.assign(tab, { loading: false, error: e.message }); }
      if (st.active === path) renderCode();
    }
  }

  async function reloadFile(path) {
    const tab = st.open.find((t) => t.path === path);
    if (!tab) return;
    try { Object.assign(tab, await fetchContent(path), { error: null }); tab.orig = tab.text; } catch (e) { tab.error = e.message; }
    if (st.active === path) renderCode();
    renderTabs();
  }

  function closeTab(path) {
    const i = st.open.findIndex((t) => t.path === path);
    st.open.splice(i, 1);
    if (st.active === path) st.active = st.open[Math.max(0, i - 1)]?.path || null;
    renderTabs(); renderCode(); renderTree();
  }

  function renderTabs() {
    $('#ws-tabs').innerHTML = st.open.map((t) => `<div class="tab ${t.path === st.active ? 'act' : ''} ${t.text !== t.orig ? 'dirty' : ''}" data-p="${esc(t.path)}"><span>${esc(t.path.split('/').pop())}</span><b data-x="${esc(t.path)}">×</b></div>`).join('');
    $('#ws-tabs').querySelectorAll('.tab').forEach((el) => (el.onclick = (e) => { if (e.target.dataset.x) closeTab(e.target.dataset.x); else { st.active = el.dataset.p; renderTabs(); renderCode(); renderTree(); } }));
  }

  function renderCode() {
    const tab = st.open.find((t) => t.path === st.active);
    const bar = $('#ws-bar'), wrap = $('#ws-code');
    if (!tab) { bar.innerHTML = ''; wrap.innerHTML = '<div class="empty"></div>'; return; }
    if (tab.loading) { bar.innerHTML = ''; wrap.innerHTML = '<div class="empty">Đang tải...</div>'; return; }
    if (tab.error) { bar.innerHTML = ''; wrap.innerHTML = `<div class="empty err">${esc(tab.error)}</div>`; return; }
    if (tab.binary) { bar.innerHTML = `<span class="muted">${esc(tab.path)}</span>`; wrap.innerHTML = tab.image ? `<div class="imgview"><img src="${tab.image}" alt="${esc(tab.path)}" draggable="false"></div>` : `<div class="empty">File nhị phân (${tab.size} byte), không xem được.</div>`; return; }
    bar.innerHTML = `<span class="muted grow">${esc(tab.path)} · ${tab.text.split('\n').length} dòng</span>
      <input id="ws-msg" value="Update ${esc(tab.path)}" /><button class="primary" id="ws-commit" ${tab.text === tab.orig ? 'disabled' : ''}>Commit &amp; push</button>`;
    const lines = () => Array.from({ length: tab.text.split('\n').length }, (_, i) => i + 1).join('\n');
    wrap.innerHTML = `<pre class="ln" id="ws-ln">${lines()}</pre><textarea id="ws-ta" spellcheck="false" wrap="off"></textarea>`;
    if (st.revealed !== tab.path) { // mở file mới: code lộ ra từ trên xuống theo từng dòng
      st.revealed = tab.path;
      wrap.style.setProperty('--rd', `${Math.min(1.8, 0.35 + tab.text.split('\n').length * 0.012).toFixed(2)}s`);
      wrap.classList.remove('reveal'); void wrap.offsetWidth; wrap.classList.add('reveal');
      wrap.onanimationend = () => wrap.classList.remove('reveal');
    }
    const ta = $('#ws-ta'), ln = $('#ws-ln');
    ta.value = tab.text;
    ta.onscroll = () => (ln.scrollTop = ta.scrollTop);
    ta.oninput = () => {
      tab.text = ta.value; ln.textContent = lines();
      $('#ws-commit').disabled = tab.text === tab.orig; renderTabs();
    };
    ta.onkeydown = (e) => {
      if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); ta.oninput(); }
    };
    $('#ws-commit').onclick = async () => {
      const btn = $('#ws-commit');
      btn.disabled = true; btn.textContent = 'Đang push...';
      try {
        const r = await gh(`${rp}/contents/${tab.path}`, { method: 'PUT', body: JSON.stringify({ message: $('#ws-msg').value || `Update ${tab.path}`, content: b64enc(tab.text), sha: st.shas[tab.path], branch: st.branch }) });
        st.shas[tab.path] = r.content.sha;
        tab.orig = tab.text;
        refreshRun();
      } catch (e) { await uiAlert('Lỗi commit', e.message); }
      renderCode(); renderTabs();
    };
  }

  // ---------- trạng thái workflow ----------
  async function refreshRun() {
    try {
      const j = await gh(`${rp}/actions/runs?per_page=1`);
      const w = j.workflow_runs[0];
      $('#ws-run').innerHTML = w ? `<span class="dot ${esc(w.conclusion || w.status)}"></span> <a target="_blank" rel="noopener" href="${esc(w.html_url)}">${esc(w.name)}: ${esc(w.conclusion || w.status)}</a>` : '';
    } catch { /* chưa có quyền / không có Actions */ }
  }

  // ---------- agent ----------
  let treeTimer;
  agent = mountAgent($('#ws-agent'), repo, gh, {
    getBranch: () => st.branch,
    setBranch: (n) => { switchBranch(n, { fromAgent: true }); loadBranches(); },
    onWork: (path) => { // mở các thư mục cha để thấy file, rồi nối HINO tới file đó
      const ps = path.split('/'); for (let i = 1; i < ps.length; i++) st.open_dirs.add(ps.slice(0, i).join('/'));
      st.work = { path, until: performance.now() + 9000 };
      renderTree();
    },
    getContext: () => {
      const openList = st.multi ? [...filePanels.keys()] : (st.active ? [st.active] : []);
      return `Nhánh làm việc: ${st.branch}${openList.length ? `; Khung file đang mở trên màn hình: ${openList.join(', ')}` : '; Chưa có khung file nào đang mở'}`;
    },
    openFile: (path) => (st.multi ? openFilePanel(path) : openFile(path)),
    closeFile: (path) => {
      if (path === '*') [...filePanels.keys()].forEach(closeFilePanel);
      else { closeFilePanel(path); if (st.open.some((x) => x.path === path)) closeTab(path); }
    },
    onRename: (updated) => {
      rp = `/repos/${updated.full_name}`;
      const h1 = $('.ws-head h1');
      if (h1) h1.textContent = updated.full_name;
      document.title = `${updated.name} · HINO Git`;
    },
    onChange: async (path, kind, extra) => {
      if (kind === 'pr') { st.pr = extra; renderBranch(); return; }
      clearTimeout(treeTimer);
      treeTimer = setTimeout(async () => {
        await Promise.all([loadTree(), loadBranches()]);
        for (const t of st.open) if (t.path === path || !path) await reloadFile(t.path);
        for (const f of filePanels.values()) if (f.tab.path === path || !path) await loadPanel(f);
        refreshRun();
      }, 800);
      if (kind === 'write') setTimeout(() => (st.multi ? openFilePanel(path) : openFile(path).then(() => reloadFile(path))), 1200); // hiện luôn code AI vừa sửa
      if (kind === 'delete') { const t = st.open.find((x) => x.path === path); if (t) closeTab(path); closeFilePanel(path); }
    },
  });

  // đường mạch nối từ lõi HINO tới dòng file đang thao tác (file HINO vừa đọc/ghi, hoặc file đang mở)
  const offIn = (el, anc) => { let x = 0, y = 0; for (let n = el; n && n !== anc; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x, y }; };
  let lastD = '', lastRow = null;
  const linkLoop = () => {
    if (closed) return;
    const tree = $('.ws-tree'), filesEl = $('#ws-files'), core = $('.hn-core'), svg = $('.ws-link');
    if (tree && filesEl && core && svg) {
      const now = performance.now();
      const path = st.work && now < st.work.until ? st.work.path : st.active;
      const row = path ? [...filesEl.querySelectorAll('.fn.file')].find((r) => r.dataset.file === path) : null;
      if (row !== lastRow) { lastRow?.classList.remove('touch'); row?.classList.add('touch'); lastRow = row; }
      let d = '';
      if (row) {
        const c = offIn(core, tree), cy = c.y + core.offsetHeight / 2;
        const f = offIn(filesEl, tree), r = offIn(row, tree), W = tree.offsetWidth, gx = -12;
        const ry = Math.max(f.y + 6, Math.min(f.y + filesEl.clientHeight - 6, r.y - filesEl.scrollTop + row.offsetHeight / 2));
        const pad = parseFloat(row.style.paddingLeft) || 8, endX = Math.max(f.x + 2, f.x + pad - 3);
        d = `M${c.x},${cy}H${gx}V${ry}H${endX}`;
        svg.setAttribute('viewBox', `0 0 ${W} ${tree.offsetHeight}`);
      }
      if (d !== lastD) { lastD = d; $('#ws-link-b').setAttribute('d', d); $('#ws-link-p').setAttribute('d', d); }
    }
    requestAnimationFrame(linkLoop);
  };
  requestAnimationFrame(linkLoop);

  // dây nối từ dòng file trong danh sách tới khung 3D của file đó (vẽ lớp phủ theo toạ độ màn hình, cập nhật mỗi khung hình)
  const NS = 'http://www.w3.org/2000/svg';
  const wires = document.createElementNS(NS, 'svg');
  wires.setAttribute('class', 'ws-wires');
  document.body.insertBefore(wires, document.getElementById('css3d') || null); // dây nằm DƯỚI các khung: khung che dây, dây không đè lên khung
  const stubs = document.createElementNS(NS, 'svg'); // đoạn ngắn từ dòng file tới mép khung FILES (nằm trên để thấy dây xuất phát từ file nào)
  stubs.setAttribute('class', 'ws-wires top');
  document.body.appendChild(stubs);
  const rng = document.createRange();
  // bo góc vát 45° cho dây (giống sơ đồ repo): cắt mỗi góc rẽ bằng một đoạn chéo
  function chamfer(pts0, K = 4) {
    let pts = pts0.filter((p, i) => i === 0 || Math.abs(p.x - pts0[i - 1].x) + Math.abs(p.y - pts0[i - 1].y) > 0.5);
    pts = pts.filter((p, i) => i === 0 || i === pts.length - 1 || !((pts[i - 1].x === p.x && p.x === pts[i + 1].x) || (pts[i - 1].y === p.y && p.y === pts[i + 1].y)));
    let d = 'M' + pts[0].x + ',' + pts[0].y;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y), k = Math.min(K, l1 / 2, l2 / 2);
      d += 'L' + (b.x - ((b.x - a.x) / l1) * k) + ',' + (b.y - ((b.y - a.y) / l1) * k) + 'L' + (b.x + ((c.x - b.x) / l2) * k) + ',' + (b.y + ((c.y - b.y) / l2) * k);
    }
    const e = pts[pts.length - 1];
    return d + 'L' + e.x + ',' + e.y;
  }
  // định tuyến dây vuông góc, tự tránh mọi khung: lưới Hanan quanh các khung + Dijkstra (phạt khi rẽ)
  // độ dài đoạn [x1,y1]-[x2,y2] (ngang/dọc) trùng với các đoạn dây khác đã vẽ: phạt để dây không chồng lên nhau
  function overlapLen(x1, y1, x2, y2, segs) {
    let sum = 0;
    for (const g of segs) {
      if (y1 === y2 && g[1] === g[3] && Math.abs(g[1] - y1) < 2) sum += Math.max(0, Math.min(Math.max(x1, x2), Math.max(g[0], g[2])) - Math.max(Math.min(x1, x2), Math.min(g[0], g[2])));
      else if (x1 === x2 && g[0] === g[2] && Math.abs(g[0] - x1) < 2) sum += Math.max(0, Math.min(Math.max(y1, y2), Math.max(g[1], g[3])) - Math.max(Math.min(y1, y2), Math.min(g[1], g[3])));
    }
    return sum;
  }
  function route(S, E, obs, used = []) {
    const uniq = (a) => { a.sort((p, q) => p - q); const o = []; for (const v of a) if (!o.length || v - o[o.length - 1] > 0.5) o.push(v); return o; };
    let xs = [S.x, E.x], ys = [S.y, E.y];
    for (const o of obs) { xs.push(o.l, o.r); ys.push(o.t, o.b); }
    xs = uniq(xs); ys = uniq(ys);
    const mid = (a) => { const o = []; for (let i = 0; i < a.length; i++) { o.push(a[i]); if (i + 1 < a.length) o.push((a[i] + a[i + 1]) / 2); } return o; };
    xs = mid(xs); ys = mid(ys);
    const nx = xs.length, ny = ys.length;
    const inside = (x, y) => obs.some((o) => x > o.l + 0.01 && x < o.r - 0.01 && y > o.t + 0.01 && y < o.b - 0.01);
    const blocked = new Uint8Array(nx * ny);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) blocked[i * ny + j] = inside(xs[i], ys[j]) ? 1 : 0;
    const near = (a, v) => { let k = 0; for (let i = 1; i < a.length; i++) if (Math.abs(a[i] - v) < Math.abs(a[k] - v)) k = i; return k; };
    const si = near(xs, S.x), sj = near(ys, S.y), ei = near(xs, E.x), ej = near(ys, E.y);
    if (blocked[si * ny + sj] || blocked[ei * ny + ej]) return null;
    const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1], TURN = 70;
    const dist = new Float64Array(nx * ny * 4).fill(Infinity), prev = new Int32Array(nx * ny * 4).fill(-1);
    const heap = []; // [cost, state]
    const push = (c, v) => { heap.push([c, v]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const s0 = (si * ny + sj) * 4; dist[s0] = 0; push(0, s0);
    let goal = -1;
    while (heap.length) {
      const [c, v] = pop();
      if (c > dist[v]) continue;
      const d = v & 3, node = v >> 2, i = (node / ny) | 0, j = node % ny;
      if (i === ei && j === ej) { goal = v; break; }
      for (let nd = 0; nd < 4; nd++) {
        const ni = i + DX[nd], nj = j + DY[nd];
        if (ni < 0 || nj < 0 || ni >= nx || nj >= ny || blocked[ni * ny + nj]) continue;
        if (inside((xs[i] + xs[ni]) / 2, (ys[j] + ys[nj]) / 2)) continue;
        const nc = c + Math.abs(xs[ni] - xs[i]) + Math.abs(ys[nj] - ys[j]) + (nd !== d ? TURN : 0) + (used.length ? 4 * overlapLen(xs[i], ys[j], xs[ni], ys[nj], used) : 0);
        const nv = (ni * ny + nj) * 4 + nd;
        if (nc < dist[nv]) { dist[nv] = nc; prev[nv] = v; push(nc, nv); }
      }
    }
    if (goal < 0) return null;
    const pts = [];
    for (let v = goal; v >= 0; v = prev[v]) { const node = v >> 2; pts.push({ x: xs[(node / ny) | 0], y: ys[node % ny] }); }
    pts.reverse();
    return pts.filter((p, k) => k === 0 || k === pts.length - 1 || !((pts[k - 1].x === p.x && p.x === pts[k + 1].x) || (pts[k - 1].y === p.y && p.y === pts[k + 1].y)));
  }
  // rê chuột vào khung file hoặc vào dòng file đã mở: dây của file đó sáng lên
  let hoverPath = null;
  const onHover = (e) => {
    const t = e.target;
    const row = t?.closest?.('.fn.file');
    if (row) { hoverPath = row.dataset.file; return; }
    hoverPath = null;
    for (const fp of filePanels.values()) if (fp.el.contains(t)) { hoverPath = fp.tab.path; break; }
  };
  window.addEventListener('pointermove', onHover);
  window.addEventListener('pointerleave', () => { hoverPath = null; });
  let lastObs = [], lastMove = 0;
  const wireLoop = () => {
    if (closed) { wires.remove(); stubs.remove(); return; }
    const filesEl = $('#ws-files');
    const on = sp.isActive() && filesEl;
    wires.style.display = stubs.style.display = on ? '' : 'none';
    if (on) {
      const fr = filesEl.getBoundingClientRect();
      const t0 = performance.now(), fcx = (fr.left + fr.right) / 2;
      const raw = els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
      const cur = raw.map((r) => ({ l: r.l - 5, r: r.r + 5, t: r.t - 5, b: r.b + 5 }));
      // chống rung: chỉ coi là "khung đã dịch" khi lệch từ 2px trở lên (đuôi nội suy camera/dưới-pixel không làm dây đổi đường liên tục)
      if (lastObs.length !== cur.length || cur.some((o, i) => Math.abs(o.l - lastObs[i].l) >= 2 || Math.abs(o.r - lastObs[i].r) >= 2 || Math.abs(o.t - lastObs[i].t) >= 2 || Math.abs(o.b - lastObs[i].b) >= 2)) { lastObs = cur; lastMove = t0; }
      const obs = lastObs;
      const sig = obs.map((o) => Math.round(o.l) + ',' + Math.round(o.t) + ',' + Math.round(o.r) + ',' + Math.round(o.b)).join(';');
      const reveal = (fp) => { fp.revealed = true; fp.wire && (fp.wire.style.strokeDasharray = fp.wire.style.strokeDashoffset = ''); fp.el.classList.remove('pn-wait'); fp.el.style.setProperty('--pd', '0s'); fp.el.classList.add('pn-in'); };
      // làn riêng cho từng dây ở mép danh sách: dây đi lên/xuống xếp làn sao cho không cắt nhau, không chạy chồng
      const pre = [];
      for (const fp of filePanels.values()) {
        const row = fp.row?.isConnected ? fp.row : (fp.row = filesEl.querySelector('.fn.file[data-file="' + CSS.escape(fp.tab.path) + '"]'));
        const bar = fp.el.querySelector('.holo-bar');
        if (!row || !bar) { fp.pre = null; continue; }
        const rr = row.getBoundingClientRect(), br = bar.getBoundingClientRect();
        const cx = (br.left + br.right) / 2, centered = Math.abs(cx - fcx) < fr.width * 0.75;
        const side = centered ? 1 : cx < fcx ? -1 : 1;
        const sy = Math.max(fr.top + 4, Math.min(fr.bottom - 4, rr.top + rr.height / 2)), ty = br.top + br.height / 2;
        pre.push(fp.pre = { fp, side, centered, sy, ty, up: ty < sy });
      }
      for (const side of [-1, 1]) for (const up of [true, false]) {
        const g = pre.filter((q) => q.side === side && q.up === up).sort((a, b) => (up ? a.sy - b.sy : b.sy - a.sy));
        g.forEach((q, i) => { q.lane = (i * 2 + (up ? 0 : 1)) * 3; });
      }
      for (const fp of filePanels.values()) {
        if (!fp.revealed && t0 - fp.born > 3000) reveal(fp); // phòng khi không có dòng file để nối dây: vẫn hiện khung
        const w = fp.wire || (fp.wire = (() => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', 'lk-base wire'); wires.appendChild(p); return p; })());
        const row = fp.row?.isConnected ? fp.row : (fp.row = filesEl.querySelector('.fn.file[data-file="' + CSS.escape(fp.tab.path) + '"]'));
        const bar = fp.el.querySelector('.holo-bar');
        if (!row || !bar) { w.setAttribute('d', ''); fp.wdSet = ''; for (const k of ['stub', 'pulse', 'pulseStub']) if (fp[k]) fp[k].style.display = 'none'; continue; } // dòng file bị ẩn/gập: ẩn luôn đoạn ngắn và xung điện, không để sót lại giữa màn hình
        const rr = row.getBoundingClientRect(), br = bar.getBoundingClientRect();
        const side = fp.pre?.side ?? ((br.left + br.right) / 2 < fcx ? -1 : 1); // khung nằm bên trái hay phải danh sách (khung ở cột giữa: đi mép phải)
        rng.selectNodeContents(row);
        const lsx = side > 0 ? Math.min(fr.right - 4, rng.getBoundingClientRect().right + 4) : fr.left + 4;
        const lsy = Math.max(fr.top + 4, Math.min(fr.bottom - 4, rr.top + rr.height / 2));
        const ltx = fp.pre?.centered ? (side > 0 ? br.right : br.left) : (side > 0 ? br.left : br.right), lty = br.top + br.height / 2;
        const live = [lsx, lsy, ltx, lty];
        // zoom/cuộn không gian = phép co giãn đồng dạng + tịnh tiến của toàn bộ bố cục: giữ nguyên TUYẾN dây đã định tuyến, chỉ biến đổi toạ độ (không đổi đường, không nhấp nháy khi zoom)
        let tpts = null; fp.tstrict = false;
        if (fp.ref && fp.rpts && raw.length === fp.ref.raw.length && fp.ref.fw > 0) {
          const a = fr.width / fp.ref.fw, bx = fr.left - a * fp.ref.fl, by = fr.top - a * fp.ref.ft, tol = 3;
          const ok = a > 0 && Math.abs(fr.height - a * fp.ref.fh) < tol && fp.ref.side === side
            && raw.every((o, i) => { const q = fp.ref.raw[i]; return Math.abs(a * q.l + bx - o.l) < tol && Math.abs(a * q.r + bx - o.r) < tol && Math.abs(a * q.t + by - o.t) < tol && Math.abs(a * q.b + by - o.b) < tol; })
            && fp.ref.ends.every((v, i) => Math.abs(a * v + (i % 2 ? by : bx) - live[i]) < tol);
          const T = () => fp.rpts.map((q) => ({ x: a * q.x + bx, y: a * q.y + by }));
          if (ok) { tpts = T(); fp.tstrict = true; }
          else if (a > 0 && t0 - Math.max(lastMove, fp.lm || 0) < 140) { // đang zoom/dịch camera nhưng chưa khớp tuyệt đối (camera xoay nhẹ khi nội suy): vẫn giữ TUYẾN cũ, chỉ ghim hai đầu vào đúng chỗ, không nhảy sang đường tạm
            tpts = T(); const n = tpts.length, r0 = fp.rpts;
            tpts[0] = { x: live[0], y: live[1] }; tpts[n - 1] = { x: live[2], y: live[3] };
            if (Math.abs(r0[0].y - r0[1].y) < 0.01) tpts[1].y = live[1];
            if (Math.abs(r0[n - 1].y - r0[n - 2].y) < 0.01) tpts[n - 2].y = live[3];
          }
        }
        if (!fp.held || tpts || fp.held.some((v, i) => Math.abs(v - live[i]) >= 2)) { fp.held = live; if (!tpts) fp.lm = t0; } // giữ toạ độ đã ổn định, bỏ qua lệch dưới 2px
        const [sx, sy, tx, ty] = fp.held;
        const moving = t0 - Math.max(lastMove, fp.lm || 0) < 140; // đang zoom/kéo: dùng đường nhanh, đứng yên rồi mới định tuyến tránh khung (mượt hơn)
        const lane = fp.pre?.lane || 0, ctr = fp.pre?.centered;
        const S = { x: side > 0 ? fr.right + 12 + lane : fr.left - 12 - lane, y: sy }, E = { x: ctr ? tx + side * 8 : tx - side * 8, y: ty };
        const key = sig + '|' + side + '|' + Math.round(sx) + ',' + Math.round(sy) + ',' + Math.round(tx) + ',' + Math.round(ty);
        const quickPts = [{ x: sx, y: sy }, { x: S.x, y: sy }, { x: S.x, y: ty }, { x: tx, y: ty }]; // đường vuông tức thời, luôn bám theo
        if (tpts) { fp.wd = chamfer(tpts); if (fp.tstrict) fp.wkey = key; }
        else if (fp.wkey !== key) {
          if (!moving) { // đứng yên: định tuyến tránh khung đúng một lần cho mỗi bố cục (không phụ thuộc thời gian khung hình nên không nhấp nháy giữa hai kiểu đường)
            fp.wkey = key;
            const used = [];
            for (const o of filePanels.values()) if (o !== fp && o.curPts) for (let k = 1; k < o.curPts.length; k++) used.push([o.curPts[k - 1].x, o.curPts[k - 1].y, o.curPts[k].x, o.curPts[k].y]);
            const pts = route(S, E, obs, used);
            const full = pts ? [{ x: sx, y: sy }, ...pts, { x: tx, y: ty }] : null;
            fp.wd = chamfer(full || quickPts);
            fp.rpts = full; fp.ref = full ? { raw: raw.map((o) => ({ ...o })), fl: fr.left, ft: fr.top, fw: fr.width, fh: fr.height, side, ends: [sx, sy, tx, ty] } : null;
          } else fp.wd = chamfer(quickPts);
        }
        fp.curPts = tpts || fp.rpts || quickPts;
        const st2 = fp.stub || (fp.stub = (() => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', 'lk-base wire'); stubs.appendChild(p); return p; })());
        st2.setAttribute('d', 'M' + sx + ',' + sy + 'H' + (side > 0 ? fr.right + 3 : fr.left - 3)); st2.style.stroke = fp.color; st2.style.opacity = w.style.opacity || 1;
        { const mx = (sx + (side > 0 ? fr.right : fr.left)) / 2, hit = document.elementFromPoint(mx, sy); st2.style.display = hit && filesEl.parentElement?.contains(hit) ? '' : 'none'; } // khung khác che lên danh sách thì ẩn đoạn này, không vẽ đè
        if (fp.wdSet !== fp.wd) { fp.wdSet = fp.wd; w.setAttribute('d', fp.wd); }
        if (!fp.revealed && fp.wd) { // dây vẽ dần từ danh sách tới chỗ khung sẽ hiện; chạy xong khung mới xuất hiện
          fp.ds = fp.ds ?? t0;
          const k = Math.min(1, (t0 - fp.ds) / 650), L = w.getTotalLength();
          w.style.strokeDasharray = L + ' ' + L; w.style.strokeDashoffset = String(L * (1 - (1 - (1 - k) ** 3)));
          if (k >= 1) reveal(fp);
        }
        if (fp.wcSet !== fp.color) { fp.wcSet = fp.color; w.style.stroke = fp.color; }
        w.style.opacity = rr.top < fr.top - 2 || rr.bottom > fr.bottom + 2 ? 0.35 : 1;
        const hot = st.work?.path === fp.tab.path && performance.now() < st.work.until;
        const hl = hoverPath === fp.tab.path;
        w.classList.toggle('hl', hl); st2.classList.toggle('hl', hl);
        w.classList.toggle('hot', hot);
        fp.el.classList.toggle('ai-edit', hot); // khung file AI đang chỉnh sửa phát sáng nhấp nháy
        // hiệu ứng truyền điện: các xung sáng chạy dọc dây từ danh sách (HINO) tới khung file đang được AI sửa
        const mk = (svg, key) => fp[key] || (fp[key] = (() => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', 'wire-pulse'); svg.appendChild(p); return p; })());
        const pw = mk(wires, 'pulse'), ps = mk(stubs, 'pulseStub');
        for (const [p, d] of [[pw, fp.wd], [ps, st2.getAttribute('d')]]) {
          p.style.display = hot ? '' : 'none';
          if (hot) { if (p.getAttribute('d') !== d) p.setAttribute('d', d); p.style.stroke = '#eafff3'; }
        }
      }
    }
    requestAnimationFrame(wireLoop);
  };
  requestAnimationFrame(wireLoop);

  layout();
  // khung nhìn ban đầu luôn ôm giữa nội dung: tính lại sau khi trang ổn định và mỗi khi đổi kích thước cửa sổ
  const refitView = () => { if (!closed) { fitKey = ''; layout(); } };
  setTimeout(refitView, 700); setTimeout(refitView, 2200);
  window.addEventListener('resize', refitView);
  renderBranch();
  loadBranches();
  loadTree();
  refreshRun();
  return { close, activate: () => sp.activate(), deactivate: () => sp.deactivate(), isActive: () => sp.isActive() };
}
