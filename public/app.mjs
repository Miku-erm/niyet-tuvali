import { activeAccount, boardKey, readBoard, signIn, signOut, writeBoard } from './lib/storage.mjs';
import {
  canPlace, COLUMNS, firstPosition, MAX_ROWS, MIN_COLUMNS, MIN_ROWS, validateWidget, WIDGET_LABELS
} from './lib/widgets.mjs';

const byId = id => document.getElementById(id);
const authView = byId('auth-view');
const workspace = byId('workspace');
const boardEl = byId('board');
const emptyEl = byId('empty');
const previewPanel = byId('preview-panel');
const previewCard = byId('preview-card');
const intentInput = byId('intent');
const messageEl = byId('composer-message');
const suggest = byId('suggest');
const deleteDialog = byId('delete-dialog');
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const dateText = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });

let account;
let board = [];
let register = false;
let editingId = null;
let draft = null;
let requestController = null;
let drag = null;
let deleteId = null;

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function message(content, isError = false) {
  messageEl.textContent = content;
  messageEl.dataset.error = String(isError);
}

function setAuthMode(create) {
  register = create;
  byId('login-mode').setAttribute('aria-pressed', String(!create));
  byId('register-mode').setAttribute('aria-pressed', String(create));
  byId('password').autocomplete = create ? 'new-password' : 'current-password';
  byId('auth-submit').textContent = create ? 'Hesap oluştur' : 'Giriş yap';
  byId('auth-error').hidden = true;
}

function enterWorkspace(user) {
  account = user;
  board = readBoard(user.id);
  byId('account-name').textContent = user.name;
  byId('avatar').textContent = user.name.charAt(0).toLocaleUpperCase('tr-TR');
  authView.hidden = true;
  workspace.hidden = false;
  renderBoard();
  renderComposer();
}

function clearDraft() {
  draft = null;
  previewPanel.hidden = true;
  previewCard.replaceChildren();
}

function cancelRequest() {
  requestController?.abort();
  requestController = null;
  suggest.disabled = false;
  intentInput.disabled = false;
}

function renderComposer() {
  const editing = board.find(item => item.id === editingId);
  byId('composer-title').textContent = editing ? 'Kutuyu düzenle' : 'Yeni kutu';
  intentInput.placeholder = editing ? 'Örneğin ilerleme çubuğu ekle…' : 'Final sınavım için geri sayım ekle…';
  byId('cancel-edit').hidden = !editing;
  byId('examples').hidden = Boolean(editing);
}

function editWidget(id) {
  cancelRequest();
  clearDraft();
  editingId = id;
  intentInput.value = '';
  message(id ? 'Ne değiştirmek istediğini yaz. ' : '');
  renderComposer();
  if (id) intentInput.focus();
}

function saveBoard(next) {
  try {
    writeBoard(account.id, next);
    board = next;
    renderBoard();
    return true;
  } catch {
    byId('board-status').textContent = 'Tarayıcı değişikliği kaydedemedi.';
    return false;
  }
}

function toolButton(action, title, glyph) {
  const button = element('button', '', glyph);
  button.type = 'button';
  button.dataset.action = action;
  button.title = title;
  button.setAttribute('aria-label', title);
  return button;
}

function widgetContents(widget, createdAt, cardId) {
  const body = element('div', 'widget-body');
  switch (widget.type) {
    case 'note':
      body.textContent = widget.content;
      break;
    case 'todo': {
      if (!widget.items.length) body.textContent = 'Liste boş.';
      const list = element('div', 'todo-list');
      widget.items.forEach((item, index) => {
        const row = element('label', 'todo-item' + (item.done ? ' completed' : ''));
        const checked = element('input');
        checked.type = 'checkbox';
        checked.checked = item.done;
        checked.disabled = !cardId;
        checked.dataset.item = String(index);
        row.append(checked, element('span', '', item.label));
        list.append(row);
      });
      body.append(list);
      break;
    }
    case 'countdown': {
      const value = element('p', 'countdown-value');
      value.dataset.target = widget.target;
      body.append(value, element('p', 'countdown-target', dateText.format(new Date(widget.target))));
      if (widget.progress) {
        const bar = element('progress');
        bar.max = 100;
        bar.dataset.target = widget.target;
        bar.dataset.from = String(createdAt);
        bar.setAttribute('aria-label', 'Geri sayım ilerlemesi');
        body.append(bar);
      }
      break;
    }
    case 'link': {
      const link = element('a', '', new URL(widget.url).hostname);
      link.href = widget.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      body.append(link);
      break;
    }
    case 'clock': {
      const value = element('p', 'clock-value');
      value.dataset.zone = widget.timeZone;
      body.append(value, element('p', 'clock-zone', widget.timeZone));
      break;
    }
  }
  return body;
}

