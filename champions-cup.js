/* =========================================================
   champions-cup.js — v25 (Fixed ccState Scope Bug + UI Bug)
========================================================= */

(function(){
'use strict';

var CC_LEAGUES = Object.assign({}, window.TG_LEAGUE_MAP);

var CC_TEAM_NAMES = {
    'ARS': 'Arsenal', 'AVL': 'Aston Villa', 'BOU': 'Bournemouth',
    'BRE': 'Brentford', 'BHA': 'Brighton', 'CHE': 'Chelsea',
    'COV': 'Coventry City', 'CRY': 'Crystal Palace', 'EVE': 'Everton',
    'FUL': 'Fulham', 'HUL': 'Hull City', 'IPS': 'Ipswich Town',
    'LEE': 'Leeds United', 'LIV': 'Liverpool', 'MCI': 'Man City',
    'MUN': 'Man Utd', 'NEW': 'Newcastle', 'NOT': 'Nottingham Forest',
    'SUN': 'Sunderland', 'TOT': 'Spurs'
};

var FPL_TO_LOCAL_TEAM = {
    'Arsenal': 'Arsenal', 'Aston Villa': 'Aston Villa', 'Bournemouth': 'Bournemouth',
    'Brentford': 'Brentford', 'Brighton': 'Brighton', 'Chelsea': 'Chelsea',
    'Coventry': 'Coventry City', 'Crystal Palace': 'Crystal Palace', 'Everton': 'Everton',
    'Fulham': 'Fulham', 'Hull': 'Hull City', 'Ipswich': 'Ipswich Town',
    'Leeds': 'Leeds United', 'Liverpool': 'Liverpool', 'Man City': 'Man City',
    'Man Utd': 'Man Utd', 'Newcastle': 'Newcastle', "Nott'm Forest": 'Nottingham Forest',
    'Sunderland': 'Sunderland', 'Spurs': 'Spurs'
};

var CC_TEAMS_LIST = Object.keys(CC_LEAGUES);
var CC_WORKER = 'https://fpl-api.aaa117703.workers.dev';
var CC_SYNC_INTERVAL = 24 * 60 * 60 * 1000;

var CC_TOP_6 = ['ARS', 'MCI', 'MUN', 'LIV', 'CHE', 'TOT'];
var CC_PROMOTED = ['COV', 'HUL', 'LEE'];
var CC_ADMIN_ID = 2984723;

var CC_PINS = {
    'ARS': '2152', 'AVL': '2882', 'BOU': '2132', 'BRE': '2992', 'BHA': '2862',
    'CHE': '2982', 'COV': '2792', 'CRY': '2732', 'EVE': '2092', 'FUL': '2112',
    'HUL': '2412', 'IPS': '2702', 'LEE': '2752', 'LIV': '2362', 'MCI': '2452',
    'MUN': '2562', 'NEW': '2812', 'NOT': '2512', 'SUN': '2442', 'TOT': '2722'
};

var ccState = {
    members: {},
    currentRound: 1,
    loading: false,
    syncTimer: null,
    fplData: null,
    _currentEdit: null,
    _bonusStep: 0,
    _recentGWsPoints: {},
    _recentGWsRound: 0, 
    _cachedMembers: null,
    _currentGWPoints: 0
};


/* ========== دوريات مخصصة من الأدمن (leagues-admin.js) ========== */
window.ccGetLeagueList = function() {
    return CC_TEAMS_LIST.map(function(c) { return { name: CC_TEAM_NAMES[c] || c, id: CC_LEAGUES[c] }; });
};
window.ccApplyLeagueOverrides = function(list) {
    (list || []).forEach(function(o) {
        var code = null;
        Object.keys(CC_TEAM_NAMES).forEach(function(c) { if (String(CC_TEAM_NAMES[c]).toLowerCase() === String(o.name).toLowerCase()) code = c; });
        if (!code) {
            var base = ('X' + String(o.name).replace(/[^A-Za-z0-9]/g, '').toUpperCase()).slice(0, 4) || 'XNEW', k = 0;
            code = base;
            while (CC_LEAGUES[code]) { k++; code = base.slice(0, 3) + k; }
            CC_TEAM_NAMES[code] = o.name;
            CC_TEAMS_LIST.push(code);
            var h = 0; for (var i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) % 1000;
            CC_PINS[code] = '2' + String(h).padStart(2, '0') + '2';
            if (CC_PINS[code].length !== 4) CC_PINS[code] = '2' + String(h % 100).padStart(2, '0') + '2';
        }
        CC_LEAGUES[code] = o.id;
    });
};

/* ========== HELPERS ========== */
function ccLog() { var args = Array.prototype.slice.call(arguments); args.unshift('[CC]'); console.log.apply(console, args); }
function ccGetSb() { return window.sbClient || null; }
function ccEscapeHTML(s) { return String(s || '').replace(/[&<>"']/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function ccFetch(url, timeout) { timeout = timeout || 15000; if (typeof fetchWithTimeout === 'function') return fetchWithTimeout(url, {}, timeout); return fetch(url); }

async function ccFetchFplBootstrap() {
    if (ccState.fplData) return ccState.fplData;
    try {
        var res = await ccFetch(CC_WORKER + '/?type=current');
        if (res.ok) {
            var j = await res.json();
            var d = (j && Array.isArray(j.elements)) ? j : (j && j.data && Array.isArray(j.data.elements) ? j.data : null);
            if (d) { ccState.fplData = d; return d; }
            ccLog('Bootstrap bad shape', Object.keys(j || {}));
        }
    } catch(e) { ccLog('Bootstrap fail', e); }
    try {
        if (typeof window.fplDbGetData === 'function') {
            var c = window.fplDbGetData();
            if (c && Array.isArray(c.elements)) { ccState.fplData = c; return c; }
        }
    } catch(e) {}
    return null;
}

/* ========== DEADLINE LOGIC ========== */
function ccIsDeadlinePassed(round) {
    if (!ccState.fplData || !ccState.fplData.events) return false;
    var event = ccState.fplData.events.find(function(e) { return e.id === round; });
    if (!event || !event.deadline_time) return false;
    var deadline = new Date(event.deadline_time);
    return new Date() > deadline;
}

function ccRenderDeadlineBar(round) {
    if (!ccState.fplData || !ccState.fplData.events) return '';
    var event = ccState.fplData.events.find(function(e) { return e.id === round; });
    if (!event || !event.deadline_time) return '';
    
    var deadline = new Date(event.deadline_time);
    var now = new Date();
    
    if (now > deadline) {
        return '<div class="cc-deadline-bar locked">🔒 انتهى وقت التعديل لهذه الجولة</div>';
    }
    
    var diff = deadline - now;
    var days = Math.floor(diff / (1000 * 60 * 60 * 24));
    var hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    var mins = Math.floor((diff / 1000 / 60) % 60);
    
    var timeStr = '';
    if (days > 0) timeStr += days + ' يوم و ';
    if (hours > 0 || days > 0) timeStr += hours + ' ساعة و ';
    timeStr += mins + ' دقيقة';
    
    var formattedDate = deadline.toLocaleString('ar-EG', { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: true });
    
    return '<div class="cc-deadline-bar open">⏳ متبقي ' + timeStr + ' (الديدلاين: ' + formattedDate + ')</div>';
}

/* ========== FETCH LAST 5 GWs ========== */
async function ccFetchLast5GWs(currentGW) {
    if (ccState._recentGWsRound === currentGW && ccState._recentGWsPoints && Object.keys(ccState._recentGWsPoints).length > 0) {
        return ccState._recentGWsPoints;
    }
    
    ccState._recentGWsPoints = {}; 
    ccState._recentGWsRound = currentGW;

    var pointsMap = {}; 
    var startGW = Math.max(1, currentGW - 5); 
    var promises = [];
    
    for (let gw = startGW; gw < currentGW; gw++) {
        promises.push(
            ccFetch(CC_WORKER + '/?type=live&gw=' + gw)
            .then(function(r) { return r.ok ? r.json() : null; })
            .then(function(data) { return { gw: gw, data: data }; })
            .catch(function() { return { gw: gw, data: null }; })
        );
    }
    
    var results = await Promise.all(promises);
    
    results.forEach(function(res) {
        if (!res.data || !res.data.elements) return;
        res.data.elements.forEach(function(el) {
            if (!pointsMap[el.id]) pointsMap[el.id] = {};
            pointsMap[el.id][res.gw] = el.stats ? (el.stats.total_points || 0) : 0;
        });
    });
    
    ccState._recentGWsPoints = pointsMap; 
    return pointsMap;
}

/* ========== CALCULATE CURRENT TEAM POINTS ========== */
async function ccCalculateTeamCurrentPoints(teamCode, squad) {
    var round = ccState.currentRound;
    var fplData = await ccFetchFplBootstrap();
    if (!fplData) return 0;
    var liveRes = await ccFetch(CC_WORKER + '/?type=live&gw=' + round);
    var liveData = liveRes.ok ? await liveRes.json() : null;
    if (!liveData) return 0;

    var liveMap = {};
    liveData.elements.forEach(function(el) { liveMap[el.id] = el.stats.total_points || 0; });

    if (!squad || !squad.starters) return 0;

    var teamScore = 0;
    var fetchPromises = [];

    for (var i = 0; i < squad.starters.length; i++) {
        var entryId = squad.starters[i];
        if (!entryId) continue;
        fetchPromises.push(ccFetch(CC_WORKER + '/?type=picks&entry=' + entryId + '&gw=' + round).then(function(r) { return r.ok ? r.json() : null; }).then(function(data) { return { entryId: entryId, picks: data ? data.picks : null }; }));
    }

    var picksResults = await Promise.all(fetchPromises);
    var picksMap = {};
    picksResults.forEach(function(res) { if(res && res.picks) picksMap[res.entryId] = res.picks; });

    for (var i = 0; i < squad.starters.length; i++) {
        var entryId = squad.starters[i];
        if (!entryId) continue;
        var picks = picksMap[entryId];
        if (!picks) continue;
        var starters = picks.filter(function(p) { return p.position <= 11; });
        var cap = starters.find(function(p) { return p.is_captain; });
        var vc = starters.find(function(p) { return p.is_vice_captain; });
        var targetCapId = cap ? cap.element : (vc ? vc.element : null);
        if (cap && liveData.elements.find(function(e) { return e.id === cap.element; })?.stats.minutes === 0 && vc) { targetCapId = vc.element; }
        starters.forEach(function(p) {
            var pts = liveMap[p.element] || 0; teamScore += pts;
            if (p.element === targetCapId) teamScore += pts;
        });
    }

    if (squad.bonus) {
        squad.bonus.forEach(function(bonusId) { teamScore += (liveMap[bonusId] || 0); });
    }
    return teamScore;
}

/* ========== AUTO UPDATE MAIN FIXTURES ========== */
/* جلب تشكيلة مدير مع إعادة محاولة (حدود FPL / أخطاء الشبكة) */
async function ccPicksRetry(entryId, round) {
    for (var t = 0; t < 3; t++) {
        try {
            var r = await ccFetch(CC_WORKER + '/?type=picks&entry=' + entryId + '&gw=' + round);
            if (r.ok) { var d = await r.json(); if (d && d.picks) return { entryId: entryId, picks: d.picks }; }
        } catch (e) {}
        await new Promise(function(res) { setTimeout(res, 700 * (t + 1)); });
    }
    return { entryId: entryId, picks: null };
}

async function ccUpdateMainFixtures(isForced, roundOverride) {
    var round = roundOverride || ccState.currentRound;
    var fplData = await ccFetchFplBootstrap();
    if (!fplData) return {};
    var liveRes = await ccFetch(CC_WORKER + '/?type=live&gw=' + round);
    var liveData = liveRes.ok ? await liveRes.json() : null;
    if (!liveData) return {};

    var liveMap = {};
    liveData.elements.forEach(function(el) { liveMap[el.id] = el.stats.total_points || 0; });

    var sb = ccGetSb();
    var { data: squads } = await sb.from('champions_cup_squads').select('*').eq('round', round);
    if (!squads || squads.length === 0) return {};

    var scores = {}; var fetchPromises = [];
    squads.forEach(function(sq) {
        if (!sq.starters || sq.starters.length === 0) { scores[sq.team] = 0; return; }
        sq.starters.forEach(function(entryId) {
            if (!entryId) return; 
            fetchPromises.push(ccPicksRetry(entryId, round));
        });
    });
    var picksResults = await Promise.all(fetchPromises);
    var picksMap = {};
    picksResults.forEach(function(res) { if(res && res.picks) picksMap[res.entryId] = res.picks; });

    squads.forEach(function(sq) {
        if (scores[sq.team] === 0) return;
        var teamScore = 0;
        /* إذا فشل جلب تشكيلة أي مدير لا نسجّل نتيجة هذا الفريق (كان يُسجَّل صفر خطأً) */
        var incomplete = sq.starters.some(function(entryId) { return entryId && !picksMap[entryId]; });
        if (incomplete) { delete scores[sq.team]; ccState._incompleteTeams = (ccState._incompleteTeams || []).concat([sq.team]); return; }
        sq.starters.forEach(function(entryId) {
            if (!entryId) return;
            var picks = picksMap[entryId]; if (!picks) return;
            var starters = picks.filter(function(p) { return p.position <= 11; });
            var cap = starters.find(function(p) { return p.is_captain; });
            var vc = starters.find(function(p) { return p.is_vice_captain; });
            var targetCapId = cap ? cap.element : (vc ? vc.element : null);
            if (cap && liveData.elements.find(function(e) { return e.id === cap.element; })?.stats.minutes === 0 && vc) { targetCapId = vc.element; }
            starters.forEach(function(p) {
                var pts = liveMap[p.element] || 0; teamScore += pts;
                if (p.element === targetCapId) teamScore += pts;
            });
        });
        if (sq.bonus && sq.bonus.length > 0) { sq.bonus.forEach(function(bonusId) { teamScore += (liveMap[bonusId] || 0); }); }
        scores[sq.team] = teamScore;
    });

    var matches = (typeof matchweeks !== 'undefined' && matchweeks[round]) ? matchweeks[round] : [];
    var updated = false; var rows = [];

    matches.forEach(function(m, idx) {
        var home = m[0], away = m[1];
        if (scores[home] !== undefined && scores[away] !== undefined) {
            scoresStorage['r' + round + '_m' + idx + '_home'] = scores[home];
            scoresStorage['r' + round + '_m' + idx + '_away'] = scores[away];
            updated = true;
            rows.push({ round: String(round), home_team: home, away_team: away, home_score: scores[home], away_score: scores[away], created_at: Date.now() });
        }
    });

    if (updated) {
        localStorage.setItem('fpl_scores', JSON.stringify(scoresStorage));
        if (typeof renderFixtures === 'function') renderFixtures();
        if (typeof renderStandings === 'function') renderStandings();
        if (window.sbClient) {
            try {
                /* نحذف فقط صفوف المباريات التي أعدنا حسابها (حتى لا نمسح نتائج سليمة) */
                await window.sbResults.from('match_results').delete().eq('round', String(round)).in('home_team', rows.map(function(x) { return x.home_team; }));
                if (rows.length > 0) await window.sbResults.from('match_results').insert(rows);
                if (isForced && typeof showToast === 'function') showToast('تم تحديث الجدول بنجاح!', true);
            } catch (e) { if (isForced && typeof showToast === 'function') showToast('فشل تحديث الجدول: ' + e.message, false); }
        }
    }
    return scores;
}
window.ccForceSync = function() { if (typeof showToast === 'function') showToast('جاري تحديث الجدول...', false); ccUpdateMainFixtures(true); };

/* ========== TEAM STATS CALCULATOR ========== */
function ccGetTeamStats(teamCode) {
    var stats = { pts: 0, w: 0, d: 0, l: 0, played: 0 };
    if (typeof matchweeks === 'undefined' || typeof scoresStorage === 'undefined') return stats;
    for (var r = 1; r <= ccState.currentRound; r++) {
        var matches = matchweeks[r] || [];
        for (var i = 0; i < matches.length; i++) {
            var m = matches[i];
            if (m[0] === teamCode || m[1] === teamCode) {
                var hScore = scoresStorage['r' + r + '_m' + i + '_home'];
                var aScore = scoresStorage['r' + r + '_m' + i + '_away'];
                if (hScore !== undefined && aScore !== undefined && hScore !== '' && aScore !== '') {
                    hScore = Number(hScore); aScore = Number(aScore); stats.played++;
                    if (m[0] === teamCode) {
                        if (hScore > aScore) { stats.w++; stats.pts += 3; }
                        else if (hScore < aScore) { stats.l++; }
                        else { stats.d++; stats.pts += 1; }
                    } else {
                        if (aScore > hScore) { stats.w++; stats.pts += 3; }
                        else if (aScore < hScore) { stats.l++; }
                        else { stats.d++; stats.pts += 1; }
                    }
                }
            }
        }
    }
    return stats;
}

/* ========== PIN & EDITOR LOGIC ========== */
async function ccPromptPin(teamCode) {
    if (ccIsDeadlinePassed(ccState.currentRound)) {
        if (typeof showToast === 'function') showToast('انتهى وقت التعديل لهذه الجولة!', false);
        return;
    }
    if (typeof isAdmin === 'function' && isAdmin()) {
        ccOpenSquadEditor(teamCode);
        return;
    }
    var teamName = CC_TEAM_NAMES[teamCode] || teamCode;
    var pin = prompt('أدخل رمز ' + teamName + ':');
    if (pin === null) return;

    var realPin = null;
    var sb = ccGetSb();
    if (sb) {
        try {
            var { data } = await sb.from('champions_cup_pins').select('pin').eq('team', teamCode).maybeSingle();
            /* الرموز المحلية هي المعتمدة (2xx2) */
        } catch(e) {}
    }
    realPin = CC_PINS[teamCode];

    if (String(pin) !== String(realPin)) {
        if (typeof showToast === 'function') showToast('الرمز غلط', false);
        return;
    }
    ccOpenSquadEditor(teamCode);
}



/* مديرو النادي الحاليون مباشرة من دوريه (13 مدير) — طلب واحد عند فتح النادي */
async function ccRefreshTeamMembers(teamCode) {
    try {
        var res = await Promise.race([ccFetch(CC_WORKER + '/?type=league&id=' + CC_LEAGUES[teamCode], 8000), new Promise(function(r) { setTimeout(function() { r(null); }, 6000); })]);
        if (!res) return false;
        if (!res.ok) return false;
        var j = await res.json();
        var d = (j && j.data && !Array.isArray(j.data) && j.data.standings) ? j.data : j;
        if (!(d && d.standings && d.standings.results)) return false;
        var adminE = (d.league && d.league.admin_entry) || null;
        var live = {};
        function add(m) { if (m && m.entry !== CC_ADMIN_ID && m.entry !== adminE) live[m.entry] = { entry_id: m.entry, player_name: m.player_name, entry_name: m.entry_name, total: m.total || 0, event_total: m.event_total || 0, teams: [teamCode] }; }
        d.standings.results.forEach(add);
        ((d.new_entries && d.new_entries.results) || []).forEach(add);
        var arr = Object.keys(live).map(function(k) { return live[k]; });
        if (arr.length === 0) return false;
        var cache = (ccState._cachedMembers || []).filter(function(m) { return !(m.teams && m.teams.indexOf(teamCode) !== -1) && !live[m.entry_id]; });
        ccState._cachedMembers = cache.concat(arr);
        return true;
    } catch (e) { return false; }
}

/* ========== AUTO SQUAD + SWAP ========== */
function ccTeamMembersOf(allMembers, teamCode) {
    return (allMembers || []).filter(function(m) { return m.teams && m.teams.indexOf(teamCode) !== -1; });
}
function ccAutoSquad(teamCode, allMembers, squad) {
    var tm = ccTeamMembersOf(allMembers, teamCode), valid = {};
    tm.forEach(function(m) { valid[m.entry_id] = m; });
    var starters = ((squad && squad.starters) || []).slice(0, 11).map(function(id) { return valid[id] ? id : null; });
    var bench = ((squad && squad.bench) || []).slice(0, 2).map(function(id) { return valid[id] ? id : null; });
    while (starters.length < 11) starters.push(null);
    while (bench.length < 2) bench.push(null);
    var used = {};
    starters.concat(bench).forEach(function(id) { if (id) used[id] = true; });
    var rest = tm.filter(function(m) { return !used[m.entry_id]; }).sort(function(a, b) { return (b.total || 0) - (a.total || 0); });
    var r = 0;
    for (var i = 0; i < 11 && r < rest.length; i++) { if (!starters[i]) starters[i] = rest[r++].entry_id; }
    for (var k = 0; k < 2 && r < rest.length; k++) { if (!bench[k]) bench[k] = rest[r++].entry_id; }
    var bonus = ((squad && squad.bonus) || []).slice();
    return { starters: starters, bench: bench, bonus: bonus, auto: !squad };
}
window.ccSwapTap = function(kind, idx, teamCode) {
    var e = ccState._currentEdit; if (!e) return;
    var sel = ccState._swapSel;
    if (!sel) { ccState._swapSel = { kind: kind, idx: idx }; }
    else if (sel.kind === kind && sel.idx === idx) { ccState._swapSel = null; }
    else {
        var a = e[sel.kind], b = e[kind], t = a[sel.idx];
        a[sel.idx] = b[idx]; b[idx] = t;
        ccState._swapSel = null;
    }
    ccRenderPitchUI(teamCode, ccState._cachedMembers, null, true, ccState._currentGWPoints);
};

/* ========== RENDER FUNCTIONS ========== */
async function ccRenderTeamsGrid() {
    var container = document.getElementById('ccTeamsGrid');
    if (!container) return;
    container.innerHTML = '<div class="cc-loading">جارٍ تحميل الأندية...</div>';
    var sb = ccGetSb();
    var { data: members } = await sb.from('champions_cup_members').select('*');
    
    ccState._cachedMembers = members || []; 
    
    var byTeam = {};
    CC_TEAMS_LIST.forEach(function(t) { byTeam[t] = []; });
    (members || []).forEach(function(m) { (m.teams || []).forEach(function(t) { if (byTeam[t]) byTeam[t].push(m); }); });
    var html = '';
    CC_TEAMS_LIST.forEach(function(tc) {
        var name = CC_TEAM_NAMES[tc];
        var logo = (typeof TEAMS_LOGOS !== 'undefined' && TEAMS_LOGOS[name]) ? TEAMS_LOGOS[name] : '';
        var count = byTeam[tc].length;
        html += '<div class="cc-team-card" data-team="' + tc + '"><div class="cc-team-logo">' + (logo ? '<img src="./' + logo + '">' : '') + '</div><div class="cc-team-info"><div class="cc-team-name">' + name + '</div></div></div>';
    });
    container.innerHTML = html;
    container.querySelectorAll('.cc-team-card').forEach(function(c) { c.addEventListener('click', function() { ccOpenTeam(this.getAttribute('data-team')); }); });
}

async function ccOpenTeam(teamCode) {
    var modal = document.getElementById('ccModal');
    var sb = ccGetSb();
    if (!modal || !sb) return;
    ccState._currentEdit = null;
    modal.innerHTML = '<div class="cc-modal-box"><div class="cc-loading">جارٍ تحميل التشكيلة...</div></div>';
    modal.classList.add('show');
    try {
        /* لا ننتظر الشبكة الثقيلة قبل فتح الشاشة */
        ccFetchFplBootstrap().catch(function() {});

        var squad = null;
        try {
            var r1 = await sb.from('champions_cup_squads').select('*').eq('team', teamCode).eq('round', ccState.currentRound).maybeSingle();
            squad = r1.data || null;
            if (!squad) {
                var r2 = await sb.from('champions_cup_squads').select('*').eq('team', teamCode).lt('round', ccState.currentRound).order('round', { ascending: false }).limit(1);
                if (r2.data && r2.data.length > 0) squad = r2.data[0];
            }
        } catch (e) { ccLog('squad load failed', e); }

        var allMembers = ccState._cachedMembers || [];
        if (allMembers.length === 0 || ccTeamMembersOf(allMembers, teamCode).length === 0) {
            var res = await sb.from('champions_cup_members').select('*');
            allMembers = res.data || [];
            ccState._cachedMembers = allMembers;
        }

        if (await ccRefreshTeamMembers(teamCode)) allMembers = ccState._cachedMembers;
        var fixed = ccAutoSquad(teamCode, allMembers, squad);
        ccState._currentGWPoints = 0;
        ccState._clubView = 'hub';
        ccRenderPitchUI(teamCode, allMembers, fixed, false, 0);

        /* النقاط الحيّة تُحسب بالخلفية وتُحدَّث لاحقاً */
        ccCalculateTeamCurrentPoints(teamCode, fixed).then(function(pts) {
            ccState._currentGWPoints = pts;
            var stillOpen = modal.classList.contains('show') && modal.querySelector('.cc-modal-title') && modal.querySelector('.cc-modal-title').textContent.indexOf(CC_TEAM_NAMES[teamCode]) !== -1 && modal.textContent.indexOf('اختيار التشكيلة') === -1 && !ccState._currentEdit;
            if (stillOpen) ccRenderPitchUI(teamCode, allMembers, fixed, false, pts);
        }).catch(function() {});
    } catch (e) {
        ccLog('open team failed', e);
        var errTxt = String((e && e.message) || e || '').replace(/[<>&]/g, '').slice(0, 120);
        modal.innerHTML = '<div class="cc-modal-box"><div class="tg-error">تعذّر فتح التشكيلة<small class="cc-err-detail">' + errTxt + '</small><button class="cc-action-btn" onclick="ccOpenTeam(\'' + teamCode + '\')">إعادة المحاولة</button><button class="cc-action-btn" onclick="document.getElementById(\'ccModal\').classList.remove(\'show\')">إغلاق</button></div></div>';
    }
}

async function ccOpenSquadEditor(teamCode) {
    if (ccIsDeadlinePassed(ccState.currentRound)) {
        if (typeof showToast === 'function') showToast('انتهى وقت التعديل لهذه الجولة!', false);
        return;
    }
    var sb = ccGetSb();
    var { data: squad } = await sb.from('champions_cup_squads').select('*').eq('team', teamCode).eq('round', ccState.currentRound).maybeSingle();
    
    if (!squad) {
        var { data: prevSquads } = await sb.from('champions_cup_squads').select('*').eq('team', teamCode).lt('round', ccState.currentRound).order('round', { ascending: false }).limit(1);
        if (prevSquads && prevSquads.length > 0) squad = prevSquads[0];
    }

    var allMembers = ccState._cachedMembers || [];
    if (allMembers.length === 0) {
        var res = await sb.from('champions_cup_members').select('*');
        allMembers = res.data || [];
        ccState._cachedMembers = allMembers;
    }
    
    if (await ccRefreshTeamMembers(teamCode)) allMembers = ccState._cachedMembers;
    var fixed = ccAutoSquad(teamCode, allMembers, squad);
    var starters = fixed.starters, bench = fixed.bench, bonus = fixed.bonus;
    ccState._swapSel = null;

    ccState._currentEdit = {
        team: teamCode,
        starters: starters,
        bench: bench,
        bonus: bonus
    };
    
    ccRenderPitchUI(teamCode, allMembers, null, true, ccState._currentGWPoints || 0);
}

/* ===== خطوط الملعب + التنقل بين شاشتي النادي ===== */
var CC_PITCH_SVG = '<svg class="tg-fpl-lines" viewBox="0 0 390 540" preserveAspectRatio="none" aria-hidden="true">' +
  '<line x1="38" y1="0" x2="4" y2="540" stroke="rgba(255,255,255,0.65)" stroke-width="1.6"/><line x1="352" y1="0" x2="386" y2="540" stroke="rgba(255,255,255,0.65)" stroke-width="1.6"/>' +
  '<line x1="38" y1="10" x2="352" y2="10" stroke="rgba(255,255,255,0.72)" stroke-width="1.6"/><rect x="148" y="0" width="94" height="12" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.72)" stroke-width="1.4"/>' +
  '<polygon points="88,10 302,10 318,92 72,92" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1.6"/><polygon points="140,10 250,10 258,42 132,42" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1.6"/>' +
  '<line x1="20" y1="290" x2="370" y2="290" stroke="rgba(255,255,255,0.55)" stroke-width="1.5"/><ellipse cx="195" cy="290" rx="64" ry="44" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.5"/></svg>';
document.addEventListener('click', function(e) {
    var t = e.target.closest && e.target.closest('#tgOpenSquadBtn, #tgBackToHubBtn');
    if (!t) return;
    var toPitch = t.id === 'tgOpenSquadBtn';
    var hub = document.getElementById('tgClubHub'), pit = document.getElementById('tgClubPitch');
    if (!hub || !pit) return;
    hub.hidden = toPitch; pit.hidden = !toPitch;
    ccState._clubView = toPitch ? 'pitch' : 'hub';
    var box = document.querySelector('#ccModal .cc-modal-box'); if (box) box.scrollTop = 0;
});

function ccRenderPitchUI(teamCode, allMembers, squad, isEdit, gwPoints) {
    var modal = document.getElementById('ccModal');
    var teamName = CC_TEAM_NAMES[teamCode];
    var teamLogo = (typeof TEAMS_LOGOS !== 'undefined' && TEAMS_LOGOS[teamName]) ? TEAMS_LOGOS[teamName] : '';
    
    var deadlinePassed = ccIsDeadlinePassed(ccState.currentRound);
    if (gwPoints === undefined) gwPoints = 0;
    
    var starters, bench, bonus;
    
    if (isEdit) {
        starters = ccState._currentEdit.starters;
        bench = ccState._currentEdit.bench;
        bonus = ccState._currentEdit.bonus;
        while(starters.length < 11) starters.push(null);
        while(bench.length < 2) bench.push(null);
    } else if (squad) {
        starters = squad.starters.slice();
        bench = squad.bench.slice();
        bonus = squad.bonus || [];
        while(starters.length < 11) starters.push(null);
        while(bench.length < 2) bench.push(null);
    } else {
        starters = new Array(11).fill(null);
        bench = new Array(2).fill(null);
        bonus = [];
    }

    var teamMembers = (allMembers || []).filter(function(m) { return m && Array.isArray(m.teams) && m.teams.indexOf(teamCode) !== -1; });
    var membersMap = {};
    teamMembers.forEach(function(m) { membersMap[m.entry_id] = m; });

    function getShirt(teamFullName) {
        if (typeof TEAMS_SHIRTS !== 'undefined' && TEAMS_SHIRTS[teamFullName]) { return './' + TEAMS_SHIRTS[teamFullName].file; }
        return ''; 
    }

    function createCard(id, isBonus, isGK, kind, idx) {
        var canSwap = isEdit && !deadlinePassed && kind;
        var swapAttr = canSwap ? ' onclick="ccSwapTap(\'' + kind + '\',' + idx + ',\'' + teamCode + '\')" data-swap="1"' : '';
        var selCls = (canSwap && ccState._swapSel && ccState._swapSel.kind === kind && ccState._swapSel.idx === idx) ? ' cc-swap-sel' : '';
        var shirtUrl = isGK ? './gk-shirt.png' : getShirt(teamName);
        
        if (!id) {
            var onClickAction = canSwap ? 'onclick="ccSwapTap(\'' + kind + '\',' + idx + ',\'' + teamCode + '\')"' : ((isEdit && !deadlinePassed) ? 'onclick="ccOpenSelectionList(\'' + teamCode + '\')"' : '');
            var pointerCls = (isEdit && !deadlinePassed) ? ' is-clickable' : ' is-static';
            var emptyShirtHtml = shirtUrl ? '<img class="cc-shirt-ghost" src="' + shirtUrl + '" onerror="this.style.display=\'none\'">' : '<div class="cc-plus-icon">' + ((isEdit && !deadlinePassed) ? '+' : '-') + '</div>';
            
            return '<div class="cc-card cc-card-empty' + pointerCls + '" ' + onClickAction + '>' +
                '<div class="cc-card-shirt">' + emptyShirtHtml + '</div>' +
                '<div class="cc-card-name">' + ((isEdit && !deadlinePassed) ? 'اختر' : 'فارغ') + '</div>' +
                '<div class="cc-card-points">-</div>' +
            '</div>';
        }
        
        var m = membersMap[id];
        if (!m) return '';
        var pts = m.event_total || 0;
        var shirtHtml = shirtUrl ? '<img src="' + shirtUrl + '" onerror="this.style.display=\'none\'">' : '';
        
        return '<div class="cc-card' + selCls + '"' + swapAttr + '><div class="cc-card-shirt">' + shirtHtml + '</div><div class="cc-card-name">' + ccEscapeHTML(m.entry_name || m.player_name).substring(0,10) + '</div><div class="cc-card-points">' + pts + '</div></div>';
    }

    var stats = ccGetTeamStats(teamCode);
    var score = 0;
    starters.forEach(function(id) { var mm = id ? membersMap[id] : null; if (mm) score += (mm.event_total || 0); });
    if (isEdit) ccState._clubView = 'pitch';
    var view = ccState._clubView || 'hub';
    var dlHtml = ccRenderDeadlineBar(ccState.currentRound);
    var closeJs = "document.getElementById('ccModal').classList.remove('show')";
    var crest = teamLogo ? '<img class="tg-hub-crest" src="./' + teamLogo + '" alt="">' : '';

    var html = '<div class="cc-modal-box tg-club-box">' +
      '<section class="tg-fpl-hub" id="tgClubHub"' + (view === 'hub' ? '' : ' hidden') + '><div class="tg-hub-card">' +
        '<div class="tg-hub-header"><div class="tg-hub-club">' + crest +
          '<div><div class="tg-hub-name cc-modal-title">' + teamName + '</div><div class="tg-hub-sub">فانتازي تليغوت</div></div></div>' +
          '<button type="button" class="tg-icon-btn cc-modal-close" data-close-modal onclick="' + closeJs + '"><span class="tg-icon tg-icon-sm tg-icon-close"></span></button></div>' +
        '<div class="tg-gw-tag">الجولة ' + ccState.currentRound + '</div>' +
        '<div class="tg-hub-stats">' +
          '<div><div class="tg-stat-num">' + stats.pts + '</div><div class="tg-stat-lbl">نقاط الدوري</div></div>' +
          '<div><div class="tg-stat-num main">' + gwPoints + '</div><div class="tg-stat-lbl">نقاط الجولة</div></div>' +
          '<div><div class="tg-stat-num">' + score + '</div><div class="tg-stat-lbl">السكور</div></div></div>' +
        '<div class="tg-hairline"></div>' +
        '<div class="tg-hub-deadline">' + dlHtml + '</div>' +
        '<button type="button" class="tg-single-btn" id="tgOpenSquadBtn"><span class="tg-icon tg-icon-sm tg-icon-users"></span><span>التشكيلة</span></button>' +
      '</div></section>' +
      '<section class="tg-fpl-pitch-view" id="tgClubPitch"' + (view === 'pitch' ? '' : ' hidden') + '>' +
        '<div class="tg-pitch-topbar"><button type="button" class="tg-icon-btn" id="tgBackToHubBtn">→</button>' +
          '<div class="tg-pitch-title">التشكيلة — ' + teamName + (isEdit ? ' (تعديل)' : '') + '</div>' +
          '<button type="button" class="tg-icon-btn" onclick="' + closeJs + '"><span class="tg-icon tg-icon-sm tg-icon-close"></span></button></div>' +
        '<div class="tg-pitch-sub">' + dlHtml + '</div>' +
        '<div class="tg-top-stats-4">' +
          '<div class="tg-s-tile highlight gw-pts"><span class="lbl">نقاط الجولة</span><span class="val">' + gwPoints + '</span></div>' +
          '<div class="tg-s-tile pts"><span class="lbl">نقاط الدوري</span><span class="val">' + stats.pts + '</span></div>' +
          '<div class="tg-s-tile"><span class="lbl">السكور</span><span class="val">' + score + '</span></div>' +
          '<div class="tg-s-tile"><span class="lbl">ف / ت / خ</span><span class="val wdl"><b class="c-w">' + stats.w + '</b>-<b class="c-d">' + stats.d + '</b>-<b class="c-l">' + stats.l + '</b></span></div></div>' +
        '<div class="cc-modal-body tg-pitch-body">';

    if (starters.length === 0 && !isEdit) {
        html += '<div class="tg-empty cc-empty">لم يتم اختيار تشكيلة لهذه الجولة.</div>';
        if (typeof isAdmin === 'function' && isAdmin() && !deadlinePassed) { html += '<button class="cc-action-btn" onclick="ccOpenSquadEditor(\'' + teamCode + '\')">تعديل التشكيلة</button>'; }
    } else {
        html += '<div class="cc-pitch-wrapper"><div class="cc-pitch">' + CC_PITCH_SVG + '<div class="cc-pitch-top-white"></div>';
        if (teamLogo) { html += '<div class="cc-team-logo-top"><img src="./' + teamLogo + '"></div>'; }
        html += '<div class="cc-players-container">';
        
        html += '<div class="cc-row cc-row-gk">' + starters.slice(0, 1).map(function(id, i) { return createCard(id, bonus.includes(id), true, 'starters', 0 + i); }).join('') + '</div>';
        html += '<div class="cc-row cc-row-def">' + starters.slice(1, 5).map(function(id, i) { return createCard(id, bonus.includes(id), false, 'starters', 1 + i); }).join('') + '</div>';
        html += '<div class="cc-row cc-row-mid">' + starters.slice(5, 8).map(function(id, i) { return createCard(id, bonus.includes(id), false, 'starters', 5 + i); }).join('') + '</div>';
        html += '<div class="cc-row cc-row-fwd">' + starters.slice(8, 11).map(function(id, i) { return createCard(id, bonus.includes(id), false, 'starters', 8 + i); }).join('') + '</div>';
        html += '</div></div></div>';

        if (bench.length > 0) {
            html += '<div class="cc-bench-wrapper"><div class="cc-bench-title">البدلاء (2)</div><div class="cc-bench-row">' + bench.map(function(id, i) { return createCard(id, false, false, 'bench', i); }).join('') + '</div></div>';
        }
        if (bonus.length > 0) {
            var fplData = ccState.fplData;
            html += '<div class="cc-section-title cc-bonus-title">لاعبو البونص</div><div class="cc-bench-row cc-bonus-wrap">';
            bonus.forEach(function(bonusId) {
                var el = fplData ? fplData.elements.find(function(e) { return e.id === bonusId; }) : null;
                if (el) {
                    var teamObj = fplData.teams.find(function(t) { return t.id === el.team; });
                    var mappedName = FPL_TO_LOCAL_TEAM[teamObj.name] || teamObj.name;
                    var shirtUrl = getShirt(mappedName);
                    var shirtHtml = shirtUrl ? '<img src="' + shirtUrl + '">' : '<img src="https://resources.premierleague.com/premierleague/badges/70/t' + teamObj.code + '.png">';
                    html += '<div class="cc-card cc-card-bonus"><div class="cc-card-shirt">' + shirtHtml + '</div><div class="cc-card-name">' + el.web_name + '</div><div class="cc-card-points">' + (el.total_points || 0) + '</div></div>';
                }
            });
            html += '</div>';
        }
        
        if (isEdit && !deadlinePassed) { html += '<div class="cc-swap-hint">اضغط لاعباً ثم لاعباً آخر للتبديل بينهما (أساسي ⇄ دكة)</div>'; }
        if (isEdit) {
            if (deadlinePassed) {
                html += '<div class="cc-locked-note">🔒 لا يمكنك الحفظ، انتهى وقت التعديل.</div>';
            } else {
                html += '<div class="cc-actions-area">';
                html += '<button class="cc-action-btn" onclick="ccOpenSelectionList(\''+teamCode+'\')"><span class="tg-icon tg-icon-sm tg-icon-users"></span> فتح قائمة اللاعبين</button>';
                html += '<button class="cc-action-btn bonus" onclick="ccOpenBonusModal(\''+teamCode+'\')"><span class="tg-icon tg-icon-sm tg-icon-star"></span> اختيار لاعبي البونص</button>';
                html += '<button class="cc-action-btn save" onclick="ccSaveSquad(\'' + teamCode + '\')"><span class="tg-icon tg-icon-sm tg-icon-check"></span> حفظ التشكيلة</button></div>';
            }
        } else {
            if (typeof isAdmin === 'function' && isAdmin()) { 
                if(!deadlinePassed) html += '<button class="cc-action-btn cc-mt" onclick="ccOpenSquadEditor(\'' + teamCode + '\')">تعديل التشكيلة</button>'; 
            } else {
                if(!deadlinePassed) html += '<button class="cc-action-btn cc-mt" onclick="ccPromptPin(\'' + teamCode + '\')">تعديل التشكيلة</button>'; 
            }
        }
    }
    html += '</div></section></div>';
    modal.innerHTML = html;
}

async function ccOpenSelectionList(teamCode) {
    if (ccIsDeadlinePassed(ccState.currentRound)) return;
    
    var allMembers = ccState._cachedMembers || [];
    if (allMembers.length === 0) {
        var sb = ccGetSb();
        var { data } = await sb.from('champions_cup_members').select('*');
        allMembers = data || [];
        ccState._cachedMembers = allMembers;
    }
    
    var teamMembers = allMembers.filter(function(m) { return m && Array.isArray(m.teams) && m.teams.indexOf(teamCode) !== -1; });
    var state = ccState._currentEdit;
    
    // ✅ تصحيح الخطأ هنا: استخدام ccBackToPitch بدلاً من ccRenderPitchUI
    var html = '<div class="cc-modal-box"><div class="cc-modal-header"><div class="cc-modal-title">' + CC_TEAM_NAMES[teamCode] + ' — اختيار التشكيلة</div><button class="cc-modal-close" onclick="ccBackToPitch(\''+teamCode+'\')"><span class="tg-icon tg-icon-sm tg-icon-close"></span></button></div><div class="cc-modal-body"><div class="cc-list-container">';
    
    teamMembers.forEach(function(m) {
        var isStarter = state.starters.includes(m.entry_id);
        var isBench = state.bench.includes(m.entry_id);
        var cls = isStarter ? 'is-starter' : (isBench ? 'is-bench' : '');
        html += '<div class="cc-list-item ' + cls + '" onclick="ccToggleMember('+m.entry_id+', \''+teamCode+'\')"><div class="cc-list-name">' + ccEscapeHTML(m.entry_name || m.player_name) + '</div><div class="cc-list-pts">' + (m.total||0) + ' pts</div></div>';
    });
    
    // ✅ تصحيح الخطأ هنا: استخدام ccBackToPitch للرجوع
    html += '</div><button class="cc-action-btn cc-mt" onclick="ccBackToPitch(\''+teamCode+'\')">تم</button></div></div>';
    document.getElementById('ccModal').innerHTML = html;
}

function ccToggleMember(entryId, teamCode) {
    var state = ccState._currentEdit;
    var sIdx = state.starters.indexOf(entryId);
    var bIdx = state.bench.indexOf(entryId);

    if (sIdx !== -1) {
        state.starters[sIdx] = null; 
    } else if (bIdx !== -1) {
        state.bench[bIdx] = null; 
    } else {
        var emptySIdx = state.starters.indexOf(null);
        var emptyBIdx = state.bench.indexOf(null);

        if (emptySIdx !== -1) {
            state.starters[emptySIdx] = entryId;
        } else if (emptyBIdx !== -1) {
            state.bench[emptyBIdx] = entryId;
        } else {
            if (typeof showToast === 'function') showToast('Squad full! (11 Starters, 2 Bench)', false);
        }
    }
    ccOpenSelectionList(teamCode);
}

async function ccOpenBonusModal(teamCode) {
    if (ccIsDeadlinePassed(ccState.currentRound)) return;
    var fplData = await ccFetchFplBootstrap();
    if (!fplData) return alert('FPL Data not loaded');
    var modal = document.getElementById('ccModal');
    modal.innerHTML = '<div class="cc-modal-box"><div class="cc-loading">جارٍ تحميل لاعبي البونص...</div></div>';
    var step = ccState._bonusStep;
    var title = step === 0 ? 'Bonus 1 (Not Top 6 & Promoted)' : 'Bonus 2 (Promoted Only)';
    var recentGWs = await ccFetchLast5GWs(ccState.currentRound);
    var validElements = [];

    fplData.elements.forEach(function(el) {
        var teamObj = fplData.teams.find(function(t) { return t.id === el.team; });
        if (!teamObj) return;
        var tShort = teamObj.short_name;
        if (step === 0) { if (!CC_TOP_6.includes(tShort) && !CC_PROMOTED.includes(tShort)) { validElements.push({ el: el, teamObj: teamObj }); } }
        else { if (CC_PROMOTED.includes(tShort)) { validElements.push({ el: el, teamObj: teamObj }); } }
    });

    validElements.sort(function(a, b) { return b.el.total_points - a.el.total_points; });
    var listHtml = '';
    validElements.forEach(function(item) {
        var mappedName = FPL_TO_LOCAL_TEAM[item.teamObj.name] || item.teamObj.name;
        var shirtUrl = (typeof TEAMS_SHIRTS !== 'undefined' && TEAMS_SHIRTS[mappedName]) ? './' + TEAMS_SHIRTS[mappedName].file : 'https://resources.premierleague.com/premierleague/badges/70/t' + item.teamObj.code + '.png';
        var gwBoxes = '';
        
        for (let gw = Math.max(1, ccState.currentRound - 5); gw < ccState.currentRound; gw++) {
            var pts = 0;
            if (recentGWs && recentGWs[item.el.id] && recentGWs[item.el.id][gw] !== undefined) {
                pts = recentGWs[item.el.id][gw];
            }
            var cls = pts >= 6 ? 'high' : (pts >= 3 ? 'med' : (pts === 0 ? 'low' : ''));
            gwBoxes += '<div class="cc-gw-box ' + cls + '">' + pts + '</div>';
        }
        
        listHtml += '<div class="cc-bonus-row" onclick="ccSelectBonusPlayer(' + item.el.id + ', \'' + teamCode + '\')"><div class="cc-bonus-shirt"><img src="' + shirtUrl + '"></div><div class="cc-bonus-info"><div class="cc-bonus-name">' + item.el.web_name + '</div><div class="cc-bonus-team">' + item.teamObj.name + '</div></div><div class="cc-bonus-gws">' + gwBoxes + '</div><div class="cc-bonus-total"><div class="cc-bonus-total-num">' + item.el.total_points + '</div><div class="cc-bonus-total-label">Total</div></div></div>';
    });

    // ✅ تصحيح الخطأ هنا: استخدام ccBackToPitch للرجوع
    var html = '<div class="cc-modal-box"><div class="cc-modal-header"><div class="cc-modal-title">' + title + '</div><button class="cc-modal-close" onclick="ccBackToPitch(\''+teamCode+'\')"><span class="tg-icon tg-icon-sm tg-icon-close"></span></button></div><div class="cc-modal-body cc-modal-body-flush"><div class="cc-bonus-container"><div class="cc-bonus-search"><span class="tg-icon tg-icon-sm tg-icon-search cc-search-ico"></span><input type="text" id="ccBonusSearch" placeholder="ابحث عن لاعب..." oninput="ccFilterBonusList(this.value)"></div><div class="cc-bonus-list-wrapper" id="ccBonusListWrapper">' + listHtml + '</div></div></div></div>';
    modal.innerHTML = html;
}

window.ccFilterBonusList = function(query) {
    var q = query.toLowerCase().trim();
    var rows = document.querySelectorAll('#ccBonusListWrapper .cc-bonus-row');
    rows.forEach(function(row) {
        var name = row.querySelector('.cc-bonus-name').innerText.toLowerCase();
        var team = row.querySelector('.cc-bonus-team').innerText.toLowerCase();
        row.style.display = (name.includes(q) || team.includes(q)) ? 'flex' : 'none';
    });
};

function ccSelectBonusPlayer(playerId, teamCode) {
    if (ccIsDeadlinePassed(ccState.currentRound)) return;
    var fplData = ccState.fplData;
    var el = fplData.elements.find(function(e) { return e.id === playerId; });
    if (ccState._bonusStep === 0) {
        ccState._currentEdit.bonus[0] = playerId;
        ccState._bonusStep = 1;
        if (typeof showToast === 'function') showToast('Bonus 1 selected: ' + el.web_name, true);
        ccOpenBonusModal(teamCode);
    } else {
        ccState._currentEdit.bonus[1] = playerId;
        ccState._bonusStep = 0;
        if (typeof showToast === 'function') showToast('Bonus 2 selected: ' + el.web_name, true);
        ccBackToPitch(teamCode);
    }
}

async function ccSaveSquad(teamCode) {
    if (ccIsDeadlinePassed(ccState.currentRound)) {
        return showToast('لا يمكنك الحفظ، انتهى وقت التعديل!', false);
    }
    var state = ccState._currentEdit;
    var validStarters = state.starters.filter(function(id) { return id !== null; });
    if (validStarters.length !== 11) { return showToast('Must select exactly 11 starters', false); }
    
    var sb = ccGetSb();
    var res = await sb.from('champions_cup_squads').upsert({
        team: teamCode, round: ccState.currentRound,
        starters: validStarters, bench: state.bench.filter(function(id) { return id !== null; }), bonus: state.bonus,
        updated_at: new Date().toISOString()
    }, { onConflict: 'team,round' });

    if (res.error) { showToast('Save failed: ' + res.error.message, false); }
    else {
        showToast('Squad saved successfully!', true);
        document.getElementById('ccModal').classList.remove('show');
        ccUpdateMainFixtures();
    }
}

async function ccSyncMembers(force) {
    if (ccState.loading) return { ok: false };
    var KEY = 'cc_sync_ts_v2';
    if (!force) {
        try { if (Date.now() - parseInt(localStorage.getItem(KEY) || '0', 10) < CC_SYNC_INTERVAL) return { ok: true, skipped: true }; } catch (e) {}
    }
    ccState.loading = true;
    var cand = {}, order = [], failed = 0;
    for (var i = 0; i < CC_TEAMS_LIST.length; i++) {
        var teamCode = CC_TEAMS_LIST[i];
        var leagueId = CC_LEAGUES[teamCode];
        var data = null;
        for (var t = 0; t < 3 && !data; t++) {
            try {
                var res = await ccFetch(CC_WORKER + '/?type=league&id=' + leagueId);
                if (res.ok) {
                    var j = await res.json();
                    data = (j && j.data && !Array.isArray(j.data) && j.data.standings) ? j.data : j;
                    if (!(data && data.standings)) data = null;
                }
            } catch(e) {}
            if (!data) await new Promise(function(r) { setTimeout(r, 500 * (t + 1)); });
        }
        if (!data) { failed++; ccLog('Sync fail ' + teamCode); continue; }
        var adminE = (data.league && data.league.admin_entry) || null;
        function add(m, isNew) {
            if (!m || m.entry === CC_ADMIN_ID || m.entry === adminE) return;
            if (!cand[m.entry]) { cand[m.entry] = []; order.push(m.entry); }
            cand[m.entry].push({ code: teamCode, isNew: isNew, m: m });
        }
        ((data.standings && data.standings.results) || []).forEach(function(m) { add(m, false); });
        ((data.new_entries && data.new_entries.results) || []).forEach(function(m) { add(m, true); });
    }
    /* كل مدير يُنسب لنادٍ واحد: الدوري الذي انضم إليه حديثاً مقدَّم على القديم */
    var allMembers = {};
    order.forEach(function(entry) {
        var list = cand[entry];
        var pick = list.filter(function(x) { return x.isNew; })[0] || list[0];
        var m = pick.m;
        allMembers[entry] = { entry_id: m.entry, player_name: m.player_name, entry_name: m.entry_name, total: m.total || 0, event_total: m.event_total || 0, teams: [pick.code] };
    });
    var membersArr = Object.values(allMembers);
    var sb = ccGetSb();
    if (sb && membersArr.length > 0) {
        try {
            var rows = membersArr.map(function(m) { return { ...m, updated_at: new Date().toISOString() }; });
            for (var k = 0; k < rows.length; k += 50) { await sb.from('champions_cup_members').upsert(rows.slice(k, k+50), { onConflict: 'entry_id' }); }
            /* حذف من خرج من الدوريات (فقط إذا نجح جلب كل الدوريات) */
            if (failed === 0 && membersArr.length >= 150) {
                var ids = membersArr.map(function(m) { return m.entry_id; });
                var del = await sb.from('champions_cup_members').delete().not('entry_id', 'in', '(' + ids.join(',') + ')');
                if (del.error) ccLog('stale delete failed', del.error.message);
            }
            if (failed === 0) { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} }
        } catch(e) { ccLog('Supabase sync error', e); }
    }
    if (membersArr.length > 0) { ccState.members = allMembers; ccState._cachedMembers = membersArr; }
    ccState.loading = false;
    return { ok: true, count: membersArr.length };
}

async function ccInit() {
    try { if (typeof window.tgLoadLeagueOverrides === 'function') window.ccApplyLeagueOverrides(await window.tgLoadLeagueOverrides()); } catch (e) {}
    ccState.currentRound = (typeof currentRound !== 'undefined') ? currentRound : 1;
    await ccFetchFplBootstrap(); 
    
    var refreshBtn = document.getElementById('ccRefreshBtn');
    if (refreshBtn) { if (typeof isAdmin === 'function' && isAdmin()) refreshBtn.style.display = 'flex'; else refreshBtn.style.display = 'none'; }
    await ccRenderTeamsGrid();
    ccSyncMembers().then(function() { ccRenderTeamsGrid(); ccUpdateMainFixtures(); });
    if (ccState.syncTimer) clearInterval(ccState.syncTimer);
    ccState.syncTimer = setInterval(function() { ccSyncMembers().then(function() { ccRenderTeamsGrid(); ccUpdateMainFixtures(); }); }, CC_SYNC_INTERVAL);
}

window.ccInit = ccInit;
window.ccSyncMembers = ccSyncMembers;
window.ccOpenTeam = ccOpenTeam;
window.ccOpenSquadEditor = ccOpenSquadEditor;
window.ccSaveSquad = ccSaveSquad;
window.ccOpenBonusModal = ccOpenBonusModal;
window.ccSelectBonusPlayer = ccSelectBonusPlayer;
window.ccOpenSelectionList = ccOpenSelectionList;
window.ccToggleMember = ccToggleMember;
window.ccRenderPitchUI = ccRenderPitchUI;
window.ccPromptPin = ccPromptPin;

// ⚡ FIX: إضافة اسم الدالة القديم عشان ما يطلع خطأ (ReferenceError)
window.ccRenderTeams = ccRenderTeamsGrid; 

// ⚡ FIX: إضافة الدالة الوسيطة للرجوع للملعب بأمان (تحل مشكلة الـ Scope)
window.ccBackToPitch = function(teamCode) {
    ccRenderPitchUI(teamCode, ccState._cachedMembers, null, true, ccState._currentGWPoints);
};

ccLog('v25 Loaded');
})();
