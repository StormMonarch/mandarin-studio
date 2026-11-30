const STORES = ['personal', 'packs', 'catalog'];
const db = new Promise((resolve, reject) => {
  const request = indexedDB.open('mandarin-studio', 1);
  request.onupgradeneeded = () => {
    for (const name of STORES) if (!request.result.objectStoreNames.contains(name)) {
      request.result.createObjectStore(name);
    }
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function operation(store, mode, action) {
  const database = await db;
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(store, mode);
    const request = action(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? new Error('Storage transaction cancelled.'));
    transaction.onerror = () => reject(transaction.error ?? request.error);
  });
}

export const read = (store, key) => operation(store, 'readonly', table => table.get(key));
export const write = (store, key, value) => operation(store, 'readwrite', table => table.put(value, key));
export const remove = (store, key) => operation(store, 'readwrite', table => table.delete(key));
export const all = store => operation(store, 'readonly', table => table.getAll());
export const clear = store => operation(store, 'readwrite', table => table.clear());