function styleLayout(node, layout) {
  const { x, y, w, h } = layout;
  node.style.setProperty('--x', (100 * x / COLUMNS) + '%');
  node.style.setProperty('--w', (100 * w / COLUMNS) + '%');
  node.style.setProperty('--y', 'calc(' + y + ' * var(--cell))');
  node.style.setProperty('--h', 'calc(' + h + ' * var(--cell))');
}

function widgetCard(widget, createdAt, card) {
  const root = element('article', 'widget');
  root.dataset.type = widget.type;
  const header = element('header', 'widget-header');
  const heading = element('div', 'widget-name');
  heading.append(element('span', 'widget-kind', WIDGET_LABELS[widget.type]), element('h3', '', widget.title));
  header.append(heading);
  if (card) {
    root.dataset.id = card.id;
    styleLayout(root, card.layout);
    const tools = element('div', 'widget-tools');
    tools.append(
      toolButton('move', 'Taşı ' + widget.title, '↔'),
      toolButton('edit', 'Düzenle ' + widget.title, '✎'),
      toolButton('delete', 'Sil ' + widget.title, '×')
    );
    header.append(tools);
  }
  root.append(header, widgetContents(widget, createdAt, card?.id));
  if (card) {
    const resize = toolButton('resize', 'Boyutlandır ' + widget.title, '↘');
    resize.className = 'resize';
    root.append(resize);
  }
  return root;
}

function refreshClock() {
  const now = Date.now();
  for (const clock of document.querySelectorAll('.clock-value')) {
    clock.textContent = new Intl.DateTimeFormat('tr-TR', {
      timeZone: clock.dataset.zone, hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).format(now);
  }
  for (const value of document.querySelectorAll('.countdown-value')) {
    const seconds = Math.max(0, Math.ceil((Date.parse(value.dataset.target) - now) / 1000));
    const day = Math.floor(seconds / 86400);
    const hour = Math.floor(seconds % 86400 / 3600);
    const minute = Math.floor(seconds % 3600 / 60);
    value.textContent = seconds === 0 ? 'Süre doldu' : day > 0
      ? day + ' gün ' + hour + ' sa ' + minute + ' dk'
      : hour + ' sa ' + minute + ' dk ' + (seconds % 60) + ' sn';
  }
  for (const bar of document.querySelectorAll('progress[data-from]')) {
    const start = Number(bar.dataset.from);
    const end = Date.parse(bar.dataset.target);
    bar.value = end <= start ? 100 : Math.max(0, Math.min(100, 100 * (now - start) / (end - start)));
  }
}

function renderBoard() {
  boardEl.replaceChildren(emptyEl, ...board.map(card => widgetCard(card.widget, card.createdAt, card)));
  emptyEl.hidden = board.length > 0;
  boardEl.dataset.empty = String(board.length === 0);
  byId('widget-count').textContent = board.length + ' kutu';
  const rows = Math.max(10, ...board.map(({ layout }) => layout.y + layout.h + 2));
  boardEl.style.minHeight = 'calc(' + rows + ' * var(--cell))';
  refreshClock();
}

function showDraft(widget, sourceId) {
  const current = board.find(card => card.id === sourceId);
  draft = { widget, sourceId };
  previewCard.replaceChildren(widgetCard(widget, current?.createdAt ?? Date.now()));
  previewPanel.hidden = false;
  byId('accept').textContent = sourceId ? 'Evet, güncelle' : 'Evet, sabitle';
  refreshClock();
}

byId('login-mode').addEventListener('click', () => setAuthMode(false));
byId('register-mode').addEventListener('click', () => setAuthMode(true));
byId('auth-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = byId('auth-submit');
  const modes = [byId('login-mode'), byId('register-mode')];
  const errorEl = byId('auth-error');
  errorEl.hidden = true;
  button.disabled = true;
  modes.forEach(mode => { mode.disabled = true; });
  try {
    const user = await signIn(byId('username').value, byId('password').value, register);
    form.reset();
    enterWorkspace(user);
  } catch (error) {
    errorEl.textContent = error instanceof Error ? error.message : 'Giriş yapılamadı.';
    errorEl.hidden = false;
  } finally {
    button.disabled = false;
    modes.forEach(mode => { mode.disabled = false; });
  }
});

