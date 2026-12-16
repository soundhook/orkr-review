/* ORKr private vault. Local only. A passcode you choose is stretched with PBKDF2-SHA256 (600,000 rounds, random salt)
   into an AES-256-GCM key. Only the salt, IV, and ciphertext are stored. The key and the decrypted items live in memory
   while unlocked and are dropped on lock. There is no recovery: without the passcode the data cannot be read.
   Works in the browser (window.OrkrVault) and in Node 20+ (tests), using the Web Crypto API. */
(function (root) {
  "use strict";
  const KEY = "orkr.vault.v1";
  const ITERATIONS = 600000;            // OWASP 2023 guidance for PBKDF2-HMAC-SHA256
  const MIN_PASSCODE = 8;
  const AAD_TEXT = "orkr-vault-v1";     // binds the ciphertext to this format
  const subtle = () => { const c = (typeof crypto !== "undefined" && crypto) || (root && root.crypto); if (!c || !c.subtle) throw new Error("NO_WEBCRYPTO"); return c; };
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = (buf) => { const b = new Uint8Array(buf); let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const newId = () => "v-" + b64(subtle().getRandomValues(new Uint8Array(9))).replace(/[^a-z0-9]/gi, "");

  async function deriveKey(passcode, salt, iterations) {
    const base = await subtle().subtle.importKey("raw", enc.encode(passcode), "PBKDF2", false, ["deriveKey"]);
    return subtle().subtle.deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function seal(key, obj) {
    const iv = subtle().getRandomValues(new Uint8Array(12));   // fresh IV on every save
    const ct = await subtle().subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(AAD_TEXT) }, key, enc.encode(JSON.stringify(obj)));
    return { iv: b64(iv), ct: b64(ct) };
  }
  async function open(key, rec) {
    const pt = await subtle().subtle.decrypt({ name: "AES-GCM", iv: unb64(rec.iv), additionalData: enc.encode(AAD_TEXT) }, key, unb64(rec.ct));
    return JSON.parse(dec.decode(pt));
  }

  function createVault(opts) {
    const storage = opts.storage, key = opts.key || KEY;
    const iterations = opts.iterations || ITERATIONS;
    let autoLockMs = opts.autoLockMs || 5 * 60 * 1000;
    const onLock = opts.onLock || function () {};
    let cryptoKey = null, items = null, timer = null, rec = null;

    const readRec = () => { try { return JSON.parse(storage.getItem(key)); } catch (e) { return null; } };
    function arm() { if (timer) clearTimeout(timer); timer = cryptoKey ? setTimeout(() => api.lock("inactivity"), autoLockMs) : null; }
    function need() { if (!cryptoKey) throw new Error("LOCKED"); }
    async function save() {
      need();
      const sealed = await seal(cryptoKey, { items });
      rec = Object.assign({}, rec, sealed, { updated_at: new Date().toISOString() });
      storage.setItem(key, JSON.stringify(rec));
    }

    const api = {
      key, MIN_PASSCODE,
      exists() { const r = readRec(); return !!(r && r.ct); },
      isUnlocked() { return !!cryptoKey; },
      get autoLockMs() { return autoLockMs; },
      setAutoLockMs(ms) { autoLockMs = Math.max(1000, ms | 0); arm(); },
      async create(passcode) {
        if (api.exists()) throw new Error("EXISTS");
        if (String(passcode || "").length < MIN_PASSCODE) throw new Error("SHORT_PASSCODE");
        const salt = subtle().getRandomValues(new Uint8Array(16));
        cryptoKey = await deriveKey(passcode, salt, iterations);
        items = [];
        rec = { v: 1, kdf: "PBKDF2-SHA256", iter: iterations, cipher: "AES-256-GCM", salt: b64(salt) };
        await save(); arm();
      },
      async unlock(passcode) {
        const r = readRec(); if (!r || !r.ct) throw new Error("NO_VAULT");
        const k = await deriveKey(String(passcode || ""), unb64(r.salt), r.iter || iterations);
        let data;
        try { data = await open(k, r); } catch (e) { throw new Error("WRONG_PASSCODE"); }
        cryptoKey = k; items = Array.isArray(data.items) ? data.items : []; rec = r; arm();
        return items.length;
      },
      lock(reason) {
        const was = !!cryptoKey;
        cryptoKey = null; items = null; rec = null;
        if (timer) clearTimeout(timer); timer = null;
        if (was) onLock(reason || "manual");
      },
      touch() { if (cryptoKey) arm(); },
      list() { need(); return items.map((i) => Object.assign({}, i)); },
      async addItem(input) {
        need();
        const title = String((input && input.title) || "").trim().slice(0, 120);
        const body = String((input && input.body) || "");
        if (!title && !body.trim()) throw new Error("EMPTY_ITEM");
        const it = { id: newId(), title: title || "Untitled", body: body.slice(0, 10000), updated_at: new Date().toISOString() };
        items.unshift(it); await save(); arm(); return Object.assign({}, it);
      },
      async updateItem(id, patch) {
        need(); const it = items.find((i) => i.id === id); if (!it) return null;
        if ("title" in patch) it.title = String(patch.title || "").trim().slice(0, 120) || "Untitled";
        if ("body" in patch) it.body = String(patch.body || "").slice(0, 10000);
        it.updated_at = new Date().toISOString(); await save(); arm(); return Object.assign({}, it);
      },
      async removeItem(id) { need(); const n = items.length; items = items.filter((i) => i.id !== id); await save(); arm(); return items.length < n; },
      async changePasscode(oldPass, newPass) {
        if (String(newPass || "").length < MIN_PASSCODE) throw new Error("SHORT_PASSCODE");
        await api.unlock(oldPass);
        const salt = subtle().getRandomValues(new Uint8Array(16));
        cryptoKey = await deriveKey(newPass, salt, iterations);
        rec = { v: 1, kdf: "PBKDF2-SHA256", iter: iterations, cipher: "AES-256-GCM", salt: b64(salt) };
        await save(); arm();
      },
      erase() { storage.removeItem(key); api.lock("erased"); }
    };
    return api;
  }

  const API = { createVault, KEY, ITERATIONS, MIN_PASSCODE };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.OrkrVault = API;
})(typeof window !== "undefined" ? window : globalThis);
