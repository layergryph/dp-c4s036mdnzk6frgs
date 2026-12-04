/* LayerGryph app shell: on-device storage, undo history, backup files, CSV.
 * Synced into each app's lib/ by tools/build.js. Edit it here (_shell/lib), never in an app's copy.
 *
 *   const S = LGStore.create({ db: 'layergryph-<app>', app: 'LayerGryph <App>', aliases: ['older app names'], blank: () => ({...}), validate: s => bool });
 *   S.load() S.save(state) S.history() S.meta() S.setMeta(m) S.persist() S.persisted()
 *   S.backupBlob(state) S.parseBackup(text) S.csv(rows) S.download(blob, name)
 *
 * NEVER rename an app's `db` after release: the buyer's data lives under that name.
 * Data lives only on the device (IndexedDB, localStorage fallback). Nothing is sent anywhere.
 * Every save keeps the last 10 versions, so a bad edit can be undone even without a backup file.
 */
(function (root) {
  'use strict';
  function create(opts) {
    const DB = opts.db, APP = opts.app, STORE = 'kv', KEY = 'state', HIST = 'history', META = 'meta';
    const blank = opts.blank || (() => ({ version: 1 }));
    const validate = opts.validate || (s => !!s);
    let dbp = null;
    function idb() {
      if (dbp) return dbp;
      dbp = new Promise((res, rej) => {
        if (!('indexedDB' in root)) return rej(new Error('no IndexedDB'));
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE);
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      });
      dbp.catch(() => { dbp = null; });
      return dbp;
    }
    async function get(k) {
      try { const db = await idb(); return await new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
      catch (e) { try { const v = localStorage.getItem(DB + ':' + k); return v ? JSON.parse(v) : undefined; } catch (_) { return undefined; } }
    }
    async function put(k, v) {
      try { const db = await idb(); await new Promise((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
      catch (e) { localStorage.setItem(DB + ':' + k, JSON.stringify(v)); }
    }
    const S = {
      blank,
      async load() { const s = await get(KEY); return s && s.version ? s : null; },
      async save(state) {
        const prev = await get(KEY);
        if (prev) { const h = (await get(HIST)) || []; h.unshift({ at: new Date().toISOString(), state: prev }); await put(HIST, h.slice(0, 10)); }
        await put(KEY, state);
      },
      async history() { return (await get(HIST)) || []; },
      async meta() { return (await get(META)) || {}; },
      async setMeta(m) { await put(META, { ...(await S.meta()), ...m }); },
      /** Ask the browser not to clear our data when space is low (Chrome/Edge/Android grant this; iOS needs Add to Home Screen). */
      async persist() { try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; } catch (e) { return false; } },
      async persisted() { try { return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch (e) { return false; } },
      backupBlob(state) { return new Blob([JSON.stringify({ app: APP, backup: 1, saved: new Date().toISOString(), state }, null, 1)], { type: 'application/json' }); },
      parseBackup(text) {
        let j; try { j = JSON.parse(text); } catch (e) { throw new Error(`This isn't a ${APP.replace(/^LayerGryph /, '')} backup file.`); }
        const s = j && j.state;
        if (!j || (j.app !== APP && !(opts.aliases || []).includes(j.app)) || !s || !validate(s)) throw new Error(`This isn't a ${APP.replace(/^LayerGryph /, '')} backup file.`);
        return { ...blank(), ...s };
      },
      /** rows: array of arrays, first row = headers. UTF-8 BOM so Excel opens it with the right characters. */
      csv(rows) {
        const q = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
        return new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' });
      },
      download(blob, name) {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      },
    };
    return S;
  }
  root.LGStore = { create };
})(typeof window !== 'undefined' ? window : globalThis);
