import { parseBoard } from './widgets.mjs';

const ACCOUNTS_KEY = 'niyet-tuvali.accounts.v1';
const SESSION_KEY = 'niyet-tuvali.session.v1';
const BOARD_KEY = 'niyet-tuvali.board.v1.';
const encode = new TextEncoder();

function readJSON(storage, key, fallback) {
  try {
    return JSON.parse(storage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function readAccounts() {
  const data = readJSON(localStorage, ACCOUNTS_KEY, []);
  return Array.isArray(data) ? data : [];
}

export function normalizeName(name) {
  return name.normalize('NFKC').trim().toLocaleLowerCase('tr-TR');
}

function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function verifier(password, salt) {
  const secret = await crypto.subtle.importKey('raw', encode.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bytes = await crypto.subtle.deriveBits({
    name: 'PBKDF2', salt: encode.encode(salt), iterations: 600000, hash: 'SHA-256'
  }, secret, 256);
  return hex(new Uint8Array(bytes));
}

export async function signIn(name, password, create) {
  const displayName = name.trim();
  const username = normalizeName(name);
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.–-]{1,29}$/u.test(username)) {
    throw new Error('Kullanıcı adın 2–30 karakter olmalı.');
  }
  if (password.length < 8 || password.length > 96) {
    throw new Error('Parola 8–96 karakter olmalı.');
  }
  let account = readAccounts().find(item => item?.username === username);
  if (create) {
    if (account) throw new Error('Bu kullanıcı adı zaten var.');
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await verifier(password, salt);
    const accounts = readAccounts();
    if (accounts.some(item => item?.username === username)) throw new Error('Bu kullanıcı adı zaten var.');
    account = { id: crypto.randomUUID(), username, name: displayName, salt, hash };
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...accounts, account]));
  } else if (!account || await verifier(password, account.salt) !== account.hash) {
    throw new Error('Kullanıcı adı veya parola doğru değil.');
  }
  sessionStorage.setItem(SESSION_KEY, account.id);
  return { id: account.id, name: account.name };
}

export function activeAccount() {
  const id = sessionStorage.getItem(SESSION_KEY);
  const account = id && readAccounts().find(item => item?.id === id);
  return account ? { id: account.id, name: account.name } : null;
}

export function signOut() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function boardKey(id) {
  return BOARD_KEY + id;
}

export function readBoard(id) {
  return parseBoard(readJSON(localStorage, boardKey(id), []));
}

export function writeBoard(id, board) {
  localStorage.setItem(boardKey(id), JSON.stringify(board));
}
