const ended = <T>(t: IDBTransaction, value: () => T): Promise<T> => new Promise((resolve, reject) => {
  t.oncomplete = () => resolve(value());
  t.onerror = () => reject(t.error ?? new Error('failed'));
  t.onabort = () => reject(t.error ?? new Error('aborted'));
});

export interface Base {
  run: <T>(store: string, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) => Promise<T>;
  all: (store: string, mode: IDBTransactionMode, work: (s: IDBObjectStore) => void) => Promise<void>;
  reset: () => void;
}

export function openBase(name: string, make: (d: IDBDatabase) => void): Base {
  let dbp: Promise<IDBDatabase> | null = null;

  const db = (): Promise<IDBDatabase> => {
    if (dbp) return dbp;
    const mine = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined' || !indexedDB) {
        reject(new Error('no indexedDB'));
        return;
      }
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => make(r.result);
      r.onsuccess = () => {
        r.result.onclose = forget;
        resolve(r.result);
      };
      r.onerror = () => reject(r.error ?? new Error('failed'));
    });
    const forget = (): void => {
      if (dbp === mine) dbp = null;
    };
    dbp = mine;
    mine.catch(forget);
    return mine;
  };

  const begin = async (store: string, mode: IDBTransactionMode): Promise<IDBTransaction> => {
    const d = await db();
    try {
      return d.transaction(store, mode);
    } catch (e) {
      void e;
      dbp = null;
      return (await db()).transaction(store, mode);
    }
  };

  return {
    run: async (store, mode, work) => {
      const t = await begin(store, mode);
      const r = work(t.objectStore(store));
      return ended(t, () => r.result);
    },
    all: async (store, mode, work) => {
      const t = await begin(store, mode);
      work(t.objectStore(store));
      return ended(t, () => undefined);
    },
    reset: () => { dbp = null; }
  };
}
