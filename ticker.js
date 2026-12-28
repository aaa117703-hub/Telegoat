/* =========================================================
   ticker.js — شريط الأخبار المتحرك أعلى الشاشة
   التخزين: جدول site_locks (القسم 'ticker::{json}', is_locked = مفعّل)
========================================================= */
(function () {
    var PREFIX = 'ticker::';
    var ICONS = {
        bolt:   { ph: '⚡',      label: 'برق',   color: '#FACC15', anim: 'tk-flash' },
        x:      { ph: '❌',       label: 'خطأ',   color: '#F87171', anim: 'tk-shake' },
        check:  { ph: '✅',   label: 'تم',    color: '#4ADE80', anim: 'tk-pop' },
        warn:   { ph: '⚠️',        label: 'تنبيه', color: '#FB923C', anim: 'tk-blink' },
        bell:   { ph: '🔔',   label: 'جرس',   color: '#60A5FA', anim: 'tk-ring' },
        fire:   { ph: '🔥',           label: 'نار',   color: '#F97316', anim: 'tk-flash' },
        ball:   { ph: '⚽',    label: 'كرة',   color: '#E5E7EB', anim: 'tk-spin' },
        trophy: { ph: '🏆',         label: 'كأس',   color: '#FBBF24', anim: 'tk-pop' },
        mega:   { ph: '📢',      label: 'إعلان', color: '#C084FC', anim: 'tk-shake' }
    };
    var state = { text: '', enabled: false };

    function css() {
        if (document.getElementById('tkStyle')) return;
        var s = document.createElement('style'); s.id = 'tkStyle';
        s.textContent =
        '#tkBar{position:absolute;bottom:0;left:0;right:0;border-radius:0;border:0;border-top:1px solid #8B5CF688;z-index:5;display:none;direction:rtl;min-height:36px;padding:6px 12px;box-sizing:border-box;align-items:center;justify-content:center;text-align:center;background:rgba(20,20,22,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}' +
        '#tkBar.on{display:flex}' +
        '#tkHost #tkBar{position:static;border:1px solid #8B5CF688;border-radius:12px;margin:8px 0 0}' +
        '.tk-item{display:block;direction:rtl;unicode-bidi:isolate;color:#F5F3FF;font:700 13px/1.6 Cairo,Tajawal,sans-serif;transition:opacity .35s}' +
        '.tk-item.out{opacity:0}' +
        '.tk-ic{display:inline-block;vertical-align:middle;font-size:17px;line-height:1;margin:0 3px}' +
        '.tk-urgent{display:inline-block;vertical-align:middle;background:#DC2626;color:#fff;padding:1px 8px;border-radius:6px;font:900 11px Cairo,sans-serif;line-height:1.6;margin:0 3px;animation:tkUrg 1s ease-in-out infinite;box-shadow:0 0 10px #DC262699}' +
        '@keyframes tkScroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}' +
        '@keyframes tkUrg{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.55;transform:scale(1.08)}}' +
        '@keyframes tk-flash{0%,100%{opacity:1;filter:drop-shadow(0 0 6px currentColor)}50%{opacity:.4;filter:none}}' +
        '@keyframes tk-shake{0%,100%{transform:rotate(0)}25%{transform:rotate(-14deg)}75%{transform:rotate(14deg)}}' +
        '@keyframes tk-pop{0%,100%{transform:scale(1)}50%{transform:scale(1.3)}}' +
        '@keyframes tk-blink{0%,49%{opacity:1}50%,100%{opacity:.2}}' +
        '@keyframes tk-ring{0%,100%{transform:rotate(0)}10%{transform:rotate(18deg)}20%{transform:rotate(-18deg)}30%{transform:rotate(12deg)}40%{transform:rotate(-12deg)}50%{transform:rotate(0)}}' +
        '@keyframes tk-spin{to{transform:rotate(360deg)}}' +
        '.tk-ic i{display:inline-block;animation:1.1s ease-in-out infinite}' +
        '.tk-ic.tk-flash i{animation-name:tk-flash}.tk-ic.tk-shake i{animation-name:tk-shake}.tk-ic.tk-pop i{animation-name:tk-pop}.tk-ic.tk-blink i{animation-name:tk-blink}.tk-ic.tk-ring i{animation-name:tk-ring;animation-duration:1.8s}.tk-ic.tk-spin i{animation-name:tk-spin;animation-duration:2.4s;animation-timing-function:linear}' +
        /* واجهة الإعدادات */
        '.tk-set textarea{width:100%;min-height:110px;background:#2a2a2c;color:#fff;border:1px solid #444;border-radius:12px;padding:10px;font:600 14px Cairo,sans-serif;direction:rtl;box-sizing:border-box}' +
        '.tk-chips{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}' +
        '.tk-chip{display:inline-flex;align-items:center;gap:5px;background:#2f2f31;border:1px solid #444;color:#eee;border-radius:10px;padding:6px 10px;font:700 12px Cairo,sans-serif;cursor:pointer}' +
        '.tk-chip:active{transform:scale(.95)}' +
        '.tk-row{display:flex;gap:8px;margin-top:10px}.tk-row button{flex:1}' +
        '.tk-sw{display:flex;align-items:center;justify-content:space-between;background:#2a2a2c;border-radius:12px;padding:12px;margin-bottom:10px;color:#fff;font:700 14px Cairo,sans-serif}' +
        '.tk-sw input{width:22px;height:22px;accent-color:#C8A95F}' +
        '.tk-hint{color:#999;font:600 11px Cairo,sans-serif;margin-top:6px;line-height:1.6}';
        document.head.appendChild(s);
    }

    function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

    function iconHtml(k) {
        if (k === 'urgent') return '<span class="tk-urgent">عاجل</span>';
        var d = ICONS[k]; if (!d) return '';
        return '<span class="tk-ic ' + d.anim + '" style="color:' + d.color + '"><i>' + d.ph + '</i></span>';
    }


    var TEAMS = [
        ['#EF3B3B', 'أرسنال|ارسنال|Arsenal'], ['#B5446E', 'أستون فيلا|استون فيلا|Aston Villa'],
        ['#E5483F', 'بورنموث|Bournemouth'], ['#EF4444', 'برينتفورد|Brentford'],
        ['#4DA3FF', 'برايتون|Brighton'], ['#3B82F6', 'تشيلسي|Chelsea'],
        ['#5CC8F2', 'كوفنتري|Coventry'], ['#4F7BFF', 'كريستال بالاس|بالاس|Crystal Palace'],
        ['#3B82F6', 'إيفرتون|ايفرتون|Everton'], ['#E5E7EB', 'فولهام|Fulham'],
        ['#FB923C', 'هل سيتي|Hull'], ['#60A5FA', 'إبسويتش|ابسويتش|Ipswich'],
        ['#FACC15', 'ليدز|Leeds'], ['#EF4444', 'ليفربول|Liverpool'],
        ['#7CC7F4', 'مان سيتي|مانشستر سيتي|Man City'], ['#F04545', 'مان يونايتد|مانشستر يونايتد|Man Utd|Man United'],
        ['#E5E7EB', 'نيوكاسل|Newcastle'], ['#F04545', 'نوتنغهام|نوتنجهام|Nott.?m Forest|Forest'],
        ['#EF4444', 'سندرلاند|Sunderland'], ['#E5E7EB', 'توتنهام|توتنام|Spurs|Tottenham']
    ];
    var AR = '\\u0600-\\u06FF';
    var TEAM_RES = TEAMS.map(function (t) {
        var stem = t[1];
        return [t[0], new RegExp('(^|[^' + AR + 'A-Za-z])([وفبك]?)((?:ال|لل)?(?:' + stem + ')(?:ية|ي|ا|ة|اني|ان|يا|ن)?(?:ين|ون)?)(?![' + AR + 'A-Za-z])', 'gi')];
    });
    function colorTeams(t) {
        TEAM_RES.forEach(function (p) {
            t = t.replace(p[1], function (m, pre, pf, w) { return pre + pf + '<span style="color:' + p[0] + ';font-weight:900">' + w + '</span>'; });
        });
        return t;
    }

    function lineHtml(line) {
        var out = esc(line).split(/(\[\w+\])/).map(function (seg) { return /^\[\w+\]$/.test(seg) ? seg : colorTeams(seg); }).join('').replace(/\[(\w+)\]/g, function (m, k) { return (k === 'urgent' || ICONS[k]) ? iconHtml(k) : m; });
        return '<span class="tk-item">' + out + '</span>';
    }

    function render() {
        css();
        var bar = document.getElementById('tkBar');
        if (!bar) {
            bar = document.createElement('div'); bar.id = 'tkBar';
            var host = document.getElementById('tkHost');
            var car = host ? null : document.getElementById('textCarousel');
            if (host) { host.appendChild(bar); bar.addEventListener('click', function (e) { e.stopPropagation(); }); }
            else if (car) { if (getComputedStyle(car).position === 'static') car.style.position = 'relative'; car.appendChild(bar); bar.addEventListener('click', function (e) { e.stopPropagation(); }); }
            else { var after = document.getElementById('splashScreen'); document.body.insertBefore(bar, after ? after.nextSibling : document.body.firstChild); }
        }
        var lines = (state.text || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
        if (!state.enabled || !lines.length) { bar.className = ''; bar.innerHTML = ''; return; }
        var idx = 0;
        function show() { bar.innerHTML = lineHtml(lines[idx % lines.length]); }
        show();
        if (window.__tkTimer) clearInterval(window.__tkTimer);
        if (lines.length > 1) window.__tkTimer = setInterval(function () {
            var it = bar.firstChild; if (it) it.classList.add('out');
            setTimeout(function () { idx++; show(); }, 350);
        }, 4500);
        bar.className = 'on';
    }

    function parse(rows) {
        var r = (rows || []).filter(function (x) { return String(x.section).indexOf(PREFIX) === 0; })[0];
        if (!r) return { text: '', enabled: false };
        try { var o = JSON.parse(decodeURIComponent(r.section.slice(PREFIX.length))); return { text: o.t || '', enabled: r.is_locked === true }; }
        catch (e) { return { text: '', enabled: false }; }
    }

    async function load() {
        if (!window.sbClient) return;
        try {
            var res = await window.sbClient.from('site_locks').select('section, is_locked').like('section', PREFIX + '%');
            if (res.error) return;
            state = parse(res.data); render(); try { window.dispatchEvent(new CustomEvent('tk:loaded', { detail: state })); } catch (e) {}
        } catch (e) {}
    }

    window.__tkLoad = load;

    async function save(text, enabled) {
        var sb = window.sbClient; if (!sb) return false;
        var del = await sb.from('site_locks').delete().like('section', PREFIX + '%');
        if (del.error) return false;
        var ins = await sb.from('site_locks').insert({ section: PREFIX + encodeURIComponent(JSON.stringify({ t: text })), is_locked: !!enabled, updated_at: new Date().toISOString() });
        if (ins.error) return false;
        state = { text: text, enabled: !!enabled }; render();
        return true;
    }

    window.openSettingsTicker = function () {
        css();
        var body = document.getElementById('settingsBody'); if (!body) return;
        if (typeof restoreSettingsContent === 'function') restoreSettingsContent();
        var chips = '<button class="tk-chip" data-k="urgent"><span class="tk-urgent">عاجل</span></button>';
        Object.keys(ICONS).forEach(function (k) { chips += '<button class="tk-chip" data-k="' + k + '">' + iconHtml(k) + ICONS[k].label + '</button>'; });
        body.innerHTML =
            '<button class="settings-item settings-back" onclick="openSettingsMain()"><span class="si-icon">→</span><span class="si-label">رجوع</span></button>' +
            '<div class="tk-set">' +
            '<label class="tk-sw"><span>تشغيل الشريط</span><input type="checkbox" id="tkEn"' + (state.enabled ? ' checked' : '') + '></label>' +
            '<textarea id="tkTxt" placeholder="اكتب الخبر... كل سطر خبر منفصل">' + esc(state.text) + '</textarea>' +
            '<div class="tk-hint">اضغط رمزاً لإدراجه داخل النص (مثال: [urgent] نص الخبر). كل سطر خبر.</div>' +
            '<div class="tk-chips" id="tkChips">' + chips + '</div>' +
            '<div class="tk-row"><button class="settings-item" id="tkSave"><span class="si-label">حفظ</span></button><button class="settings-item" id="tkClear"><span class="si-label">مسح وإيقاف</span></button></div>' +
            '</div>';
        var ta = document.getElementById('tkTxt');
        document.getElementById('tkChips').addEventListener('click', function (e) {
            var b = e.target.closest('.tk-chip'); if (!b) return;
            var tok = '[' + b.getAttribute('data-k') + '] ', s = ta.selectionStart || ta.value.length;
            ta.value = ta.value.slice(0, s) + tok + ta.value.slice(ta.selectionEnd || s); ta.focus();
            ta.selectionStart = ta.selectionEnd = s + tok.length;
        });
        document.getElementById('tkSave').onclick = async function () {
            var ok = await save(ta.value, document.getElementById('tkEn').checked);
            if (typeof showToast === 'function') showToast(ok ? 'تم الحفظ' : 'تعذّر الحفظ', ok, 2000);
        };
        document.getElementById('tkClear').onclick = async function () {
            var ok = await save('', false); ta.value = ''; document.getElementById('tkEn').checked = false;
            if (typeof showToast === 'function') showToast(ok ? 'تم الإيقاف' : 'تعذّر', ok, 2000);
        };
    };

    window.__tkSet = function (t, e) { state = { text: t, enabled: e }; render(); };
    function init() { css(); render(); var t = setInterval(function () { if (window.sbClient) { clearInterval(t); load(); setInterval(load, 60000); } }, 400); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
