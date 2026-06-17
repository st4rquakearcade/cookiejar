// store.js — IndexedDB 기반 로컬 저장 (50 슬롯) + 설정/이미지 보관
// 대용량 로그(1만건+)와 base64 이미지를 안정적으로 저장하기 위해 IndexedDB 사용.

const DB_NAME = 'ccfolia-backup';
const DB_VER = 1;
const STORE = 'slots';
export const MAX_SLOTS = 50;

let _db = null;

function open() {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'slot' });
      }
    };
    req.onsuccess = () => {
      _db = req.result;
      resolve(_db);
    };
    req.onerror = () => reject(req.error);
  });
}

function tx(mode) {
  return open().then((db) => db.transaction(STORE, mode).objectStore(STORE));
}

// 슬롯 메타 목록(가벼운 정보만) 반환 — 슬롯 1~50
export async function listSlots() {
  const store = await tx('readonly');
  return new Promise((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => {
      const bySlot = new Map((req.result || []).map((r) => [r.slot, r]));
      const out = [];
      for (let i = 1; i <= MAX_SLOTS; i++) {
        const r = bySlot.get(i);
        out.push(
          r
            ? {
                slot: i,
                empty: false,
                title: r.title,
                savedAt: r.savedAt,
                messageCount: r.messageCount,
                bytes: r.bytes || 0,
              }
            : { slot: i, empty: true }
        );
      }
      resolve(out);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveSlot(slot, payload) {
  if (slot < 1 || slot > MAX_SLOTS) throw new Error('슬롯 범위 오류');
  const json = JSON.stringify(payload.data);
  const record = {
    slot,
    title: payload.title || `슬롯 ${slot}`,
    savedAt: Date.now(),
    messageCount: payload.data?.messages?.length || 0,
    bytes: json.length,
    data: payload.data,
  };
  const store = await tx('readwrite');
  return new Promise((resolve, reject) => {
    const req = store.put(record);
    req.onsuccess = () => resolve(record);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSlot(slot) {
  const store = await tx('readonly');
  return new Promise((resolve, reject) => {
    const req = store.get(slot);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteSlot(slot) {
  const store = await tx('readwrite');
  return new Promise((resolve, reject) => {
    const req = store.delete(slot);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function renameSlot(slot, title) {
  const rec = await loadSlot(slot);
  if (!rec) return;
  rec.title = title;
  const store = await tx('readwrite');
  return new Promise((resolve, reject) => {
    const req = store.put(rec);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// 마지막 작업 자동 보존 (localStorage, 설정만 — 메시지 제외하여 용량 절약)
const LAST_KEY = 'ccfolia-last-settings';
export function saveSettings(settings) {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify(settings));
  } catch (_) {}
}
export function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
  } catch (_) {
    return null;
  }
}
