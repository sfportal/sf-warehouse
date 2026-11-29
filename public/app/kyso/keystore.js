// Lưu khóa bí mật (CryptoKey không xuất được) trong IndexedDB của trình duyệt
const DB = 'sf-kyso'; const STORE = 'keys';
function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'certId' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode); const s = t.objectStore(STORE);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
}
export const keyStore = {
  list: () => tx('readonly', (s) => s.getAll()).then((r) => r || []),
  put: (rec) => tx('readwrite', (s) => s.put(rec)),
  removeByCert: (certId) => tx('readwrite', (s) => s.delete(certId)),
};
