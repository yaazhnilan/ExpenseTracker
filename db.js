'use strict';
// Tiny IndexedDB wrapper. Two stores:
//   entries  - one record per expense/income, keyed by id
//   kv       - small key/value records (settings)
const DB = (() => {
  const NAME = 'expense-tracker', VERSION = 2;
  let dbp;
  function open() {
    if (!dbp) {
      dbp = new Promise((resolve, reject) => {
        const req = indexedDB.open(NAME, VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('entries')) {
            const s = db.createObjectStore('entries', { keyPath: 'id' });
            s.createIndex('date', 'date');
          }
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
          if (!db.objectStoreNames.contains('receipts')) db.createObjectStore('receipts'); // entry id -> image Blob
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbp;
  }
  const done = tx => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); });
  const result = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

  async function allEntries() {
    const db = await open();
    return result(db.transaction('entries').objectStore('entries').getAll());
  }
  async function get(key) {
    const db = await open();
    return result(db.transaction('kv').objectStore('kv').get(key));
  }
  async function set(key, value) {
    const db = await open();
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(value, key);
    return done(tx);
  }
  // Make the entries store match `list` exactly, in one atomic transaction.
  async function replaceEntries(list) {
    const db = await open();
    const tx = db.transaction('entries', 'readwrite');
    const store = tx.objectStore('entries');
    store.clear();
    list.forEach(e => store.put(e));
    return done(tx);
  }
  // Add or update some entries and remove others, in one atomic transaction. Leaves the rest alone.
  async function changeEntries(put, remove) {
    const db = await open();
    const tx = db.transaction('entries', 'readwrite');
    const store = tx.objectStore('entries');
    remove.forEach(id => store.delete(id));
    put.forEach(e => store.put(e));
    return done(tx);
  }
  // Change some fields of a stored object, in one atomic transaction.
  async function merge(key, fields) {
    const db = await open();
    const tx = db.transaction('kv', 'readwrite');
    const kv = tx.objectStore('kv'), req = kv.get(key);
    req.onsuccess = () => kv.put({ ...req.result, ...fields }, key);
    return done(tx);
  }
  async function getReceipt(id) {
    const db = await open();
    return result(db.transaction('receipts').objectStore('receipts').get(id));
  }
  async function putReceipt(id, blob) {
    const db = await open();
    const tx = db.transaction('receipts', 'readwrite');
    tx.objectStore('receipts').put(blob, id);
    return done(tx);
  }
  async function deleteReceipt(id) {
    const db = await open();
    const tx = db.transaction('receipts', 'readwrite');
    tx.objectStore('receipts').delete(id);
    return done(tx);
  }
  async function receiptIds() {
    const db = await open();
    return result(db.transaction('receipts').objectStore('receipts').getAllKeys());
  }
  return { open, allEntries, get, set, merge, replaceEntries, changeEntries, getReceipt, putReceipt, deleteReceipt, receiptIds };
})();
