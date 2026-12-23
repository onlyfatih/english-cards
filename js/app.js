/* Arayüz ve akışlar. */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var S = {
    cards: [],
    byId: {},
    settings: Object.assign({}, Store.DEFAULT_SETTINGS),
    session: null,
    view: 'home',
    listLimit: 100,
    lastDeleted: null,
    drill: {},
    drillRun: null,
    onMore: null,
    today: SRS.dayStr()
  };

  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function today() { S.today = SRS.dayStr(); return S.today; }

  function index() {
    S.byId = {};
    S.cards.forEach(function (c) { S.byId[c.id] = c; });
  }

  function statusOf(c) { return (c.srs && c.srs.status) || 'new'; }
  var STATUS_TR = { 'new': 'Yeni', learning: 'Öğreniliyor', learned: 'Öğrenildi' };

  /* ---------- Bildirim ---------- */
  var toastTimer = null;
  function toast(text, btnText, onBtn, ms) {
    var t = $('#toast');
    $('#toast-text').textContent = text;
    var b = $('#toast-btn');
    b.hidden = !btnText;
    b.textContent = btnText || '';
    b.onclick = function () { t.hidden = true; if (onBtn) onBtn(); };
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || 4000);
  }

  function confirmBox(text) {
    return new Promise(function (resolve) {
      var d = $('#confirm-dialog');
      $('#confirm-text').textContent = text;
      d.returnValue = '';
      d.onclose = function () { resolve(d.returnValue === 'ok'); };
      d.showModal();
    });
  }

  /* ---------- Görünümler ---------- */
  function show(view) {
    S.view = view;
    $$('.view').forEach(function (v) { v.hidden = v.id !== 'view-' + view; });
    var tabFor = { home: 'home', study: 'home', done: 'home', drill: 'home', words: 'words', add: 'words', progress: 'progress' }[view];
    $$('.tab').forEach(function (t) {
      if (t.dataset.view === tabFor) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    document.body.classList.toggle('studying', view === 'study' || view === 'drill');
    if (view === 'home') renderHome();
    if (view === 'words') renderList();
    if (view === 'progress') renderProgress();
    window.scrollTo(0, 0);
  }

  function allTags() {
    var seen = {}, out = [];
    S.cards.forEach(function (c) {
      (c.tags || []).forEach(function (t) {
        var k = t.toLocaleLowerCase('tr');
        if (!seen[k]) { seen[k] = true; out.push(t); }
      });
    });
    return out.sort(function (a, b) { return a.localeCompare(b, 'tr'); });
  }

  function fillTagSelect(sel, first) {
    var cur = sel.value;
    sel.innerHTML = '<option value="">' + first + '</option>' + allTags().map(function (t) {
      return '<option>' + esc(t) + '</option>';
    }).join('');
    sel.value = cur;
    if (sel.value !== cur) sel.value = '';
  }

  function refreshTagUI() {
    fillTagSelect($('#filter-tag'), 'Tüm etiketler');
    $('#tag-list').innerHTML = allTags().map(function (t) { return '<option value="' + esc(t) + '">'; }).join('');
  }

  /* ---------- ÇALIŞ (ana ekran) ---------- */
  function homeMsg(text) {
    $('#home-msg').textContent = text;
    $('#home-msg').hidden = !text;
  }

  function num(n) { return n.toLocaleString('tr-TR'); }

  /* Tek bir seçenek kutusu. o: {attr, cls, big, name, sample, st, unit} */
  function tile(o) {
    var st = o.st, foot = o.foot || '', bar = '';
    if (st) {
      foot = st.seen ? num(st.seen) + ' / ' + num(st.total) + ' çalışıldı' : num(st.total) + ' ' + o.unit;
      var pct = function (n) { return (n / st.total * 100).toFixed(1) + '%'; };
      bar = '<span class="tile-bar" aria-hidden="true"><i style="width:' + pct(st.seen) + '"></i><i class="done" style="width:' + pct(st.learned) + '"></i></span>';
    }
    return '<button type="button" class="tile ' + (o.cls || '') + '" ' + o.attr + '>' +
      (o.big ? '<span class="tile-big">' + esc(o.big) + '</span>' : '') +
      (o.name ? '<span class="tile-name">' + esc(o.name) + '</span>' : '') +
      (o.sample ? '<span class="tile-sample" lang="en">' + o.sample + '</span>' : '') +
      '<span class="tile-foot"><span>' + esc(foot) + '</span>' +
      (st && st.due ? '<span class="tile-due">' + num(st.due) + ' tekrar</span>' : '') + '</span>' + bar + '</button>';
  }

  function deckTile(key, d, o) {
    var st = Decks.stats(Decks.items(S.cards, key), d);
    if (!st.total) return '';
    o.attr = 'data-deck="' + key + '"';
    o.st = st;
    o.unit = o.unit || 'kelime';
    return tile(o);
  }

  function renderHome() {
    var d = today();
    var todayCount = S.cards.filter(function (c) {
      return Decks.TRACKS.some(function (t) { return c[t] && c[t].lastReviewDay === d; });
    }).length;
    $('#home-sub').textContent = todayCount ? 'Bugün ' + num(todayCount) + ' kart çalıştın. Sınır yok, istediğin kadar devam et.' :
      'Bir set seç, istediğin kadar çalış.';

    var weak = Decks.items(S.cards, 'weak').length;
    var words = deckTile('mix', d, { cls: 'tile-mix', name: 'Karışık', sample: '<span lang="tr">Bütün seviyelerden sırayla</span>' }) +
      deckTile('A1', d, { cls: 'c-a1', big: 'A1', name: 'Başlangıç' }) +
      deckTile('A2', d, { cls: 'c-a2', big: 'A2', name: 'Temel' }) +
      deckTile('B1', d, { cls: 'c-b1', big: 'B1', name: 'Orta' }) +
      deckTile('B2', d, { cls: 'c-b2', big: 'B2+', name: 'İleri' }) +
      deckTile('work', d, { cls: 'c-work' + (weak ? '' : ' tile-wide'), big: 'İş', name: 'İş İngilizcesi' });
    if (weak) words += tile({ attr: 'data-deck="weak"', cls: 'c-weak', big: 'Zor', name: 'Zorlandıklarım', foot: num(weak) + ' kelime' });

    var verbs = deckTile('verbs', d, { cls: 'c-verb', name: 'V1 V2 V3', unit: 'fiil', sample: 'go <b>went</b> <b>gone</b>' }) +
      deckTile('patterns', d, { cls: 'c-pat', name: 'Kalıplar', unit: 'fiil', sample: 'enjoy <b>doing</b>, want <b>to do</b>' });
    var tests = tile({ attr: 'data-drill="tense"', cls: 'c-test', name: 'Zamanlar', sample: 'Yesterday I <b>___</b> it.', foot: 'Doğru zamanı seç' }) +
      tile({ attr: 'data-drill="all"', cls: 'c-test', name: 'Karışık test', sample: '<span lang="tr">Zaman, V2 / V3, kalıp</span>', foot: 'Çoktan seçmeli' });

    var dirBtn = function (v, label, long) {
      return '<button type="button" data-dir="' + v + '" aria-pressed="' + (S.settings.direction === v) + '" aria-label="' + long + '">' + label + '</button>';
    };
    var sec = function (title, extra, body) {
      return body ? '<section class="deck-sec"><div class="deck-head"><h2>' + title + '</h2>' + extra + '</div><div class="tiles">' + body + '</div></section>' : '';
    };
    $('#home-decks').innerHTML =
      sec('Kelime öğren', '<div class="dir" role="group" aria-label="Kart yönü">' +
        dirBtn('en-tr', 'EN → TR', 'İngilizceden Türkçeye') + dirBtn('tr-en', 'TR → EN', 'Türkçeden İngilizceye') + '</div>', words) +
      sec('Fiiller', '', verbs) + sec('Test çöz', '', tests);

    // Kutusu olan etiketler konu listesinde tekrarlanmaz
    var skip = ['A1', 'A2', 'B1', 'iş', 'düzensiz fiil', 'fiil kalıbı'];
    var topics = allTags().filter(function (t) { return skip.indexOf(t) < 0; });
    var sel = $('#topic'), cur = sel.value;
    sel.innerHTML = '<option value="">Konu seç…</option>' + topics.map(function (t) {
      return '<option value="' + esc('tag:' + t) + '">' + esc(t) + '</option>';
    }).join('') + (Decks.items(S.cards, 'claude').length ? '<option value="claude">Claude\'un ekledikleri</option>' : '');
    sel.value = cur;
    if (sel.selectedIndex < 0) sel.value = '';
    $('#topic-form').hidden = sel.options.length < 2;

    var missing = S.cards.filter(function (c) { return !SRS.hasContent(c); }).length;
    homeMsg(missing ? missing + ' kelimenin anlamı eksik; çalışmaya katılmaz. Kelimelerim’den tamamlayabilirsin.' : '');
  }

  function setDirection(v) {
    S.settings.direction = v;
    Store.setMeta('settings', S.settings).catch(showError);
    renderHome();
    $('[data-dir="' + v + '"]').focus({ preventScroll: true });
  }

  /* ---------- KART ÇALIŞMA ----------
   * Seansın kart sınırı yoktur: kuyruk azaldıkça setten yeni kartlar eklenir. */
  var REFILL_AT = 6, BATCH = 20;

  function saveSession() {
    return Store.setMeta('session', S.session);
  }

  function refill() {
    var s = S.session;
    if (s.practice) return;
    var rest = s.queue.slice(s.pos);
    if (rest.filter(function (id) { return !s.skips[id]; }).length >= REFILL_AT) return;
    var inQueue = {};
    rest.forEach(function (id) { inQueue[id] = true; });
    s.queue = rest.concat(SRS.nextBatch(Decks.items(S.cards, s.deck), today(), inQueue, BATCH)); // geçmiş kartlar kuyruktan düşer
    s.pos = 0;
  }

  /* fromStart: zamanı gelmemiş olsa da setin tüm kartlarını sorar */
  function startDeck(key, fromStart) {
    var d = today(), deck = Decks.get(key);
    var s = S.session;
    if (!fromStart && s && s.deck === key && s.day === d && s.pos < s.queue.length) { // aynı güne ait yarım seans
      show('study'); renderCard(); return;
    }
    S.session = {
      day: d, deck: key, practice: !!(fromStart || deck.practice), queue: [], pos: 0, requeue: {}, skips: {},
      done: 0, counts: { again: 0, hard: 0, good: 0 }, revealed: false
    };
    refill();
    if (!S.session.queue.length) { // yeni veya zamanı gelen kart yok: seti baştan çalış
      S.session.practice = true;
      S.session.queue = SRS.practiceQueue(Decks.items(S.cards, key));
    }
    if (!S.session.queue.length) { S.session = null; toast('Bu sette çalışılacak kart yok.'); show('home'); return; }
    saveSession().catch(showError);
    show('study');
    renderCard();
  }

  function usable(c, key) {
    return !!c && SRS.hasContent(c) && (key !== 'verbs' || !!Decks.verbParts(c)) && (key !== 'patterns' || !!c.pattern);
  }

  function currentCard() {
    var s = S.session;
    while (s.pos < s.queue.length && !usable(S.byId[s.queue[s.pos]], s.deck)) s.queue.splice(s.pos, 1); // silinmiş kartları atla
    return S.byId[s.queue[s.pos]];
  }

  var PATTERN_SHORT = { ing: 'fiil + ing', to: 'to + V1', both: '+ing veya to + V1', diff: '+ing veya to + V1' };

  function renderCard() {
    var s = S.session;
    var c = currentCard();
    if (!c) { finishSession(); return; }
    var deckKey = s.deck, deck = Decks.get(deckKey), words = deck.track === 'srs';
    var pct;
    if (s.practice) {
      $('#study-progress').textContent = deck.name + ' · ' + (s.pos + 1) + ' / ' + s.queue.length;
      pct = s.pos / s.queue.length;
    } else {
      var ds = Decks.stats(Decks.items(S.cards, deckKey), today());
      $('#study-progress').textContent = deck.name + ' · ' + (s.done + 1) + '. kart';
      pct = ds.total ? ds.seen / ds.total : 0; // çubuk setin ne kadarının görüldüğünü gösterir
    }
    $('#study-bar').style.width = (pct * 100).toFixed(1) + '%';

    var enFirst = S.settings.direction !== 'tr-en';
    var st = (c[deck.track] && c[deck.track].status) || 'new';
    var parts = Decks.verbParts(c);
    var ask, q, sub, a;
    if (deckKey === 'verbs') { ask = 'V2 ve V3 ne?'; q = parts[0]; sub = c.meaning; a = ''; }
    else if (deckKey === 'patterns') { ask = '+ing mi, to + V1 mi?'; q = Decks.patternWord(c) + ' + ?'; sub = c.meaning; a = PATTERN_SHORT[c.pattern]; }
    else if (enFirst) { ask = 'Türkçesi ne?'; q = c.word; sub = c.pos; a = c.meaning; }
    else { ask = 'İngilizcesi ne?'; q = c.meaning; sub = c.pos; a = c.word; }
    $('#card-hint').textContent = (st === 'new' ? (words ? 'Yeni kelime' : 'Yeni fiil') : STATUS_TR[st]) + ' · ' + ask;
    $('#card-q').textContent = q;
    $('#card-q-sub').textContent = sub || '';
    $('#card-units').innerHTML = unitChips(c);
    $('#card-a').textContent = a;
    $('#card-a').hidden = !a;
    $('#card-a-sub').textContent = words ? c.ipa || '' : '';
    var v23 = $('#card-v23');
    v23.hidden = deckKey !== 'verbs';
    v23.innerHTML = deckKey === 'verbs' ? '<p><span>V2</span><b>' + esc(parts[1]).replace(/\//g, ' / ') + '</b></p><p><span>V3</span><b>' + esc(parts[2]).replace(/\//g, ' / ') + '</b></p>' : '';
    var fm = $('#card-forms');
    fm.hidden = !c.forms || deckKey === 'verbs';
    fm.innerHTML = c.forms ? '<span class="lbl">V1 – V2 – V3</span> <span lang="en">' + esc(c.forms) + '</span>' : '';
    var pt = $('#card-pattern');
    pt.hidden = !c.pattern || deckKey === 'verbs';
    pt.innerHTML = c.pattern ? patternHtml(c) : '';
    var us = $('#card-usage');
    us.hidden = !c.usage || !words;
    us.textContent = c.usage ? '📍 ' + c.usage : '';
    var col = $('#card-colloc'), cl = c.colloc || [];
    col.hidden = !cl.length || !words;
    col.innerHTML = cl.map(function (x) {
      return '<li><b lang="en">' + esc(x.en) + '</b>' + (x.tr ? ' <span>' + esc(x.tr) + '</span>' : '') + '</li>';
    }).join('');
    var more = $('#card-more'), xs = c.examples || [];
    more.hidden = !xs.length;
    more.open = false;
    $('#card-examples').innerHTML = xs.map(function (x) {
      return '<li>' + (x.tense ? '<span class="tense">' + esc(x.tense) + '</span>' : '') +
        '<p class="en" lang="en">' + esc(x.en) + '</p>' + (x.tr ? '<p class="tr">' + esc(x.tr) + '</p>' : '') + '</li>';
    }).join('');
    var ex = '';
    if (c.example) {
      ex = '<p class="en" lang="en">' + esc(c.example) + '</p>' +
        (c.exampleTr ? '<p class="tr">' + esc(c.exampleTr) + '</p>' : '');
    }
    $('#card-example').innerHTML = ex;
    $('#card-example').hidden = !ex || deckKey === 'patterns' && !!c.patternEx;
    $('#card-note').textContent = c.note || '';
    var miss = [];
    if (!c.meaning) miss.push('Türkçe anlam');
    if (!c.example) miss.push('örnek cümle');
    else if (!c.exampleTr) miss.push('örneğin Türkçesi');
    $('#card-missing').hidden = !miss.length || !words;
    if (miss.length) $('#card-missing').firstChild.textContent = 'İçerik eksik: ' + miss.join(', ') + '. ';
    setRevealed(!!s.revealed);
  }

  function setRevealed(on) {
    S.session.revealed = on;
    $('#card-back').hidden = !on;
    $('#study-actions-front').hidden = on;
    $('#study-actions-back').hidden = !on;
    var target = on ? $('[data-rate="good"]') : $('#btn-show');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (target && window.matchMedia('(hover: hover)').matches) target.focus({ preventScroll: true });
  }

  function reveal() {
    if (!S.session || S.session.revealed) return;
    setRevealed(true);
    saveSession();
  }

  function rateCurrent(result) {
    var s = S.session;
    if (!s || !s.revealed) return;
    var c = currentCard();
    if (!c) return;
    var track = Decks.get(s.deck).track;
    c[track] = SRS.rate(c[track], result, today());
    c.updatedAt = Date.now();
    s.counts[result]++;
    s.done++;
    delete s.skips[c.id];
    s.pos++;
    s.revealed = false;
    refill(); // önce doldur ki "Bilmiyorum" denen kartın arasına girecek yeterli kart olsun
    if (result === 'again') SRS.requeue(s.queue, s.pos - 1, c.id, s.requeue);
    Promise.all([Store.putCards([c]), saveSession()]).catch(showError);
    if (s.pos >= s.queue.length) finishSession(); else renderCard();
  }

  function skipCurrent() {
    var s = S.session;
    if (!s) return;
    var c = currentCard();
    if (!c) return;
    s.skips[c.id] = true;
    refill();
    var othersLeft = s.queue.slice(s.pos + 1).some(function (id) { return id !== c.id; });
    s.queue.splice(s.pos, 1);
    s.revealed = false;
    if (!othersLeft) { // başka kart yok: kart değerlendirilmeden bırakılır, plan değişmez
      finishSession();
      return;
    }
    s.queue.push(c.id);
    saveSession().catch(showError);
    renderCard();
  }

  /* Seans saklanır; aynı gün aynı set seçilirse kaldığı yerden sürer. */
  function quitSession() {
    var s = S.session;
    saveSession().catch(showError);
    if (!s.done) { show('home'); return; }
    showDone(s, 'Bugünlük bu kadar', 'İlerlemen kaydedildi.', 'Çalışmaya devam et', function () { startDeck(s.deck); });
  }

  function finishSession() {
    var s = S.session;
    S.session = null;
    Store.setMeta('session', null).catch(showError);
    var n = Decks.items(S.cards, s.deck).length;
    showDone(s, 'Seti bitirdin', s.deck === 'weak' ?
      (n ? 'Hâlâ zorlandığın ' + n + ' kelime var.' : 'Zorlandığın kelime kalmadı.') :
      'Bu sette şimdilik yeni ya da zamanı gelen kart kalmadı. İstersen baştan tekrar edebilirsin; bu, tekrar günlerini ileri atmaz.',
      n ? 'Baştan tekrar et (' + n + ' kart)' : '', function () { startDeck(s.deck, true); });
  }

  function showDone(s, title, msg, moreText, onMore) {
    var n = s.counts;
    renderDone(Decks.get(s.deck).name, title, [[n.good, 'Biliyorum'], [n.hard, 'Zorlandım'], [n.again, 'Bilmiyorum']], msg, moreText, onMore);
  }

  function renderDone(deckName, title, stats, msg, moreText, onMore) {
    $('#done-deck').textContent = deckName;
    $('#done-title').textContent = title;
    $('#done-stats').innerHTML = stats.map(function (x) {
      return '<div class="stat"><b>' + x[0] + '</b><span>' + x[1] + '</span></div>';
    }).join('');
    $('#done-msg').textContent = msg;
    $('#btn-done-more').hidden = !moreText;
    $('#btn-done-more').textContent = moreText;
    S.onMore = onMore;
    show('done');
  }

  var PATTERN_TR = {
    ing: 'Ardından fiil + ing gelir',
    to: 'Ardından to + fiil (V1) gelir',
    both: 'Ardından +ing de to + V1 de gelir, anlam aynı',
    diff: '+ing ve to + V1 ile anlam değişir'
  };
  function patternHtml(c) {
    var h = '<b>' + esc(PATTERN_TR[c.pattern] || '') + '</b>';
    if (c.patternNote) h += '<span>' + esc(c.patternNote) + '</span>';
    if (c.patternEx && c.patternEx !== c.example) h += '<span class="en" lang="en">' + esc(c.patternEx) + '</span>';
    return h;
  }

  /* Excel'deki ünite / sayfa etiketleri (A1 · Ünite 3, Mesleki İngilizce · Daily, Claude · B1) */
  function unitChips(c) {
    return (c.units || []).map(function (u) {
      return '<span class="unit' + (/^Claude\b/.test(u) ? ' claude' : '') + '">' + esc(u) + '</span>';
    }).join('');
  }

  /* ---------- KELİMELERİM ---------- */
  function matches(c, q, st, tag, d) {
    if (tag && !SRS.hasTag(c, tag)) return false;
    if (st) {
      if (st === 'due') { if (!SRS.isDue(c, d)) return false; }
      else if (st === 'weak') { if (!SRS.isWeak(c)) return false; }
      else if (st === 'missing') { if (SRS.hasContent(c) && c.example && c.exampleTr) return false; }
      else if (statusOf(c) !== st) return false;
    }
    if (q) {
      var hay = (c.word + ' ' + c.meaning + ' ' + c.example + ' ' + c.exampleTr + ' ' + (c.tags || []).join(' ') + ' ' + (c.units || []).join(' ') + ' ' + (c.forms || '') + ' ' +
        (c.colloc || []).map(function (x) { return x.en + ' ' + x.tr; }).join(' ')).toLocaleLowerCase('tr');
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  }

  function renderList() {
    var q = $('#search').value.trim().toLocaleLowerCase('tr');
    var st = $('#filter-status').value, tag = $('#filter-tag').value, d = today();
    var list = S.cards.filter(function (c) { return matches(c, q, st, tag, d); })
      .sort(function (a, b) { return a.word.localeCompare(b.word, 'en', { sensitivity: 'base' }); });
    $('#list-count').textContent = list.length + ' kelime';
    var shown = list.slice(0, S.listLimit);
    $('#word-list').innerHTML = shown.map(function (c) {
      var stt = statusOf(c);
      var m = c.meaning ? '<span class="m">' + esc(c.meaning) + '</span>' : '<span class="m miss">İçerik eksik</span>';
      return '<li><button class="word-item" data-id="' + esc(c.id) + '"><span><span class="w" lang="en">' + esc(c.word) +
        '</span>' + m +
        (c.forms ? '<span class="f" lang="en">' + esc(c.forms) + '</span>' : '') +
        (c.units && c.units.length ? '<span class="units">' + unitChips(c) + '</span>' : '') +
        '</span><span class="badge ' + stt + '">' + STATUS_TR[stt] + '</span></button></li>';
    }).join('');
    $('#btn-more').hidden = list.length <= S.listLimit;
  }

  var editingId = null;
  function openEdit(id) {
    var c = S.byId[id];
    if (!c) return;
    editingId = id;
    var f = $('#edit-form');
    ['word', 'meaning', 'pos', 'ipa', 'example', 'exampleTr', 'note', 'forms', 'pattern', 'patternEx', 'patternNote', 'usage']
      .forEach(function (k) { f.elements[k].value = c[k] || ''; });
    f.elements.colloc.value = (c.colloc || []).map(function (x) { return x.en + (x.tr ? ' = ' + x.tr : ''); }).join('\n');
    f.elements.examples.value = (c.examples || []).map(function (x) {
      return [x.en, x.tr || '', x.tense || ''].join(' | ');
    }).join('\n');
    f.elements.tags.value = (c.tags || []).join(', ');
    $('#edit-error').textContent = '';
    var s = c.srs;
    $('#edit-srs').textContent = s && s.status !== 'new' ?
      'Durum: ' + STATUS_TR[s.status] + ' · Sonraki tekrar: ' + (s.due || '-') + ' · Farklı günlerde başarı: ' + s.successCount :
      'Durum: Yeni (henüz çalışılmadı)';
    $('#edit-dialog').showModal();
  }

  function saveEdit() {
    var c = S.byId[editingId];
    var f = $('#edit-form');
    var word = Store.clean(f.elements.word.value), meaning = Store.clean(f.elements.meaning.value);
    if (!word) { $('#edit-error').textContent = 'İngilizce kelime boş olamaz.'; return; }
    var key = Store.dedupeKey(word, meaning);
    var clash = S.cards.some(function (x) { return x.id !== c.id && Store.dedupeKey(x.word, x.meaning) === key; });
    if (clash) { $('#edit-error').textContent = 'Bu kelime aynı anlamla zaten var.'; return; }
    c.word = word; c.meaning = meaning;
    ['pos', 'ipa', 'example', 'exampleTr', 'note', 'forms', 'pattern', 'patternEx', 'patternNote', 'usage']
      .forEach(function (k) { c[k] = Store.clean(f.elements[k].value); });
    c.colloc = Store.cleanPairs(f.elements.colloc.value, false);
    c.examples = Store.cleanPairs(f.elements.examples.value, true);
    c.tags = Store.cleanTags(f.elements.tags.value);
    c.updatedAt = Date.now();
    Store.putCards([c]).then(function () {
      $('#edit-dialog').close();
      refreshTagUI(); rerender();
      toast('Kaydedildi.');
    }).catch(showError);
  }

  function deleteCard(id) {
    var c = S.byId[id];
    if (!c) return;
    Store.deleteCard(id).then(function () {
      S.cards = S.cards.filter(function (x) { return x.id !== id; });
      index();
      S.lastDeleted = c;
      refreshTagUI(); rerender();
      toast('“' + c.word + '” silindi.', 'Geri al', undoDelete, 10000);
    }).catch(showError);
  }

  function undoDelete() {
    var c = S.lastDeleted;
    if (!c) return;
    S.lastDeleted = null;
    Store.putCards([c]).then(function () {
      S.cards.push(c); index(); refreshTagUI(); rerender();
      toast('“' + c.word + '” geri getirildi.');
    }).catch(showError);
  }

  function resetProgress(id) {
    var c = S.byId[id];
    confirmBox('“' + c.word + '” kelimesinin ilerlemesi sıfırlansın mı? Kelime “Yeni” olur.').then(function (ok) {
      if (!ok) return;
      Decks.TRACKS.forEach(function (t) { c[t] = null; }); c.updatedAt = Date.now();
      Store.putCards([c]).then(function () { rerender(); toast('İlerleme sıfırlandı.'); });
    });
  }

  function rerender() {
    if (S.view === 'words') renderList();
    else if (S.view === 'home') renderHome();
    else if (S.view === 'progress') renderProgress();
    else if (S.view === 'study' && S.session) renderCard();
  }

  /* ---------- EKLEME ---------- */
  function resultBox(el, ok, html) {
    $(el).innerHTML = '<div class="box' + (ok ? '' : ' err') + '">' + html + '</div>';
  }

  function importRecords(records, extraTags, preErrors) {
    var plan = Store.planImport(S.cards, records, Store.cleanTags(extraTags || ''));
    var errors = (preErrors || []).concat(plan.errors);
    var write = plan.add.concat(plan.update);
    var p = write.length ? Store.putCards(write) : Promise.resolve();
    return p.then(function () {
      plan.update.forEach(function (u) { S.byId[u.id] = u; });
      S.cards = S.cards.map(function (c) { return S.byId[c.id]; }).concat(plan.add);
      index(); refreshTagUI();
      var html = '<b>' + plan.add.length + '</b> yeni kelime eklendi.';
      if (plan.dup) html += '<br>' + plan.dup + ' kelime zaten vardı, tekrar eklenmedi.';
      if (plan.update.length) html += '<br>' + plan.update.length + ' kelimenin eksik bilgileri tamamlandı.';
      var miss = plan.add.filter(function (c) { return !c.meaning; }).length;
      if (miss) html += '<br>' + miss + ' kelimenin anlamı yok: “İçerik eksik” olarak işaretlendi.';
      if (errors.length) html += '<br>Atlanan kayıtlar:<ul>' + errors.slice(0, 10).map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') +
        (errors.length > 10 ? '<li>… ve ' + (errors.length - 10) + ' tane daha</li>' : '') + '</ul>';
      resultBox('#add-result', plan.add.length + plan.update.length > 0 || !errors.length, html);
      return plan;
    }).catch(function (e) {
      resultBox('#add-result', false, 'Kaydedilemedi, hiçbir şey değiştirilmedi. (' + esc(e.message || e) + ')');
    });
  }

  function handleFile(file, tags) {
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result);
      var isJson = /\.json$/i.test(file.name) || /^\s*[\[{]/.test(text);
      if (isJson) {
        var data;
        try { data = JSON.parse(text.replace(/^﻿/, '')); }
        catch (e) { resultBox('#add-result', false, 'Dosya geçerli bir JSON değil. Hiçbir şey değiştirilmedi.<br><small>' + esc(e.message) + '</small>'); return; }
        if (data && data.type === 'backup') { restoreData(data, '#add-result'); return; }
        var recs = Array.isArray(data) ? data : (data && Array.isArray(data.cards) ? data.cards : null);
        if (!recs) { resultBox('#add-result', false, 'JSON bir liste ([...]) ya da {"cards": [...]} olmalı. Hiçbir şey değiştirilmedi.'); return; }
        importRecords(recs, tags);
      } else {
        var r = Store.parseCSV(text);
        if (r.errors.length && !r.records.length) { resultBox('#add-result', false, esc(r.errors.join(' ')) + ' Hiçbir şey değiştirilmedi.'); return; }
        importRecords(r.records, tags, r.errors);
      }
    };
    reader.onerror = function () { resultBox('#add-result', false, 'Dosya okunamadı.'); };
    reader.readAsText(file, 'utf-8');
  }

  /* ---------- İLERLEMEM ---------- */
  function renderProgress() {
    var d = today();
    var n = { total: S.cards.length, 'new': 0, learning: 0, learned: 0, due: 0, missing: 0 };
    S.cards.forEach(function (c) {
      n[statusOf(c)]++;
      if (SRS.isDue(c, d) && SRS.hasContent(c)) n.due++;
      if (!SRS.hasContent(c)) n.missing++;
    });
    var stat = function (v, l, cls) { return '<div class="stat' + (cls ? ' ' + cls : '') + '"><b>' + v + '</b><span>' + l + '</span></div>'; };
    $('#stats').innerHTML = stat(n.total, 'Toplam kelime', 'wide') + stat(n['new'], 'Yeni') + stat(n.learning, 'Öğreniliyor') +
      stat(n.learned, 'Öğrenildi') + stat(n.due, 'Bugün tekrar edilecek') +
      (n.missing ? stat(n.missing, 'İçerik eksik', 'wide') : '');
    var dt = drillTotals();
    if (dt.r + dt.w) $('#stats').innerHTML += stat(dt.r + ' / ' + (dt.r + dt.w), 'Alıştırmada doğru cevap', 'wide');
    Store.getMeta('lastBackup').then(function (v) {
      $('#backup-info').textContent = v ? 'Son yedek: ' + new Date(v).toLocaleString('tr-TR') : 'Henüz yedek indirilmedi.';
    });
    renderWhere();
  }

  function deviceDesc() {
    var ua = navigator.userAgent;
    var br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' :
      /Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'bu tarayıcı';
    var os = /iPhone|iPad|iPod/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android telefon/tablet' :
      /Windows/.test(ua) ? 'Windows bilgisayar' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux bilgisayar' : 'bu cihaz';
    return { br: br, os: os };
  }

  function renderWhere() {
    var dd = deviceDesc();
    var addr = location.protocol === 'file:' ? location.href.replace(/[?#].*$/, '') : location.origin;
    var html = '<p>Kelimelerin ve ilerlemen <b>yalnızca bu cihazda</b> (' + esc(dd.os) + ', ' + esc(dd.br) +
      ') ve şu adrese bağlı olarak tarayıcı içinde saklanır:</p><p><code>' + esc(addr) + '</code></p>' +
      '<p>Başka bir cihaz, başka bir tarayıcı ya da farklı bir adres (ör. başka alan adı, <code>http</code>/<code>https</code> farkı, dosyadan açmak) bu verileri göremez. Gizli sekmede veriler kapanınca silinir. Tarayıcı verilerini temizlersen kaybolabilir; bu yüzden ara sıra yedek indir.</p>' +
      '<p>Hiçbir veri bir sunucuya gönderilmez; otomatik eşitleme yoktur.</p><p id="persist-info" class="muted small"></p>';
    $('#where').innerHTML = html;
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(function (p) {
        var el = $('#persist-info');
        if (el) el.textContent = p ? 'Tarayıcı bu verileri kalıcı olarak saklıyor.' :
          'Not: Tarayıcı, disk dolarsa bu verileri silebilir. Düzenli yedek önerilir.';
      });
    }
  }

  function exportBackup() {
    var data = Store.makeBackup(S.cards, S.settings, S.drill);
    var blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'kelime-kartlari-yedek-' + today() + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    Store.setMeta('lastBackup', Date.now()).then(renderProgress);
    toast('Yedek indirildi: ' + a.download);
  }

  function restoreData(data, out) {
    var v = Store.validateBackup(data);
    if (v.errors.length) {
      resultBox(out, false, 'Yedek bozuk görünüyor; hiçbir şey değiştirilmedi.<ul>' +
        v.errors.slice(0, 8).map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>');
      return Promise.resolve();
    }
    var replace = $('#restore-replace').checked;
    var plan = Store.planRestore(replace ? [] : S.cards, v.cards);
    var ask = replace ?
      'Buradaki ' + S.cards.length + ' kelime silinip yedekteki ' + v.cards.length + ' kelime yüklenecek. Emin misin?' :
      'Yedekteki ' + v.cards.length + ' kelime buradakilerle birleştirilecek (' + plan.added + ' yeni, ' + plan.updated + ' güncel). Devam edilsin mi?';
    return confirmBox(ask).then(function (ok) {
      if (!ok) { resultBox(out, false, 'Geri yükleme iptal edildi.'); return; }
      var drill = replace ? v.drill : Store.mergeDrill(S.drill, v.drill);
      return Store.applyRestore(plan, v.settings, replace, drill).then(function () {
        return loadAll();
      }).then(function () {
        S.session = null;
        resultBox(out, true, 'Yedek yüklendi: ' + plan.added + ' kelime eklendi, ' + plan.updated + ' kelime güncellendi, ' +
          plan.same + ' kelime zaten aynıydı.');
        refreshTagUI(); rerender();
      });
    }).catch(function (e) {
      resultBox(out, false, 'Geri yükleme başarısız; mevcut veriler korunuyor. (' + esc(e.message || e) + ')');
    });
  }

  /* ---------- ZAMAN & FİİL ALIŞTIRMASI ----------
   * Bitir denene kadar 10'arlı gruplarla sürer: zaman seçme (kelimeler/zaman-alistirmasi.json), V2/V3 sorma ve +ing / to kalıbı.
   * Sorular sabittir; sonuçlar IndexedDB'de "drill" olarak tutulur ve yedeğe girer. */
  var TENSE_URL = 'kelimeler/zaman-alistirmasi.json';
  var tenseItems = null;

  function loadTense() {
    if (tenseItems) return Promise.resolve(tenseItems);
    if (!window.fetch) return Promise.resolve([]);
    return fetch(TENSE_URL, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : []; })
      .then(function (d) { tenseItems = Array.isArray(d) ? d : []; return tenseItems; })
      .catch(function () { return []; });
  }

  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // Önce hiç sorulmamış ve en çok yanlış yapılanlar; kendi içinde karışık.
  function pick(list, n) {
    var d = today();
    var scored = shuffle(list).map(function (q) {
      var st = S.drill[q.id];
      var score = !st ? 1 : (st.last ? 0 : 3) + st.w - st.r * 0.5 - (st.d === d ? 5 : 0);
      return { q: q, s: score };
    });
    scored.sort(function (a, b) { return b.s - a.s; });
    return scored.slice(0, n).map(function (x) { return x.q; });
  }

  function formQuestions() {
    var out = [], seen = {};
    S.cards.forEach(function (c) {
      if (!c.forms || (c.tags || []).indexOf('düzensiz fiil') < 0 || /\(past/.test(c.word)) return;
      var p = Decks.verbParts(c);
      if (!p || seen[p[0]]) return;
      seen[p[0]] = true;
      var v1 = p[0].split(' ')[0];
      var which = Math.random() < 0.5 ? 1 : 2;
      var right = p[which];
      var wrongs = [p[0], p[which === 1 ? 2 : 1], v1 + (/e$/.test(v1) ? 'd' : 'ed') + p[0].slice(v1.length)];
      var opts = [right];
      wrongs.forEach(function (w) { if (opts.indexOf(w) < 0) opts.push(w); });
      if (opts.length < 3) return;
      out.push({
        id: 'f:' + Store.norm(p[0]) + ':' + which, kind: 'Fiil hâli',
        q: p[0] + ' → ' + (which === 1 ? 'V2 (geçmiş zaman)' : 'V3 (üçüncü hâl)') + ' nedir?',
        hint: c.meaning, options: shuffle(opts.slice(0, 4)), answer: right,
        why: p.join(' – ') + (which === 1 ? ' · V2: “Yesterday I ' + p[1] + '…”' : ' · V3: “I have ' + p[2] + '…”')
      });
    });
    return out;
  }

  var PAT_OPTS = { ing: '+ing (…ing)', to: 'to + V1', both: 'İkisi de olur' };
  function patternQuestions() {
    var out = [];
    S.cards.forEach(function (c) {
      if (!PAT_OPTS[c.pattern]) return;
      var w = Decks.patternWord(c);
      out.push({
        id: 'p:' + Store.norm(w), kind: 'Fiil kalıbı · ardından ne gelir?',
        q: w + ' + ___ ?', hint: c.meaning,
        options: [PAT_OPTS.ing, PAT_OPTS.to, PAT_OPTS.both], answer: PAT_OPTS[c.pattern],
        why: PATTERN_TR[c.pattern] + '. ' + (c.patternEx || c.example || '')
      });
    });
    return out;
  }

  var DRILL_NAME = { tense: 'Zamanlar', all: 'Karışık test' };

  /* Sıradaki 10 soru. kind: 'tense' yalnızca zaman soruları, 'all' hepsi karışık */
  function drillBatch(items, kind) {
    var tq = items.map(function (t) {
      return { id: 'z:' + t.id, kind: 'Zaman seç · doğru hâli hangisi?', q: t.q, hint: '(' + t.verb + ')',
        options: shuffle(t.options), answer: t.options[t.answer], why: t.tense + ': ' + t.why };
    });
    if (kind === 'tense') return shuffle(pick(tq, 10));
    var fq = formQuestions(), pq = patternQuestions();
    var qs = pick(tq, 5).concat(pick(fq, 3), pick(pq, 2));
    if (qs.length < 10) {
      var rest = tq.concat(fq, pq).filter(function (q) { return qs.indexOf(q) < 0; });
      qs = qs.concat(pick(rest, 10 - qs.length));
    }
    return shuffle(qs);
  }

  function startDrill(kind) {
    loadTense().then(function (items) {
      var qs = drillBatch(items, kind);
      if (!qs.length) { toast('Test soruları yüklenemedi. İnternet bağlantını kontrol et.'); return; }
      S.drillRun = { kind: kind, items: items, qs: qs, pos: 0, right: 0, wrong: 0, answered: false };
      show('drill');
      renderDrill();
    }).catch(showError);
  }

  function renderDrill() {
    var r = S.drillRun, q = r.qs[r.pos], n = r.right + r.wrong;
    $('#drill-progress').textContent = DRILL_NAME[r.kind] + ' · ' + (n + 1) + '. soru' + (n ? ' · ' + r.right + ' doğru' : '');
    $('#drill-kind').textContent = q.kind;
    $('#drill-q').innerHTML = esc(q.q).replace('___', '<span class="blank">___</span>');
    $('#drill-hint').textContent = q.hint || '';
    $('#drill-options').innerHTML = q.options.map(function (o, i) {
      return '<button class="btn btn-secondary drill-opt" data-i="' + i + '"><kbd>' + (i + 1) + '</kbd> <span lang="en">' + esc(o) + '</span></button>';
    }).join('');
    $('#drill-why').hidden = true;
    $('#btn-drill-next').hidden = true;
    r.answered = false;
  }

  function answerDrill(i) {
    var r = S.drillRun;
    if (!r || r.answered) return;
    var q = r.qs[r.pos], chosen = q.options[i];
    if (chosen === undefined) return;
    r.answered = true;
    var ok = chosen === q.answer;
    if (ok) r.right++; else r.wrong++;
    $$('.drill-opt').forEach(function (b) {
      var o = q.options[+b.dataset.i];
      b.disabled = true;
      if (o === q.answer) b.classList.add('right');
      else if (+b.dataset.i === i) b.classList.add('wrong');
    });
    var w = $('#drill-why');
    w.className = 'drill-why ' + (ok ? 'ok' : 'no');
    w.innerHTML = '<b>' + (ok ? '✓ Doğru' : '✗ Yanlış · doğrusu: ' + esc(q.answer)) + '</b><span>' + esc(q.why) + '</span>';
    w.hidden = false;
    $('#btn-drill-next').hidden = false;
    var st = S.drill[q.id] || { r: 0, w: 0, d: '', last: 0 };
    if (ok) st.r++; else st.w++;
    st.d = today(); st.last = ok ? 1 : 0;
    S.drill[q.id] = st;
    Store.setMeta('drill', S.drill).catch(showError);
  }

  function nextDrill() {
    var r = S.drillRun;
    if (!r || !r.answered) return;
    r.pos++;
    if (r.pos >= r.qs.length) { r.qs = drillBatch(r.items, r.kind); r.pos = 0; }
    renderDrill();
  }

  function quitDrill() {
    var r = S.drillRun;
    S.drillRun = null;
    if (!r || !(r.right + r.wrong)) { show('home'); return; }
    renderDone(DRILL_NAME[r.kind], 'Bugünlük bu kadar', [[r.right, 'Doğru'], [r.wrong, 'Yanlış']],
      'Yanlış yaptıkların sonraki testlerde daha sık çıkar.', 'Teste devam et', function () { startDrill(r.kind); });
  }

  function drillTotals() {
    var t = { r: 0, w: 0 };
    Object.keys(S.drill).forEach(function (k) { t.r += S.drill[k].r; t.w += S.drill[k].w; });
    return t;
  }

  /* ---------- Yükleme ---------- */
  function loadAll() {
    return Promise.all([Store.getAll('cards'), Store.getMeta('settings'), Store.getMeta('session'), Store.getMeta('drill')]).then(function (r) {
      S.cards = r[0] || [];
      S.drill = r[3] || {};
      S.settings = Object.assign({}, Store.DEFAULT_SETTINGS, r[1] || {});
      S.session = r[2] || null;
      if (S.session && (S.session.day !== today() || !Decks.get(S.session.deck))) S.session = null; // dünden veya eski sürümden kalan seans
      index();
    });
  }

  /* İlk açılışta tüm kelime listesini yükler (iş İngilizcesi önce gelir).
   * Bir kez çalışır; aynı kelime+anlam varsa kopya eklenmez.
   * Liste alınamazsa (ör. dosyadan açıldıysa) ve hiç kart yoksa 20 örnek kart yüklenir. */
  var FULL_LIST_URL = 'kelimeler/kelimelerim-tumu.json';

  function fetchFullList() {
    if (!window.fetch) return Promise.reject(new Error('fetch yok'));
    return fetch(FULL_LIST_URL, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      if (!Array.isArray(data) || !data.length) throw new Error('liste boş');
      return data;
    });
  }

  /* Liste sürümü: yeni sürümde eklenen kayıtlar "addedIn" ile işaretlidir.
   * Eski cihazlarda bir kez çalışır: mevcut kartlara eksik alanları (ünite, V1-V2-V3, fiil kalıbı) ekler
   * ve yalnızca yeni sürümde gelen kelimeleri ekler; silinmiş eski kelimeleri geri getirmez. */
  var CONTENT_VERSION = 3;

  function upgradeContentIfNeeded() {
    return Store.getMeta('contentVersion').then(function (v) {
      v = +v || 1;
      if (v >= CONTENT_VERSION) return;
      return fetchFullList().then(function (records) {
        var fresh = {};
        records.forEach(function (r) { if ((+r.addedIn || 1) > v) fresh[Store.dedupeKey(r.word, r.meaning)] = true; });
        var plan = Store.planImport(S.cards, records);
        var add = plan.add.filter(function (c) { return fresh[Store.dedupeKey(c.word, c.meaning)]; });
        return Store.putCards(plan.update.concat(add)).then(function () {
          return Store.setMeta('contentVersion', CONTENT_VERSION);
        }).then(loadAll);
      }, function () {});
    });
  }

  function seedIfNeeded() {
    return Store.getMeta('seedFull').then(function (done) {
      if (done) return upgradeContentIfNeeded();
      return fetchFullList().then(function (records) {
        var plan = Store.planImport(S.cards, records);
        return Store.putCards(plan.add.concat(plan.update)).then(function () {
          return Promise.all([Store.setMeta('seedFull', true), Store.setMeta('seeded', true),
            Store.setMeta('contentVersion', CONTENT_VERSION)]);
        }).then(loadAll);
      }, function (err) {
        console.warn('Kelime listesi yüklenemedi, örnek kartlar kullanılacak:', err);
        return Store.getMeta('seeded').then(function (seeded) {
          if (seeded || S.cards.length) return;
          var plan = Store.planImport([], window.SAMPLE_CARDS || []);
          return Store.putCards(plan.add).then(function () {
            S.cards = plan.add; index();
            return Store.setMeta('seeded', true);
          });
        });
      });
    });
  }

  function showError(e) {
    console.error(e);
    toast('Bir hata oluştu: ' + (e && e.message ? e.message : e), null, null, 8000);
  }

  /* ---------- Olaylar ---------- */
  function bind() {
    $$('.tab').forEach(function (t) {
      t.addEventListener('click', function () {
        if (S.view === 'study') saveSession();
        show(t.dataset.view);
      });
    });
    $$('[data-go]').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.go); }); });

    $('#home-decks').addEventListener('click', function (e) {
      var b = e.target.closest('[data-deck], [data-drill], [data-dir]');
      if (!b) return;
      if (b.dataset.deck) startDeck(b.dataset.deck);
      else if (b.dataset.drill) startDrill(b.dataset.drill);
      else setDirection(b.dataset.dir);
    });
    $('#topic-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if ($('#topic').value) startDeck($('#topic').value);
    });
    $('#btn-drill-quit').addEventListener('click', quitDrill);
    $('#btn-drill-next').addEventListener('click', nextDrill);
    $('#drill-options').addEventListener('click', function (e) {
      var b = e.target.closest('.drill-opt');
      if (b) answerDrill(+b.dataset.i);
    });
    document.addEventListener('keydown', function (e) {
      if (S.view !== 'drill' || !S.drillRun || document.querySelector('dialog[open]')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[1-4]$/.test(e.key)) { e.preventDefault(); answerDrill(+e.key - 1); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nextDrill(); }
      else if (e.key === 'Escape') { e.preventDefault(); quitDrill(); }
    });
    $('#btn-show').addEventListener('click', reveal);
    $$('[data-rate]').forEach(function (b) { b.addEventListener('click', function () { rateCurrent(b.dataset.rate); }); });
    $('#btn-skip').addEventListener('click', skipCurrent);
    $('#btn-pause').addEventListener('click', quitSession);
    $('#btn-done-home').addEventListener('click', function () { show('home'); });
    $('#btn-done-more').addEventListener('click', function () { if (S.onMore) S.onMore(); });
    $('#btn-fix').addEventListener('click', function () { var c = currentCard(); if (c) openEdit(c.id); });
    $('#btn-speak').addEventListener('click', function () {
      var c = currentCard();
      if (!c || !window.speechSynthesis) return;
      var key = S.session.deck, said = c.word, parts = Decks.verbParts(c);
      if (key === 'verbs' && parts) said = S.session.revealed ? parts.join(', ').replace(/\//g, ' or ') : parts[0];
      else if (key === 'patterns') said = Decks.patternWord(c);
      else if (S.settings.direction === 'tr-en' && !S.session.revealed) return;
      var u = new SpeechSynthesisUtterance(said);
      u.lang = 'en-US';
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    });

    document.addEventListener('keydown', function (e) {
      if (S.view !== 'study' || !S.session) return;
      if (document.querySelector('dialog[open]')) return;
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var k = e.key;
      if (!S.session.revealed && (k === ' ' || k === 'Enter')) { e.preventDefault(); reveal(); }
      else if (S.session.revealed && (k === '1' || k === '2' || k === '3')) {
        e.preventDefault(); rateCurrent({ '1': 'again', '2': 'hard', '3': 'good' }[k]);
      } else if (S.session.revealed && (k === ' ' || k === 'Enter')) { e.preventDefault(); }
      else if (k === 'g' || k === 'G' || k === 's' || k === 'S') { e.preventDefault(); skipCurrent(); }
      else if (k === 'Escape') { e.preventDefault(); quitSession(); }
    });

    // Kelimelerim
    var t;
    $('#search').addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { S.listLimit = 100; renderList(); }, 120); });
    $('#filter-status').addEventListener('change', function () { S.listLimit = 100; renderList(); });
    $('#filter-tag').addEventListener('change', function () { S.listLimit = 100; renderList(); });
    $('#btn-more').addEventListener('click', function () { S.listLimit += 200; renderList(); });
    $('#word-list').addEventListener('click', function (e) {
      var b = e.target.closest('.word-item');
      if (b) openEdit(b.dataset.id);
    });
    $('#btn-add').addEventListener('click', function () { $('#add-result').innerHTML = ''; show('add'); });

    $('#edit-form').addEventListener('submit', function (e) {
      var v = e.submitter ? e.submitter.value : 'save';
      e.preventDefault();
      if (v === 'save') saveEdit();
      else if (v === 'delete') { $('#edit-dialog').close(); deleteCard(editingId); }
      else if (v === 'reset') { $('#edit-dialog').close(); resetProgress(editingId); }
      else $('#edit-dialog').close();
    });

    // Ekleme sekmeleri
    $$('.t2').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.t2').forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
        $$('.pane').forEach(function (p) { p.hidden = p.id !== 'pane-' + b.dataset.pane; });
        $('#add-result').innerHTML = '';
      });
    });
    $('#pane-single').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target, rec = {};
      ['word', 'meaning', 'pos', 'example', 'exampleTr', 'tags'].forEach(function (k) { rec[k] = f.elements[k].value; });
      importRecords([rec]).then(function (plan) {
        if (plan && plan.add.length) {
          var keepTags = f.elements.tags.value;
          f.reset(); f.elements.tags.value = keepTags; f.elements.word.focus();
        }
      });
    });
    $('#pane-bulk').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      importRecords(Store.parsePaste(f.elements.text.value), f.elements.tags.value).then(function (plan) {
        if (plan && plan.add.length) f.elements.text.value = '';
      });
    });
    $('#pane-file').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target, file = f.elements.file.files[0];
      if (!file) { resultBox('#add-result', false, 'Önce bir dosya seç.'); return; }
      handleFile(file, f.elements.tags.value);
    });

    // İlerlemem
    $('#btn-export').addEventListener('click', exportBackup);
    $('#restore-file').addEventListener('change', function (e) {
      var file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var data;
        try { data = JSON.parse(String(reader.result).replace(/^﻿/, '')); }
        catch (err) { resultBox('#restore-result', false, 'Dosya geçerli bir JSON değil; hiçbir şey değiştirilmedi.'); return; }
        restoreData(data, '#restore-result');
      };
      reader.readAsText(file, 'utf-8');
    });
    $('#btn-wipe').addEventListener('click', function () {
      confirmBox('Bu cihazdaki tüm kelimeler ve ilerleme silinecek. Emin misin?').then(function (ok) {
        if (!ok) return;
        Store.clearAll().then(loadAll).then(seedIfNeeded).then(function () {
          refreshTagUI(); renderProgress(); toast('Tüm veriler silindi; kelime listesi yeniden yüklendi.');
        }).catch(showError);
      });
    });

    // Gün değişirse (gece yarısını geçen açık sekme) ekranı yenile
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      var before = S.today;
      if (today() !== before) {
        if (S.session && S.session.day !== S.today) S.session = null;
        if (S.view === 'study') show('home'); else rerender();
      }
    });
  }

  /* Sürüm kontrolü: sunucuda daha yeni sürüm varsa yenileme önerir (tarayıcı önbelleği eski kodu tutabilir). */
  var APP_VERSION = '1.7';
  function checkVersion() {
    if (!window.fetch || location.protocol === 'file:') return;
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) {
        if (v && v.version && v.version !== APP_VERSION)
          toast('Uygulamanın yeni sürümü var (v' + v.version + ').', 'Yenile', function () { location.reload(); }, 30000);
      }).catch(function () {});
  }

  function init() {
    checkVersion();
    bind();
    if (!window.indexedDB) {
      homeMsg('Bu tarayıcı IndexedDB desteklemiyor; veriler kaydedilemez.');
      return;
    }
    loadAll().then(seedIfNeeded).then(function () {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      refreshTagUI();
      show('home');
      document.documentElement.dataset.ready = '1';
    }).catch(function (e) {
      showError(e);
      homeMsg('Veriler açılamadı. Gizli sekmede veya kısıtlı modda olabilirsin.');
    });
  }

  init();
})();
