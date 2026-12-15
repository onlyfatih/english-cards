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
    fillTagSelect($('#study-tag'), 'Tüm kelimeler');
    fillTagSelect($('#filter-tag'), 'Tüm etiketler');
    $('#tag-list').innerHTML = allTags().map(function (t) { return '<option value="' + esc(t) + '">'; }).join('');
  }

  /* ---------- ÇALIŞ (ana ekran) ---------- */
  function currentMode() { return ($('input[name=mode]:checked') || {}).value || 'normal'; }

  function renderHome() {
    var d = today();
    var tag = $('#study-tag').value;
    var p = SRS.plan(S.cards, S.settings, d, tag);
    var weak = S.cards.filter(function (c) { return SRS.hasContent(c) && SRS.hasTag(c, tag) && SRS.isWeak(c); }).length;
    $('#weak-count').textContent = weak;
    $$('input[name=dir]').forEach(function (r) { r.checked = r.value === S.settings.direction; });
    $('#new-source').value = S.settings.newSource || 'mix';

    var mode = currentMode();
    var btn = $('#btn-start'), msg = $('#home-msg'), extra = $('#btn-extra');
    var sess = S.session && S.session.day === d && S.session.pos < S.session.queue.length ? S.session : null;
    extra.hidden = true;
    msg.textContent = '';

    if (mode === 'weak') {
      $('#today-num').textContent = Math.min(weak, S.settings.sessionSize);
      $('#today-detail').textContent = weak + ' kelimede son cevabın “Bilmiyorum” veya “Zorlandım” idi.';
    } else {
      $('#today-num').textContent = p.totalToday;
      $('.today-label').textContent = p.unlimited ? 'Sıradaki seans' : 'Bugün çalışılacak';
      var parts = [(p.unlimited ? p.dueInSession : p.due.length) + ' tekrar'];
      if (p.overdue) parts[0] += ' (' + p.overdue + ' gecikmiş)';
      parts.push(p.newAllowed + ' yeni');
      if (p.unlimited) parts.push('toplam ' + p.due.length + ' tekrar, ' + p.newCards.length + ' yeni sırada');
      $('#today-detail').textContent = parts.join(' · ');
    }

    if (sess) {
      btn.textContent = 'Devam et (' + (sess.pos + 1) + ' / ' + sess.queue.length + ')';
      btn.disabled = false;
      msg.textContent = 'Yarım kalan seansın var. Seçenekler yeni seansta geçerli olur.';
    } else {
      btn.textContent = 'Çalışmaya başla';
      var count = mode === 'weak' ? weak : p.totalToday;
      btn.disabled = count === 0;
      if (count === 0) {
        if (mode === 'weak') msg.textContent = 'Şu an zorlandığın kelime yok.';
        else {
          msg.textContent = p.newCards.length ? 'Bugünkü tekrarların bitti. İstersen ek yeni kelime çalışabilirsin.' :
            'Bugünkü tekrarların bitti. Yeni kelime kalmadı; Kelimelerim’den ekleyebilirsin.';
          extra.hidden = !p.newCards.length;
        }
      }
    }
    var missing = S.cards.filter(function (c) { return !SRS.hasContent(c); }).length;
    if (missing) msg.textContent += (msg.textContent ? ' ' : '') + missing + ' kelimenin anlamı eksik; çalışmaya katılmaz, Kelimelerim’den tamamlayabilirsin.';
  }

  /* ---------- KART ÇALIŞMA ---------- */
  function saveSession() {
    return Store.setMeta('session', S.session);
  }

  function startSession(mode) {
    var d = today();
    if (mode !== 'extra' && S.session && S.session.day === d && S.session.pos < S.session.queue.length) {
      show('study'); renderCard(); return;
    }
    var tag = $('#study-tag').value;
    var queue = SRS.buildQueue(S.cards, S.settings, d, mode, tag);
    if (!queue.length) { renderHome(); return; }
    S.session = {
      day: d, mode: mode, tag: tag, direction: S.settings.direction,
      queue: queue, pos: 0, requeue: {}, skips: {},
      counts: { again: 0, hard: 0, good: 0, skip: 0 }, revealed: false
    };
    saveSession();
    show('study');
    renderCard();
  }

  function currentCard() {
    var s = S.session;
    while (s.pos < s.queue.length && !S.byId[s.queue[s.pos]]) s.queue.splice(s.pos, 1); // silinmiş kartları atla
    return S.byId[s.queue[s.pos]];
  }

  function renderCard() {
    var s = S.session;
    var c = currentCard();
    if (!c) { finishSession(); return; }
    var total = s.queue.length;
    $('#study-progress').textContent = (s.pos + 1) + ' / ' + total;
    $('#study-bar').style.width = Math.round(s.pos / total * 100) + '%';

    var enFirst = s.direction !== 'tr-en';
    var st = statusOf(c);
    $('#card-hint').textContent = (st === 'new' ? 'Yeni kelime' : STATUS_TR[st]) +
      (enFirst ? ' · Türkçesi ne?' : ' · İngilizcesi ne?');
    $('#card-q').textContent = enFirst ? c.word : (c.meaning || 'İçerik eksik');
    $('#card-q-sub').textContent = c.pos || '';
    $('#card-units').innerHTML = unitChips(c);
    $('#card-a').textContent = enFirst ? (c.meaning || '') : c.word;
    $('#card-a-sub').textContent = c.ipa || '';
    var fm = $('#card-forms');
    fm.hidden = !c.forms;
    fm.innerHTML = c.forms ? '<span class="lbl">V1 – V2 – V3</span> <span lang="en">' + esc(c.forms) + '</span>' : '';
    var pt = $('#card-pattern');
    pt.hidden = !c.pattern;
    pt.innerHTML = c.pattern ? patternHtml(c) : '';
    var us = $('#card-usage');
    us.hidden = !c.usage;
    us.textContent = c.usage ? '📍 ' + c.usage : '';
    var col = $('#card-colloc'), cl = c.colloc || [];
    col.hidden = !cl.length;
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
    $('#card-example').hidden = !ex;
    $('#card-note').textContent = c.note || '';
    var miss = [];
    if (!c.meaning) miss.push('Türkçe anlam');
    if (!c.example) miss.push('örnek cümle');
    else if (!c.exampleTr) miss.push('örneğin Türkçesi');
    $('#card-missing').hidden = !miss.length;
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
    var d = today();
    c.srs = SRS.rate(c.srs, result, d);
    c.updatedAt = Date.now();
    s.counts[result]++;
    if (result === 'again') SRS.requeue(s.queue, s.pos, c.id, s.requeue);
    s.pos++;
    s.revealed = false;
    Promise.all([Store.putCards([c]), saveSession()]).catch(showError);
    if (s.pos >= s.queue.length) finishSession(); else renderCard();
  }

  function skipCurrent() {
    var s = S.session;
    if (!s) return;
    var c = currentCard();
    if (!c) return;
    var othersLeft = s.queue.slice(s.pos + 1).some(function (id) { return id !== c.id; });
    s.counts.skip++;
    if (!othersLeft) {
      // Başka kart yok: kart değerlendirilmeden bırakılır, plan değişmez
      s.queue.splice(s.pos, 1);
      saveSession();
      finishSession();
      return;
    }
    s.queue.splice(s.pos, 1);
    s.queue.push(c.id);
    s.revealed = false;
    saveSession();
    renderCard();
  }

  function pauseSession() {
    saveSession().catch(showError);
    show('home');
    toast('Seans kaydedildi. “Devam et” ile kaldığın yerden sürdürebilirsin.');
  }

  function finishSession() {
    var s = S.session;
    var n = s.counts;
    $('#done-stats').innerHTML =
      '<div class="stat"><b>' + n.good + '</b><span>Biliyorum</span></div>' +
      '<div class="stat"><b>' + n.hard + '</b><span>Zorlandım</span></div>' +
      '<div class="stat"><b>' + n.again + '</b><span>Bilmiyorum</span></div>';
    var p = SRS.plan(S.cards, S.settings, today(), '');
    $('#done-msg').textContent = p.totalToday ?
      (p.unlimited ? 'Sıradaki seans hazır: ' + p.dueInSession + ' tekrar, ' + p.newAllowed + ' yeni kelime.' :
        'Bugün için ' + p.totalToday + ' kart daha var. İstersen yeni bir seans başlatabilirsin.') :
      'Bugünkü tekrarların tamam. Bilmediğin kelimeler yarın yeniden gelecek.';
    var more = $('#btn-done-more');
    more.hidden = !p.totalToday;
    more.textContent = 'Devam et (' + p.totalToday + ' kart)';
    S.session = null;
    S.doneMore = 'cards';
    Store.setMeta('session', null).catch(showError);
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
      c.srs = null; c.updatedAt = Date.now();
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
    var p = SRS.plan(S.cards, S.settings, d, '');
    var stat = function (v, l, cls) { return '<div class="stat' + (cls ? ' ' + cls : '') + '"><b>' + v + '</b><span>' + l + '</span></div>'; };
    $('#stats').innerHTML = stat(n.total, 'Toplam kelime', 'wide') + stat(n['new'], 'Yeni') + stat(n.learning, 'Öğreniliyor') +
      stat(n.learned, 'Öğrenildi') + stat(n.due, 'Bugün tekrar edilecek') +
      (p.unlimited ? stat(p.newCards.length, 'Sırada bekleyen yeni kelime', 'wide') :
        (p.newAllowed ? stat(p.newAllowed, 'Bugün eklenecek yeni', 'wide') : '')) +
      (n.missing ? stat(n.missing, 'İçerik eksik', 'wide') : '');
    var dt = drillTotals();
    if (dt.r + dt.w) $('#stats').innerHTML += stat(dt.r + ' / ' + (dt.r + dt.w), 'Alıştırmada doğru cevap', 'wide');
    var f = $('#settings-form');
    f.elements.sessionSize.value = S.settings.sessionSize;
    f.elements.newPerDay.value = S.settings.newPerDay;
    f.elements.unlimitedNew.checked = S.settings.unlimitedNew !== false;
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
   * 10 soru: zaman seçme (kelimeler/zaman-alistirmasi.json), V2/V3 sorma ve +ing / to kalıbı.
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

  function verbParts(c) {
    var p = (c.forms || '').split('|')[0].split('–').map(function (x) { return x.trim(); });
    return p.length === 3 && p[0] && p[1] && p[2] ? p : null;
  }

  function formQuestions() {
    var out = [], seen = {};
    S.cards.forEach(function (c) {
      if (!c.forms || (c.tags || []).indexOf('düzensiz fiil') < 0 || /\(past/.test(c.word)) return;
      var p = verbParts(c);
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
      var w = c.word.split(' (')[0];
      out.push({
        id: 'p:' + Store.norm(w), kind: 'Fiil kalıbı · ardından ne gelir?',
        q: w + ' + ___ ?', hint: c.meaning,
        options: [PAT_OPTS.ing, PAT_OPTS.to, PAT_OPTS.both], answer: PAT_OPTS[c.pattern],
        why: PATTERN_TR[c.pattern] + '. ' + (c.patternEx || c.example || '')
      });
    });
    return out;
  }

  function startDrill() {
    loadTense().then(function (items) {
      var tq = items.map(function (t) {
        return { id: 'z:' + t.id, kind: 'Zaman seç · doğru hâli hangisi?', q: t.q, hint: '(' + t.verb + ')',
          options: shuffle(t.options), answer: t.options[t.answer], why: t.tense + ': ' + t.why };
      });
      var fq = formQuestions(), pq = patternQuestions();
      var qs = pick(tq, 5).concat(pick(fq, 3), pick(pq, 2));
      if (qs.length < 10) {
        var rest = tq.concat(fq, pq).filter(function (q) { return qs.indexOf(q) < 0; });
        qs = qs.concat(pick(rest, 10 - qs.length));
      }
      if (!qs.length) { toast('Alıştırma soruları yüklenemedi.'); return; }
      S.drillRun = { qs: shuffle(qs), pos: 0, right: 0, answered: false };
      show('drill');
      renderDrill();
    });
  }

  function renderDrill() {
    var r = S.drillRun, q = r.qs[r.pos];
    $('#drill-progress').textContent = (r.pos + 1) + ' / ' + r.qs.length;
    $('#drill-bar').style.width = Math.round(r.pos / r.qs.length * 100) + '%';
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
    if (ok) r.right++;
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
    if (r.pos < r.qs.length) { renderDrill(); return; }
    var n = r.qs.length;
    S.drillRun = null;
    $('#done-stats').innerHTML = '<div class="stat"><b>' + r.right + '</b><span>Doğru</span></div>' +
      '<div class="stat"><b>' + (n - r.right) + '</b><span>Yanlış</span></div>';
    $('#done-msg').textContent = 'Yanlış yaptıkların sonraki alıştırmalarda daha sık çıkar.';
    $('#btn-done-more').hidden = false;
    $('#btn-done-more').textContent = 'Yeni 10 soru';
    S.doneMore = 'drill';
    show('done');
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
      if (S.session && S.session.day !== today()) S.session = null; // dünden kalan seans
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

    $('#btn-start').addEventListener('click', function () { startSession(currentMode()); });
    $('#btn-extra').addEventListener('click', function () { startSession('extra'); });
    $('#btn-drill').addEventListener('click', startDrill);
    $('#btn-drill-quit').addEventListener('click', function () { S.drillRun = null; show('home'); });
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
      else if (e.key === 'Escape') { e.preventDefault(); S.drillRun = null; show('home'); }
    });
    $$('input[name=mode]').forEach(function (r) { r.addEventListener('change', renderHome); });
    $('#study-tag').addEventListener('change', renderHome);
    $('#new-source').addEventListener('change', function (e) {
      S.settings.newSource = e.target.value;
      Store.setMeta('settings', S.settings).then(renderHome).catch(showError);
    });
    $$('input[name=dir]').forEach(function (r) {
      r.addEventListener('change', function () {
        S.settings.direction = r.value;
        Store.setMeta('settings', S.settings);
      });
    });

    $('#btn-show').addEventListener('click', reveal);
    $$('[data-rate]').forEach(function (b) { b.addEventListener('click', function () { rateCurrent(b.dataset.rate); }); });
    $('#btn-skip').addEventListener('click', skipCurrent);
    $('#btn-pause').addEventListener('click', pauseSession);
    $('#btn-done-home').addEventListener('click', function () { show('home'); });
    $('#btn-done-more').addEventListener('click', function () {
      if (S.doneMore === 'drill') startDrill(); else startSession(currentMode());
    });
    $('#btn-fix').addEventListener('click', function () { var c = currentCard(); if (c) openEdit(c.id); });
    $('#btn-speak').addEventListener('click', function () {
      var c = currentCard();
      if (!c || !window.speechSynthesis) return;
      if (S.session.direction === 'tr-en' && !S.session.revealed) return;
      var u = new SpeechSynthesisUtterance(c.word);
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
      else if (k === 'Escape') { e.preventDefault(); pauseSession(); }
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
    $('#settings-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      var size = Math.round(+f.elements.sessionSize.value), np = Math.round(+f.elements.newPerDay.value);
      if (!(size >= 1 && size <= 100) || !(np >= 0 && np <= 100)) { toast('Değerler 1–100 (yeni kelime için 0–100) arasında olmalı.'); return; }
      S.settings.sessionSize = size; S.settings.newPerDay = np;
      S.settings.unlimitedNew = f.elements.unlimitedNew.checked;
      Store.setMeta('settings', S.settings).then(function () { toast('Ayarlar kaydedildi.'); renderProgress(); });
    });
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
  var APP_VERSION = '1.6';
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
      $('#home-msg').textContent = 'Bu tarayıcı IndexedDB desteklemiyor; veriler kaydedilemez.';
      return;
    }
    loadAll().then(seedIfNeeded).then(function () {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      refreshTagUI();
      show('home');
      document.documentElement.dataset.ready = '1';
    }).catch(function (e) {
      showError(e);
      $('#home-msg').textContent = 'Veriler açılamadı. Gizli sekmede veya kısıtlı modda olabilirsin.';
    });
  }

  init();
})();
