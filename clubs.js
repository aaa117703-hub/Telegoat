/* =========================================================
   clubs.js — v9
   - Dark Luxury Theme
   - استبدال الإيموجي بأيقونات SVG
   - لا تغيير في المنطق
========================================================= */

const CLUBS_PIN = '024680';
const NO_TEAM_KEY = '__NO_TEAM__';

let clubsData = {};
let clubsLoaded = false;
let clubsEditMode = false;
let currentOpenClub = null;
let cpModalEl = null;


/* =========================================================
   NORMALIZE HELPER
========================================================= */

function _clubsNormalize(s) {
    if (typeof normalizePlayerName === 'function') {
        return normalizePlayerName(s);
    }
    return String(s || '').trim().toLowerCase();
}


/* =========================================================
   LOAD CLUBS DATA
========================================================= */

async function loadClubsData() {

    if (!window.sbClient) {
        console.warn('Supabase not available');
        seedFromLocal();
        return;
    }

    try {
        const { data, error } = await window.sbClient
            .from('managers_by_team')
            .select('team, managers');

        if (error) {
            console.error('Load clubs error:', error);
            seedFromLocal();
            return;
        }

        clubsData = {};

        if (data && data.length > 0) {
            /* الجدول مشترك مع موقع الفيناليغ (منتخبات): نعرض فقط أندية البريمرليغ */
            const hasLocal = (typeof PLAYERS_TEAMS !== 'undefined');
            data.forEach(function(row) {
                if (row.team === NO_TEAM_KEY) return;
                if (hasLocal && !Object.prototype.hasOwnProperty.call(PLAYERS_TEAMS, row.team)) return;
                clubsData[row.team] = row.managers || [];
                /* حماية: نادٍ فيه أكثر من 20 مدير = بيانات خاطئة → نرجع للقائمة المحلية */
                if (hasLocal && clubsData[row.team].length > 20) clubsData[row.team] = PLAYERS_TEAMS[row.team].slice();
            });
            if (hasLocal) {
                for (const t in PLAYERS_TEAMS) {
                    if (!clubsData[t]) clubsData[t] = PLAYERS_TEAMS[t].slice();
                }
            }
        } else {
            seedFromLocal();
            await seedClubsToSupabase();
        }

        clubsLoaded = true;
        setTimeout(clubsSyncFromFpl, 3000);

    } catch (e) {
        console.error('loadClubsData exception:', e);
        seedFromLocal();
    }
}


function seedFromLocal() {
    clubsData = {};
    if (typeof PLAYERS_TEAMS === 'undefined') return;

    for (const team in PLAYERS_TEAMS) {
        clubsData[team] = PLAYERS_TEAMS[team].slice();
    }
}


async function seedClubsToSupabase() {

    if (!window.sbClient) return;
    if (typeof PLAYERS_TEAMS === 'undefined') return;

    const rows = [];

    for (const team in PLAYERS_TEAMS) {
        rows.push({
            team: team,
            managers: PLAYERS_TEAMS[team],
            updated_at: new Date().toISOString()
        });
    }

    try {
        const { error } = await window.sbClient
            .from('managers_by_team')
            .upsert(rows, { onConflict: 'team' });

        if (error) {
            console.error('Seed clubs error:', error);
            return;
        }
    } catch (e) {
        console.error('seedClubsToSupabase exception:', e);
    }
}


async function saveClubPlayers(team, players) {

    if (!window.sbClient) return false;

    try {
        const { error } = await window.sbClient
            .from('managers_by_team')
            .upsert(
                {
                    team: team,
                    managers: players,
                    updated_at: new Date().toISOString()
                },
                { onConflict: 'team' }
            );

        if (error) {
            console.error('Save club error:', error);
            return false;
        }

        clubsData[team] = players;
        return true;
    } catch (e) {
        console.error('saveClubPlayers exception:', e);
        return false;
    }
}


