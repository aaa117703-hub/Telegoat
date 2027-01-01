/* =========================================================
   league-lineups.js — TELEGOAT (v=1)
   ⭐ تشكيلات الدوري: 11 مدير أساسي + 2 دكة + كابتن (×2)
   ⭐ نقاط أونلاين داخل المواجهات + زر إنهاء الجولة + الفروقات
   يعتمد على: config.js (scoresStorage/currentRound) ، teams.js ، supabase.js ،
              countdown.js (fetchBootstrapForCountdown) ، champions-captains.js (الرموز السرية)
========================================================= */
(function () {
'use strict';

var LL_API = 'https://fpl-api.aaa117703.workers.dev';
var LL_N = 11;          // الأساسيون
var LL_B = 2;           // الدكة
var LL_LIVE_MS = 120000;

var S = {
    view: 'fixtures',
    team: null, captainName: null, pending: null,
    edit: null,
    mv: null, mvToken: 0,
    c: { sels: {}, pts: {}, locks: null, locksAt: 0, gw: null, picks: {}, bs: null },
    noTable: false
};

/* ---------------- أدوات ---------------- */

function $(id) { return document.getElementById(id); }
function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
}
function ico(n, v) { return (typeof fixIcon === 'function') ? fixIcon(n, v || 'bold') : ''; }
function tName(c) { return (typeof teamsMap !== 'undefined' && teamsMap[c]) ? teamsMap[c].name : c; }
function tLogo(c) { return (typeof teamsMap !== 'undefined' && teamsMap[c]) ? teamsMap[c].logo : ''; }
function logoImg(c, cls) {
    var l = tLogo(c);
    return l ? '<img class="' + (cls || '') + '" src="./' + l + '" onerror="this.style.display=\'none\'" alt="">' : '';
}
function adm() {
    try {
        if (typeof canBypassLocks === 'function' && canBypassLocks()) return true;   // أدمن أو وضع المعاينة
        return (typeof isAdmin === 'function') ? isAdmin() : localStorage.getItem('tg_admin') === 'true';
    } catch (e) { return false; }
}
function toast(m, ok, ms) { if (typeof showToast === 'function') showToast(m, ok, ms || 2500); }
function curRound() { return (typeof currentRound !== 'undefined' && currentRound) ? currentRound : 1; }
function matchesOf(r) { var mw = (typeof matchweeks !== 'undefined') ? matchweeks : window.matchweeks; return (mw && mw[r]) || []; }
function allTeamCodes() { return (typeof teamsMap !== 'undefined') ? Object.keys(teamsMap) : []; }

/* ---------------- بيانات FPL ---------------- */

async function bootstrapEvents() {
    var c = S.c.gw;
    if (c && Date.now() - c.at < 300000) return c.v;
    var v = { cur: null, events: [] };
    try {
        if (typeof fetchBootstrapForCountdown === 'function') {
            var bs = await fetchBootstrapForCountdown();
            var ev = (bs && bs.events) || [];
            var e = ev.find(function (x) { return x.is_current; }) || ev.find(function (x) { return x.is_next; });
            v = { cur: e ? e.id : null, events: ev };
        }
    } catch (e2) { console.warn('[LL] bootstrap failed', e2); }
    S.c.gw = { at: Date.now(), v: v };
    return v;
}

async function roundInfo(round) {
    var g = await bootstrapEvents();
    var ev = g.events.find(function (e) { return e.id === round; });
    var dl = (ev && ev.deadline_time) ? new Date(ev.deadline_time).getTime() : 0;
    if (!dl && typeof getDeadlineForRound === 'function') {      // نفس مصدر العدّاد في الموقع
        try { var di = await getDeadlineForRound(round); if (di && di.deadlineMs) dl = di.deadlineMs; } catch (e) {}
    }
    return {
        cur: g.cur,
        finished: !!(ev && ev.finished === true),
        deadlineMs: dl
    };
}
function passed(info) { return info.deadlineMs > 0 && Date.now() >= info.deadlineMs; }

var MEM = null, MEM_AT = 0;
async function loadMem(force) {
    if (!force && MEM && Date.now() - MEM_AT < 300000) return MEM;
    var map = {}, rows = [];
    try {
        if (window.sbResults) {
            for (var from = 0; from < 5000; from += 1000) {
                var q = await window.sbResults.from('tg_memberships').select('entry, code, player_name, entry_name').range(from, from + 999);
                if (q.error) break;
                var part = q.data || [];
                rows = rows.concat(part);
                if (part.length < 1000) break;
            }
        }
    } catch (e) { console.warn('[LL] memberships failed', e); }
    rows.forEach(function (r) { (map[r.entry] = map[r.entry] || { codes: [], row: r }).codes.push(String(r.code).toUpperCase()); });
    MEM = map; MEM_AT = Date.now();
    return MEM;
}
async function allManagers(force) {
    var list = [];
    try {
        if (typeof getAllManagersCached === 'function') list = (await getAllManagersCached(force === true)) || [];
    } catch (e) { console.warn('[LL] managers failed', e); }
    var mem = await loadMem(force === true);
    var seen = {};
    list.forEach(function (m) { if (m && m.entry) { seen[m.entry] = true; m._clubs = mem[m.entry] ? mem[m.entry].codes : []; } });
    Object.keys(mem).forEach(function (e) {
        if (!seen[e]) list.push({ entry: Number(e), player_name: mem[e].row.player_name, entry_name: mem[e].row.entry_name, total: 0, event_total: 0, _clubs: mem[e].codes });
    });
    return list;
}
function nationOf(m) { return String(m.nation || m._nationCode || '').toUpperCase(); }
function natMgrs(all, team) {
    var t = String(team).toUpperCase();
    return all.filter(function (m) {
        if (!m || !m.entry) return false;
        return (m._clubs || []).indexOf(t) !== -1;
    }).sort(function (a, b) { return (b.total || 0) - (a.total || 0) || a.entry - b.entry; });
}

/* نقاط كل مدير في الجولة: تاريخ (manager_history) للجولات المنتهية، وحية للجولة الحالية */
async function roundPoints(round, force) {
    var c = S.c.pts[round];
    if (c && !force && Date.now() - c.at < 90000) return c.v;
    var info = await roundInfo(round);
    var map = {}, src = 'none';

    if ((info.finished || (info.cur && round < info.cur)) && window.sbResults) {
        try {
            var res = await window.sbClient.from('manager_history').select('entry, points').eq('event', round);
            if (!res.error && res.data && res.data.length) {
                res.data.forEach(function (r) { map[r.entry] = r.points || 0; });
                src = 'history';
            }
        } catch (e) { console.warn('[LL] history failed', e); }
    }
    if (src === 'none' && info.cur && round === info.cur) {
        var all = await allManagers(force === true);
        all.forEach(function (m) { if (m && m.entry) map[m.entry] = m.event_total || 0; });
        src = 'live';
    } else if (src === 'none' && info.cur && round < info.cur) {
        src = 'missing';
    }
    // ⭐ خصم تبديلات الفانتازي من نقاط نفس الجولة (-4 لكل تبديل زائد)
    var hits = {}, hitsFailed = 0;
    if (src !== 'none' && src !== 'missing' && typeof window.finHits === 'function') {
        try {
            var hr = await window.finHits(round, Object.keys(map).map(Number));
            hits = hr.map; hitsFailed = hr.failed;
            Object.keys(hits).forEach(function (e) { if (map[e] !== undefined) map[e] -= hits[e]; });
        } catch (e) { hitsFailed = 999; console.warn('[LL] hits failed', e); }
    }
    var v = { map: map, src: src, hits: hits, hitsFailed: hitsFailed };
    S.c.pts[round] = { at: Date.now(), v: v };
    return v;
}

/* ---------------- Supabase: التشكيلات والقفل ---------------- */

async function loadSels(round, force) {
    var c = S.c.sels[round];
    if (c && !force && Date.now() - c.at < 30000) return c.v;
    var out = {};
    if (window.sbResults) {
        try {
            var res = await window.sbResults.from('league_selections')
                .select('round, team, starters, bench, captain').lte('round', round);
            if (res.error) throw res.error;
            (res.data || []).forEach(function (r) {
                if (!out[r.team] || r.round > out[r.team].round) out[r.team] = r;
            });
            S.noTable = false;
        } catch (e) {
            S.noTable = true;
            console.warn('[LL] league_selections load failed (شغّل league_lineups.sql):', e && e.message);
        }
    }
    S.c.sels[round] = { at: Date.now(), v: out };
    return out;
}

function effSel(team, rows, all, round) {
    var r = rows[team];
    if (r && Array.isArray(r.starters) && r.starters.length) {
        return {
            starters: r.starters.slice(0, LL_N),
            bench: (r.bench || []).slice(0, LL_B),
            captain: r.captain ? Number(r.captain) : null,
            from: r.round, saved: r.round === round, source: r.round === round ? 'saved' : 'previous'
        };
    }
    var nat = natMgrs(all, team).map(function (m) { return Number(m.entry); });
    return {
        starters: nat.slice(0, LL_N), bench: nat.slice(LL_N, LL_N + LL_B),
        captain: null, from: null, saved: false, source: 'default'
    };
}

function calcScore(sel, pts) {
    var ptsMap = pts.map, hits = pts.hits || {};
    var base = 0;
    sel.starters.forEach(function (e) { if (e) base += (ptsMap[e] || 0); });
    // مضاعفة الكابتن على النقاط قبل خصم التبديلات (الخصم مرة واحدة فقط)
    var cap = (sel.captain && sel.starters.indexOf(sel.captain) !== -1) ? ((ptsMap[sel.captain] || 0) + (hits[sel.captain] || 0)) : 0;
    return { base: base, cap: cap, total: base + cap };
}

async function computeRound(round, force) {
    var res = await Promise.all([roundPoints(round, force), loadSels(round, force), allManagers(false)]);
    var pts = res[0], sels = res[1], all = res[2];
    var list = matchesOf(round).map(function (m) {
        var a = effSel(m[0], sels, all, round), b = effSel(m[1], sels, all, round);
        return { home: m[0], away: m[1], a: a, b: b, hs: calcScore(a, pts), as: calcScore(b, pts) };
    });
    return { matches: list, pts: pts, sels: sels, all: all };
}

async function loadLocks(force) {
    if (!force && S.c.locks && Date.now() - S.c.locksAt < 60000) return S.c.locks;
    var map = {};
    if (window.sbResults) {
        try {
            var res = await window.sbResults.from('league_round_locks').select('round, locked');
            if (res.error) throw res.error;
            (res.data || []).forEach(function (r) { map[r.round] = r.locked === true; });
        } catch (e) { console.warn('[LL] locks load failed', e && e.message); }
    }
    S.c.locks = map; S.c.locksAt = Date.now();
    return map;
}
function isLocked(round) { return !!(S.c.locks && S.c.locks[round] === true); }

function storedScore(round, idx) {
    if (typeof scoresStorage === 'undefined') return null;
    var h = scoresStorage['r' + round + '_m' + idx + '_home'];
    var a = scoresStorage['r' + round + '_m' + idx + '_away'];
    if (h === undefined || a === undefined || h === '' || a === '') return null;
    return { h: parseFloat(h), a: parseFloat(a) };
}

/* =========================================================
   1) المواجهات: نقاط أونلاين + فتح شاشة المنتخب + شريط الأدمن
========================================================= */

window.llAfterRenderFixtures = async function (round, matches) {
    if (typeof editMode !== 'undefined' && editMode) return;
    var rows = document.querySelectorAll('#fixturesList .fixture-row');
    if (!rows.length) return;

    rows.forEach(function (row, i) {
        row.classList.add('ll-clickable');
        var hb = row.querySelector('.team-box.home'), ab = row.querySelector('.team-box.away');
        if (hb) hb.onclick = function () { openMatch(round, i, 'home'); };
        if (ab) ab.onclick = function () { openMatch(round, i, 'away'); };
    });

    try {
        await loadLocks(false);
        renderAdminBar(round);
        if (isLocked(round)) return;
        var info = await roundInfo(round);
        if (!passed(info)) return;
        var res = await computeRound(round, false);
        if (round !== curRound()) return;
        if (res.pts.src !== 'live' && res.pts.src !== 'history') return;
        if (!Object.keys(res.sels || {}).length) {            // لا توجد أي تشكيلة محفوظة بعد → النتائج يدوية
            var bar0 = $('llAdminBar');
            if (bar0 && !adm()) bar0.innerHTML = '<div class="ll-ab-text"><span>نتائج هذه الجولة تُدخل يدوياً</span></div>';
            return;
        }
        autoLockIfFinished(round, info, res);
        var rs = document.querySelectorAll('#fixturesList .fixture-row');
        rs.forEach(function (row, i) {
            var m = res.matches[i];
            if (!m || storedScore(round, i)) return;       // نتيجة محفوظة يدوياً لا تُمس
            var sp = row.querySelectorAll('.score-display');
            if (sp.length !== 2) return;
            sp[0].textContent = m.hs.total; sp[1].textContent = m.as.total;
            row.classList.add('ll-live');
        });
    } catch (e) { console.warn('[LL] decorate failed', e); }
};

/* ⭐ قفل تلقائي: عند انتهاء آخر مباراة في الجولة (FPL finished) تُحفظ النتائج وتُرحَّل للترتيب.
   لا يعمل إن وُجد سجل قفل (أي أن الأدمن أعاد فتحها) أو وُجدت نتائج يدوية للجولة. */
async function autoLockIfFinished(round, info, res) {
    try {
        if (S.autoBusy || !info.finished || isLocked(round)) return;
        if (S.c.locks && S.c.locks[round] !== undefined) return;
        if (!res.matches.length || (res.pts.src !== 'live' && res.pts.src !== 'history')) return;
        if (res.pts.hitsFailed) return; // لا نقفل تلقائياً قبل اكتمال بيانات التبديلات
        // أول جولة تُستخدم فيها التشكيلات: ننتظر حتى تُحفظ تشكيلة كل المنتخبات؛ بعدها تعمل تلقائياً دائماً
        var started = Object.keys(res.sels).some(function (t) { return res.sels[t].round < round; });
        var allSaved = res.matches.every(function (m) { return res.sels[m.home] && res.sels[m.away]; });
        if (!started && !allSaved) return;
        for (var i = 0; i < res.matches.length; i++) if (storedScore(round, i)) return;
        var ok = res.matches.every(function (m) {
            return m.a.starters.concat(m.b.starters).every(function (e) { return e && res.pts.map[e] !== undefined; });
        });
        if (!ok) return;
        S.autoBusy = true;
        await commitLock(round, res, true);
    } catch (e) { console.warn('[LL] auto lock failed', e); }
    finally { S.autoBusy = false; }
}

function renderAdminBar(round) {
    var bar = $('llAdminBar');
    if (!bar) return;
    if (!matchesOf(round).length) { bar.style.display = 'none'; bar.innerHTML = ''; return; }
    if (!adm()) {                       // شريط حالة للجميع
        var lk0 = isLocked(round);
        bar.style.display = 'flex';
        bar.className = 'll-admin-bar ll-status-only' + (lk0 ? ' is-locked' : '');
        bar.innerHTML = lk0
            ? '<div class="ll-ab-text">' + ico('lock-key', 'fill') + ' <span>انتهت الجولة ' + round + ' — النتائج نهائية</span></div>'
            : '<div class="ll-ab-text"><span class="ll-dot"></span> <span>النتائج لايف وتُقفل تلقائياً عند انتهاء آخر مباراة</span></div>';
        return;
    }
    var lk = isLocked(round);
    bar.style.display = 'flex';
    bar.className = 'll-admin-bar' + (lk ? ' is-locked' : '');
    bar.innerHTML = lk
        ? '<div class="ll-ab-text">' + ico('lock-key', 'fill') + ' <span>الجولة ' + round + ' مقفلة — النتائج في الترتيب</span></div>' +
          '<button type="button" class="ll-ab-btn reopen" onclick="LL.unlockRound(' + round + ')">إعادة فتح</button>'
        : '<div class="ll-ab-text">' + ico('flag-checkered', 'fill') + ' <span>الجولة ' + round + ' — نقاط أونلاين</span></div>' +
          '<button type="button" class="ll-ab-btn" onclick="LL.lockRound(' + round + ')">إنهاء الجولة</button>';
}

function sqlHint(e) {
    var m = (e && e.message) || String(e);
    if (/league_round_locks|league_selections|relation|does not exist/i.test(m)) {
        alert('الجدول غير موجود في Supabase. شغّل ملف league_lineups.sql أولاً في SQL Editor.');
    } else alert('فشل: ' + m);
}

async function lockRound(round) {
    if (!adm()) return;
    var res = null;
    try { res = await computeRound(round, true); } catch (e) { res = null; }
    var hasLive = res && res.matches && res.matches.length && (res.pts.src === 'live' || res.pts.src === 'history');
    if (!hasLive) {
        // no online points: allow closing the round with the results entered manually
        var ms = matchesOf(round) || [];
        var filled = ms.length && ms.every(function (m, i) {
            return scoresStorage['r' + round + '_m' + i + '_home'] !== undefined && scoresStorage['r' + round + '_m' + i + '_home'] !== '' &&
                   scoresStorage['r' + round + '_m' + i + '_away'] !== undefined && scoresStorage['r' + round + '_m' + i + '_away'] !== '';
        });
        if (!filled) { alert('لا توجد نقاط أونلاين ولا نتائج يدوية كاملة لهذه الجولة.'); return; }
        if (!confirm('إنهاء الجولة ' + round + ' بالنتائج المدخلة يدوياً؟\nستُرحَّل للترتيب. يمكنك إعادة فتحها لاحقاً.')) return;
        await commitLock(round, { matches: ms.map(function () { return { hs: {}, as: {} }; }) }, false, true);
        return;
    }
    if (res.pts && res.pts.hitsFailed && !confirm('تعذّر جلب تبديلات ' + res.pts.hitsFailed + ' مدير، قد تكون النقاط بدون خصمهم. متابعة؟')) return;
    var q = 'إنهاء الجولة ' + round + '؟\nستُحفظ النتائج وتُرحَّل للترتيب.\nيمكنك إعادة فتحها لاحقاً.';
    if (!confirm(q)) return;
    await commitLock(round, res, false);
}

async function commitLock(round, res, auto, manual) {
    if (!manual) res.matches.forEach(function (m, i) {
        scoresStorage['r' + round + '_m' + i + '_home'] = String(m.hs.total);
        scoresStorage['r' + round + '_m' + i + '_away'] = String(m.as.total);
    });
    try { localStorage.setItem('fin_scores', JSON.stringify(scoresStorage)); } catch (e) {}

    var r = await saveRoundToSupabase(round, window.matchweeks, scoresStorage);
    if (!r.ok) {
        if (auto) { console.warn('[LL] auto save failed', r.error); res.matches.forEach(function (m, i) { delete scoresStorage['r' + round + '_m' + i + '_home']; delete scoresStorage['r' + round + '_m' + i + '_away']; }); return; }
        alert('فشل حفظ النتائج: ' + ((r.error && r.error.message) || r.error)); return;
    }

    try {
        var up = await window.sbResults.from('league_round_locks')
            .upsert({ round: round, locked: true, locked_at: new Date().toISOString() }, { onConflict: 'round' });
        if (up.error) throw up.error;
    } catch (e) { if (!auto) sqlHint(e); else console.warn('[LL] auto lock row failed', e); return; }

    S.c.locks = S.c.locks || {}; S.c.locks[round] = true; S.c.locksAt = Date.now();
    toast(auto ? '✓ انتهت الجولة ' + round + ' — حُفظت النتائج تلقائياً' : '✓ تم إنهاء الجولة ' + round, true);
    afterLockChange();
}

async function unlockRound(round) {
    if (!adm()) return;
    if (!confirm('إعادة فتح الجولة ' + round + '؟ ستُسحب نتائجها من الترتيب حتى تُقفل مرة أخرى.')) return;
    matchesOf(round).forEach(function (m, i) {
        delete scoresStorage['r' + round + '_m' + i + '_home'];
        delete scoresStorage['r' + round + '_m' + i + '_away'];
    });
    try { localStorage.setItem('fin_scores', JSON.stringify(scoresStorage)); } catch (e) {}
    var r = await clearRoundFromSupabase(round);
    if (!r.ok) { alert('فشل سحب النتائج: ' + ((r.error && r.error.message) || r.error)); return; }
    try {
        var up = await window.sbResults.from('league_round_locks')
            .upsert({ round: round, locked: false, locked_at: null }, { onConflict: 'round' });
        if (up.error) throw up.error;
    } catch (e) { sqlHint(e); return; }
    S.c.locks = S.c.locks || {}; S.c.locks[round] = false; S.c.locksAt = Date.now();
    toast('تمت إعادة فتح الجولة ' + round, true);
    afterLockChange();
}

function afterLockChange() {
    if (typeof renderFixtures === 'function') renderFixtures();
    if (typeof renderStandings === 'function') renderStandings();
}

/* =========================================================
   2) تبويب المواجهات / التشكيلة
========================================================= */

function showLineups() {
    S.view = 'lineup';
    var pn = $('llLineupPanel');
    if (pn) pn.style.display = 'block';
    renderLineupPanel();
}
function hideLineups() { S.view = 'fixtures'; }

/* =========================================================
   3) الدخول بالرمز السري (نفس رموز الكاس والجلسة المشتركة)
========================================================= */

function restoreSession() {
    try {
        var t = sessionStorage.getItem('champ_captain_team');
        if (t) { S.team = t; S.captainName = sessionStorage.getItem('champ_captain_name') || 'Captain'; }
    } catch (e) {}
}

function pickTeam(code) {
    if (adm()) { loginAs(code, 'Admin'); return; }
    S.pending = code;
    var m = $('llPinModal');
    if (!m) { m = document.createElement('div'); m.id = 'llPinModal'; document.body.appendChild(m); }
    m.className = 'll-pin show';
    m.innerHTML =
        '<div class="ll-pin-box"><button type="button" class="ll-pin-x" onclick="LL.closePin()">✕</button>' +
        logoImg(code, 'll-pin-logo') +
        '<div class="ll-pin-title">' + esc(tName(code)) + '</div>' +
        '<div class="ll-pin-sub">أدخل الرمز السري للقائد</div>' +
        '<input id="llPinInput" class="ll-pin-input" type="password" inputmode="numeric" maxlength="4" autocomplete="off" ' +
        'onkeydown="if(event.key===\'Enter\')LL.verifyPin()">' +
        '<div id="llPinErr" class="ll-pin-err"></div>' +
        '<button type="button" class="ll-pin-go" onclick="LL.verifyPin()">دخول</button></div>';
    setTimeout(function () { var i = $('llPinInput'); if (i) i.focus(); }, 100);
}
function closePin() { var m = $('llPinModal'); if (m) m.classList.remove('show'); S.pending = null; }

async function verifyPin() {
    var inp = $('llPinInput'), err = $('llPinErr');
    if (!inp || !S.pending) return;
    var expected = (typeof CHAMP_CAPTAIN_PINS !== 'undefined') ? CHAMP_CAPTAIN_PINS[S.pending] : null;
    if (!expected) { err.textContent = 'الرمز غير متوفر لهذا المنتخب'; return; }
    if (inp.value.trim() !== expected) { err.textContent = 'الرمز غلط'; inp.value = ''; return; }
    var team = S.pending, name = 'Captain', entry = '';
    try {
        var r = await window.sbResults.from('tgc_captains').select('captain_entry, captain_name').eq('team', team).maybeSingle();
        if (r && r.data) { name = r.data.captain_name || name; entry = r.data.captain_entry || ''; }
    } catch (e) {}
    closePin();
    loginAs(team, name, entry);
}

function loginAs(team, name, entry) {
    S.team = team; S.captainName = name;
    try {
        sessionStorage.setItem('champ_captain_team', team);
        sessionStorage.setItem('champ_captain_name', name);
        sessionStorage.setItem('champ_captain_entry', String(entry || ''));
    } catch (e) {}
    try {
        if (typeof champCaptains !== 'undefined') {
            champCaptains.currentTeam = team; champCaptains.currentCaptainName = name;
            champCaptains.currentCaptainEntry = entry ? parseInt(entry, 10) : null;
        }
    } catch (e) {}
    S.edit = null;
    toast('أهلاً ' + name, true);
    renderLineupPanel();
}

function logout() {
    S.team = null; S.captainName = null; S.edit = null;
    try {
        ['champ_captain_team', 'champ_captain_name', 'champ_captain_entry'].forEach(function (k) { sessionStorage.removeItem(k); });
    } catch (e) {}
    try {
        if (typeof champCaptains !== 'undefined') {
            champCaptains.currentTeam = null; champCaptains.currentCaptainName = null; champCaptains.currentCaptainEntry = null;
        }
    } catch (e) {}
    renderLineupPanel();
}

/* =========================================================
   4) محرر التشكيلة (11 + 2 دكة + كابتن)
========================================================= */

async function renderLineupPanel() {
    var pn = $('llLineupPanel');
    if (!pn) return;
    if (!S.team) {
        var h = '<div class="ll-panel"><div class="ll-hint-top">اختر منتخبك وأدخل الرمز السري لتعديل تشكيلة الجولة ' + curRound() + '</div><div class="ll-teams">';
        allTeamCodes().forEach(function (c) {
            h += '<button type="button" class="ll-team-btn" onclick="LL.pickTeam(\'' + c + '\')">' + logoImg(c) + '<span>' + esc(tName(c)) + '</span></button>';
        });
        pn.innerHTML = h + '</div></div>';
        return;
    }
    var round = curRound();
    if (!S.edit || S.edit.round !== round || S.edit.team !== S.team) {
        pn.innerHTML = '<div class="ll-panel"><div class="ll-loading">جاري تحميل التشكيلة...</div></div>';
        await initEdit(round, S.team);
    }
    drawEditor();
}

async function initEdit(round, team) {
    var res = await Promise.all([allManagers(false), loadSels(round, true), roundInfo(round)]);
    var all = res[0], sels = res[1], info = res[2];
    var nat = natMgrs(all, team);
    var byEntry = {};
    nat.forEach(function (m) { byEntry[Number(m.entry)] = m; });
    var sel = effSel(team, sels, all, round);

    // أي مدير محفوظ لكنه خارج القائمة الحالية يُضاف حتى لا يضيع
    sel.starters.concat(sel.bench).forEach(function (e) {
        if (e && !byEntry[e]) {
            var f = all.find(function (m) { return Number(m.entry) === Number(e); });
            byEntry[e] = f || { entry: e, player_name: 'Player #' + e, event_total: 0 };
        }
    });
    var slots = sel.starters.slice(0, LL_N);
    while (slots.length < LL_N) slots.push(null);
    var bench = sel.bench.slice(0, LL_B);
    while (bench.length < LL_B) bench.push(null);

    // أي مدير غير موجود في التشكيلة يملأ الفراغات
    var used = {};
    slots.concat(bench).forEach(function (e) { if (e) used[e] = true; });
    var rest = Object.keys(byEntry).map(Number).filter(function (e) { return !used[e]; });
    var arr = slots.concat(bench);
    for (var i = 0; i < arr.length; i++) { if (!arr[i] && rest.length) arr[i] = rest.shift(); }

    S.edit = {
        round: round, team: team, byEntry: byEntry, arr: arr,
        captain: (sel.captain && arr.slice(0, LL_N).indexOf(sel.captain) !== -1) ? sel.captain : null,
        source: sel.source, selected: null, dirty: false, info: info
    };
}

function mgrTwo(e, src) {
    if (!e && !src) return '<b>—</b><i>مكان فارغ</i>';
    var m = src || (S.edit && S.edit.byEntry[e]) || {};
    if (m.entry_name && m.player_name && m.entry_name !== m.player_name) {
        return '<b>' + esc(m.entry_name) + '</b><i>' + esc(m.player_name) + '</i>';
    }
    return esc(m.player_name || m.entry_name || ('#' + e));
}

function mgrName(e) {
    var m = S.edit && S.edit.byEntry[e];
    return m ? (m.player_name || m.entry_name || ('#' + e)) : ('#' + e);
}

var LL_ROWS = [[0], [1, 2, 3, 4], [5, 6, 7, 8], [9, 10]];   // 1-4-4-2
function shirtUrl(team) {
    var f = (typeof window.champGetTeamShirt === 'function') ? window.champGetTeamShirt(team) : (String(tName(team)).toLowerCase().replace(/\s+/g, '-') + '-shirt.png');
    return './' + f;
}
function pitchRowsHtml(fn) {
    return '<div class="ll-pitch">' + LL_ROWS.map(function (r) { return '<div class="ll-prow">' + r.map(fn).join('') + '</div>'; }).join('') + '</div>';
}
/* خانة طقم: قميص + مستطيل الاسم + النقاط (نفس شكل الفانتازي) */
function slotHtml(o) {
    var h = '<div class="' + o.cls + '"' + (o.attrs || '') + '>';
    h += '<div class="ps-shirt">' + (o.empty ? '<span class="ps-plus">+</span>' : '<img src="' + o.shirt + '" onerror="this.style.display=\'none\'" alt="">') + (o.grip || '') + (o.capHtml || '') + '</div>';
    h += '<div class="ps-name">' + esc(o.name) + '</div><div class="ps-pts">' + o.pts + '</div></div>';
    return h;
}

function cardHtml(i) {
    var E = S.edit, e = E.arr[i], isBench = i >= LL_N;
    var m = E.byEntry[e] || {};
    var ok = editable();
    var cls = 'll-card pslot' + (isBench ? ' bench' : '') + (E.selected === i ? ' sel' : '') +
        (E.captain === e && !isBench ? ' cap' : '') + (e ? '' : ' empty') +
        (E.selected !== null && E.selected !== i && (E.selected >= LL_N) !== isBench ? ' target' : '');
    var capHtml = '';
    if (!isBench && e) {
        capHtml = '<button type="button" class="ll-cap-btn ps-cap' + (E.captain === e ? ' on' : '') + '"' +
            (ok ? ' onclick="event.stopPropagation();LL.setCaptain(' + i + ')"' : ' disabled') + '>' + (E.captain === e ? 'C' : 'c') + '</button>';
    }
    return slotHtml({
        cls: cls, attrs: ' data-i="' + i + '"' + (ok ? ' onclick="LL.tap(' + i + ')"' : ''),
        empty: !e, shirt: shirtUrl(E.team),
        grip: ok ? '<span class="ll-grip" data-grip="' + i + '" title="اسحب">⠿</span>' : '',
        capHtml: capHtml,
        name: e ? (m.player_name || m.entry_name || ('#' + e)) : 'فارغ',
        pts: e ? (m.event_total != null ? m.event_total : 0) : '-'
    });
}

function drawEditor() {
    var pn = $('llLineupPanel'), E = S.edit;
    if (!pn || !E) return;
    var round = E.round;
    var isPassed = passed(E.info);
    var editable = (!isPassed || adm()) && !(E.info.cur && round < E.info.cur && !adm());
    var locked = isLocked(round);

    var h = '<div class="ll-panel">';
    h += '<div class="ll-head">' + logoImg(E.team, 'll-head-logo') +
        '<div class="ll-head-main"><div class="ll-head-team">' + esc(tName(E.team)) + '</div>' +
        '<div class="ll-head-sub">' + (adm() ? 'أدمن' : esc(S.captainName || '')) + ' · الجولة ' + round + '</div></div>' +
        '<button type="button" class="ll-out" onclick="LL.logout()">خروج</button></div>';

    var chip, chipCls = '';
    if (locked) { chip = 'الجولة مقفلة'; chipCls = 'closed'; }
    else if (isPassed) { chip = 'أُغلق الديدلاين'; chipCls = 'closed'; }
    else if (E.info.deadlineMs) { chip = 'الديدلاين بعد ' + fmtLeft(E.info.deadlineMs - Date.now()); chipCls = 'open'; }
    else { chip = 'الديدلاين غير معروف'; }
    var srcTxt = E.source === 'saved' ? 'محفوظة' : E.source === 'previous' ? 'مكررة من الجولة السابقة (غير محفوظة لهذه الجولة)' : 'تشكيلة افتراضية (غير محفوظة)';
    h += '<div class="ll-status"><span class="ll-chip ' + chipCls + '">' + chip + '</span><span class="ll-src">' + srcTxt + '</span></div>';

    if (adm() && (isPassed || locked)) h += '<div class="ll-hint">وضع الأدمن: تعديل مفتوح رغم انتهاء الديدلاين' + (locked ? ' — الجولة مقفلة، أعد فتحها من المواجهات ليتحدّث الترتيب' : '') + '</div>';
    if (S.noTable) h += '<div class="ll-warn">جدول التشكيلات غير موجود في Supabase — شغّل league_lineups.sql</div>';
    if (editable) h += '<div class="ll-hint">اسحب اللاعب من ⠿ فوق لاعب آخر لتبديلهما (أساسي ⇄ دكة)، أو اضغط لاعباً ثم الثاني. زر C لاختيار الكابتن (نقاطه ×2).</div>';

    h += pitchRowsHtml(cardHtml);
    h += '<div class="ll-sec bench">الدكة <u>' + LL_B + '</u></div><div class="ll-bench">';
    for (var j = LL_N; j < LL_N + LL_B; j++) h += cardHtml(j);
    h += '</div>';

    if (editable) {
        h += '<button type="button" class="ll-save" onclick="LL.save()">' + (E.dirty || E.source !== 'saved' ? 'حفظ التشكيلة' : 'تم الحفظ — حفظ مرة أخرى') + '</button>';
    } else {
        h += '<div class="ll-lockmsg">' + ico('lock', 'fill') + ' التعديل مغلق لهذه الجولة</div>';
    }
    h += '</div>';
    pn.innerHTML = h;
    if (!editable) pn.querySelectorAll('.ll-card').forEach(function (c) { c.removeAttribute('draggable'); c.onclick = null; });
}

function fmtLeft(ms) {
    if (ms <= 0) return 'لحظات';
    var m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
    if (d > 0) return d + ' يوم ' + h + ' س';
    return h + ' س ' + (m % 60) + ' د';
}

function editable() {
    var E = S.edit;
    if (!E) return false;
    if (adm()) return true;
    return !passed(E.info) && !(E.info.cur && E.round < E.info.cur);
}

function swap(i, j) {
    var E = S.edit;
    if (!E || i === j || !editable()) return;
    var t = E.arr[i]; E.arr[i] = E.arr[j]; E.arr[j] = t;
    if ((i < LL_N) !== (j < LL_N)) {
        var up = i < LL_N ? E.arr[i] : E.arr[j], down = i < LL_N ? E.arr[j] : E.arr[i];
        toast((up ? '⬆ ' + mgrName(up) : '') + '  ' + (down ? '⬇ ' + mgrName(down) : '⬇ مكان فارغ'), true, 2200);
    }
    if (E.captain && E.arr.slice(0, LL_N).indexOf(E.captain) === -1) {
        E.captain = null;
        toast('الكابتن نزل للدكة — اختر كابتناً جديداً', false, 3000);
    }
    E.selected = null; E.dirty = true;
    drawEditor();
}
function tap(i) {
    var E = S.edit;
    if (!E || !editable()) return;
    if (E.selected === null) { E.selected = i; drawEditor(); return; }
    if (E.selected === i) { E.selected = null; drawEditor(); return; }
    swap(E.selected, i);
}
/* سحب بالمؤشر (يشتغل باللمس على الآيباد) من المقبض ⠿ */
var DRAG = null;
function dragDown(ev) {
    var g = ev.target.closest ? ev.target.closest('.ll-grip') : null;
    if (!g || !editable()) return;
    var card = g.closest('.ll-card'); if (!card) return;
    ev.preventDefault();
    DRAG = { i: parseInt(g.getAttribute('data-grip'), 10), card: card, ghost: null, over: null, sx: ev.clientX, sy: ev.clientY, moved: false, id: ev.pointerId };
    try { g.setPointerCapture(ev.pointerId); } catch (e) {}
}
function dragMove(ev) {
    if (!DRAG || ev.pointerId !== DRAG.id) return;
    ev.preventDefault();
    if (!DRAG.moved) {
        if (Math.abs(ev.clientX - DRAG.sx) + Math.abs(ev.clientY - DRAG.sy) < 8) return;
        DRAG.moved = true;
        var r = DRAG.card.getBoundingClientRect();
        var gh = DRAG.card.cloneNode(true);
        gh.className += ' ll-ghost';
        gh.style.width = r.width + 'px';
        gh.style.left = r.left + 'px';
        document.body.appendChild(gh);
        DRAG.ghost = gh; DRAG.dy = ev.clientY - r.top;
        DRAG.card.classList.add('dragging');
        document.querySelectorAll('#llLineupPanel .ll-card').forEach(function (c) { c.classList.add('droppable'); });
    }
    DRAG.ghost.style.top = (ev.clientY - DRAG.dy) + 'px';
    DRAG.ghost.style.pointerEvents = 'none';
    var el = document.elementFromPoint(ev.clientX, ev.clientY);
    var tgt = el && el.closest ? el.closest('#llLineupPanel .ll-card') : null;
    if (DRAG.over && DRAG.over !== tgt) DRAG.over.classList.remove('over');
    DRAG.over = (tgt && tgt !== DRAG.card) ? tgt : null;
    if (DRAG.over) DRAG.over.classList.add('over');
    // تمرير تلقائي قرب حافة الشاشة
    var h = window.innerHeight;
    if (ev.clientY < 90) window.scrollBy(0, -14); else if (ev.clientY > h - 90) window.scrollBy(0, 14);
}
function dragUp(ev) {
    if (!DRAG || ev.pointerId !== DRAG.id) return;
    var d = DRAG; DRAG = null;
    if (d.ghost) d.ghost.remove();
    document.querySelectorAll('#llLineupPanel .ll-card').forEach(function (c) { c.classList.remove('dragging', 'droppable', 'over'); });
    if (!d.moved) { tap(d.i); return; }         // ضغطة على المقبض = اختيار
    if (d.over) swap(d.i, parseInt(d.over.getAttribute('data-i'), 10));
}
function dragCancel(ev) {
    if (!DRAG) return;
    if (DRAG.ghost) DRAG.ghost.remove();
    document.querySelectorAll('#llLineupPanel .ll-card').forEach(function (c) { c.classList.remove('dragging', 'droppable', 'over'); });
    DRAG = null;
}
(function bindDrag() {
    var pn = document.getElementById('llLineupPanel');
    if (!pn) return;
    pn.addEventListener('pointerdown', dragDown);
    pn.addEventListener('pointermove', dragMove, { passive: false });
    pn.addEventListener('pointerup', dragUp);
    pn.addEventListener('pointercancel', dragCancel);
})();
function setCaptain(i) {
    var E = S.edit;
    if (!E || !editable() || i >= LL_N || !E.arr[i]) return;
    E.captain = (E.captain === E.arr[i]) ? null : E.arr[i];
    E.dirty = true;
    drawEditor();
}

async function save() {
    var E = S.edit;
    if (!E || !editable()) { toast('التعديل مغلق', false); return; }
    var starters = E.arr.slice(0, LL_N), bench = E.arr.slice(LL_N);
    starters = starters.filter(Boolean); bench = bench.filter(Boolean);
    var all = starters.concat(bench);
    // يُسمح بمنتخب ناقص مديرين: الأساسيون = 11 أو كل المتاح إن كانوا أقل، والدكة قد تكون ناقصة
    if (starters.length < Math.min(LL_N, all.length)) { toast('أكمل الأساسيين أولاً', false); return; }
    if (!starters.length) { toast('التشكيلة فارغة', false); return; }
    if (new Set(all).size !== all.length) { toast('يوجد مدير مكرر', false); return; }
    if (!E.captain) { toast('اختر الكابتن أولاً', false, 3000); return; }
    // تأكد من الديدلاين وقت الحفظ
    var info = await roundInfo(E.round);
    if (passed(info) && !adm()) { toast('انتهى الديدلاين', false); E.info = info; drawEditor(); return; }
    try {
        var r = await window.sbResults.from('league_selections').upsert({
            round: E.round, team: E.team, starters: starters, bench: bench,
            captain: E.captain, updated_at: new Date().toISOString()
        }, { onConflict: 'round,team' });
        if (r.error) throw r.error;
        E.source = 'saved'; E.dirty = false;
        delete S.c.sels[E.round]; delete S.c.pts[E.round];
        toast('✓ تم حفظ التشكيلة', true);
        drawEditor();
        try { if (E.round === curRound()) window.llAfterRenderFixtures(E.round, matchesOf(E.round)); } catch (e2) {}
    } catch (e) { sqlHint(e); }
}

/* =========================================================
   5) شاشة المنتخب داخل المواجهة (+ الفروقات)
========================================================= */

function ensureModal() {
    var m = $('llMatchModal');
    if (!m) { m = document.createElement('div'); m.id = 'llMatchModal'; document.body.appendChild(m); }
    m.className = 'll-mv show';
    document.body.classList.add('champ-tv-open');
    return m;
}
function shell(inner, round) {
    return '<div class="ll-mv-top"><button type="button" class="ll-mv-back" onclick="LL.closeMatch()">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M4 12h15"/><path d="M13 6l6 6-6 6"/></svg><span>رجوع</span></button>' +
        '<div class="ll-mv-title">' + (round ? 'GW' + round : '') + '</div><div class="ll-mv-gap"></div></div>' +
        '<div class="ll-mv-scroll"><div class="ll-mv-inner">' + inner + '</div></div>';
}
function closeMatch() {
    S.mvToken++; S.mv = null;
    var m = $('llMatchModal'); if (m) m.classList.remove('show');
    document.body.classList.remove('champ-tv-open');
}

async function openMatch(round, idx, side) {
    var mm = matchesOf(round)[idx];
    if (!mm) return;
    var token = ++S.mvToken;
    S.mvSec = 'lineup';
    S.mv = { round: round, idx: idx, home: mm[0], away: mm[1], active: mm[side === 'away' ? 1 : 0], data: null };
    var modal = ensureModal();
    modal.innerHTML = shell('<div class="ll-mv-load">جاري التحميل...</div>', round);
    try {
        var info = await roundInfo(round);
        await loadLocks(false);
        if (token !== S.mvToken) return;
        if (!passed(info) && !adm()) {
            modal.innerHTML = shell('<div class="ll-mv-locked">' + ico('lock', 'fill') + '<b>التشكيلات مخفية</b><span>تظهر بعد الديدلاين</span></div>', round);
            return;
        }
        var res = await computeRound(round, false);
        if (token !== S.mvToken) return;
        S.mv.data = { res: res, m: res.matches[idx], info: info, locked: isLocked(round), idx: idx };
        drawMatch();
        loadDiff(token);
    } catch (e) {
        console.warn('[LL] open match failed', e);
        if (token === S.mvToken) modal.innerHTML = shell('<div class="ll-mv-load">فشل التحميل</div>', round);
    }
}

function scoreBoard(d, mv) {
    var m = d.m, hs = m.hs.total, as = m.as.total;
    var st = storedScore(mv.round, mv.idx);
    if (d.locked && st) { hs = st.h; as = st.a; }
    var cls = d.locked ? 'gold' : 'live';
    return '<div class="ctv-sb ctv-sb-' + cls + '"><div class="ctv-sb-row">' +
        '<div class="ctv-sb-team home">' + logoImg(m.home) + '<span>' + esc(tName(m.home)) + '</span></div>' +
        '<div class="ctv-sb-num"><b>' + hs + '</b><i>-</i><b>' + as + '</b></div>' +
        '<div class="ctv-sb-team away">' + logoImg(m.away) + '<span>' + esc(tName(m.away)) + '</span></div></div>' +
        '<div class="ctv-sb-foot"><span class="ctv-status ' + cls + '">' + (d.locked ? 'انتهت الجولة' : 'مباشر') + '</span>' +
        '<span class="ctv-sb-hint">GW' + mv.round + '</span></div></div>';
}

function tabHtml(code, role, score, active) {
    return '<button type="button" class="ctv-tab' + (code === active ? ' active' : '') + '" onclick="LL.switchTeam(\'' + code + '\')">' +
        '<span class="ctv-tab-role">' + role + '</span><span class="ctv-tab-main">' + logoImg(code) +
        '<span class="ctv-tab-name">' + esc(tName(code)) + '</span></span><span class="ctv-tab-pts">' + score + '</span></button>';
}

function drawMatch() {
    var mv = S.mv; if (!mv || !mv.data) return;
    var d = mv.data, m = d.m, modal = $('llMatchModal');
    var isHome = mv.active === m.home;
    var sel = isHome ? m.a : m.b, sc = isHome ? m.hs : m.as;
    var names = {}, objs = {}; d.res.all.forEach(function (x) { if (x && x.entry) { names[x.entry] = x.player_name || x.entry_name || ('#' + x.entry); objs[x.entry] = x; } });
    var pts = d.res.pts.map;
    var st = storedScore(mv.round, mv.idx);
    var hTot = (d.locked && st) ? st.h : m.hs.total, aTot = (d.locked && st) ? st.a : m.as.total;

    var h = scoreBoard(d, mv);
    h += '<div class="ctv-tabs">' + tabHtml(m.home, 'المضيف', hTot, mv.active) + tabHtml(m.away, 'المستضيف', aTot, mv.active) + '</div>';
    var baseH = h; h = '';
    h += '<div class="ctv-sum"><div class="ctv-sum-tile main"><span>النقاط الحالية</span><b>' + sc.total + '</b></div>' +
        '<div class="ctv-sum-tile"><span>مجموع الـ11</span><b>' + sc.base + '</b></div>' +
        '<div class="ctv-sum-tile ' + (sc.cap ? 'pos' : '') + '"><span>مضاعفة الكابتن</span><b>' + (sc.cap ? '+' + sc.cap : '0') + '</b></div></div>';
    if (sel.source !== 'saved') {
        h += '<div class="ll-mv-note">' + (sel.source === 'previous' ? 'لم تُحفظ تشكيلة لهذه الجولة — تُحسب تشكيلة الجولة ' + sel.from : 'لم تُحفظ تشكيلة — تُحسب التشكيلة الافتراضية بلا كابتن') + '</div>';
    }
    if (d.res.pts.src === 'missing') h += '<div class="ll-mv-note bad">نقاط هذه الجولة غير متوفرة بعد</div>';

    var mvSlot = function (e, i, bench) {
        var o = objs[e] || {}, p = pts[e] || 0, isCap = !bench && sel.captain === e;
        return slotHtml({
            cls: 'pslot ro' + (bench ? ' bench' : '') + (isCap ? ' cap' : '') + (e ? '' : ' empty'),
            empty: !e, shirt: shirtUrl(mv.active),
            capHtml: isCap ? '<span class="ps-cap on">C</span>' : '',
            name: e ? (o.player_name || o.entry_name || names[e] || ('#' + e)) : 'فارغ',
            pts: e ? (isCap ? (p * 2) : p) : '-'
        });
    };
    h += pitchRowsHtml(function (i) { return mvSlot(sel.starters[i], i, false); });
    h += '<div class="ll-mv-sec bench">الدكة</div><div class="ll-bench">';
    sel.bench.forEach(function (e, i) { h += mvSlot(e, i, true); });
    h += '</div>';
    var diffOn = diffVisible();
    var nav = '<div class="ctv-sec-nav ll-sec-nav">' +
        '<button type="button" class="ctv-sec-btn' + (S.mvSec !== 'diff' ? ' active' : '') + '" onclick="LL.setSec(\'lineup\')">' + ico('strategy', 'fill') + '<span>التشكيلة</span></button>' +
        '<button type="button" class="ctv-sec-btn' + (S.mvSec === 'diff' ? ' active' : '') + '" onclick="LL.setSec(\'diff\')">' + ico('arrows-left-right', 'bold') + '<span>الفروقات</span></button></div>';
    h = baseH + nav + (S.mvSec === 'diff' ? diffSection() : h);
    $('llMatchModal').innerHTML = shell(h, mv.round);
    if (S.mvSec === 'diff') { var bx = $('llDiffBox'); if (bx) bx.innerHTML = diffInner(); }
}

function setSec(sec) {
    S.mvSec = sec;
    if (!S.mv || !S.mv.data) return;
    drawMatch();
    if (sec === 'diff') loadDiff(S.mvToken);
}

function switchTeam(code) {
    if (!S.mv || !S.mv.data) return;
    S.mv.active = code; drawMatch();
}

/* ---- الفروقات ---- */

function diffVisible() {
    var mv = S.mv; if (!mv || !mv.data) return false;
    if (mv.data.locked) return false;                       // تختفي بعد إنهاء الجولة
    return passed(mv.data.info) || adm();
}

async function getPicks(entry, gw) {
    var key = entry + '_' + gw;
    if (S.c.picks[key]) return S.c.picks[key];
    var lastErr = null;
    for (var a = 0; a < 3; a++) {
        try {
            var r = await fetch(LL_API + '/?type=picks&entry=' + entry + '&gw=' + gw);
            if (!r.ok) throw new Error('HTTP ' + r.status);
            var j = await r.json();
            var pk = (j && j.data && !Array.isArray(j.data)) ? j.data : j;
            if (!pk || !Array.isArray(pk.picks)) throw new Error('no picks');
            S.c.picks[key] = pk.picks;
            return pk.picks;
        } catch (e) { lastErr = e; await new Promise(function (res) { setTimeout(res, 500 * (a + 1)); }); }
    }
    throw lastErr;
}
async function getBootstrap() {
    if (S.c.bs) return S.c.bs;
    var r = await fetch(LL_API + '/?type=current');
    var j = await r.json();
    S.c.bs = (j && j.data && !Array.isArray(j.data)) ? j.data : j;
    return S.c.bs;
}

async function computeDiff(m, gw) {
    var bs = await getBootstrap();
    var clubs = {}, players = {}, codes = {};
    ((bs && bs.teams) || []).forEach(function (t) { clubs[t.id] = t.short_name; codes[t.id] = t.code; });
    ((bs && bs.elements) || []).forEach(function (e) { players[e.id] = { name: e.web_name, type: e.element_type, code: codes[e.team] || '' }; });
    var counts = {}; counts[m.home] = {}; counts[m.away] = {};
    var total = 0, failed = 0, jobs = [], lastErr0 = '';
    [[m.home, m.a], [m.away, m.b]].forEach(function (pair) {
        pair[1].starters.forEach(function (entry) {
            if (!entry) return;
            total++;
            jobs.push(function () { return getPicks(entry, gw).then(function (picks) {
                picks.forEach(function (p) { if (p.position <= 11) counts[pair[0]][p.element] = (counts[pair[0]][p.element] || 0) + 1; });
            }).catch(function (e) { failed++; lastErr0 = (e && e.message) || String(e); }); });
        });
    });
    var idx0 = 0;
    await Promise.all([0, 1, 2, 3, 4].map(async function () { while (idx0 < jobs.length) { var j0 = jobs[idx0++]; await j0(); } }));
    if (!total || failed === total) throw new Error('تعذر جلب تشكيلات المدراء من الفانتازي' + (lastErr0 ? ' (' + lastErr0 + ')' : ''));
    var ids = {};
    Object.keys(counts[m.home]).concat(Object.keys(counts[m.away])).forEach(function (k) { ids[k] = true; });
    var rows = Object.keys(ids).map(function (id) {
        var a = counts[m.home][id] || 0, b = counts[m.away][id] || 0, p = players[id] || { name: 'Player ' + id, type: 9 };
        return { name: p.name, type: p.type, code: p.code || '', a: a, b: b, diff: a - b };
    });
    var srt = function (x, y) { return (Math.abs(y.diff) - Math.abs(x.diff)) || (x.type - y.type) || x.name.localeCompare(y.name); };
    return {
        homeRows: rows.filter(function (r) { return r.diff > 0; }).sort(srt),
        awayRows: rows.filter(function (r) { return r.diff < 0; }).sort(srt),
        tieRows: rows.filter(function (r) { return r.diff === 0; }).sort(function (x, y) { return (y.a - x.a) || (x.type - y.type) || x.name.localeCompare(y.name); }),
        failed: failed
    };
}

function dChip(r, sign) {
    var n = Math.abs(r.diff);
    var cnt = sign === -1 ? r.b + '–' + r.a : r.a + '–' + r.b;
    var badge = r.code ? '<img class="ctv-dlogo" loading="lazy" src="https://resources.premierleague.com/premierleague/badges/50/t' + r.code + '.png" onerror="this.style.display=\'none\'" alt="">' : '';
    return '<span class="ctv-dchip ' + (sign === 0 ? 'tie' : 'win') + '">' + badge + '<b>' + esc(r.name) + '</b><i>' + cnt + '</i><em>' + (sign === 0 ? '0' : '+' + n) + '</em></span>';
}
function dCol(code, rows, sign) {
    return '<div class="ctv-dcol"><div class="ctv-dcol-head">' + logoImg(code) + '<span>' + esc(tName(code)) + '</span><u>' + rows.length + '</u></div>' +
        (rows.length ? '<div class="ctv-dlist">' + rows.map(function (r) { return dChip(r, sign); }).join('') + '</div>' : '<div class="ctv-dempty">لا فروقات</div>') + '</div>';
}
function diffInner() {
    var d = S.mv.data, m = d.m, st = d.diff;
    var ic = ico('arrows-left-right');
    var card = function (color, title, chip, body) {
        return '<div class="ctv-sp" style="--c:' + color + '"><div class="ctv-sp-head"><span class="ctv-sp-ico">' + ic + '</span><span class="ctv-sp-title">' + title + '</span>' + (chip || '') + '</div><div class="ctv-sp-body">' + body + '</div></div>';
    };
    if (!st || st.loading) return card('#5CBFEB', 'الفروقات', '', '<div class="ctv-dnote">جاري حساب الفروقات من الفانتازي...</div>');
    if (st.error) return card('#F0506E', 'الفروقات', '', '<div class="ctv-dnote bad">' + esc(st.error) + '</div><button type="button" class="ctv-dretry" onclick="LL.retryDiff()">إعادة المحاولة</button>');
    var n = st.homeRows.length + st.awayRows.length;
    var body = '<div class="ctv-dhint">اللاعب يظهر تحت المنتخب الذي يملكه عدد أكبر من مدرائه (الـ11 الأساسيين)، والرقم الصغير = عدد المدراء عند كل منتخب</div>' +
        '<div class="ctv-dcols">' + dCol(m.home, st.homeRows, 1) + dCol(m.away, st.awayRows, -1) + '</div>';
    if (st.tieRows.length) body += '<div class="ctv-dties"><div class="ctv-dties-title">متعادلون <u>' + st.tieRows.length + '</u></div><div class="ctv-dlist">' + st.tieRows.map(function (r) { return dChip(r, 0); }).join('') + '</div></div>';
    if (st.failed) body += '<div class="ctv-dnote bad">تعذر جلب ' + st.failed + ' مدير، النتيجة ناقصة</div>';
    return card('#5CBFEB', 'الفروقات', '<span class="ctv-chip gold">' + n + ' لاعب فارق</span>', body);
}
function diffSection() {
    if (!diffVisible()) {
        var why = (S.mv && S.mv.data && S.mv.data.locked) ? 'الجولة منتهية، الفروقات تظهر فقط خلال الجولة' : 'الفروقات تظهر بعد الديدلاين وقبل إنهاء الجولة';
        return '<div class="ctv-empty"><div>' + why + '</div></div>';
    }
    return '<div id="llDiffBox">' + diffInner() + '</div>';
}
function loadDiff(token) {
    var mv = S.mv; if (!mv || !mv.data || !diffVisible() || mv.data.diff) return;
    mv.data.diff = { loading: true };
    computeDiff(mv.data.m, mv.round)
        .then(function (r) { if (mv.data) mv.data.diff = r; })
        .catch(function (e) { if (mv.data) mv.data.diff = { error: String((e && e.message) || e) }; })
        .then(function () {
            if (token !== S.mvToken || !S.mv) return;
            var box = $('llDiffBox'); if (box) box.innerHTML = diffInner();
        });
}
function retryDiff() { var mv = S.mv; if (!mv || !mv.data) return; mv.data.diff = null; loadDiff(S.mvToken); var b = $('llDiffBox'); if (b) b.innerHTML = diffInner(); }

/* =========================================================
   6) تحديث حي + أحداث
========================================================= */

/* مزامنة: إذا انقفلت/انفتحت جولة من جهاز آخر → أعد تحميل النتائج وحدّث الترتيب */
async function syncResults() {
    try {
        var before = JSON.stringify(S.c.locks || {});
        var after = await loadLocks(true);
        if (S.c.locksInit && JSON.stringify(after) !== before && typeof loadScoresFromSupabase === 'function') {
            var remote = await loadScoresFromSupabase(window.matchweeks);
            if (remote) {
                scoresStorage = remote;
                try { localStorage.setItem('fin_scores', JSON.stringify(scoresStorage)); } catch (e) {}
            }
            if (typeof renderFixtures === 'function') renderFixtures();
            if (typeof renderStandings === 'function') renderStandings();
        }
        S.c.locksInit = true;
    } catch (e) { console.warn('[LL] sync failed', e); }
}
setTimeout(syncResults, 4000);

setInterval(function () {
    try {
        if (document.hidden) return;
        syncResults();
        if (typeof activeTab !== 'undefined' && activeTab === 'fixtures' && !S.mv) {
            var r = curRound();
            if (!isLocked(r)) { delete S.c.pts[r]; window.llAfterRenderFixtures(r, matchesOf(r)); }
        }
    } catch (e) {}
}, LL_LIVE_MS);

window.addEventListener('round-changed', function () {
    S.edit = null;
    if (S.view === 'lineup') renderLineupPanel();
});

/* قفل تلقائي لحظة الديدلاين */
setInterval(function () {
    try {
        var E = S.edit;
        if (S.view !== 'lineup' || !E || DRAG) return;
        var now = editable();
        if (E.wasEditable === undefined) E.wasEditable = now;
        if (E.wasEditable && !now) {
            E.wasEditable = false; E.selected = null;
            toast('انتهى الديدلاين — تم قفل التعديل', false, 3500);
            drawEditor();
        } else if (now && E.info.deadlineMs) {
            var chip = document.querySelector('#llLineupPanel .ll-chip.open');
            if (chip) chip.textContent = 'الديدلاين بعد ' + fmtLeft(E.info.deadlineMs - Date.now());
        }
    } catch (e) {}
}, 5000);

document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.mv) closeMatch(); });

