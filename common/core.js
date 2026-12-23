'use strict';
// Общая логика макетов: переход между экранами, поиск, фильтры, галочки, перетаскивание.
// Разметку и стили каждый вариант задаёт сам. Изменения живут до перезагрузки страницы.
window.CRM = (() => {
  const D = window.DATA;
  const S = { q: '', mgr: '', who: '', ui: {} };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r = document) => r.querySelector(s);

  // ---------- даты и числа
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const day = (n) => { const d = new Date(now); d.setDate(d.getDate() + n); return d; };
  const M = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const dm = (n) => { const d = day(n); return `${d.getDate()}\u00a0${M[d.getMonth()]}`; };
  const iso = (n) => { const d = day(n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const offset = (s) => (s ? Math.round((new Date(s + 'T00:00:00') - now) / 864e5) : null);
  const long = (n, o) => day(n).toLocaleDateString('ru-RU', o || { weekday: 'long', day: 'numeric', month: 'long' });
  const plural = (n, a, b, c) => { const x = n % 100, y = n % 10; return `${n}\u00a0${x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c}`; };
  const money = (v) => (v ? `${(v / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: 1 })}\u00a0млн\u00a0₽` : '0\u00a0₽');
  const sum = (list) => list.reduce((s, c) => s + c.amount, 0);
  const when = (e) => `${e.ago === 0 ? 'сегодня' : e.ago === 1 ? 'вчера' : dm(-e.ago)}, ${e.time}`;

  // ---------- выборки
  const user = (id) => D.users.find((u) => u.id === id)?.name || 'Не назначен';
  const short = (id) => user(id).split(' ')[0];
  const initials = (n) => n.replace(/[«»„“"]/g, '').replace(/^(ООО|АО|ИП|Общество с ограниченной ответственностью)\s+/, '').split(/[\s-]+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const author = (e) => (typeof e.who === 'number' ? user(e.who) : e.who);
  const client = (id) => D.clients.find((c) => c.id === Number(id));
  const hit = (...a) => { const q = S.q.trim().toLowerCase(); return !q || a.join(' ').toLowerCase().includes(q); };
  const clients = () => D.clients.filter((c) => (!S.mgr || String(c.manager) === S.mgr) && hit(c.name, c.inn, c.city, c.topic, c.regions, ...c.contacts.map((k) => k.name + ' ' + k.phone)));
  const inStage = (i) => clients().filter((c) => c.stage === i);
  const allTasks = () => D.clients.flatMap((c) => c.tasks);
  const byDue = (a, b) => (a.due ?? 999) - (b.due ?? 999);
  const tasks = (o = {}) => allTasks().filter((t) => t.done === !!S.ui.done && (!S.who || String(t.who) === S.who) && hit(t.title, client(t.client).name) && (!o.filter || o.filter(t))).sort(byDue);
  const open = (c) => c.tasks.filter((t) => !t.done).sort(byDue);
  const next = (c) => open(c)[0];
  const doneOf = (t) => t.items.filter((i) => i.done).length;
  const cls = (t) => (t.done ? 'ok' : t.due === null ? 'none' : t.due < 0 ? 'late' : t.due === 0 ? 'today' : 'soon');
  const due = (t) => (t.done ? 'выполнена' : t.due === null ? 'без срока' : t.due < 0 ? `просрочена на\u00a0${plural(-t.due, 'день', 'дня', 'дней')}` : t.due === 0 ? 'сегодня' : t.due === 1 ? 'завтра' : `до\u00a0${dm(t.due)}`);
  const groups = (list) => (S.ui.done ? [['ok', 'Выполненные', list]] : [
    ['late', 'Просроченные', list.filter((t) => t.due !== null && t.due < 0)], ['today', 'Сегодня', list.filter((t) => t.due === 0)],
    ['soon', 'Дальше', list.filter((t) => t.due > 0)], ['none', 'Без срока', list.filter((t) => t.due === null)]]).filter((g) => g[2].length);

  // ---------- кусочки разметки без внешнего вида
  const ICON = {
    board: '<path d="M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z"/>', tasks: '<path d="M4 6l1.5 1.5L8 5M4 13l1.5 1.5L8 12M4 20l1.5 1.5L8 19M12 6h8M12 13h8M12 20h8"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', phone: '<path d="M5 4h4l1.5 4.5L8 10.5a12 12 0 0 0 5.5 5.5l2-2.500L20 15v4a1.500 1.500 0 0 1-1.500 1.500A15 15 0 0 1 3.500 5.500 1.500 1.500 0 0 1 5 4z"/>',
    mail: '<path d="M3 6h18v12H3zM3 7l9 6 9-6"/>', chat: '<path d="M4 5h16v11H10l-4 4v-4H4z"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>', cal: '<path d="M4 6h16v14H4zM4 10.500h16M8 3.500V7M16 3.500V7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M14 6l-6 6 6 6"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', list: '<path d="M4 6h16M4 12h16M4 18h16"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500a7.500 7.500 0 0 1 15 0"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>', feed: '<path d="M4 5h16v14H4zM8 9h8M8 13h5"/>', disk: '<path d="M7 18a4 4 0 0 1-.5-8 6 6 0 0 1 11.500 1.500A3.300 3.300 0 0 1 17.500 18z"/>', chart: '<path d="M4 20h16M7 16v-4M12 16V6M17 16v-7"/>', move: '<path d="M4 12h14M13 7l5 5-5 5"/>', note: '<path d="M5 4h14v16H5zM9 9h6M9 13h6"/>',
  };
  const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
  const eventIcon = { create: 'plus', stage: 'move', manager: 'user', comment: 'note', task: 'check', edit: 'note', call: 'phone', in: 'mail', out: 'mail' };
  const eventName = { create: 'Карточка', stage: 'Смена этапа', manager: 'Передача', comment: 'Комментарий', task: 'Задача', edit: 'Правка', call: 'Звонок', in: 'Письмо от клиента', out: 'Письмо клиенту' };
  const opts = (list, val, empty) => (empty === undefined ? '' : `<option value="">${esc(empty)}</option>`) + list.map(([v, n]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const userOpts = D.users.map((u) => [u.id, u.name]);
  const ui = {
    search: (ph = 'Название, ИНН, город, тематика') => `<input type="search" data-q data-f="q" placeholder="${ph}" aria-label="Поиск" value="${esc(S.q)}">`,
    mgr: () => `<select data-set="mgr" data-f="mgr" aria-label="Менеджер">${opts(userOpts, S.mgr, 'Все менеджеры')}</select>`,
    who: () => `<select data-set="who" data-f="who" aria-label="Исполнитель">${opts(userOpts, S.who, 'Все сотрудники')}</select>`,
    doneBtn: () => `<button type="button" class="btn donebtn" data-ui="done:${S.ui.done ? '' : '1'}">${S.ui.done ? 'К открытым' : 'Выполненные'}</button>`,
    stage: (c) => `<select data-stage="${c.id}" data-f="st${c.id}" aria-label="Этап">${opts(D.stages.map((n, i) => [i, n]), c.stage)}</select>`,
    manager: (c) => `<select data-manager="${c.id}" data-f="mn${c.id}" aria-label="Менеджер клиента">${opts(userOpts, c.manager)}</select>`,
    tick: (t) => `<input type="checkbox" data-task="${t.id}" data-f="t${t.id}" aria-label="Выполнена: ${esc(t.title)}" ${t.done ? 'checked' : ''}>`,
    items: (t) => (t.items.length ? `<ul class="chk">${t.items.map((x, i) => `<li><label class="${x.done ? 'done' : ''}"><input type="checkbox" data-item="${t.id}:${i}" data-f="i${t.id}-${i}" ${x.done ? 'checked' : ''}><span>${esc(x.text)}</span></label></li>`).join('')}</ul>` : ''),
    addItem: (t) => `<form class="additem" data-additem="${t.id}"><input name="text" data-f="a${t.id}" placeholder="Добавить пункт" aria-label="Пункт чек-листа" required></form>`,
    newTask: (c, label = 'Поставить задачу') => `<form class="newtask" data-newtask="${c.id}"><input name="title" data-f="nt" placeholder="Что сделать" aria-label="Что сделать" required><select name="who" aria-label="Исполнитель">${opts(userOpts, c.manager)}</select><input name="due" type="date" aria-label="Срок" value="${iso(1)}"><button class="btn" type="submit">${label}</button></form>`,
    comment: (c, ph = 'Комментарий: что обсудили', label = 'Добавить') => `<form class="comment" data-comment="${c.id}"><textarea name="text" rows="2" data-f="cm" placeholder="${ph}" aria-label="Комментарий" required></textarea><button class="btn" type="submit">${label}</button></form>`,
    phone: (k) => `<a class="phone nb" href="tel:${k.phone.replace(/[^+\d]/g, '')}">${esc(k.phone)}</a>`,
    mail: (k) => `<a class="mail" href="mailto:${esc(k.email)}">${esc(k.email)}</a>`,
  };

  // ---------- действия
  const app = document.createElement('div'); app.id = 'app';
  let V, last = '';
  const scrolls = {};
  const route = () => { const [p, id] = location.hash.replace(/^#\/?/, '').split('/'); return { page: V.screens[p] && (p !== 'client' || client(id)) ? p : V.home || 'board', id: Number(id) }; };
  function render() {
    const r = route(); const key = r.page + (r.page === 'client' ? r.id : '');
    const f = document.activeElement?.dataset?.f; const caret = f && document.activeElement.selectionStart;
    document.querySelectorAll('[data-keep]').forEach((x) => { scrolls[x.dataset.keep] = [x.scrollLeft, x.scrollTop]; });
    if (last) scrolls['@' + last] = [0, scrollY];
    app.innerHTML = V.shell(r, V.screens[r.page](r.page === 'client' ? client(r.id) : r));
    document.querySelectorAll('[data-keep]').forEach((x) => { const s = scrolls[x.dataset.keep]; if (s) [x.scrollLeft, x.scrollTop] = s; });
    if (key !== last) scrollTo(0, r.page === 'client' ? 0 : scrolls['@' + key]?.[1] || 0); else scrollTo(0, scrolls['@' + key]?.[1] || 0);
    if (f && key === last) { const el = $(`[data-f="${f}"]`); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(caret, caret); } catch { /* у этого поля нет курсора */ } } }
    last = key;
    parent.postMessage({ crm: location.hash || '#/' + r.page }, '*');
    V.after?.(r);
  }
  let timer;
  function toast(s) { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); } t.textContent = s; t.hidden = false; clearTimeout(timer); timer = setTimeout(() => { t.hidden = true; }, 2200); }
  const log = (c, kind, text) => { const d = new Date(); c.events.unshift({ ago: 0, time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, who: D.me, kind, text }); };
  const task = (id) => allTasks().find((t) => t.id === Number(id));
  function setStage(c, i) { if (c.stage === i) return; log(c, 'stage', `Этап: ${D.stages[c.stage]} → ${D.stages[i]}`); c.stage = i; render(); toast('Этап: ' + D.stages[i]); }
  function newClient() {
    const d = document.createElement('dialog'); d.className = 'new';
    d.innerHTML = '<form method="dialog"><h2>Новый клиент</h2><label>Наименование<input name="name" required></label><label>Город<input name="city"></label><label>Контактное лицо<input name="contact"></label><label>Телефон<input name="phone" type="tel"></label><div><button type="submit">Создать карточку</button><button type="button" data-x>Отмена</button></div></form>';
    document.body.append(d); d.showModal();
    d.addEventListener('close', () => d.remove()); $('[data-x]', d).onclick = () => d.close();
    $('form', d).addEventListener('submit', (e) => {
      const v = Object.fromEntries(new FormData(e.target)); const id = D.clients.length + 1;
      const c = { id, name: v.name, inn: '', city: v.city, address: '', site: '', source: '', stage: 0, manager: D.me, amount: 0, topic: '', regions: '', wishes: '', contacts: v.contact || v.phone ? [{ name: v.contact, role: '', phone: v.phone, email: '' }] : [], tasks: [], events: [] };
      log(c, 'create', 'Создана карточка'); D.clients.push(c); location.hash = '#/client/' + id;
    });
  }
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-ui],[data-new],[data-stub],[data-setstage],[data-card],[data-href]'); if (!el) return;
    const d = el.dataset;
    if (d.ui !== undefined) { e.preventDefault(); const [k, v] = d.ui.split(':'); S.ui[k] = v; render(); } else if (d.new !== undefined) newClient();
    else if (d.stub !== undefined) { e.preventDefault(); toast('Этот раздел в макет не входит'); } else if (d.setstage) { const [c, s] = d.setstage.split(':'); setStage(client(c), Number(s)); } else if (d.href) { if (e.target === el || !e.target.closest('a,button,input,select')) location.hash = d.href; } else if (d.card && !e.target.closest('a,button,input,select,label')) location.hash = '#/client/' + d.card;
  });
  document.addEventListener('input', (e) => { if (e.target.dataset.q !== undefined) { S.q = e.target.value; render(); } });
  document.addEventListener('change', (e) => {
    const d = e.target.dataset;
    if (d.set) { S[d.set] = e.target.value; render(); } else if (d.uiset) { S.ui[d.uiset] = e.target.value; render(); } else if (d.stage) setStage(client(d.stage), Number(e.target.value));
    else if (d.manager) { const c = client(d.manager), to = Number(e.target.value); log(c, 'manager', `Передача: ${user(c.manager)} → ${user(to)}`); c.manager = to; render(); toast('Клиент передан'); } else if (d.task) { const t = task(d.task); t.done = e.target.checked; log(client(t.client), 'task', `${t.done ? 'Задача выполнена' : 'Задача снова открыта'}: ${t.title}`); render(); toast(t.done ? 'Задача выполнена' : 'Задача снова открыта'); } else if (d.item) { const [t, i] = d.item.split(':'); task(t).items[i].done = e.target.checked; render(); }
  });
  document.addEventListener('submit', (e) => {
    const f = e.target, d = f.dataset; if (!d.additem && !d.newtask && !d.comment) return;
    e.preventDefault(); const v = Object.fromEntries(new FormData(f));
    if (d.additem) task(d.additem).items.push({ text: v.text, done: false });
    else if (d.comment) log(client(d.comment), 'comment', v.text);
    else { const c = client(d.newtask); c.tasks.push({ id: Math.max(0, ...allTasks().map((t) => t.id)) + 1, client: c.id, title: v.title, who: Number(v.who), due: offset(v.due), done: false, items: [] }); log(c, 'task', 'Новая задача: ' + v.title); toast('Задача поставлена'); }
    render();
  });
  let drag = null;
  document.addEventListener('dragstart', (e) => { const c = e.target.closest?.('[data-card]'); if (!c) return; drag = Number(c.dataset.card); e.dataTransfer.setData('text/plain', String(drag)); c.classList.add('dragging'); });
  document.addEventListener('dragend', (e) => { drag = null; e.target.classList?.remove('dragging'); document.querySelectorAll('.over').forEach((x) => x.classList.remove('over')); });
  document.addEventListener('dragover', (e) => { const c = e.target.closest?.('[data-col]'); if (drag === null || !c) return; e.preventDefault(); document.querySelectorAll('.over').forEach((x) => x !== c && x.classList.remove('over')); c.classList.add('over'); });
  document.addEventListener('drop', (e) => { const c = e.target.closest?.('[data-col]'); if (drag === null || !c) return; e.preventDefault(); const id = drag; drag = null; setStage(client(id), Number(c.dataset.col)); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('dialog[open]') && route().page === 'client') { location.hash = '#/' + (V.home || 'board'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,select,textarea,dialog')) return;
    const fn = V.keys?.[e.key.toLowerCase()]; if (fn) { e.preventDefault(); fn(); }
  });
  function mount(v) { V = v; document.body.prepend(app); addEventListener('hashchange', render); render(); }
  const nav = (r, list) => list.map(([p, name, ic]) => `<a href="#/${p}" ${r.page === p || (r.page === 'client' && p === 'board') ? 'class="on" aria-current="page"' : ''}>${ic ? icon(ic) : ''}<span>${name}</span></a>`).join('');
  return { D, S, esc, $, day, dm, long, plural, money, sum, when, user, short, initials, author, client, clients, inStage, allTasks, tasks, open, next, doneOf, cls, due, groups, byDue, icon, eventIcon, eventName, opts, userOpts, ui, nav, mount, render, newClient };
})();