/* =========================================================
   RENDER CLUBS LIST
========================================================= */

function renderClubsList() {

    const container = document.getElementById('clubsList');
    if (!container) return;

    const teamKeys = Object.keys(clubsData);

    if (teamKeys.length === 0) {
        container.innerHTML = '<div class="clubs-empty">لا توجد بيانات</div>';
        return;
    }

    teamKeys.sort();

    let html = '';

    teamKeys.forEach(function(team) {
        const players = clubsData[team] || [];
        const logoFile = (typeof TEAMS_LOGOS !== 'undefined' && TEAMS_LOGOS[team]) || '';

        let logoHtml = '';
        if (logoFile) {
            logoHtml =
                '<div class="club-item-logo">' +
                    '<img src="./' + logoFile + '" onerror="this.style.display=\'none\'">' +
                '</div>';
        } else {
            logoHtml = '<div class="club-item-logo club-item-logo-empty"></div>';
        }

        html +=
            '<div class="club-item" onclick="openClubPlayers(\'' +
                team.replace(/'/g, "\\'") + '\')">' +
                logoHtml +
                '<div class="club-item-info">' +
                    '<div class="club-item-name">' + team + '</div>' +
                    '<div class="club-item-count">' + players.length + ' لاعب</div>' +
                '</div>' +
                '<div class="club-item-arrow"><span class="tg-icon tg-icon-arrow-left" style="transform:rotate(180deg);"></span></div>' +
            '</div>';
    });

    container.innerHTML = html;
}


/* =========================================================
   OPEN CLUB PLAYERS MODAL
========================================================= */

async function openClubPlayers(team) {

    if (!team) return;

    if (!cpModalEl) {
        cpModalEl = document.createElement('div');
        cpModalEl.className = 'cp-modal';
        cpModalEl.id = 'clubPlayersModal';
        document.body.appendChild(cpModalEl);
    }

    cpModalEl.onclick = function(e) {
        if (e.target === cpModalEl) closeClubPlayers();
    };

    const logoFile = (typeof TEAMS_LOGOS !== 'undefined' && TEAMS_LOGOS[team]) || '';

    let logoHtml = '';
    if (logoFile) {
        logoHtml =
            '<div class="cp-header-logo">' +
                '<img src="./' + logoFile + '" onerror="this.style.display=\'none\'">' +
            '</div>';
    }

    cpModalEl.innerHTML =
        '<div class="cp-modal-box">' +
            '<div class="cp-header">' +
                logoHtml +
                '<div class="cp-header-info">' +
                    '<div class="cp-header-title">' + team + '</div>' +
                    '<div class="cp-header-sub">Loading...</div>' +
                '</div>' +
                '<button class="cp-close" onclick="closeClubPlayers()"><span class="tg-icon tg-icon-sm tg-icon-close"></span></button>' +
            '</div>' +
            '<div class="cp-loading">' +
                '<div class="spinner"></div>' +
                '<div>جاري جلب نقاط اللاعبين...</div>' +
            '</div>' +
        '</div>';

    cpModalEl.classList.add('show');

    let playersWithPoints = [];

    try {
        let allManagers = [];
        if (typeof getAllManagersCached === 'function') {
            allManagers = await getAllManagersCached();
        }

        const teamPlayers = clubsData[team] || [];

        /* ⭐ بناء خريطة النقاط باستخدام normalize قوي */
        const pointsMap = {};

        allManagers.forEach(function(m) {
            const pn = _clubsNormalize(m.player_name || '');
            const en = _clubsNormalize(m.entry_name || '');

            if (pn && !pointsMap[pn]) {
                pointsMap[pn] = m;
            }
            if (en && !pointsMap[en]) {
                pointsMap[en] = m;
            }
        });

        /* ⭐ مطابقة قوية */
        teamPlayers.forEach(function(name) {
            const key = _clubsNormalize(name);
            let m = pointsMap[key];

            /* Fallback: بحث جزئي */
            if (!m && key.length >= 3) {
                for (let i = 0; i < allManagers.length; i++) {
                    const pn = _clubsNormalize(allManagers[i].player_name || '');
                    const en = _clubsNormalize(allManagers[i].entry_name || '');

                    if (pn === key || en === key) {
                        m = allManagers[i];
                        break;
                    }

                    if (pn.indexOf(key) !== -1 || en.indexOf(key) !== -1) {
                        if (!m) m = allManagers[i];
                    }
                }
            }

            if (m) {
                playersWithPoints.push({
                    name: name,
                    player_name: m.player_name || '',
                    entry_name: m.entry_name || '',
                    total: m.total || 0,
                    event_total: m.event_total || 0,
                    entry: m.entry,
                    found: true
                });
            } else {
                playersWithPoints.push({
                    name: name,
                    player_name: '',
                    entry_name: '',
                    total: 0,
                    event_total: 0,
                    entry: null,
                    found: false
                });
            }
        });

        playersWithPoints.sort(function(a, b) {
            return (b.total || 0) - (a.total || 0);
        });

    } catch (e) {
        console.error('[Clubs] Failed to load players:', e);
    }

    renderClubPlayersModal(team, logoHtml, playersWithPoints);
}


/* =========================================================
   RENDER MODAL CONTENT
========================================================= */

function renderClubPlayersModal(team, logoHtml, players) {

    if (!cpModalEl) return;

    let playersHtml = '';

    if (players.length === 0) {
        playersHtml =
            '<div class="cp-empty">' +
                '<span class="cp-empty-icon"><span class="tg-icon tg-icon-xl tg-icon-users"></span></span>' +
                'لا يوجد لاعبون في هذا الفريق' +
            '</div>';
    } else {
        players.forEach(function(p, idx) {

            const rank = idx + 1;
            let rowClass = '';

            if (rank === 1) rowClass = ' cp-top-1';
            else if (rank === 2) rowClass = ' cp-top-2';
            else if (rank === 3) rowClass = ' cp-top-3';

            const displayEntry = p.entry_name || p.player_name || p.name || 'Unknown';
            const displayPlayer = p.player_name && p.player_name !== displayEntry ? p.player_name : '';

            /* ⭐ إذا مو موجود في FPL — نظهر "—" بدل 0 */
            const pointsDisplay = p.found ? (p.total || 0) : '—';
            const notFoundClass = p.found ? '' : ' cp-not-found';

            playersHtml +=
                '<div class="cp-player-row' + rowClass + notFoundClass + '">' +
                    '<div class="cp-rank">' + rank + '</div>' +
                    '<div class="cp-logo cp-logo-empty"></div>' +
                    '<div class="cp-names">' +
                        '<div class="cp-name">' + escapeHtml(displayEntry) + '</div>' +
                        (displayPlayer ? '<div class="cp-player">' + escapeHtml(displayPlayer) + '</div>' : '') +
                    '</div>' +
                    '<div class="cp-points' + (p.found ? '' : ' cp-points-empty') + '">' +
                        pointsDisplay +
                        (p.found ? '<span class="cp-points-label">PTS</span>' : '<span class="cp-points-label">—</span>') +
                    '</div>' +
                '</div>';
        });
    }

    cpModalEl.innerHTML =
        '<div class="cp-modal-box">' +
            '<div class="cp-header">' +
                logoHtml +
                '<div class="cp-header-info">' +
                    '<div class="cp-header-title">' + escapeHtml(team) + '</div>' +
                    '<div class="cp-header-sub">' + players.length + ' لاعب — مرتبين بالنقاط</div>' +
                '</div>' +
                '<button class="cp-close" onclick="closeClubPlayers()"><span class="tg-icon tg-icon-sm tg-icon-close"></span></button>' +
            '</div>' +
            (players.length > 0 ?
                '<div class="cp-list-header">' +
                    '<div class="cp-lh-rank">#</div>' +
                    '<div class="cp-lh-logo"></div>' +
                    '<div class="cp-lh-name">MANAGER</div>' +
                    '<div class="cp-lh-points">POINTS</div>' +
                '</div>' : '') +
            '<div class="cp-players-list">' + playersHtml + '</div>' +
        '</div>';
}


/* =========================================================
   CLOSE MODAL
========================================================= */

function closeClubPlayers() {
    if (cpModalEl) {
        cpModalEl.classList.remove('show');
        cpModalEl.innerHTML = '';
    }
}


/* =========================================================
   ESCAPE HTML
========================================================= */

function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function(c) {
        return {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[c];
    });
}


