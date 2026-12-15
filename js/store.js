/* Veri katmanı: IndexedDB + içe/dışa aktarma yardımcıları. */
(function (root) {
  'use strict';

  var DB_NAME = 'kelime-kartlari';
  var DB_VERSION = 1;
  var APP_ID = 'kelime-kartlari';
  var DEFAULT_SETTINGS = { sessionSize: 10, newPerDay: 5, unlimitedNew: true, newSource: 'mix', direction: 'en-tr' };

  /* ---------- Yardımcılar ---------- */

  function uid() {
    if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID();
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  function clean(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"')
      .replace(/\s+/g, ' ').trim();
  }

  function norm(s) {
    return clean(s).toLocaleLowerCase('tr').replace(/[.!?;:,]+$/g, '').trim();
  }

  var PATTERNS = ['ing', 'to', 'both', 'diff'];
  function cleanPattern(p) { p = clean(p).toLowerCase(); return PATTERNS.indexOf(p) >= 0 ? p : ''; }

  /* Kalıplar: [{en, tr}] · Ek örnekler: [{en, tr, tense}] */
  function cleanPairs(list, withTense) {
    if (typeof list === 'string') {
      list = list.split(/\r?\n/).map(function (line) {
        var p = line.split(withTense ? '|' : /\s*[=|]\s*/);
        return withTense ? { en: p[0], tr: p[1], tense: p[2] } : { en: p[0], tr: p[1] };
      });
    }
    if (!Array.isArray(list)) return [];
    var out = [];
    list.slice(0, 20).forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      var o = { en: clean(x.en), tr: clean(x.tr) };
      if (withTense) o.tense = clean(x.tense);
      if (o.en) out.push(o);
    });
    return out;
  }
  function isEmpty(v) { return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length); }

  // Aynı kelime + aynı anlam => aynı kart
  function dedupeKey(word, meaning) { return norm(word) + '|' + norm(meaning); }

  function cleanTags(tags) {
    if (typeof tags === 'string') tags = tags.split(/[,|;]/);
    if (!Array.isArray(tags)) return [];
    var seen = {}, out = [];
    tags.forEach(function (t) {
      t = clean(t);
      var k = t.toLocaleLowerCase('tr');
      if (t && !seen[k]) { seen[k] = true; out.push(t); }
    });
    return out;
  }

  /* Dışarıdan gelen bir kayıt nesnesini karta çevirir. Hata varsa {error} döndürür. */
  function toCard(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { error: 'kayıt bir nesne değil' };
    var word = clean(o.word !== undefined ? o.word : (o.en !== undefined ? o.en : o.english));
    if (!word) return { error: '"word" (kelime) boş' };
    if (word.length > 200) return { error: 'kelime çok uzun' };
    var now = Date.now();
    return {
      card: {
        id: uid(),
        word: word,
        meaning: clean(o.meaning !== undefined ? o.meaning : (o.tr !== undefined ? o.tr : o.turkish)),
        pos: clean(o.pos),
        ipa: clean(o.ipa),
        example: clean(o.example),
        exampleTr: clean(o.exampleTr),
        note: clean(o.note),
        forms: clean(o.forms),
        pattern: cleanPattern(o.pattern),
        patternEx: clean(o.patternEx),
        patternNote: clean(o.patternNote),
        usage: clean(o.usage),
        colloc: cleanPairs(o.colloc, false),
        examples: cleanPairs(o.examples, true),
        tags: cleanTags(o.tags),
        units: cleanTags(o.units),
        createdAt: now,
        updatedAt: now,
        order: now,
        srs: null
      }
    };
  }

  /* ---------- CSV ---------- */

  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    var firstLine = text.split(/\r?\n/)[0] || '';
    var delim = (firstLine.split(';').length > firstLine.split(',').length) ? ';' :
      (firstLine.indexOf('\t') >= 0 ? '\t' : ',');
    var rows = [], row = [], field = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
        } else field += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += ch;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (x) { return x.trim() !== ''; }); });
    if (!rows.length) return { records: [], errors: ['Dosya boş.'] };
    var header = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    var map = { word: 'word', kelime: 'word', meaning: 'meaning', anlam: 'meaning', pos: 'pos', tur: 'pos', 'tür': 'pos',
      example: 'example', ornek: 'example', 'örnek': 'example', exampletr: 'exampleTr', tags: 'tags', etiket: 'tags',
      etiketler: 'tags', note: 'note', not: 'note', ipa: 'ipa', forms: 'forms', 'v1-v2-v3': 'forms', pattern: 'pattern',
      patternex: 'patternEx', patternnote: 'patternNote' };
    var cols = header.map(function (h) { return map[h] || null; });
    if (cols.indexOf('word') < 0) return { records: [], errors: ['İlk satırda "word" sütunu bulunamadı.'] };
    var records = rows.slice(1).map(function (r) {
      var o = {};
      cols.forEach(function (c, i) { if (c) o[c] = r[i] || ''; });
      return o;
    });
    return { records: records, errors: [] };
  }

  /* ---------- Toplu yapıştırma ----------
   * Her satır bir kart: kelime ; anlam ; örnek ; örneğin Türkçesi
   * Ayraç olarak ";" , sekme veya " - " / " = " kabul edilir. Anlam boşsa "İçerik eksik" olur. */
  function parsePaste(text) {
    return text.split(/\r?\n/).map(function (line) { return line.trim(); })
      .filter(Boolean).map(function (line) {
        var parts;
        if (line.indexOf('\t') >= 0) parts = line.split('\t');
        else if (line.indexOf(';') >= 0) parts = line.split(';');
        else if (line.indexOf(' = ') >= 0) parts = line.split(' = ');
        else if (line.indexOf(' - ') >= 0) parts = line.split(' - ');
        else parts = [line];
        return { word: parts[0], meaning: parts[1] || '', example: parts[2] || '', exampleTr: parts[3] || '' };
      });
  }

  /* ---------- IndexedDB ---------- */

  var dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('cards')) db.createObjectStore('cards', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'k' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbp;
  }

  function tx(stores, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(stores, mode);
        var result;
        t.oncomplete = function () { resolve(result); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error || new Error('İşlem iptal edildi')); };
        try { result = fn(t); } catch (e) { t.abort(); reject(e); }
      });
    });
  }

  function getAll(store) {
    return tx([store], 'readonly', function (t) {
      var out = { v: [] };
      t.objectStore(store).getAll().onsuccess = function (e) { out.v = e.target.result; };
      return out;
    }).then(function (o) { return o.v; });
  }

  function putCards(cards) {
    return tx(['cards'], 'readwrite', function (t) {
      var s = t.objectStore('cards');
      cards.forEach(function (c) { s.put(c); });
    });
  }

  function deleteCard(id) {
    return tx(['cards'], 'readwrite', function (t) { t.objectStore('cards').delete(id); });
  }

  function getMeta(k) {
    return tx(['meta'], 'readonly', function (t) {
      var out = { v: undefined };
      t.objectStore('meta').get(k).onsuccess = function (e) { out.v = e.target.result ? e.target.result.v : undefined; };
      return out;
    }).then(function (o) { return o.v; });
  }

  function setMeta(k, v) {
    return tx(['meta'], 'readwrite', function (t) { t.objectStore('meta').put({ k: k, v: v }); });
  }

  function clearAll() {
    return tx(['cards', 'meta'], 'readwrite', function (t) {
      t.objectStore('cards').clear(); t.objectStore('meta').clear();
    });
  }

  /* ---------- İçerik içe aktarma (kelime listesi) ----------
   * Mevcut kartlarla karşılaştırır, tek bir işlemde yazar. Kopya eklenmez.
   * Mevcut kartta örnek/tür eksikse ve gelen kayıtta varsa eksikler tamamlanır. */
  var FILL_FIELDS = ['pos', 'ipa', 'example', 'exampleTr', 'note', 'forms', 'pattern', 'patternEx', 'patternNote',
    'usage', 'colloc', 'examples'];
  function planImport(existing, records, extraTags) {
    var byKey = {};
    existing.forEach(function (c) { byKey[dedupeKey(c.word, c.meaning)] = c; });
    var add = [], updMap = {}, newIds = {}, dup = 0, errors = [];
    var base = Date.now();
    records.forEach(function (r, i) {
      var res = toCard(r);
      if (res.error) { errors.push('Kayıt ' + (i + 1) + ': ' + res.error); return; }
      var c = res.card;
      c.order = base + i;
      if (extraTags && extraTags.length) c.tags = cleanTags(c.tags.concat(extraTags));
      var k = dedupeKey(c.word, c.meaning);
      var ex = byKey[k];
      if (ex) {
        var isNewOne = newIds[ex.id];
        var target = isNewOne ? ex : (updMap[ex.id] || JSON.parse(JSON.stringify(ex)));
        var changed = false;
        FILL_FIELDS.forEach(function (f) {
          if (isEmpty(target[f]) && !isEmpty(c[f])) { target[f] = c[f]; changed = true; }
        });
        var merged = cleanTags((target.tags || []).concat(c.tags));
        if (merged.length !== (target.tags || []).length) { target.tags = merged; changed = true; }
        var mu = cleanTags((target.units || []).concat(c.units || []));
        if (mu.length !== (target.units || []).length) { target.units = mu; changed = true; }
        if (changed && !isNewOne) { target.updatedAt = Date.now(); updMap[target.id] = target; byKey[k] = target; }
        if (!changed) dup++;
        return;
      }
      newIds[c.id] = true;
      byKey[k] = c;
      add.push(c);
    });
    return { add: add, update: Object.keys(updMap).map(function (id) { return updMap[id]; }), dup: dup, errors: errors };
  }

  /* ---------- Yedek ---------- */

  function makeBackup(cards, settings, drill) {
    return {
      drill: drill || {},
      app: APP_ID,
      type: 'backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: settings,
      cards: cards
    };
  }

  function validState(s) {
    if (s === null || s === undefined) return true;
    if (typeof s !== 'object') return false;
    if (['new', 'learning', 'learned'].indexOf(s.status) < 0) return false;
    if (s.due !== null && s.due !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(s.due)) return false;
    return true;
  }

  /* Yedeği doğrular. Tek bir hata bile varsa hiçbir şey yazılmaz. */
  function validateBackup(data) {
    var errors = [];
    if (!data || typeof data !== 'object' || data.app !== APP_ID || data.type !== 'backup')
      return { errors: ['Bu dosya bu uygulamanın yedeği değil.'] };
    if (!Array.isArray(data.cards)) return { errors: ['Yedekte "cards" listesi yok.'] };
    var ids = {};
    var cards = [];
    data.cards.forEach(function (c, i) {
      if (!c || typeof c !== 'object') { errors.push('Kart ' + (i + 1) + ': geçersiz'); return; }
      if (typeof c.id !== 'string' || !c.id) { errors.push('Kart ' + (i + 1) + ': id yok'); return; }
      if (!clean(c.word)) { errors.push('Kart ' + (i + 1) + ': kelime boş'); return; }
      if (!validState(c.srs)) { errors.push('Kart ' + (i + 1) + ': tekrar durumu bozuk'); return; }
      if (ids[c.id]) return; // yedek içindeki kopyaları atla
      ids[c.id] = true;
      cards.push({
        id: c.id, word: clean(c.word), meaning: clean(c.meaning), pos: clean(c.pos), ipa: clean(c.ipa),
        example: clean(c.example), exampleTr: clean(c.exampleTr), note: clean(c.note),
        forms: clean(c.forms), pattern: cleanPattern(c.pattern), patternEx: clean(c.patternEx), patternNote: clean(c.patternNote),
        usage: clean(c.usage), colloc: cleanPairs(c.colloc, false), examples: cleanPairs(c.examples, true),
        tags: cleanTags(c.tags || []), units: cleanTags(c.units || []), createdAt: +c.createdAt || Date.now(), updatedAt: +c.updatedAt || 0,
        order: +c.order || +c.createdAt || 0, srs: c.srs || null
      });
    });
    var settings = Object.assign({}, DEFAULT_SETTINGS);
    if (data.settings && typeof data.settings === 'object') {
      var s = data.settings;
      if (+s.sessionSize >= 1 && +s.sessionSize <= 100) settings.sessionSize = +s.sessionSize;
      if (+s.newPerDay >= 0 && +s.newPerDay <= 100) settings.newPerDay = +s.newPerDay;
      if (typeof s.unlimitedNew === 'boolean') settings.unlimitedNew = s.unlimitedNew;
      if (['mix', 'daily', 'work', 'A1', 'A2', 'B1', 'claude'].indexOf(s.newSource) >= 0) settings.newSource = s.newSource;
      if (s.direction === 'tr-en' || s.direction === 'en-tr') settings.direction = s.direction;
    }
    return { errors: errors, cards: cards, settings: settings, drill: cleanDrill(data.drill) };
  }

  /* Alıştırma sonuçları: { soruId: { r: doğru, w: yanlış, d: 'YYYY-AA-GG', last: 1|0 } } */
  function cleanDrill(d) {
    var out = {};
    if (!d || typeof d !== 'object' || Array.isArray(d)) return out;
    Object.keys(d).slice(0, 20000).forEach(function (k) {
      var v = d[k];
      if (!v || typeof v !== 'object' || k.length > 100) return;
      out[k] = { r: Math.max(0, Math.floor(+v.r) || 0), w: Math.max(0, Math.floor(+v.w) || 0),
        d: /^\d{4}-\d{2}-\d{2}$/.test(v.d) ? v.d : '', last: v.last ? 1 : 0 };
    });
    return out;
  }

  /* İki sonuç kümesini birleştirir; her soru için daha çok denemesi olan kalır. */
  function mergeDrill(a, b) {
    var out = Object.assign({}, a || {});
    Object.keys(b || {}).forEach(function (k) {
      var x = out[k], y = b[k];
      if (!x || (y.r + y.w) > (x.r + x.w)) out[k] = y;
    });
    return out;
  }

  /* Birleştirme: aynı id veya aynı kelime+anlam varsa kopya oluşmaz; daha yeni olan kalır. */
  function planRestore(existing, incoming) {
    var byId = {}, byKey = {};
    existing.forEach(function (c) { byId[c.id] = c; byKey[dedupeKey(c.word, c.meaning)] = c; });
    var put = [], del = [], same = 0, added = 0, updated = 0;
    incoming.forEach(function (c) {
      var ex = byId[c.id] || byKey[dedupeKey(c.word, c.meaning)];
      if (!ex) { put.push(c); added++; byKey[dedupeKey(c.word, c.meaning)] = c; byId[c.id] = c; return; }
      if ((c.updatedAt || 0) > (ex.updatedAt || 0)) {
        if (ex.id !== c.id) del.push(ex.id);
        put.push(c); updated++;
        byId[c.id] = c; byKey[dedupeKey(c.word, c.meaning)] = c;
      } else same++;
    });
    return { put: put, del: del, added: added, updated: updated, same: same };
  }

  function applyRestore(planR, settings, replaceAll, drill) {
    return tx(['cards', 'meta'], 'readwrite', function (t) {
      var s = t.objectStore('cards');
      if (replaceAll) s.clear();
      planR.del.forEach(function (id) { s.delete(id); });
      planR.put.forEach(function (c) { s.put(c); });
      t.objectStore('meta').put({ k: 'settings', v: settings });
      if (drill) t.objectStore('meta').put({ k: 'drill', v: drill });
      t.objectStore('meta').delete('session');
    });
  }

  var api = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS, APP_ID: APP_ID,
    uid: uid, clean: clean, norm: norm, dedupeKey: dedupeKey, cleanTags: cleanTags, toCard: toCard,
    parseCSV: parseCSV, cleanPairs: cleanPairs, parsePaste: parsePaste, planImport: planImport,
    makeBackup: makeBackup, validateBackup: validateBackup, planRestore: planRestore, cleanDrill: cleanDrill, mergeDrill: mergeDrill,
    open: open, getAll: getAll, putCards: putCards, deleteCard: deleteCard,
    getMeta: getMeta, setMeta: setMeta, clearAll: clearAll, applyRestore: applyRestore
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Store = api;
})(this);
