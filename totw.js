/* =========================================================
   totw.js — v116
   - إصلاح: مشكلة GW6 الفارغة (Fallback إذا كان الفلتر يمنع 20 مدير)
========================================================= */

const TOTW_TOTAL_PAGES = 7;
const TOTW_TOP_COUNT = 20;
const TOTW_SQUAD_SIZE = 11;

let currentTOTWView = 'squad';
let currentTOTWData = [];
let currentTOTWSelected = [];
let currentTOTWRound = 0;
let currentTOTWSaved = false;

/* =========================================================
   HELPERS
========================================================= */

function shortenPlayerName(name) {
    if (!name) return name;
    const result = name.trim();
    if (result.length <= 12) return result;
    return result.substring(0, 12);
}

function getLatestRound() {
    const saved = parseInt(localStorage.getItem('fpl_last_round') || '0', 10);
    return isNaN(saved) ? 0 : saved;
}

function normalizeTOTWSelected(players, selected) {
    const ids = {}; (players || []).forEach(function(p) { ids[p.entry] = true; });
    let out = (selected || []).filter(function(e) { return ids[e]; });
    if (out.length < TOTW_SQUAD_SIZE) {
        const top = [...(players || [])].sort(function(a, b) { return (b.event_total || 0) - (a.event_total || 0); });
        for (let i = 0; i < top.length && out.length < TOTW_SQUAD_SIZE; i++) {
            if (out.indexOf(top[i].entry) === -1) out.push(top[i].entry);
        }
    }
    return out.slice(0, TOTW_SQUAD_SIZE);
}

function getSelectedPlayers() {
    return currentTOTWData.filter(function(p) {
        return currentTOTWSelected.indexOf(p.entry) !== -1;
    });
}

/* =========================================================
   SAVE / LOAD SNAPSHOT
========================================================= */

async function saveTOTWSnapshot(round, players, selected) {
    if (!window.sbClient) return false;
    if (!round || !players || players.length === 0) return false;

    try {
        const { error } = await window.sbClient
            .from('saved_totw')
            .upsert({
                round: round,
                data: { players: players, selected: selected || [] },
                created_at: new Date().toISOString()
            }, { onConflict: 'round' });

        if (error) {
            console.error('Save TOTW error:', error);
            return false;
        }
        console.log('TOTW saved for round', round);
        return true;
    } catch (e) {
        console.error('Save TOTW exception:', e);
        return false;
    }
}

async function loadTOTWSnapshot(round) {
    if (!window.sbClient) return null;

    try {
        const { data, error } = await window.sbClient
            .from('saved_totw')
            .select('data')
            .eq('round', round)
            .maybeSingle();

        if (error) {
            console.error('Load TOTW error:', error);
            return null;
        }
        if (!data || !data.data) return null;

        if (data.data.players && Array.isArray(data.data.players)) {
            if (data.data.players.length < TOTW_SQUAD_SIZE) return null;
            return {
                players: data.data.players,
                selected: Array.isArray(data.data.selected) ? data.data.selected : []
            };
        }

        if (Array.isArray(data.data)) {
            return {
                players: data.data,
                selected: data.data.map(function(p){ return p.entry; })
            };
        }

        return null;
    } catch (e) {
        console.error('Load TOTW exception:', e);
        return null;
    }
}

/* =========================================================
   GET TOP 20 (تم إصلاحه)
========================================================= */

