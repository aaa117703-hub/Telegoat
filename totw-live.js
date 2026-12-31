/* =========================================================
   totw-live.js — TELEGOAT (v=1)
   ⭐ تشكيلة الأسبوع أونلاين: تظهر للجميع بعد انتهاء الجولة (FPL)، والأدمن يضغط زر "إطلاق" لتحديث البيانات
   ⭐ تشكيلة الشهر: شهور ميلادية (تشرين الأول = الشهر 10) حسب ديدلاين كل جولة
      أفضل 11 مدير بمجموع نقاط الجولات داخل الشهر، وتظهر للجميع بعد اكتمال الشهر
   يعتمد على: supabase.js ، totw.js ، stats.js ، backfill-history.js ، countdown.js
========================================================= */
(function () {
'use strict';

var TZ_SHIFT_MS = 3 * 3600 * 1000;           // توقيت بغداد
var MONTH_AR = { 1: 'كانون الثاني', 2: 'شباط', 3: 'آذار', 4: 'نيسان', 5: 'أيار', 6: 'حزيران',
                 7: 'تموز', 8: 'آب', 9: 'أيلول', 10: 'تشرين الأول', 11: 'تشرين الثاني', 12: 'كانون الأول' };
var T = { events: null, at: 0, meta: {}, busy: false, month: null };

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function adm() { try { return (typeof isAdmin === 'function') ? isAdmin() : localStorage.getItem('tg_admin') === 'true'; } catch (e) { return false; } }
function toast(m, ok, ms) { if (typeof showToast === 'function') showToast(m, ok, ms || 2500); }
function hasTeam(m) {
    if (m.nation || m._nationCode) return true;           // مدير ضمن دوري منتخب بالفانتازي
    if (typeof findPlayerTeam !== 'function') return true;
    return (findPlayerTeam(m.player_name || m.entry_name || '') || '') !== '';
}

/* ---------------- الجولات والشهور ---------------- */

async function loadEvents(force) {
    if (!force && T.events && Date.now() - T.at < 300000) return T.events;
    var list = [];
    try {
        if (typeof fetchBootstrapForCountdown === 'function') {
            var bs = await fetchBootstrapForCountdown();
            list = ((bs && bs.events) || []).filter(function (e) { return e && e.deadline_time; }).map(function (e) {
                var t = new Date(e.deadline_time).getTime();
                return { id: e.id, deadline: t, month: new Date(t + TZ_SHIFT_MS).getUTCMonth() + 1,
                         finished: e.finished === true, current: e.is_current === true };
            });
        }
    } catch (err) { console.warn('[TL] events failed', err); }
    if (list.length) { T.events = list; T.at = Date.now(); window.__tlEvents = list; }
    return T.events || [];
}
function evOf(events, round) { return events.find(function (e) { return e.id === round; }) || null; }
function curEventId(events) { var c = events.find(function (e) { return e.current; }); return c ? c.id : 0; }

/* الشهر الميلادي لجولة — بشكل متزامن (يحتاج تحميل الأحداث أولاً) */
function monthOfRoundSync(round) {
    var ev = window.__tlEvents && evOf(window.__tlEvents, round);
    return ev ? ev.month : Math.ceil(round / 5);
}
function roundsOfMonth(events, m) {
    return events.filter(function (e) { return e.month === m; }).map(function (e) { return e.id; }).sort(function (a, b) { return a - b; });
}
function monthsList(events) {
    var seen = {}, out = [];
    events.forEach(function (e) {
        if (e.deadline > Date.now() + 3600e3 && !e.finished) return;       // جولات لم تبدأ
        if (!seen[e.month]) { seen[e.month] = true; out.push(e.month); }
    });
    // ترتيب حسب ظهور الجولات (أقدم → أحدث)
    return out;
}
function monthComplete(events, m) {
    var rs = events.filter(function (e) { return e.month === m; });
    if (!rs.length || !rs.every(function (e) { return e.finished; })) return false;
    var nowM = new Date(Date.now() + TZ_SHIFT_MS).getUTCMonth() + 1;
    return nowM !== m;                       // اكتملت كل جولات الشهر ودخلنا شهراً جديداً
}

/* ---------------- تعديل دوال الشهر في supabase.js ---------------- */

window.getMonthFromRound = monthOfRoundSync;
window.getMonthName = function (m) { return 'الشهر ' + m + ' — ' + (MONTH_AR[m] || ''); };
window.getRoundsForMonth = function (m) {
    var ev = window.__tlEvents || [];
    var rs = roundsOfMonth(ev, m);
    return rs.length ? { start: rs[0], end: rs[rs.length - 1], rounds: rs } : { start: (m - 1) * 5 + 1, end: m * 5, rounds: [] };
};

window.getManagersForMonth = async function (monthNum) {
    if (!window.sbClient) return [];
    try {
        var events = await loadEvents(false);
        var rounds = roundsOfMonth(events, monthNum);
        if (!rounds.length) return [];
        // ⭐ حد Supabase = 1000 صف → نقرأ جولة جولة وبدفعات حتى لا تضيع جولات الشهر
        var data = [];
        for (var ri = 0; ri < rounds.length; ri++) {
            for (var from = 0; from < 20000; from += 1000) {
                var q = await window.sbClient.from('manager_history')
                    .select('entry, event, points, total_points, overall_rank').eq('event', rounds[ri])
                    .order('entry', { ascending: true }).range(from, from + 999);
                if (q.error) { console.error('[TL] month rows failed', q.error); break; }
                var part = q.data || [];
                part.forEach(function (r) { data.push(r); });
                if (part.length < 1000) break;
            }
        }
        T.meta.month = { missing: rounds.filter(function (r) { return !data.some(function (x) { return x.event === r; }); }) };
        var res = { data: data };
        if (!data.length) return [];
        var g = {};
        res.data.forEach(function (r) {
            var x = g[r.entry] || (g[r.entry] = { entry: r.entry, sum: 0, n: 0, last: 0, lastTotal: 0, lastRank: 0 });
            x.sum += (r.points || 0); x.n++;
            if (r.event >= x.last) { x.last = r.event; x.lastTotal = r.total_points || 0; x.lastRank = r.overall_rank || 0; }
        });
        var all = (typeof getAllManagersCached === 'function') ? await getAllManagersCached() : [];
        var mm = {}; all.forEach(function (m) { mm[m.entry] = m; });
        return Object.keys(g).map(function (k) {
            var x = g[k], info = mm[k] || {};
            return {
                entry: x.entry, player_name: info.player_name || '', entry_name: info.entry_name || '',
                nation: info._nationCode || info.nation || '', _team: info._team || '',
                event_total: x.sum, total: x.lastTotal, overall_rank: x.lastRank,
                gwCount: x.n, avg: x.n ? Math.round(x.sum / x.n) : 0, monthNum: monthNum, _rounds: rounds.length
            };
        });
    } catch (e) { console.error('[TL] month failed', e); return []; }
};

/* ---------------- سحب/تحديث التاريخ (زر الإطلاق) ---------------- */

async function tlFetchHistory(entry, rounds) {
    var out = [];
    for (var i = 0; i < rounds.length; i++) {
        try {
            var r = await fetch('https://fpl-api.aaa117703.workers.dev/?type=picks&entry=' + entry + '&gw=' + rounds[i]);
            if (!r.ok) continue;
            var j = await r.json();
            var h = j && j.entry_history;
            if (!h || h.event == null) continue;
            out.push({ entry: entry, event: h.event, points: h.points || 0,
                       total_points: h.total_points || 0, overall_rank: h.overall_rank || h.rank || 0 });
        } catch (e) {}
    }
    return out;
}
async function tlSaveHistory(rows) {
    if (!window.sbClient || !rows.length) return false;
    var q = await window.sbClient.from('manager_history').upsert(rows, { onConflict: 'entry,event' });
    if (q && q.error) { console.error('[TL] save', q.error); return false; }
    return true;
}

async function refreshHistory(progress) {
    var managers = (typeof getAllManagersCached === 'function') ? await getAllManagersCached(true) : [];
    managers = (managers || []).filter(function (m) { return m && m.entry; });
    if (!managers.length) throw new Error('لا توجد قائمة مديرين');
    var events = await loadEvents(true);
    var now = Date.now();
    // الجولات المنتهية/الجارية خلال آخر ~50 يوماً (تكفي الأسبوع والشهر الحالي)
    var rounds = events.filter(function (e) { return (e.finished || e.current) && e.deadline <= now && e.deadline >= now - 50 * 86400e3; })
                       .map(function (e) { return e.id; });
    if (!rounds.length) throw new Error('لا توجد جولات منتهية');
    var rows = [], done = 0, idx = 0, POOL = 8;
    async function worker() {
        while (idx < managers.length) {
            var m = managers[idx++];
            var h = await tlFetchHistory(m.entry, rounds);
            h.forEach(function (r) { rows.push(r); });
            done++;
            if (progress && done % 20 === 0) progress(done, managers.length);
        }
    }
    var ws = []; for (var i = 0; i < POOL; i++) ws.push(worker());
    await Promise.all(ws);
    if (!rows.length) throw new Error('لم يصل أي تاريخ من FPL');
    for (var s = 0; s < rows.length; s += 500) {
        var ok = await tlSaveHistory(rows.slice(s, s + 500));
        if (!ok) throw new Error('فشل الحفظ في قاعدة البيانات');
    }
    return { managers: managers.length, rows: rows.length };
}

async function generate(kind) {
    if (!adm() || T.busy) return;
    T.busy = true;
    var btns = document.querySelectorAll('.tl-gen-btn');
    btns.forEach(function (b) { b.disabled = true; });
    try {
        toast('جاري سحب نقاط المديرين من FPL...', true, 4000);
        var r = await refreshHistory(function (d, n) { toast('تم ' + d + ' / ' + n, true, 1500); });
        toast('✓ تم التحديث (' + r.managers + ' مدير)', true, 3500);
        if (kind === 'month') await window.loadMonthlyTOTW(); else if (typeof loadTOTW === 'function') await loadTOTW();
    } catch (e) {
        toast('فشل: ' + ((e && e.message) || e), false, 5000);
    } finally {
        T.busy = false;
        document.querySelectorAll('.tl-gen-btn').forEach(function (b) { b.disabled = false; });
    }
}

/* =========================================================
   تشكيلة الأسبوع
========================================================= */

window.getTOTWTop20ForRound = async function (round) {
    var events = await loadEvents(false);
    var ev = evOf(events, round);
    var isAdm = adm();
    T.meta.week = { round: round, note: '' };

    if (ev && !ev.finished && !isAdm) return [];      // تظهر للجميع بعد انتهاء الجولة

    var list = [];
    if (typeof getManagersForRound === 'function') list = await getManagersForRound(round);
    var all = (typeof getAllManagersCached === 'function') ? await getAllManagersCached() : [];
    var complete = list.length >= Math.max(20, Math.floor(all.length * 0.9));

    if (!complete && ev && ev.current) {                // بديل لايف للجولة الحالية
        var live = (all || []).filter(function (m) { return m && m.entry; }).map(function (m) {
            return { entry: m.entry, player_name: m.player_name || '', entry_name: m.entry_name || '',
                     nation: m.nation || '', event_total: m.event_total || 0, total: m.total || 0, event: round, _live: true };
        });
        if (live.length) { list = live; complete = true; T.meta.week.note = 'live'; }
    }
    if (!list.length) return [];
    if (!complete && !isAdm) return [];
    if (!complete) T.meta.week.note = 'partial';

    var filtered = list.filter(hasTeam).sort(function (a, b) { return (b.event_total || 0) - (a.event_total || 0); });
    return filtered.slice(0, (typeof TOTW_TOP_COUNT !== 'undefined') ? TOTW_TOP_COUNT : 20);
};

function weekUi() {
    var tab = $('totwTab'); if (!tab) return;
    var bar = $('tlWeekBar');
    if (!bar) {
        bar = document.createElement('div'); bar.id = 'tlWeekBar'; bar.className = 'tl-bar';
        var tabs = tab.querySelector('.totw-tabs');
        if (tabs && tabs.parentNode) tabs.parentNode.insertBefore(bar, tabs.nextSibling); else tab.insertBefore(bar, tab.firstChild);
    }
    if (!adm()) { bar.style.display = 'none'; return; }
    var note = T.meta.week && T.meta.week.note;
    bar.style.display = 'flex';
    bar.innerHTML = '<span class="tl-bar-txt">' +
        (note === 'live' ? '🟢 نقاط لايف' : note === 'partial' ? '⚠️ بيانات الجولة ناقصة — اضغط إطلاق' : 'الجولة ' + ((T.meta.week && T.meta.week.round) || '')) +
        '</span><button type="button" class="tl-gen-btn" onclick="TL.generate(\'week\')">إطلاق / تحديث تشكيلة الأسبوع</button>';
}

var _origLoadTOTW = window.loadTOTW;
window.loadTOTW = async function () {
    await loadEvents(false);
    var r;
    try { r = await _origLoadTOTW.apply(this, arguments); } finally { weekUi(); }
    return r;
};

/* =========================================================
   تشكيلة الشهر
========================================================= */

function monthUi(months, sel, completeMap) {
    var view = $('statsView-month'); if (!view) return;
    var bar = $('tlMonthBar');
    if (!bar) {
        bar = document.createElement('div'); bar.id = 'tlMonthBar'; bar.className = 'tl-mbar';
        view.insertBefore(bar, view.firstChild);
    }
    var h = '<div class="tl-chips">';
    months.forEach(function (m) {
        h += '<button type="button" class="tl-chip' + (m === sel ? ' active' : '') + '" onclick="TL.pickMonth(' + m + ')">' +
            esc(MONTH_AR[m] || m) + (completeMap[m] ? '' : ' <i>•</i>') + '</button>';
    });
    h += '</div>';
    if (adm()) h += '<button type="button" class="tl-gen-btn" onclick="TL.generate(\'month\')">إطلاق / تحديث تشكيلة الشهر</button>';
    bar.innerHTML = h;
}

function monthMsg(icon, title, sub) {
    return '<div class="month-locked-msg"><div class="month-locked-icon">' + (typeof statsIcon === 'function' ? statsIcon(icon, 'fill') : '') + '</div>' +
        '<div class="month-locked-title">' + title + '</div><div class="month-locked-sub">' + sub + '</div>' +
        '<div class="month-locked-brand">TELEGOAT</div></div>';
}

window.loadMonthlyTOTW = async function () {
    var loadingBox = $('monthLoadingBox'), pitchWrapper = $('monthPitchWrapper'),
        listWrapper = $('monthListWrapper'), errorBox = $('monthErrorBox');
    if (!loadingBox) return;
    var isAdm = adm();

    if (typeof isLocked === 'function' && isLocked('month') && !isAdm) {
        loadingBox.style.display = 'none';
        if (pitchWrapper) pitchWrapper.style.display = 'none';
        if (listWrapper) listWrapper.style.display = 'none';
        errorBox.style.display = 'block';
        errorBox.innerHTML = monthMsg('lock', 'غير متاح حالياً', 'سيتم عرض تشكيلة الشهر<br>لحين اكتمال مباريات هذا الشهر');
        return;
    }

    loadingBox.style.display = 'block';
    if (pitchWrapper) pitchWrapper.style.display = 'none';
    if (listWrapper) listWrapper.style.display = 'none';
    errorBox.style.display = 'none';

    try {
        var events = await loadEvents(false);
        var months = monthsList(events);
        if (!months.length) throw new Error('تعذر تحميل جدول الجولات');
        var comp = {}; months.forEach(function (m) { comp[m] = monthComplete(events, m); });

        // الشهور المتاحة للزوار = المكتملة فقط
        var visible = isAdm ? months : months.filter(function (m) { return comp[m]; });
        var sel = T.month;
        if (!sel || months.indexOf(sel) === -1 || (!isAdm && !comp[sel])) {
            var done = months.filter(function (m) { return comp[m]; });
            sel = done.length ? done[done.length - 1] : months[months.length - 1];
        }
        T.month = sel;
        monthUi(isAdm ? months : (visible.length ? visible : []), sel, comp);

        if (!isAdm && !comp[sel]) {
            loadingBox.style.display = 'none';
            errorBox.style.display = 'block';
            errorBox.innerHTML = monthMsg('trophy', 'تشكيلة الشهر', 'تُعلن بعد اكتمال الشهر');
            return;
        }

        var players = await getMonthTop20(sel);
        var miss = (T.meta.month && T.meta.month.missing) || [];
        if (miss.length && comp[sel]) {                       // جولات من الشهر غير موجودة بقاعدة البيانات
            if (isAdm && !T.autoRefreshed) {
                T.autoRefreshed = true;
                loadingBox.style.display = 'none';
                toast('جولات ناقصة (' + miss.join(',') + ') — جاري سحبها من FPL...', true, 4000);
                await generate('month');
                return;
            }
            if (!isAdm) {
                loadingBox.style.display = 'none';
                errorBox.style.display = 'block';
                errorBox.innerHTML = monthMsg('hourglass', 'جاري التجهيز', 'ستظهر تشكيلة الشهر قريباً');
                return;
            }
        }
        if (!players || !players.length) {
            loadingBox.style.display = 'none';
            errorBox.style.display = 'block';
            errorBox.innerHTML = monthMsg('hourglass', 'جاري التجهيز', isAdm ? 'اضغط «إطلاق / تحديث تشكيلة الشهر»' : 'ستظهر قريباً');
            return;
        }
        var expected = roundsOfMonth(events, sel).length;
        var partial = players.some(function (p) { return (p._rounds || expected) > (p.gwCount || 0); });

        currentMonthNum = sel;
        currentMonthData = players;
        currentMonthSelected = players.slice(0, 11).map(function (p) { return p.entry; });

        var lbl = $('monthLabel');
        if (lbl) lbl.textContent = (MONTH_AR[sel] || ('الشهر ' + sel)) + (comp[sel] ? '' : ' (جارٍ)') + (partial && isAdm ? ' ⚠️' : '');

        renderMonthCards();
        renderMonthList(players);
        loadingBox.style.display = 'none';
        if (currentMonthView === 'list') { listWrapper.style.display = 'block'; } else { pitchWrapper.style.display = 'flex'; }
    } catch (e) {
        console.error('[TL] month error', e);
        loadingBox.style.display = 'none';
        errorBox.style.display = 'block';
        errorBox.innerHTML = monthMsg('warning-circle', 'خطأ', esc((e && e.message) || e));
    }
};

function pickMonth(m) { T.month = m; window.loadMonthlyTOTW(); }

/* ---------------- بدء ---------------- */

setTimeout(function () { loadEvents(false); }, 1500);

window.TL = { generate: generate, pickMonth: pickMonth, _T: T };
console.log('[TL] totw-live.js v=1 loaded');
})();
