/* Tekrar (aralıklı tekrar) mantığı. Saf fonksiyonlar; tarayıcıya ve veritabanına bağlı değil.
 * Tüm tarihler kullanıcının YEREL gününe göre "YYYY-AA-GG" metni olarak tutulur. */
(function (root) {
  'use strict';

  // Farklı günlerdeki her başarılı değerlendirmede bir sonraki aralık (gün)
  var LADDER = [3, 7, 14, 30];
  var LEARNED_AFTER = 3;        // farklı günlerde en az 3 başarı => "öğrenildi"
  var REQUEUE_GAP = 3;          // "Bilmiyorum" sonrası araya en az 3 farklı kart
  var MAX_REQUEUE = 2;          // bir seansta aynı kart en fazla 2 kez yeniden sorulur

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function dayStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseDay(s) {
    var p = s.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function addDays(s, n) {
    var d = parseDay(s);
    d.setDate(d.getDate() + n);
    return dayStr(d);
  }

  function diffDays(a, b) { // b - a, gün olarak
    return Math.round((parseDay(b) - parseDay(a)) / 86400000);
  }

  function newState() {
    return {
      status: 'new',          // new | learning | learned
      due: null,              // bir sonraki tekrar günü
      step: 0,                // LADDER içindeki konum (0 = hiç başarı yok)
      successCount: 0,        // farklı günlerdeki başarı sayısı
      lastSuccessDay: null,
      lastReviewDay: null,
      lastFailDay: null,
      firstSeenDay: null,
      lastResult: null,       // again | hard | good
      reviews: 0,
      lapses: 0,
      log: []                 // son değerlendirmeler [{d, r}]
    };
  }

  /* Bir değerlendirmeyi uygular, yeni durumu döndürür (girdiyi değiştirmez).
   * result: 'again' (Bilmiyorum) | 'hard' (Zorlandım) | 'good' (Biliyorum) */
  function rate(state, result, today) {
    var s = JSON.parse(JSON.stringify(state || newState()));
    var firstReviewToday = s.lastReviewDay !== today;
    var tomorrow = addDays(today, 1);

    if (!s.firstSeenDay) s.firstSeenDay = today;
    s.reviews += 1;

    if (result === 'again') {
      // Aynı gün birden fazla "Bilmiyorum" cezayı katlamaz
      if (s.lastFailDay !== today) {
        if (s.status !== 'new') s.lapses += 1;
        s.step = Math.max(0, s.step - 2);                   // aralığı kısalt
        s.successCount = Math.min(s.successCount, LEARNED_AFTER - 1);
      }
      s.lastFailDay = today;
      s.due = tomorrow;                                     // ertesi güne de koy
      s.status = 'learning';
    } else if (result === 'hard') {
      s.due = tomorrow;                                     // ertesi gün yeniden sor
      if (s.status === 'new') s.status = 'learning';
    } else if (result === 'good') {
      if (firstReviewToday) {
        // Sadece günün İLK değerlendirmesi uzun süreli başarıyı artırır
        s.successCount += 1;
        s.step = Math.min(s.step + 1, LADDER.length);
        s.due = addDays(today, LADDER[s.step - 1]);
        s.lastSuccessDay = today;
        s.status = s.successCount >= LEARNED_AFTER ? 'learned' : 'learning';
      } else {
        // Aynı gün içindeki tekrar: plan değişmez (genelde yarın tekrar)
        if (!s.due || s.due < tomorrow) s.due = tomorrow;
        if (s.status === 'new') s.status = 'learning';
      }
    } else {
      throw new Error('Bilinmeyen değerlendirme: ' + result);
    }

    s.lastReviewDay = today;
    s.lastResult = result;
    s.log.push({ d: today, r: result });
    if (s.log.length > 30) s.log = s.log.slice(-30);
    return s;
  }

  function hasContent(card) {
    return !!(card.word && card.word.trim() && card.meaning && card.meaning.trim());
  }

  function isDue(card, today) {
    var s = card.srs;
    return !!(s && s.status !== 'new' && s.due && s.due <= today);
  }

  function isNew(card) { return !card.srs || card.srs.status === 'new'; }

  function isWeak(card) {
    var s = card.srs;
    return !!(s && s.status !== 'new' && (s.lastResult === 'again' || s.lastResult === 'hard'));
  }

  function hasTag(card, tag) {
    if (!tag) return true;
    var t = tag.toLocaleLowerCase('tr');
    return (card.tags || []).some(function (x) { return x.toLocaleLowerCase('tr') === t; });
  }

  function introducedToday(cards, today) {
    return cards.filter(function (c) { return c.srs && c.srs.firstSeenDay === today; }).length;
  }

  /* Yeni kelime kaynağı: kartın Excel sayfası / Claude etiketi */
  function sourceOf(card) {
    var u = (card.units && card.units[0]) || '';
    if (/^Mesleki/.test(u)) return 'work';
    if (/^Claude/.test(u)) return (card.tags || []).indexOf('iş') >= 0 ? 'work' : 'claude';
    var m = /^(A1|A2|B1|B2)\b/.exec(u);
    if (m) return m[1];
    var tags = card.tags || [];
    if (tags.indexOf('iş') >= 0) return 'work';
    for (var i = 0; i < tags.length; i++) if (/^(A1|A2|B1|B2)$/.test(tags[i])) return tags[i];
    return 'other';
  }

  /* Karışık sıra: A1, A2, B1 ikişer, Mesleki ve Claude birer pay (iş İngilizcesi ~%12).
   * Her kaynağın kendi içindeki sırası (dosya sırası) korunur. */
  var MIX = ['A1', 'A2', 'B1', 'work', 'A1', 'A2', 'B1', 'claude', 'B2', 'other'];
  function orderNew(cards, source) {
    if (source && source !== 'mix') {
      return cards.filter(function (c) {
        var s = sourceOf(c);
        if (source === 'daily') return s !== 'work' && (c.tags || []).indexOf('iş') < 0;
        return s === source;
      });
    }
    var groups = {};
    cards.forEach(function (c) { var s = sourceOf(c); (groups[s] = groups[s] || []).push(c); });
    var out = [], idx = {}, left = cards.length;
    while (left > 0) {
      var took = false;
      for (var i = 0; i < MIX.length; i++) {
        var g = groups[MIX[i]], k = idx[MIX[i]] || 0;
        if (g && k < g.length) { out.push(g[k]); idx[MIX[i]] = k + 1; left--; took = true; }
      }
      if (!took) break;
    }
    return out;
  }

  /* Bugünün planı: gecikmiş + zamanı gelen tekrarlar ve izin verilen yeni kart sayısı. */
  function plan(cards, settings, today, tag) {
    var pool = cards.filter(function (c) { return hasContent(c) && hasTag(c, tag); });
    var due = pool.filter(function (c) { return isDue(c, today); })
      .sort(function (a, b) {
        return (a.srs.due < b.srs.due ? -1 : a.srs.due > b.srs.due ? 1 : 0) ||
          ((a.srs.lastReviewDay || '') < (b.srs.lastReviewDay || '') ? -1 : 1);
      });
    var newCards = orderNew(pool.filter(isNew).sort(function (a, b) {
      return (a.order || 0) - (b.order || 0) || (a.createdAt || 0) - (b.createdAt || 0);
    }), settings.newSource || 'mix');
    var size = settings.sessionSize;
    var unlimited = settings.unlimitedNew !== false;
    var newLeft, newAllowed, dueInSession;
    if (unlimited) {
      // Sınırsız: her seans dolu gelir. Tekrarlar önce gelir ama seansın en az %30'u yeni kelimedir
      // (tekrar yükü yeni kelimeleri yavaşlatır, durdurmaz). Seans bitince yenisi başlatılabilir.
      newLeft = newCards.length;
      newAllowed = Math.min(newCards.length, Math.max(size - due.length, Math.ceil(size * 0.3)));
      dueInSession = Math.min(due.length, size - newAllowed);
    } else {
      newLeft = Math.max(0, settings.newPerDay - introducedToday(cards, today));
      // Tekrar yükü arttıkça yeni kart sayısı azalır; seans tekrarla dolarsa yeni yok
      newAllowed = Math.min(newLeft, Math.max(0, size - due.length), newCards.length);
      dueInSession = Math.min(due.length, size);
    }
    return {
      unlimited: unlimited,
      dueInSession: dueInSession,
      due: due,
      overdue: due.filter(function (c) { return c.srs.due < today; }).length,
      newCards: newCards,
      newLeft: newLeft,
      newAllowed: newAllowed,
      totalToday: due.length + newAllowed
    };
  }

  /* Seans kuyruğu (kart id listesi). mode: normal | weak | extra */
  function buildQueue(cards, settings, today, mode, tag) {
    var size = settings.sessionSize;
    if (mode === 'weak') {
      return cards.filter(function (c) { return hasContent(c) && hasTag(c, tag) && isWeak(c); })
        .sort(function (a, b) { return (a.srs.lastFailDay || '') > (b.srs.lastFailDay || '') ? -1 : 1; })
        .slice(0, size).map(function (c) { return c.id; });
    }
    var p = plan(cards, settings, today, tag);
    if (mode === 'extra') {
      // Kullanıcı açıkça istediğinde günlük sınırın dışında 5 yeni kart
      return p.newCards.slice(0, Math.min(5, size)).map(function (c) { return c.id; });
    }
    var dueIds = p.due.slice(0, p.dueInSession).map(function (c) { return c.id; });
    var newIds = p.newCards.slice(0, p.newAllowed).map(function (c) { return c.id; });
    if (!p.unlimited) return dueIds.concat(newIds);
    // Tekrarlar ile yeni kelimeleri karıştır: tekrar, yeni, tekrar, yeni…
    var ids = [];
    while (dueIds.length || newIds.length) {
      if (dueIds.length) ids.push(dueIds.shift());
      if (newIds.length) ids.push(newIds.shift());
    }
    return ids;
  }

  /* Seans içinde "Bilmiyorum" sonrası kartı en az REQUEUE_GAP farklı karttan sonra yeniden koyar.
   * Yeterli farklı kart yoksa yeniden koymaz (kart yarına zaten planlandı). */
  function requeue(queue, pos, cardId, requeueCounts) {
    var count = requeueCounts[cardId] || 0;
    if (count >= MAX_REQUEUE) return false;
    var rest = queue.slice(pos + 1);
    var distinct = {};
    rest.forEach(function (id) { if (id !== cardId) distinct[id] = true; });
    if (Object.keys(distinct).length < REQUEUE_GAP) return false;
    // REQUEUE_GAP farklı kart geçtikten sonraki konumu bul
    var seen = {}, n = 0, at = queue.length;
    for (var i = pos + 1; i < queue.length; i++) {
      if (queue[i] !== cardId && !seen[queue[i]]) { seen[queue[i]] = true; n++; }
      if (n >= REQUEUE_GAP) { at = i + 1; break; }
    }
    queue.splice(at, 0, cardId);
    requeueCounts[cardId] = count + 1;
    return true;
  }

  var api = {
    LADDER: LADDER, LEARNED_AFTER: LEARNED_AFTER, REQUEUE_GAP: REQUEUE_GAP,
    dayStr: dayStr, addDays: addDays, diffDays: diffDays,
    newState: newState, rate: rate, hasContent: hasContent,
    isDue: isDue, isNew: isNew, isWeak: isWeak, hasTag: hasTag,
    plan: plan, buildQueue: buildQueue, sourceOf: sourceOf, orderNew: orderNew, requeue: requeue, introducedToday: introducedToday
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SRS = api;
})(this);