function getTOTWTop20(allResults) {
    const sorted = [...allResults].sort(function(a, b) {
        return (b.event_total || 0) - (a.event_total || 0);
    });

    // المحاولة الأولى: فلترة حسب الفريق
    let filtered = sorted.filter(function(m) {
        if (typeof findPlayerTeam !== 'function') return true;
        const rawName = m.player_name || m.entry_name || '';
        const teamName = findPlayerTeam(rawName) || '';
        return teamName !== '';
    });

    // الخطة البديلة: إذا كان الفلتر يمنعنا من الحصول على 20 مدير، نتجاهله
    // ونأخذ أعلى 20 مدير بناءً على نقاط الجولة فقط.
    if (filtered.length < TOTW_TOP_COUNT) {
        console.log('[TOTW] Filtered list too short (' + filtered.length + '), falling back to top 20 overall.');
        filtered = sorted;
    }

    console.log('TOTW Filter result: ' + filtered.length + ' / ' + sorted.length);

    return filtered.slice(0, TOTW_TOP_COUNT);
}

/* =========================================================
   SWITCH VIEW
========================================================= */

function switchTOTWView(view) {
    currentTOTWView = view;

    const squadBtn = document.getElementById('totwSquadBtn');
    const listBtn = document.getElementById('totwListBtn');

    if (squadBtn) squadBtn.classList.toggle('active', view === 'squad');
    if (listBtn) listBtn.classList.toggle('active', view === 'list');

    const pitchWrapper = document.getElementById('totwPitchWrapper');
    const listWrapper = document.getElementById('totwListWrapper');

    if (view === 'list') {
        if (pitchWrapper) pitchWrapper.style.display = 'none';
        if (listWrapper) listWrapper.style.display = 'block';
    } else {
        if (pitchWrapper) pitchWrapper.style.display = 'flex';
        if (listWrapper) listWrapper.style.display = 'none';
        renderTOTWCards(getSelectedPlayers());
    }
}

/* =========================================================
   RENDER SQUAD
========================================================= */

function renderTOTWCards(selectedPlayers) {
    const pitch = document.getElementById('totwPlayers');
    if (!pitch) return;

    const sorted = [...(selectedPlayers || [])].sort(function(a, b) {
        return (b.event_total || 0) - (a.event_total || 0);
    });

    const fwd = sorted.slice(0, 3);
    const mid = sorted.slice(3, 6);
    const def = sorted.slice(6, 10);
    const gk  = sorted.slice(10, 11);

    let html = '';

    html += '<div class="totw-row totw-row-gk">';
    html += gk.map(createTOTWCard).join('');
    html += '</div>';

    html += '<div class="totw-row totw-row-def">';
    html += def.map(createTOTWCard).join('');
    html += '</div>';

    html += '<div class="totw-row totw-row-mid">';
    html += mid.map(createTOTWCard).join('');
    html += '</div>';

    html += '<div class="totw-row totw-row-fwd">';
    html += fwd.map(createTOTWCard).join('');
    html += '</div>';

    pitch.innerHTML = html;
}

/* =========================================================
   CREATE CARD
========================================================= */

function createTOTWCard(player) {
    if (!player) return '';

    const rawName = player.player_name || player.entry_name || 'Unknown';
    const name = shortenPlayerName(rawName);
    const points = player.event_total || 0;

    let teamName = '';
    if (typeof findPlayerTeam === 'function') {
        teamName = findPlayerTeam(rawName) || '';
    }

    let shirtHtml = '';

    if (teamName && typeof TEAMS_SHIRTS !== 'undefined' && TEAMS_SHIRTS[teamName]) {
        shirtHtml =
            '<div class="tc-shirt">' +
                '<img src="./' + TEAMS_SHIRTS[teamName].file + '" alt="" onerror="this.style.display=\'none\'">' +
            '</div>';
    } else if (teamName && typeof TEAMS_LOGOS !== 'undefined' && TEAMS_LOGOS[teamName]) {
        shirtHtml =
            '<div class="tc-shirt tc-shirt-fallback">' +
                '<img src="./' + TEAMS_LOGOS[teamName] + '" alt="" onerror="this.style.display=\'none\'">' +
            '</div>';
    } else {
        shirtHtml = '<div class="tc-shirt tc-shirt-empty"></div>';
    }

    return '<div class="totw-card">' +
        shirtHtml +
        '<div class="tc-name">' + name + '</div>' +
        '<div class="tc-points">' + points + '</div>' +
    '</div>';
}

