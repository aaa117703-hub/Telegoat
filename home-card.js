/* home-card.js — بطاقة رئيسية أعلى المواجهات: أقرب ديدلاين + آخر نتيجة + أفضل مدير بالجولة */
(function () {
    var DL = null, timer = null;
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function two(n) { return n < 10 ? '0' + n : '' + n; }

    /* أفضل مباراة مكتملة: الفريقان الأعلى ترتيباً (أقل مجموع مركزين)، وعند التعادل الأحدث */
    function lastResult() {
        try {
            var mw = (typeof matchweeks !== 'undefined' ? matchweeks : window.matchweeks) || {};
            var played = [], maxR = 0;
            Object.keys(scoresStorage || {}).forEach(function (k) {
                var m = /^r(\d+)_m(\d+)_home$/.exec(k); if (!m) return;
                var r = +m[1], i = +m[2];
                var h = scoresStorage[k], a = scoresStorage['r' + r + '_m' + i + '_away'];
                if (h === '' || h == null || a === '' || a == null) return;
                var match = (mw[r] || [])[i]; if (!match) return;
                played.push({ r: r, i: i, h: h, a: a, m: match });
                if (r > maxR) maxR = r;
            });
            if (!played.length) return null;
            var rank = {};
            if (typeof calculateStandingsUpToRound === 'function') {
                calculateStandingsUpToRound(maxR).forEach(function (t, idx) { rank[t.key] = idx + 1; });
            }
            var best = null, bestScore = 1e9;
            played.forEach(function (p) {
                var sc = (rank[p.m[0]] || 99) + (rank[p.m[1]] || 99);
                if (sc < bestScore || (sc === bestScore && best && (p.r > best.r || (p.r === best.r && p.i > best.i)))) { best = p; bestScore = sc; }
            });
            if (!best) return null;
            var th = teamsMap[best.m[0]] || { name: best.m[0], logo: '' }, ta = teamsMap[best.m[1]] || { name: best.m[1], logo: '' };
            return { r: best.r, h: best.h, a: best.a, th: th, ta: ta, rh: rank[best.m[0]], ra: rank[best.m[1]] };
        } catch (e) { return null; }
    }

    function side(t, rk) {
        return '<div style="flex:1;min-width:0;text-align:center">' +
            (t.logo ? '<img src="' + esc(t.logo) + '" alt="" style="width:34px;height:34px;object-fit:contain;display:block;margin:0 auto 3px">' : '') +
            '<div style="font-size:11px;font-weight:800;color:#fff;line-height:1.15">' + esc(t.name) + '</div>' +
            (rk ? '<div style="font-size:9px;color:#A78BFA">#' + rk + '</div>' : '') + '</div>';
    }

    async function nextDeadline() {
        try {
            if (typeof fetchBootstrapForCountdown !== 'function') return null;
            var bs = await fetchBootstrapForCountdown();
            var now = Date.now();
            var ev = ((bs && bs.events) || []).filter(function (e) { return e.deadline_time && new Date(e.deadline_time).getTime() > now; })
                .sort(function (a, b) { return a.id - b.id; })[0];
            return ev ? { id: ev.id, t: new Date(ev.deadline_time).getTime() } : null;
        } catch (e) { return null; }
    }

    async function topManager() {
        try {
            if (!window.sbClient) return null;
            var l = await window.sbClient.from('manager_history').select('event').order('event', { ascending: false }).limit(1);
            var ev = l && l.data && l.data[0] && l.data[0].event; if (!ev) return null;
            var q = await window.sbClient.from('manager_history').select('entry, points').eq('event', ev).order('points', { ascending: false }).limit(1);
            var row = q && q.data && q.data[0]; if (!row) return null;
            var all = (typeof getAllManagersCached === 'function') ? await getAllManagersCached() : [];
            var m = all.filter(function (x) { return x.entry === row.entry; })[0] || {};
            var name = m.player_name || m.entry_name || '', code = '';
            try {
                if (window.sbResults) {
                    var mb = await window.sbResults.from('tg_memberships').select('code, player_name, entry_name').eq('entry', row.entry).limit(1);
                    var r0 = mb && mb.data && mb.data[0];
                    if (r0) { code = r0.code; name = name || r0.player_name || r0.entry_name; }
                }
            } catch (e) {}
            var tm = (code && typeof teamsMap !== 'undefined' && teamsMap[code]) || null;
            if (!tm && typeof findPlayerTeam === 'function' && name) {
                var tn = findPlayerTeam(name) || '';
                if (tn && typeof teamsMap !== 'undefined') {
                    Object.keys(teamsMap).forEach(function (k) { if (!tm && teamsMap[k] && (teamsMap[k].name === tn || tn.indexOf(teamsMap[k].name) === 0)) tm = teamsMap[k]; });
                }
            }
            return { ev: ev, pts: row.points, name: name || ('#' + row.entry), teamName: tm ? tm.name : '', logo: tm ? tm.logo : '' };
        } catch (e) { return null; }
    }

    function cd() {
        var el = document.getElementById('tgHomeCd'); if (!el || !DL) return;
        var s = Math.max(0, Math.floor((DL.t - Date.now()) / 1000));
        var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
        el.textContent = (d ? d + 'ي ' : '') + two(h) + ':' + two(m) + ':' + two(x);
    }

    function cell(inner) { return '<div style="flex:1 1 140px;min-width:0;padding:10px;border-radius:14px;background:rgba(124,58,237,.10);border:1px solid rgba(139,92,246,.28)">' + inner + '</div>'; }
    function lab(t) { return '<div style="font-size:10px;color:#A78BFA;font-weight:800;margin-bottom:4px">' + t + '</div>'; }

    async function render() {
        var host = document.getElementById('tgHome'); if (!host) return;
        var res = lastResult();
        var html = '<div style="display:flex;gap:8px;flex-wrap:wrap;direction:rtl">';
        html += cell(lab('⏳ أقرب ديدلاين') + '<div id="tgHomeCd" style="font-size:18px;font-weight:900;color:#fff;font-variant-numeric:tabular-nums">--:--:--</div><div id="tgHomeGw" style="font-size:10px;color:#9CA3AF"></div>');
        html += cell(lab('⚽ مباراة القمة') + (res ?
            '<div style="display:flex;align-items:center;gap:6px;direction:ltr">' + side(res.th, res.rh) +
            '<div style="flex:none;text-align:center"><b style="color:#C4B5FD;font-size:18px;white-space:nowrap">' + esc(res.h) + ' - ' + esc(res.a) + '</b><div style="font-size:10px;color:#9CA3AF">GW' + res.r + '</div></div>' + side(res.ta, res.ra) + '</div>'
            : '<div style="font-size:12px;color:#9CA3AF">لا توجد نتائج بعد</div>'));
        html += cell(lab('👑 أفضل مدير') + '<div id="tgHomeTop" style="font-size:12px;color:#9CA3AF">…</div>');
        html += '</div>';
        host.innerHTML = html;
        nextDeadline().then(function (d) {
            DL = d; var g = document.getElementById('tgHomeGw');
            if (!d) { var c = document.getElementById('tgHomeCd'); if (c) c.textContent = '—'; return; }
            if (g) g.textContent = 'GW' + d.id;
            cd(); clearInterval(timer); timer = setInterval(cd, 1000);
        });
        topManager().then(function (t) {
            var el = document.getElementById('tgHomeTop'); if (!el) return;
            el.innerHTML = t ? '<div style="display:flex;align-items:center;gap:8px">' + (t.logo ? '<img src="' + esc(t.logo) + '" alt="" style="width:30px;height:30px;object-fit:contain;flex:none">' : '') + '<div style="min-width:0"><div style="font-size:13px;font-weight:900;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(t.name) + '</div><div style="font-size:11px;color:#34D399">' + t.pts + ' نقطة · GW' + t.ev + (t.teamName ? ' · ' + esc(t.teamName) : '') + '</div></div></div>' : '—';
        });
    }

    window.tgHomeRender = render;
    function boot() { setTimeout(render, 1200); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) render(); });
})();