/* =========================================================
   OLD CLUB DETAIL
========================================================= */

function openClubDetail(team) {

    currentOpenClub = team;
    const players = clubsData[team] || [];

    const modal = document.getElementById('clubModal');
    if (!modal) return;

    const logoFile = (typeof TEAMS_LOGOS !== 'undefined' && TEAMS_LOGOS[team]) || '';

    let logoHtml = '';
    if (logoFile) {
        logoHtml = '<img src="./' + logoFile + '" onerror="this.style.display=\'none\'">';
    }

    let playersHtml = '';

    if (players.length === 0) {
        playersHtml = '<div class="clubs-empty">لا يوجد لاعبون</div>';
    } else {
        players.forEach(function(player, index) {
            playersHtml +=
                '<div class="club-player-row">' +
                    '<div class="club-player-num">' + (index + 1) + '</div>' +
                    '<div class="club-player-name">' + player + '</div>' +
                    (clubsEditMode ?
                        '<button class="club-player-del" onclick="deletePlayer(\'' +
                            team.replace(/'/g, "\\'") + '\',' + index + ')"><span class="tg-icon tg-icon-sm tg-icon-close"></span></button>'
                        : '') +
                '</div>';
        });
    }

    const editBtn = clubsEditMode
        ? '<button class="club-add-btn" onclick="addPlayerPrompt()">إضافة لاعب</button>'
        : '';

    const statsBtn =
        '<button class="club-stats-btn" onclick="openTeamStats(\'' +
            team.replace(/'/g, "\\'") + '\')">' +
            '<span class="tg-icon tg-icon-sm tg-icon-chart"></span>' +
            '<span>إحصائيات الفريق</span>' +
        '</button>';

    modal.innerHTML =
        '<div class="club-modal-box">' +
            '<div class="club-modal-header">' +
                '<div class="club-modal-logo">' + logoHtml + '</div>' +
                '<div class="club-modal-title">' + team + '</div>' +
                '<button class="club-modal-close" onclick="closeClubDetail()"><span class="tg-icon tg-icon-sm tg-icon-close"></span></button>' +
            '</div>' +
            '<div class="club-modal-sub">' +
                players.length + ' لاعب' +
                (clubsEditMode ? ' - وضع التعديل' : '') +
            '</div>' +
            statsBtn +
            editBtn +
            '<div class="club-players-list">' + playersHtml + '</div>' +
        '</div>';

    modal.classList.add('show');
}


function closeClubDetail() {
    const modal = document.getElementById('clubModal');
    if (modal) modal.classList.remove('show');
    currentOpenClub = null;
}


function openTeamStats(team) {
    closeClubDetail();

    if (typeof openTeamView === 'function') {
        openTeamView(team);
    } else {
        alert('team-view.js غير محمّل');
    }
}

window.openTeamStats = openTeamStats;


/* =========================================================
   EDIT MODE
========================================================= */

function toggleClubsEditMode() {
    const pass = prompt('أدخل رمز التعديل:');

    if (pass !== CLUBS_PIN) {
        if (pass !== null) alert('الرمز غلط!');
        return;
    }

    clubsEditMode = !clubsEditMode;

    const btn = document.getElementById('clubsEditBtn');
    if (btn) {
        btn.classList.toggle('active', clubsEditMode);
        btn.textContent = clubsEditMode ? 'وضع التعديل' : 'تعديل';
    }

    if (currentOpenClub) {
        openClubDetail(currentOpenClub);
    }

    if (typeof showToast === 'function') {
        showToast(clubsEditMode ? 'Edit mode ON' : 'Edit mode OFF', true);
    }
}


async function addPlayerPrompt() {

    if (!currentOpenClub) return;

    const name = prompt('اسم اللاعب الجديد:');
    if (!name || name.trim() === '') return;

    const players = clubsData[currentOpenClub] || [];

    if (players.indexOf(name.trim()) !== -1) {
        alert('اللاعب موجود بالفعل');
        return;
    }

    players.push(name.trim());

    const ok = await saveClubPlayers(currentOpenClub, players);

    if (ok) {
        openClubDetail(currentOpenClub);
        if (typeof showToast === 'function') showToast('تمت الإضافة', true);
    } else {
        alert('فشل الحفظ');
    }
}


async function deletePlayer(team, index) {

    if (!clubsEditMode) return;

    const players = clubsData[team] || [];
    const playerName = players[index];

    if (!confirm('حذف اللاعب: ' + playerName + '؟')) return;

    players.splice(index, 1);

    const ok = await saveClubPlayers(team, players);

    if (ok) {
        openClubDetail(team);
        if (typeof showToast === 'function') showToast('تم الحذف', true);
    } else {
        alert('فشل الحذف');
    }
}


/* =========================================================
   LOAD
========================================================= */

async function loadClubs() {

    const loadingEl = document.getElementById('clubsLoading');

    const timeout = setTimeout(function() {
        if (loadingEl) loadingEl.style.display = 'none';
    }, 5000);

    if (!clubsLoaded) {
        await loadClubsData();
    }

    renderClubsList();

    clearTimeout(timeout);

    if (loadingEl) loadingEl.style.display = 'none';
}


window.clubsReload = function() {
    clubsLoaded = false;
    loadClubs();
};

window.openClubPlayers = openClubPlayers;
window.closeClubPlayers = closeClubPlayers;
window.openClubDetail = openClubDetail;
window.closeClubDetail = closeClubDetail;


document.addEventListener('DOMContentLoaded', function() {
    setTimeout(function() {
        if (!clubsLoaded) {
            loadClubsData();
        }
    }, 2000);
});


/* =========================================================
   مزامنة أسماء المديرين من دوريات الفانتازي (كل دوري = نادٍ)
========================================================= */
const CLUBS_FPL_LEAGUES = {
    'ARS': 369450, 'AVL': 369537, 'BOU': 369291, 'BRE': 369578, 'BHA': 369606, 'CHE': 369638, 'COV': 369673, 'CRY': 369721,
    'EVE': 369745, 'FUL': 369770, 'HUL': 369795, 'IPS': 369827, 'LEE': 369850, 'LIV': 370310, 'MCI': 369942, 'MUN': 369961,
    'NEW': 369987, 'NOT': 370008, 'SUN': 370048, 'TOT': 370074
};
async function clubsSyncFromFpl(force) {
    try {
        if (!window.sbClient ||  typeof PLAYERS_TEAMS === 'undefined') return;
        const KEY = 'tg_clubs_sync_ts4';
        if (!force && Date.now() - parseInt(localStorage.getItem(KEY) || '0', 10) < 24 * 3600 * 1000) return;
        const alias = { 'Coventry': 'Coventry City', 'Hull': 'Hull City', 'Ipswich': 'Ipswich Town', 'Leeds': 'Leeds United', 'Tottenham': 'Spurs', "Nott'm Forest": 'Nottingham Forest' };
        const API = 'https://fpl-api.aaa117703.workers.dev';
        const ADMIN_ID = 2984723;
        try {
            const ov = (typeof tgLoadLeagueOverrides === 'function') ? await tgLoadLeagueOverrides() : [];
            ov.forEach(function (o) {
                Object.keys(CLUBS_FPL_LEAGUES).forEach(function (cd) {
                    let nm = (typeof teamsMap !== 'undefined' && teamsMap[cd]) ? teamsMap[cd].name : cd;
                    nm = alias[nm] || nm;
                    if (String(nm).toLowerCase() === String(o.name).toLowerCase()) CLUBS_FPL_LEAGUES[cd] = o.id;
                });
            });
        } catch (e) {}
        const codes = Object.keys(CLUBS_FPL_LEAGUES);
        const rows = [], upd = {}, cand = {}, perClub = {};
        for (let i = 0; i < codes.length; i++) {
            const code = codes[i];
            let name = (typeof teamsMap !== 'undefined' && teamsMap[code]) ? teamsMap[code].name : code;
            if (!PLAYERS_TEAMS.hasOwnProperty(name)) name = alias[name] || name;
            if (!PLAYERS_TEAMS.hasOwnProperty(name)) continue;
            let results = null, news = [], adminE = null;
            for (let t = 0; t < 3 && !results; t++) {
                try {
                    const r = await fetch(API + '/?type=league&id=' + CLUBS_FPL_LEAGUES[code]);
                    if (r.ok) {
                        const j = await r.json();
                        const d = (j && j.data && !Array.isArray(j.data) && j.data.standings) ? j.data : j;
                        results = (d && d.standings && d.standings.results) || null;
                        news = (d && d.new_entries && d.new_entries.results) || [];
                        adminE = (d && d.league && d.league.admin_entry) || null;
                    }
                } catch (e) {}
                if (!results) await new Promise(function (r) { setTimeout(r, 500 * (t + 1)); });
            }
            if (!results || (results.length + news.length) === 0) continue;
            if (results.length + news.length > 20) { perClub[name] = { local: true }; continue; }
            perClub[name] = { local: false };
            results.concat([]).forEach(function (m) { if (m.entry !== ADMIN_ID && m.entry !== adminE) (cand[m.entry] = cand[m.entry] || []).push({ name: name, isNew: false, n: m.player_name || m.entry_name }); });
            news.forEach(function (m) { if (m.entry !== ADMIN_ID && m.entry !== adminE) (cand[m.entry] = cand[m.entry] || []).push({ name: name, isNew: true, n: m.player_name || m.entry_name }); });
        }
        const lists = {};
        Object.keys(perClub).forEach(function (n) { lists[n] = []; });
        Object.keys(cand).forEach(function (e) {
            const pick = cand[e].filter(function (x) { return x.isNew; })[0] || cand[e][0];
            if (lists[pick.name]) lists[pick.name].push(pick.n);
        });
        Object.keys(perClub).forEach(function (n) {
            const list = perClub[n].local ? PLAYERS_TEAMS[n].slice() : lists[n];
            rows.push({ team: n, managers: list, updated_at: new Date().toISOString() });
            upd[n] = list;
        });
        if (rows.length < 15) return;
        const { error } = await window.sbClient.from('managers_by_team').upsert(rows, { onConflict: 'team' });
        if (error) { console.warn('[Clubs] sync error', error.message); return; }
        Object.keys(upd).forEach(function (k) { clubsData[k] = upd[k]; });
        localStorage.setItem(KEY, String(Date.now()));
        if (typeof renderClubsList === 'function' && document.getElementById('clubsList')) { try { renderClubsList(); } catch (e) {} }
        console.log('[Clubs] synced', rows.length, 'clubs from FPL leagues');
    } catch (e) { console.warn('[Clubs] sync failed', e); }
}
window.clubsSyncFromFpl = clubsSyncFromFpl;