/* =========================================================
   RENDER LIST
========================================================= */

function renderTOTWList(players) {
    const listWrapper = document.getElementById('totwListWrapper');
    if (!listWrapper) return;

    let html = '';

    const saveClass = currentTOTWSaved ? ' saved' : '';
    const saveText = currentTOTWSaved ? 'SAVED' : 'SAVE';

    html += '<div class="totw-count-bar">';
    html += '<div>Selected: <span class="count-num' + (currentTOTWSelected.length === TOTW_SQUAD_SIZE ? ' full' : '') + '">' + currentTOTWSelected.length + '</span> / ' + TOTW_SQUAD_SIZE + '</div>';
    html += '<div class="totw-actions">';
    html += '<button class="save-btn' + saveClass + '" onclick="saveTOTWSelection()">' + saveText + '</button>';
    html += '<button class="reset-btn" onclick="resetTOTWSelection()">Reset</button>';
    html += '</div>';
    html += '</div>';

    html += '<div class="totw-list-header">';
    html += '<div class="totw-list-h-check">✓</div>';
    html += '<div class="totw-list-h-rank">#</div>';
    html += '<div class="totw-list-h-logo"></div>';
    html += '<div class="totw-list-h-team">Team & Manager</div>';
    html += '<div class="totw-list-h-gw">GW</div>';
    html += '<div class="totw-list-h-total">Total</div>';
    html += '</div>';

    players.forEach(function(player, index) {

        const entryId = player.entry;
        const rawName = player.player_name || player.entry_name || 'Unknown';
        const entryName = player.entry_name || '';
        const points = player.event_total || 0;
        const total = player.total || 0;
        const isSelected = currentTOTWSelected.indexOf(entryId) !== -1;

        let teamName = '';
        if (typeof findPlayerTeam === 'function') {
            teamName = findPlayerTeam(rawName) || '';
        }

        let logoHtml = '';
        if (teamName && typeof TEAMS_LOGOS !== 'undefined' && TEAMS_LOGOS[teamName]) {
            logoHtml = '<div class="totw-list-logo">' +
                '<img src="./' + TEAMS_LOGOS[teamName] + '" onerror="this.style.display=\'none\'">' +
            '</div>';
        } else {
            logoHtml = '<div class="totw-list-logo totw-list-logo-empty">★</div>';
        }

        html += '<div class="totw-list-item' + (isSelected ? ' selected' : '') + '" data-entry="' + entryId + '" onclick="toggleTOTWSelection(' + entryId + ')">';
        html += '<div class="totw-list-check' + (isSelected ? ' checked' : '') + '">' + (isSelected ? '✓' : '') + '</div>';
        html += '<div class="totw-list-rank">' + (index + 1) + '</div>';
        html += logoHtml;
        html += '<div class="totw-list-names">';
        html += '<div class="totw-list-entry">' + (entryName || rawName) + '</div>';
        html += '<div class="totw-list-player">' + rawName + '</div>';
        html += '</div>';
        html += '<div class="totw-list-gw">' + points + '</div>';
        html += '<div class="totw-list-total">' + total + '</div>';
        html += '</div>';
    });

    listWrapper.innerHTML = html;
}

/* =========================================================
   TOGGLE SELECTION
========================================================= */

function toggleTOTWSelection(entryId) {
    const idx = currentTOTWSelected.indexOf(entryId);

    if (idx !== -1) {
        currentTOTWSelected.splice(idx, 1);
    } else {
        if (currentTOTWSelected.length >= TOTW_SQUAD_SIZE) {
            if (typeof showToast === 'function') {
                showToast('Squad full (11)', false);
            } else {
                alert('التشكيلة كاملة');
            }
            return;
        }
        currentTOTWSelected.push(entryId);
    }

    currentTOTWSaved = false;

    renderTOTWCards(getSelectedPlayers());
    renderTOTWList(currentTOTWData);
}