restoreSession();

/* ⭐ إعادة حساب جولة منتهية بعد خصم التبديلات (أدمن): LL.recompute(6) ... LL.recompute(11) */
async function recompute(round) {
    if (!adm()) { console.log('أدمن فقط'); return; }
    round = Number(round);
    S.c.pts = {};
    var res = await computeRound(round, true);
    if (!res.matches.length || (res.pts.src !== 'live' && res.pts.src !== 'history')) { console.log('لا توجد نقاط أونلاين لهذه الجولة'); return; }
    if (res.pts.hitsFailed) { console.log('تعذّر جلب تبديلات ' + res.pts.hitsFailed + ' مدير — أعد المحاولة'); return; }
    var rows = res.matches.map(function (m, i) {
        var st = storedScore(round, i);
        return { match: m.home + ' - ' + m.away, قبل: st ? st.h + ' - ' + st.a : '-', بعد: m.hs.total + ' - ' + m.as.total };
    });
    console.table(rows);
    if (!confirm('اعتماد النتائج الجديدة للجولة ' + round + ' (بعد خصم التبديلات)؟')) return;
    await commitLock(round, res, false);
}

window.LL = {
    recompute: recompute,
    show: showLineups, hide: hideLineups, pickTeam: pickTeam, closePin: closePin, verifyPin: verifyPin, logout: logout,
    tap: tap, setCaptain: setCaptain, save: save,
    openMatch: openMatch, setSec: setSec, closeMatch: closeMatch, switchTeam: switchTeam, retryDiff: retryDiff,
    lockRound: lockRound, unlockRound: unlockRound,
    _state: S
};

console.log('[LL] league-lineups.js v=1 loaded');
})();
