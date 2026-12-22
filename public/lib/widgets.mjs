export const WIDGET_LABELS = Object.freeze({
  note: 'Not', todo: 'Yapılacaklar', countdown: 'Geri sayım', link: 'Bağlantı', clock: 'Saat'
});

function record(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function text(value, max) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : null;
}

export function isTimeZone(value) {
  if (typeof value !== 'string' || value.length > 80 || !/^[A-Za-z0-9_+/-]+$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('tr-TR', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function validateWidget(input) {
  if (!record(input) || typeof input.type !== 'string' || !Object.hasOwn(WIDGET_LABELS, input.type)) return null;
  const { type } = input;
  const title = text(input.title, 72);
  if (!title) return null;
  switch (type) {
    case 'note': {
      const content = text(input.content, 1000);
      return content ? { type, title, content } : null;
    }
    case 'todo': {
      if (!Array.isArray(input.items) || input.items.length > 12) return null;
      const items = [];
      for (const item of input.items) {
        const label = record(item) && text(item.label, 130);
        if (!label || typeof item.done !== 'boolean') return null;
        items.push({ label, done: item.done });
      }
      return { type, title, items };
    }
    case 'countdown': {
      const target = input.target;
      if (typeof target !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:[0-5]\d)$/.test(target) ||
          !Number.isFinite(Date.parse(target)) || typeof input.progress !== 'boolean') return null;
      const day = target.slice(0, 10);
      const utcDay = new Date(day + 'T00:00:00Z');
      if (!Number.isFinite(utcDay.getTime()) || utcDay.toISOString().slice(0, 10) !== day) return null;
      return { type, title, target: new Date(target).toISOString(), progress: input.progress };
    }
    case 'link': {
      if (typeof input.url !== 'string' || input.url.length > 1024) return null;
      try {
        const url = new URL(input.url);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
        return { type, title, url: url.href };
      } catch {
        return null;
      }
    }
    case 'clock':
      return isTimeZone(input.timeZone) ? { type, title, timeZone: input.timeZone } : null;
  }
}

export const MIN_COLUMNS = 4;
export const MIN_ROWS = 4;
export const COLUMNS = 12;
export const MAX_ROWS = 72;
export const MAX_WIDGETS = 32;

export function layoutValid(layout) {
  if (!record(layout)) return false;
  const { x, y, w, h } = layout;
  return [x, y, w, h].every(Number.isInteger) &&
    x >= 0 && y >= 0 && w >= MIN_COLUMNS && h >= MIN_ROWS &&
    x + w <= COLUMNS && y + h <= MAX_ROWS;
}

function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function canPlace(layout, board, exceptId) {
  return layoutValid(layout) && !board.some(card => card.id !== exceptId && overlaps(layout, card.layout));
}

export function firstPosition(board) {
  if (board.length >= MAX_WIDGETS) return null;
  const w = 4, h = 5;
  for (let y = 0; y <= MAX_ROWS - h; y++) {
    for (let x = 0; x <= COLUMNS - w; x++) {
      const layout = { x, y, w, h };
      if (canPlace(layout, board)) return layout;
    }
  }
  return null;
}

export function parseBoard(source) {
  if (!Array.isArray(source)) return [];
  const board = [];
  for (const card of source.slice(0, MAX_WIDGETS)) {
    if (!record(card) || typeof card.id !== 'string' ||
        typeof card.createdAt !== 'number' || !Number.isFinite(card.createdAt)) continue;
    const widget = validateWidget(card.widget);
    if (!widget || board.some(existing => existing.id === card.id) || !canPlace(card.layout, board)) continue;
    const { x, y, w, h } = card.layout;
    board.push({ id: card.id, createdAt: card.createdAt, layout: { x, y, w, h }, widget });
  }
  return board;
}