byId('logout').addEventListener('click', () => {
  editWidget(null);
  signOut();
  account = null;
  board = [];
  renderBoard();
  byId('board-status').textContent = '';
  workspace.hidden = true;
  authView.hidden = false;
  setAuthMode(false);
  byId('username').focus();
});

byId('intent-form').addEventListener('submit', async event => {
  event.preventDefault();
  const intent = intentInput.value.trim();
  if (!intent || !account || requestController) return;
  clearDraft();
  const sourceId = editingId;
  const current = board.find(card => card.id === sourceId)?.widget ?? null;
  const controller = new AbortController();
  requestController = controller;
  suggest.disabled = true;
  intentInput.disabled = true;
  message('Kutuyu hazırlıyorum…');
  try {
    const response = await fetch('/api/widget', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intent, current, timeZone }),
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(11000)])
    });
    const data = await response.json();
    if (requestController !== controller) return;
    if (!response.ok) {
      message(typeof data.error === 'string' ? data.error : 'Şu anda kutu önerilemedi.', true);
      return;
    }
    if (typeof data.clarification === 'string') {
      message(data.clarification);
      return;
    }
    const widget = validateWidget(data.widget);
    if (!widget) {
      message('Bu öneri gösterilemedi. Bir kez daha dene.', true);
      return;
    }
    showDraft(widget, sourceId);
    message('');
  } catch {
    if (requestController === controller) message('Öneri alınamadı veya bağlantı zaman aşımına uğradı. Tekrar deneyebilirsin.', true);
  } finally {
    if (requestController === controller) {
      requestController = null;
      intentInput.disabled = false;
      suggest.disabled = false;
    }
  }
});

byId('examples').addEventListener('click', event => {
  const target = event.target.closest('button');
  if (target && !intentInput.disabled) {
    intentInput.value = target.textContent;
    intentInput.focus();
  }
});

byId('cancel-edit').addEventListener('click', () => editWidget(null));
byId('reject').addEventListener('click', () => {
  clearDraft();
  message('Öneri reddedildi.');
});
byId('accept').addEventListener('click', () => {
  if (!draft || !account) return;
  const { sourceId, widget } = draft;
  const latest = readBoard(account.id);
  if (sourceId) {
    if (!latest.some(card => card.id === sourceId)) {
      editWidget(null);
      message('Bu kutu artık tuvalde yok.');
      return;
    }
    if (!saveBoard(latest.map(card => card.id === sourceId ? { ...card, widget } : card))) return;
  } else {
    const layout = firstPosition(latest);
    if (!layout) {
      message('Bu tuvalde uygun boş yer yok.', true);
      return;
    }
    const card = { id: crypto.randomUUID(), createdAt: Date.now(), layout, widget };
    if (!saveBoard([...latest, card])) return;
  }
  editWidget(null);
  byId('board-status').textContent = sourceId ? 'Kutu güncellendi.' : 'Kutu tuvale sabitlendi.';
  intentInput.focus();
});

boardEl.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  const id = button?.closest('[data-id]')?.dataset.id;
  if (!id) return;
  if (button.dataset.action === 'edit') editWidget(id);
  if (button.dataset.action === 'delete') {
    deleteId = id;
    deleteDialog.returnValue = 'cancel';
    byId('delete-description').textContent = board.find(card => card.id === id)?.widget.title ?? '';
    deleteDialog.showModal();
  }
});

deleteDialog.addEventListener('close', () => {
  if (deleteDialog.returnValue === 'delete' && account && deleteId) {
    if (saveBoard(readBoard(account.id).filter(card => card.id !== deleteId))) {
      if (editingId === deleteId) editWidget(null);
      byId('board-status').textContent = 'Kutu silindi.';
    }
  }
  deleteId = null;
});

