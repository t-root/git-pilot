// Hộp thoại thông báo / nhập liệu theo đúng chủ đề HINO Git (thay thế hoàn toàn alert/prompt mặc định của trình duyệt)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function openModal({ title = 'HINO GIT', message = '', link = null, input = null, okText = 'OK', cancelText = null }) {
  return new Promise((resolve) => {
    const bg = document.createElement('div');
    bg.className = 'hn-modal-bg';
    bg.innerHTML = `
      <div class="holo hn-modal" role="dialog" aria-modal="true">
        <div class="holo-bar"><span>${esc(title)}</span><b class="grow"></b><b data-x style="cursor:pointer;padding:0 4px" title="Đóng">×</b></div>
        <form class="holo-body hn-modal-body">
          <p class="hn-modal-msg">${esc(message)}${link ? ` <a target="_blank" rel="noopener" href="${esc(link.href)}">${esc(link.text)}</a>` : ''}</p>
          ${input ? `<input class="hn-modal-in" type="${input.password ? 'password' : 'text'}" placeholder="${esc(input.placeholder || '')}" value="${esc(input.value || '')}" autocomplete="off" spellcheck="false" />` : ''}
          <div class="hn-modal-act">
            ${cancelText ? `<button type="button" data-no>${esc(cancelText)}</button>` : ''}
            <button type="submit" class="primary" data-ok>${esc(okText)}</button>
          </div>
        </form>
      </div>`;
    document.body.appendChild(bg);
    const inp = bg.querySelector('.hn-modal-in');
    const finish = (val) => {
      window.removeEventListener('keydown', onKey, true);
      bg.remove();
      resolve(val);
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(input ? null : undefined); } };
    window.addEventListener('keydown', onKey, true);
    bg.addEventListener('pointerdown', (e) => { if (e.target === bg) finish(input ? null : undefined); });
    bg.querySelector('[data-x]').onclick = () => finish(input ? null : undefined);
    const noBtn = bg.querySelector('[data-no]');
    if (noBtn) noBtn.onclick = () => finish(input ? null : undefined);
    bg.querySelector('form').onsubmit = (e) => { e.preventDefault(); finish(input ? inp.value : true); };
    setTimeout(() => (inp || bg.querySelector('[data-ok]'))?.focus(), 0);
  });
}

export const uiAlert = (title, message) => openModal({ title, message, okText: 'Đóng' });
export const uiPrompt = ({ title = 'HINO GIT', message = '', link = null, placeholder = '', value = '', password = false } = {}) =>
  openModal({ title, message, link, input: { placeholder, value, password }, okText: 'OK', cancelText: 'Huỷ' });