function resetTOTWSelection() {
    currentTOTWSelected = currentTOTWData.slice(0, TOTW_SQUAD_SIZE).map(function(p) {
        return p.entry;
    });
    currentTOTWSaved = false;

    renderTOTWCards(getSelectedPlayers());
    renderTOTWList(currentTOTWData);
}

/* =========================================================
   SAVE BUTTON
========================================================= */

async function saveTOTWSelection() {
    if (!currentTOTWRound) {
        if (typeof showToast === 'function') showToast('No round loaded', false);
        return;
    }

    if (typeof showToast === 'function') showToast('Saving...', false);

    const ok = await saveTOTWSnapshot(
        currentTOTWRound,
        currentTOTWData,
        currentTOTWSelected
    );

    if (ok) {
        currentTOTWSaved = true;
        renderTOTWList(currentTOTWData);
        if (typeof showToast === 'function') showToast('Saved!', true);
    } else {
        if (typeof showToast === 'function') showToast('Save failed', false);
    }
}

/* =========================================================
   LOAD TOTW
========================================================= */

async function loadTOTW() {

    const loadingBox = document.getElementById('totwLoadingBox');
    const pitchWrapper = document.getElementById('totwPitchWrapper');
    const listWrapper = document.getElementById('totwListWrapper');
    const errorBox = document.getElementById('totwErrorBox');

    if (!loadingBox) return;

    loadingBox.style.display = 'block';
    if (pitchWrapper) pitchWrapper.style.display = 'none';
    if (listWrapper) listWrapper.style.display = 'none';
    if (errorBox) errorBox.style.display = 'none';

    try {
        const viewingRound = currentRound;
        const latestRound = getLatestRound();
        currentTOTWRound = viewingRound;

        let players = null;
        let selected = null;

        const earlySnap = await loadTOTWSnapshot(viewingRound);
        if (earlySnap && earlySnap.players && earlySnap.players.length > 0 && !(latestRound > 0 && viewingRound < latestRound)) {
            players = earlySnap.players;
            selected = earlySnap.selected && earlySnap.selected.length > 0
                ? earlySnap.selected
                : players.slice(0, TOTW_SQUAD_SIZE).map(function(p){ return p.entry; });
            currentTOTWSaved = true;
        } else if (latestRound > 0 && viewingRound < latestRound) {
            const snapshot = await loadTOTWSnapshot(viewingRound);

            if (snapshot && snapshot.players && snapshot.players.length > 0) {
                players = snapshot.players;
                selected = snapshot.selected && snapshot.selected.length > 0
                    ? snapshot.selected
                    : players.slice(0, TOTW_SQUAD_SIZE).map(function(p){ return p.entry; });
                currentTOTWSaved = true;
            } else {
                loadingBox.style.display = 'none';
                if (errorBox) {
                    errorBox.style.display = 'block';
                    errorBox.innerHTML =
                        '⚠️ <strong>TOTW الجولة ' + viewingRound + ' غير متوفر</strong><br>' +
                        '<span style="font-size:12px;color:#999;">لم يتم حفظ بيانات هذه الجولة</span>';
                }
                return;
            }
        } else {
            const allResults = await getAllManagersCached();

            if (!allResults || allResults.length === 0) {
                throw new Error('No data received');
            }

            players = getTOTWTop20(allResults);
            selected = players.slice(0, TOTW_SQUAD_SIZE).map(function(p){ return p.entry; });
            currentTOTWSaved = false;

            const existing = await loadTOTWSnapshot(viewingRound);
            if (existing && existing.selected && existing.selected.length > 0) {
                selected = existing.selected;
                currentTOTWSaved = true;
            }
        }

        currentTOTWData = players;
        currentTOTWSelected = normalizeTOTWSelected(players, selected);

        renderTOTWCards(getSelectedPlayers());
        renderTOTWList(players);

        loadingBox.style.display = 'none';

        if (currentTOTWView === 'list') {
            if (listWrapper) listWrapper.style.display = 'block';
        } else {
            if (pitchWrapper) pitchWrapper.style.display = 'flex';
        }

    } catch (e) {
        console.error('TOTW Error:', e);
        loadingBox.style.display = 'none';
        if (errorBox) {
            errorBox.style.display = 'block';
            errorBox.textContent = '⚠️ Error: ' + e.message;
        }
    }
}

