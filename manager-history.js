/* manager-history.js — سجل نقاط المدير بكل جولة + رسم بياني (يُحقن في نافذة تشكيلة المدير) */
(function () {
    var CACHE = {};
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

    async function load(entry) {
        if (CACHE[entry] && Date.now() - CACHE[entry].t < 120000) return CACHE[entry].rows;
        if (!window.sbClient) return [];
        var q = await window.sbClient.from('manager_history').select('event, points, total_points, overall_rank')
            .eq('entry', entry).order('event', { ascending: true });
        var rows = (q && q.data) || [];
        CACHE[entry] = { t: Date.now(), rows: rows };
        return rows;
    }

    function chart(rows) {
        var W = 320, H = 120, P = 14;
        var pts = rows.map(function (r) { return r.points || 0; });
        var max = Math.max.apply(null, pts), min = Math.min.apply(null, pts);
        if (max === min) { max += 1; min -= 1; }
        var n = rows.length, step = n > 1 ? (W - P * 2) / (n - 1) : 0;
        function X(i) { return P + i * step; }
        function Y(v) { return H - P - ((v - min) / (max - min)) * (H - P * 2); }
        var d = pts.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' ');
        var area = d + ' L' + X(n - 1).toFixed(1) + ' ' + (H - P) + ' L' + X(0).toFixed(1) + ' ' + (H - P) + ' Z';
        var dots = pts.map(function (v, i) {
            var isMax = v === Math.max.apply(null, pts), isMin = v === Math.min.apply(null, pts);
            return '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="' + (isMax || isMin ? 4 : 2.4) + '" fill="' + (isMax ? '#34D399' : isMin ? '#F87171' : '#C4B5FD') + '"/>';
        }).join('');
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block">' +
            '<defs><linearGradient id="mhg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8B5CF6" stop-opacity=".45"/><stop offset="1" stop-color="#8B5CF6" stop-opacity="0"/></linearGradient></defs>' +
            '<path d="' + area + '" fill="url(#mhg)"/><path d="' + d + '" fill="none" stroke="#A78BFA" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' + dots + '</svg>';
    }

    function stat(label, val, sub) {
        return '<div style="flex:1;min-width:84px;background:rgba(124,58,237,.12);border:1px solid rgba(139,92,246,.3);border-radius:12px;padding:8px 6px;text-align:center">' +
            '<div style="font-size:10px;color:#9CA3AF;margin-bottom:2px">' + label + '</div>' +
            '<div style="font-size:17px;font-weight:900;color:#fff">' + val + '</div>' +
            (sub ? '<div style="font-size:10px;color:#A78BFA">' + sub + '</div>' : '') + '</div>';
    }

    window.tgMhAppend = async function (modal, entry) {
        try {
            var box = modal && modal.querySelector('.squad-modal-box');
            if (!box || !entry) return;
            var old = box.querySelector('.mh-block'); if (old) old.remove();
            var rows = await load(entry);
            if (!rows.length) return;
            var pts = rows.map(function (r) { return r.points || 0; });
            var best = rows.reduce(function (a, b) { return (b.points || 0) > (a.points || 0) ? b : a; });
            var worst = rows.reduce(function (a, b) { return (b.points || 0) < (a.points || 0) ? b : a; });
            var avg = Math.round(pts.reduce(function (a, b) { return a + b; }, 0) / pts.length);
            var last = rows[rows.length - 1];
            var el = document.createElement('div');
            el.className = 'mh-block';
            el.style.cssText = 'margin:10px 12px;padding:12px;border-radius:16px;background:rgba(20,18,30,.7);border:1px solid rgba(139,92,246,.28);direction:rtl';
            el.innerHTML =
                '<div style="font-weight:900;color:#C4B5FD;font-size:13px;margin-bottom:8px">📈 نقاطه بكل جولة</div>' + chart(rows) +
                '<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">' +
                    stat('الأفضل', best.points, 'GW' + best.event) + stat('الأسوأ', worst.points, 'GW' + worst.event) +
                    stat('المعدل', avg, rows.length + ' جولة') + stat('المجموع', last.total_points || '—', last.overall_rank ? '#' + Number(last.overall_rank).toLocaleString() : '') +
                '</div>';
            var title = box.querySelector('.squad-modal-title');
            if (title && title.nextSibling) box.insertBefore(el, title.nextSibling); else box.appendChild(el);
        } catch (e) { console.warn('[MH]', e); }
    };
})();
