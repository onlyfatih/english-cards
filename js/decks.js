/* Çalışma setleri: ana ekrandaki her seçenek bir settir. Saf fonksiyonlar.
 * Fiil setlerinin ilerlemesi kelime ilerlemesinden ayrı tutulur: "go"nun anlamını bilmek
 * went / gone hâllerini bilmek demek değildir.
 *   srs  = kelimenin anlamı · srsV = V1-V2-V3 · srsP = +ing / to kalıbı */
(function (root) {
  'use strict';

  var TRACKS = ['srs', 'srsV', 'srsP'];

  var DECKS = {
    mix: { title: 'Karışık', name: 'Karışık kelimeler', track: 'srs' },
    A1: { title: 'A1', name: 'A1 kelimeleri', track: 'srs' },
    A2: { title: 'A2', name: 'A2 kelimeleri', track: 'srs' },
    B1: { title: 'B1', name: 'B1 kelimeleri', track: 'srs' },
    B2: { title: 'B2+', name: 'B2 ve üstü kelimeler', track: 'srs' },
    work: { title: 'İş', name: 'İş İngilizcesi', track: 'srs' },
    weak: { title: 'Zor', name: 'Zorlandıklarım', track: 'srs', practice: true },
    claude: { title: 'Claude', name: "Claude'un ekledikleri", track: 'srs' },
    verbs: { title: 'V1 V2 V3', name: 'V1 V2 V3', track: 'srsV' },
    patterns: { title: 'Kalıplar', name: 'Fiil kalıpları', track: 'srsP' }
  };

  function get(key) {
    if (Object.prototype.hasOwnProperty.call(DECKS, key)) return DECKS[key];
    if (/^tag:./.test(key || '')) return { title: key.slice(4), name: key.slice(4), track: 'srs' };
    return null;
  }

  function hasTag(c, t) { return (c.tags || []).indexOf(t) >= 0; }

  /* Kart bu seviyede mi? Excel'de birden fazla seviyede geçen kelime her birinde görünür.
   * Claude'un eklediği iş kelimeleri seviyelerde değil, İş İngilizcesi'nde yer alır. */
  function inLevel(c, re) {
    var units = c.units || [];
    if (units.length) {
      return units.some(function (u) {
        if (/^Claude · /.test(u)) return !hasTag(c, 'iş') && re.test(u.slice(9));
        return re.test(u);
      });
    }
    return !hasTag(c, 'iş') && (c.tags || []).some(function (t) { return re.test(t); });
  }

  /* "go – went – gone" => ['go', 'went', 'gone'] */
  function verbParts(c) {
    var p = (c.forms || '').split('|')[0].split('–').map(function (x) { return x.trim(); });
    return p.length === 3 && p[0] && p[1] && p[2] ? p : null;
  }

  function patternWord(c) { return c.word.split(' (')[0]; }

  function levelRank(c) {
    var s = SRS.sourceOf(c), i = ['A1', 'A2', 'B1', 'work'].indexOf(s);
    return i < 0 ? 4 : i;
  }

  /* Aynı fiil listede birkaç kez geçebilir (go, "went (past simple of go)"); her fiil bir kez sorulur.
   * Önce çalışılmış kart, sonra fiilin yalın hâli seçilir. Kolay seviyeden zora sıralanır. */
  function verbItems(cards, track, wordOf) {
    var best = {};
    cards.slice().sort(SRS.byOrder).forEach(function (c) {
      var w = wordOf(c);
      if (!w || !SRS.hasContent(c)) return;
      var k = w.toLowerCase();
      var score = (c[track] ? 2 : 0) + (/\((past|present) /.test(c.word) ? 0 : 1);
      if (!best[k] || score > best[k].score) best[k] = { card: c, word: w, score: score };
    });
    return Object.keys(best).map(function (k) {
      var c = best[k].card;
      return { id: c.id, word: best[k].word, meaning: c.meaning, srs: c[track] || null, rank: levelRank(c),
        order: c.order, createdAt: c.createdAt };
    }).sort(function (a, b) { return a.rank - b.rank || SRS.byOrder(a, b); });
  }

  /* Setin kartları, yeni kelimelerin geleceği sırayla. Her öğede en az {id, srs} bulunur. */
  function items(cards, key) {
    if (key === 'verbs') {
      return verbItems(cards, 'srsV', function (c) {
        var p = hasTag(c, 'düzensiz fiil') && verbParts(c);
        return p ? p[0] : '';
      });
    }
    if (key === 'patterns') return verbItems(cards, 'srsP', function (c) { return c.pattern ? patternWord(c) : ''; });

    var pool = cards.filter(SRS.hasContent).sort(SRS.byOrder);
    if (key === 'mix') return SRS.mixSources(pool);
    if (key === 'weak') return pool.filter(SRS.isWeak);
    if (key === 'work') return pool.filter(function (c) { return hasTag(c, 'iş') || SRS.sourceOf(c) === 'work'; });
    if (key === 'claude') return pool.filter(function (c) { return (c.units || []).some(function (u) { return /^Claude\b/.test(u); }); });
    if (key === 'B2') return pool.filter(function (c) { return inLevel(c, /^(B2|C1|C2)\b/); });
    if (/^(A1|A2|B1)$/.test(key)) {
      var re = new RegExp('^' + key + '\\b');
      return pool.filter(function (c) { return inLevel(c, re); });
    }
    if (/^tag:/.test(key)) return pool.filter(function (c) { return SRS.hasTag(c, key.slice(4)); });
    return [];
  }

  /* Ana ekrandaki sayılar */
  function stats(list, today) {
    var s = { total: list.length, seen: 0, learned: 0, due: 0 };
    list.forEach(function (c) {
      if (SRS.isNew(c)) return;
      s.seen++;
      if (c.srs.status === 'learned') s.learned++;
      if (SRS.isDue(c, today)) s.due++;
    });
    return s;
  }

  var SRS = typeof module !== 'undefined' && module.exports ? require('./srs.js') : root.SRS;
  var api = { TRACKS: TRACKS, get: get, items: items, stats: stats, verbParts: verbParts, patternWord: patternWord };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Decks = api;
})(this);
