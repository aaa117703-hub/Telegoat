/* =========================================================
   leagues-admin.js — إدارة دوريات الأندية (للأدمن فقط)
   كل دوري = فريق: اسم الفريق + ايدي الدوري بالفانتازي (14 عضو: 13 مدير + الأدمن)
   التخزين: site_locks → صف لكل دوري  section = 'lg::<الاسم>::<الايدي>'
========================================================= */
(function () {
    var PREFIX = 'lg::';
    window.tgLeagueOverrides = null;
    var rowsState = [];

    function sb() { return window.sbClient || null; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

    window.tgLoadLeagueOverrides = async function (force) {
        if (window.tgLeagueOverrides && !force) return window.tgLeagueOverrides;
        var out = [];
        try {
            var c = sb(); if (!c) return out;
            var r = await c.from('site_locks').select('section').like('section', PREFIX + '%');
            (r.data || []).forEach(function (row) {
                var p = String(row.section).slice(PREFIX.length).split('::');
                var id = parseInt(p[p.length - 1], 10);
                var name = decodeURIComponent(p.slice(0, -1).join('::'));
                if (name && id) out.push({ name: name, id: id });
            });
            window.tgLeagueOverrides = out;
        } catch (e) { console.warn('[Leagues] load failed', e); }
        return out;
    };

    function currentDefaults() {
        var list = [];
        if (typeof window.ccGetLeagueList === 'function') list = window.ccGetLeagueList();
        return list;
    }

    function css() {
        if (document.getElementById('lgStyle')) return;
        var s = document.createElement('style'); s.id = 'lgStyle';
        s.textContent =
            '.lg-modal{position:fixed;inset:0;background:#000b;z-index:99999;display:none;align-items:center;justify-content:center;padding:14px;direction:rtl}' +
            '.lg-modal.show{display:flex}' +
            '.lg-box{background:#17141f;border:1px solid #7C3AED66;border-radius:18px;width:100%;max-width:520px;max-height:88vh;display:flex;flex-direction:column;color:#fff;font-family:Cairo,Tajawal,sans-serif}' +
            '.lg-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid #ffffff14;font-weight:900;font-size:16px}' +
            '.lg-x{background:#ffffff14;border:0;color:#fff;border-radius:10px;width:34px;height:34px;font-size:16px;cursor:pointer}' +
            '.lg-body{padding:12px 14px;overflow:auto;flex:1}' +
            '.lg-hint{color:#a8a3b8;font-size:12px;font-weight:700;margin-bottom:10px;line-height:1.7}' +
            '.lg-row{display:flex;gap:8px;margin-bottom:8px;align-items:center}' +
            '.lg-row input{flex:1;min-width:0;background:#231f2f;border:1px solid #3a3350;color:#fff;border-radius:10px;padding:10px;font:700 14px Cairo,sans-serif;direction:ltr;text-align:left}' +
            '.lg-row input.lg-name{flex:1.3;direction:rtl;text-align:right}' +
            '.lg-del{background:#7f1d1d;border:0;color:#fff;border-radius:10px;width:36px;height:38px;cursor:pointer;font-size:15px}' +
            '.lg-foot{display:flex;gap:8px;padding:12px 14px;border-top:1px solid #ffffff14}' +
            '.lg-btn{flex:1;border:0;border-radius:12px;padding:12px;font:900 14px Cairo,sans-serif;color:#fff;cursor:pointer;background:#2c2640}' +
            '.lg-btn.pri{background:#7C3AED}' +
            '.lg-empty{text-align:center;color:#8d88a0;font-weight:800;padding:22px 0}';
        document.head.appendChild(s);
    }

    function toast(m, ok) { if (typeof showToast === 'function') showToast(m, ok !== false, 2200); else alert(m); }

    function renderRows() {
        var box = document.getElementById('lgRows'); if (!box) return;
        if (!rowsState.length) { box.innerHTML = '<div class="lg-empty">القائمة فارغة — اضغط "فتح قائمة جديدة"</div>'; return; }
        box.innerHTML = rowsState.map(function (r, i) {
            return '<div class="lg-row">' +
                '<input class="lg-name" placeholder="اسم الدوري = اسم الفريق" value="' + esc(r.name) + '" oninput="tgLgEdit(' + i + ',\'name\',this.value)">' +
                '<input inputmode="numeric" placeholder="ايدي الدوري" value="' + esc(r.id || '') + '" oninput="tgLgEdit(' + i + ',\'id\',this.value)">' +
                '<button class="lg-del" onclick="tgLgDel(' + i + ')">✕</button></div>';
        }).join('');
    }
    window.tgLgEdit = function (i, k, v) { if (rowsState[i]) rowsState[i][k] = v; };
    window.tgLgDel = function (i) { rowsState.splice(i, 1); renderRows(); };
    window.tgLgAdd = function () { rowsState.push({ name: '', id: '' }); renderRows(); var b = document.getElementById('lgRows'); if (b) b.scrollTop = b.scrollHeight; };

    window.tgLgSave = async function () {
        var c = sb(); if (!c) return toast('لا يوجد اتصال', false);
        var clean = [], seenN = {}, seenI = {};
        for (var i = 0; i < rowsState.length; i++) {
            var n = String(rowsState[i].name || '').trim(), id = parseInt(rowsState[i].id, 10);
            if (!n && !rowsState[i].id) continue;
            if (!n || !id) return toast('أكمل اسم الدوري وايديه بالسطر ' + (i + 1), false);
            if (seenN[n.toLowerCase()] || seenI[id]) return toast('اسم أو ايدي مكرر: ' + n, false);
            seenN[n.toLowerCase()] = true; seenI[id] = true;
            clean.push({ name: n, id: id });
        }
        try {
            var del = await c.from('site_locks').delete().like('section', PREFIX + '%');
            if (del.error) throw del.error;
            if (clean.length) {
                var ins = await c.from('site_locks').insert(clean.map(function (r) {
                    return { section: PREFIX + encodeURIComponent(r.name) + '::' + r.id, is_locked: true, updated_at: new Date().toISOString() };
                }));
                if (ins.error) throw ins.error;
            }
            window.tgLeagueOverrides = clean;
            try { localStorage.removeItem('cc_sync_ts_v2'); localStorage.removeItem('tg_clubs_sync_ts4'); } catch (e) {}
            toast('تم الحفظ — جاري تحديث المدراء', true);
            document.getElementById('lgModal').classList.remove('show');
            if (typeof window.ccApplyLeagueOverrides === 'function') window.ccApplyLeagueOverrides(clean);
            if (typeof window.ccSyncMembers === 'function') window.ccSyncMembers(true).then(function () { if (typeof window.ccRenderTeams === 'function') window.ccRenderTeams(); });
        } catch (e) { toast('فشل الحفظ: ' + (e.message || e), false); }
    };

    window.tgOpenLeaguesAdmin = async function () {
        if (typeof isAdmin === 'function' && !isAdmin()) return toast('للأدمن فقط', false);
        css();
        var m = document.getElementById('lgModal');
        if (!m) {
            m = document.createElement('div'); m.id = 'lgModal'; m.className = 'lg-modal';
            m.onclick = function (e) { if (e.target === m) m.classList.remove('show'); };
            m.innerHTML = '<div class="lg-box"><div class="lg-head"><span>إدارة الدوريات</span><button class="lg-x" onclick="document.getElementById(\'lgModal\').classList.remove(\'show\')">✕</button></div>' +
                '<div class="lg-body"><div class="lg-hint">كل سطر = فريق ودوريه بالفانتازي (14 عضو: 13 مدير + الأدمن). اسم الدوري لازم يطابق اسم الفريق. إذا الاسم جديد يُضاف فريق جديد.</div><div id="lgRows"></div></div>' +
                '<div class="lg-foot"><button class="lg-btn" onclick="tgLgAdd()">+ فتح قائمة جديدة</button><button class="lg-btn pri" onclick="tgLgSave()">حفظ</button></div></div>';
            document.body.appendChild(m);
        }
        var saved = await window.tgLoadLeagueOverrides(true);
        var base = currentDefaults();
        var map = {}; base.forEach(function (b) { map[b.name] = { name: b.name, id: b.id }; });
        saved.forEach(function (s) { map[s.name] = { name: s.name, id: s.id }; });
        rowsState = Object.keys(map).map(function (k) { return map[k]; });
        renderRows();
        m.classList.add('show');
    };
})();