/* =========================================================
   SAVE MANUAL TOTW
========================================================= */

async function saveManualTOTW(round) {
    if (!round) return false;

    try {
        const allResults = await getAllManagersCached();

        if (!allResults || allResults.length === 0) {
            console.warn('No results to save');
            return false;
        }

        const players = getTOTWTop20(allResults);
        const selected = currentTOTWSelected.length > 0
            ? currentTOTWSelected
            : players.slice(0, TOTW_SQUAD_SIZE).map(function(p){ return p.entry; });

        const ok = await saveTOTWSnapshot(round, players, selected);

        if (ok) console.log('Manual TOTW saved for round', round);
        return ok;

    } catch (e) {
        console.error('saveManualTOTW error:', e);
        return false;
    }
}

/* =========================================================
   INIT
========================================================= */

/* ===== حفظ تشكيلة الأسبوع تلقائياً عند انتهاء الجولة ===== */
async function totwAutoSaveFinished() {
    try {
        if (!window.sbClient || typeof MANAGERS_WORKER_URL === 'undefined') return;
        const FPLW = 'https://fpl-api.aaa117703.workers.dev';
        const res = await fetch(FPLW + '/?type=current');
        if (!res.ok) return;
        const j = await res.json();
        const bs = (j && j.data && j.data.events) ? j.data : j;
        const ev = ((bs && bs.events) || []).find(function(e) { return e.is_current; });
        if (!ev) return;
        /* ننتظر انتهاء كل مباريات الجولة + 15 ساعة على آخر مباراة */
        const fr = await fetch(FPLW + '/?type=fixtures&gw=' + ev.id);
        if (!fr.ok) return;
        const fx = await fr.json();
        if (!Array.isArray(fx) || !fx.length) return;
        if (!fx.every(function(f) { return f.finished || f.finished_provisional; })) return;
        const lastKick = Math.max.apply(null, fx.map(function(f) { return new Date(f.kickoff_time).getTime(); }));
        if (Date.now() < lastKick + 15 * 3600 * 1000) return;
        const done = localStorage.getItem('totw_auto_' + ev.id);
        if (done === '1') return;
        const existing = await loadTOTWSnapshot(ev.id);
        if (existing && existing.players && existing.players.length >= TOTW_SQUAD_SIZE) { localStorage.setItem('totw_auto_' + ev.id, '1'); return; }
        const all = await getAllManagersCached(true);
        if (!all || all.length < 100) return;
        const players = getTOTWTop20(all);
        if (players.length < TOTW_SQUAD_SIZE) return;
        const selected = players.slice(0, TOTW_SQUAD_SIZE).map(function(p) { return p.entry; });
        if (await saveTOTWSnapshot(ev.id, players, selected)) {
            localStorage.setItem('totw_auto_' + ev.id, '1');
            if (currentRound === ev.id) loadTOTW();
        }
    } catch (e) { console.warn('[TOTW] auto-save failed', e); }
}

document.addEventListener('DOMContentLoaded', function() {
    loadTOTW();
    setTimeout(totwAutoSaveFinished, 5000);
    setInterval(totwAutoSaveFinished, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', function() { if (!document.hidden) totwAutoSaveFinished(); });
});

window.toggleTOTWSelection = toggleTOTWSelection;
window.resetTOTWSelection = resetTOTWSelection;
window.saveTOTWSelection = saveTOTWSelection;