boardEl.addEventListener('change', event => {
  if (!event.target.matches('input[data-item]') || !account) return;
  const input = event.target;
  const { id } = input.closest('[data-id]').dataset;
  const itemIndex = Number(input.dataset.item);
  const latest = readBoard(account.id);
  const card = latest.find(item => item.id === id);
  if (card?.widget.type !== 'todo' || !card.widget.items[itemIndex]) return;
  const items = card.widget.items.map((item, index) => index === itemIndex ?
    { ...item, done: input.checked } : item);
  const saved = saveBoard(latest.map(item => item.id === id ?
    { ...item, widget: { ...item.widget, items } } : item));
  if (!saved) input.checked = !input.checked;
  else boardNode(id)?.querySelector('input[data-item="' + itemIndex + '"]')?.focus();
});

function boardNode(id) {
  return [...boardEl.querySelectorAll('[data-id]')].find(node => node.dataset.id === id);
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function changedLayout(layout, action, dx, dy) {
  if (action === 'move') {
    return { ...layout, x: clamp(layout.x + dx, 0, COLUMNS - layout.w), y: clamp(layout.y + dy, 0, MAX_ROWS - layout.h) };
  }
  return { ...layout, w: clamp(layout.w + dx, MIN_COLUMNS, COLUMNS - layout.x), h: clamp(layout.h + dy, MIN_ROWS, MAX_ROWS - layout.y) };
}

function commitLayout(id, layout, action) {
  if (!account) return;
  const latest = readBoard(account.id);
  if (!latest.some(card => card.id === id) || !canPlace(layout, latest, id)) {
    renderBoard();
    byId('board-status').textContent = 'Bu konum başka bir kutuyla çakışıyor.';
    return;
  }
  if (saveBoard(latest.map(card => card.id === id ? { ...card, layout } : card))) {
    byId('board-status').textContent = action === 'move' ? 'Kutu taşındı.' : 'Kutu yeniden boyutlandırıldı.';
  } else {
    renderBoard();
  }
}

boardEl.addEventListener('pointerdown', event => {
  const target = event.target.closest('button[data-action="move"], button[data-action="resize"]');
  if (!target || event.button !== 0 || drag) return;
  const node = target.closest('[data-id]');
  const card = board.find(candidate => candidate.id === node.dataset.id);
  if (!card) return;
  target.setPointerCapture(event.pointerId);
  const rowSize = parseFloat(getComputedStyle(boardEl).getPropertyValue('--cell'));
  drag = {
    node, id: card.id, action: target.dataset.action, pointer: event.pointerId,
    startX: event.clientX, startY: event.clientY, start: card.layout, next: card.layout,
    columnSize: boardEl.clientWidth / COLUMNS, rowSize
  };
  node.dataset.dragging = 'true';
});

boardEl.addEventListener('pointermove', event => {
  if (!drag || drag.pointer !== event.pointerId) return;
  const dx = Math.round((event.clientX - drag.startX) / drag.columnSize);
  const dy = Math.round((event.clientY - drag.startY) / drag.rowSize);
  drag.next = changedLayout(drag.start, drag.action, dx, dy);
  styleLayout(drag.node, drag.next);
});

function endDrag(event, commit) {
  if (!drag || drag.pointer !== event.pointerId) return;
  const { node, id, action, start, next } = drag;
  drag = null;
  delete node.dataset.dragging;
  if (commit && Object.keys(start).some(key => start[key] !== next[key])) {
    commitLayout(id, next, action);
  } else {
    styleLayout(node, start);
  }
}
boardEl.addEventListener('pointerup', event => endDrag(event, true));
boardEl.addEventListener('pointercancel', event => endDrag(event, false));
boardEl.addEventListener('keydown', event => {
  const action = event.target.dataset.action;
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!step || !['move', 'resize'].includes(action)) return;
  const id = event.target.closest('[data-id]').dataset.id;
  const card = board.find(item => item.id === id);
  if (!card) return;
  event.preventDefault();
  commitLayout(id, changedLayout(card.layout, action, ...step), action);
  boardNode(id)?.querySelector('[data-action="' + action + '"]')?.focus();
});

window.addEventListener('storage', event => {
  if (!account || event.key !== boardKey(account.id)) return;
  drag = null;
  board = readBoard(account.id);
  renderBoard();
});

const session = activeAccount();
if (session) enterWorkspace(session);
setInterval(refreshClock, 1000);
