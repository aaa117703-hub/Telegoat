/* squad-autosubs.js v1 — التبديل التلقائي (Auto-subs) لتشكيلة المدير
   الأخضر ▲ = دخل من الدكة ، الأحمر ▼ = خرج (ما لعب) */
(function () {
    function played(live) { return live && live.stats && (live.stats.minutes || 0) > 0; }

    /* picks: مصفوفة الاختيارات ، elementsById ، liveById ، bootstrap ، gw ، official: automatic_subs */
    window.squadAutoSubs = function (picks, elementsById, liveById, bootstrap, gw, official) {
        var swaps = [];
        try {
            if (official && official.length) {
                official.forEach(function (s) { swaps.push({ out: s.element_out, inn: s.element_in }); });
                return swaps;
            }
            if (!picks || !picks.length || !liveById) return swaps;
            var any = false; for (var k in liveById) { any = true; break; }
            if (!any) return swaps;

            var ev = bootstrap && bootstrap.events && bootstrap.events.filter(function (e) { return e.id === gw; })[0];
            var gwFinished = !!(ev && ev.finished);

            /* مباراة الفريق انتهت؟ (تقريب: أحد لاعبيه لعب 90+ دقيقة) */
            var teamMax = {};
            Object.keys(liveById).forEach(function (id) {
                var el = elementsById[id]; if (!el) return;
                var m = (liveById[id].stats && liveById[id].stats.minutes) || 0;
                if (!teamMax[el.team] || m > teamMax[el.team]) teamMax[el.team] = m;
            });
            function didNotPlay(slot) {
                var el = elementsById[slot.element]; if (!el) return false;
                var lv = liveById[slot.element];
                if (played(lv)) return false;
                return gwFinished || (teamMax[el.team] || 0) >= 90;
            }
            function canPlay(slot) { return played(liveById[slot.element]); }

            var starters = picks.filter(function (p) { return p.position <= 11; }).sort(function (a, b) { return a.position - b.position; });
            var bench = picks.filter(function (p) { return p.position > 11; }).sort(function (a, b) { return a.position - b.position; });
            var type = function (slot) { var e = elementsById[slot.element]; return e ? e.element_type : 3; };
            function validFormation(list) {
                var c = { 1: 0, 2: 0, 3: 0, 4: 0 };
                list.forEach(function (s) { c[type(s)]++; });
                return c[1] === 1 && c[2] >= 3 && c[3] >= 2 && c[4] >= 1;
            }
            var cur = starters.slice(), used = {};
            starters.forEach(function (st) {
                if (!didNotPlay(st)) return;
                for (var i = 0; i < bench.length; i++) {
                    var b = bench[i];
                    if (used[b.element] || !canPlay(b)) continue;
                    var isGkOut = type(st) === 1, isGkIn = type(b) === 1;
                    if (isGkOut !== isGkIn) continue;
                    var test = cur.map(function (s) { return s === st ? b : s; });
                    if (!validFormation(test)) continue;
                    cur = test; used[b.element] = true;
                    swaps.push({ out: st.element, inn: b.element });
                    return;
                }
            });
        } catch (e) { console.warn('[AutoSubs]', e); }
        return swaps;
    };

    /* يطبّق التبديلات: يرجع {starters, bench, inMap, outMap} */
    window.squadApplySubs = function (starters, bench, swaps) {
        var inMap = {}, outMap = {};
        swaps.forEach(function (s) { inMap[s.inn] = true; outMap[s.out] = true; });
        var allById = {};
        starters.concat(bench).forEach(function (p) { allById[p.element] = p; });
        var ns = [], nb = [];
        starters.forEach(function (p) {
            if (outMap[p.element]) {
                var sw = swaps.filter(function (s) { return s.out === p.element; })[0];
                var inc = allById[sw.inn];
                if (inc) ns.push(Object.assign({}, inc, { multiplier: 1, __in: true }));
                else ns.push(p);
            } else ns.push(p);
        });
        bench.forEach(function (p) {
            if (inMap[p.element]) {
                var sw = swaps.filter(function (s) { return s.inn === p.element; })[0];
                var out = allById[sw.out];
                if (out) nb.push(Object.assign({}, out, { multiplier: 0, __out: true }));
            } else nb.push(p);
        });
        return { starters: ns, bench: nb };
    };
})();
