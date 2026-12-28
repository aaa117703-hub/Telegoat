/* =========================================================
   fixtures.js — v42
   - إضافة: Champions Cup tab + فحص القفل
========================================================= */

function initRoundDropdown() {
    const select = document.getElementById('roundSelect');
    if (!select) return;

    select.innerHTML = '';

    for (let i = 1; i <= 38; i++) {
        const opt = document.createElement('option');
        opt.value = i;
        opt.innerText = 'Round ' + i;
        if (i === currentRound) opt.selected = true;
        select.appendChild(opt);
    }
}


function selectRound(value) {
    currentRound = parseInt(value, 10);
    localStorage.setItem('fpl_last_round', currentRound);
    renderFixtures();
    if (activeTab === 'standings') renderStandings();
}


function changeRound(step) {
    currentRound += step;
    if (currentRound < 1) currentRound = 1;
    if (currentRound > 38) currentRound = 38;
    localStorage.setItem('fpl_last_round', currentRound);
    renderFixtures();
    if (activeTab === 'standings') renderStandings();
}


/* =========================================================
   SWITCH TAB
========================================================= */

/* ===== تحميل كأس GOAT LEAGUE عند الطلب فقط (يسرّع فتح الموقع) ===== */
var TG_CUP_VER = '18';
var _tgCupPromise = null;
function tgLoadCup() {
    if (typeof loadChampions === 'function' && window.__tgCupReady) return Promise.resolve();
    if (_tgCupPromise) return _tgCupPromise;
    var css = ['pitch-fpl.css', 'champions.css', 'champions-draw.css', 'champions-captains.css', 'champions-special.css'];
    var js = ['champions.js', 'champions-draw.js', 'champions-captains.js', 'champions-special.js', 'cup-adapter.js'];
    css.forEach(function (f) {
        var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = f + '?v=' + TG_CUP_VER; document.head.appendChild(l);
    });
    _tgCupPromise = js.reduce(function (p, f) {
        return p.then(function () {
            return new Promise(function (res, rej) {
                var s = document.createElement('script'); s.src = f + '?v=' + TG_CUP_VER; s.async = false;
                s.onload = res; s.onerror = function () { rej(new Error('load ' + f)); };
                document.head.appendChild(s);
            });
        });
    }, Promise.resolve()).then(function () { window.__tgCupReady = true; }).catch(function (e) {
        _tgCupPromise = null; throw e;
    });
    return _tgCupPromise;
}

function switchTab(tabName) {

    if (
        typeof isLocked === 'function' &&
        typeof isAdmin === 'function' &&
        !isAdmin()
    ) {

        if (tabName === 'fixtures' && isLocked('fixtures')) {
            showSectionMaintenance('المواجهات');
            return;
        }

        if (tabName === 'standings' && isLocked('standings')) {
            showSectionMaintenance('الترتيب');
            return;
        }

        if (tabName === 'totw' && isLocked('totw')) {
            showSectionMaintenance('تشكيلة الأسبوع');
            return;
        }

        if (tabName === 'cup' && isLocked('cup')) {
            showSectionMaintenance('الكأس');
            return;
        }

        if (tabName === 'champions' && isLocked('champions')) {
            showSectionMaintenance('الدوري');
            return;
        }
    }

    if (typeof hideSectionMaintenance === 'function') {
        hideSectionMaintenance();
    }

    activeTab = tabName;
    try { tgNavSync(); } catch (e) {}

    const tabs = document.querySelectorAll('.tab-content');
    tabs.forEach(function(el) { el.classList.remove('active'); });

    if (tabName === 'standings') {
        const el = document.getElementById('standingsTab');
        if (el) el.classList.add('active');
        renderStandings();
    } else if (tabName === 'totw') {
        const el = document.getElementById('totwTab');
        if (el) el.classList.add('active');
        if (typeof loadTOTW === 'function') loadTOTW();
    } else if (tabName === 'stats') {
        const el = document.getElementById('statsTab');
        if (el) el.classList.add('active');
        if (typeof loadStats === 'function') loadStats();
    } else if (tabName === 'champions') {
        const el = document.getElementById('championsTab');
        if (el) el.classList.add('active');
        if (typeof ccInit === 'function') ccInit();
    } else if (tabName === 'cup') {
        const el = document.getElementById('cupTab');
        if (el) el.classList.add('active');
        var cupEl = document.getElementById('tgCupContent');
        if (cupEl && !window.__tgCupReady) cupEl.innerHTML = '<div style="text-align:center;padding:60px 20px;color:#A78BFA;font-weight:800;">بطولة دوري التليغوت…</div>';
        tgLoadCup().then(function () { if (typeof loadChampions === 'function') loadChampions(); })
            .catch(function () { if (cupEl) cupEl.innerHTML = '<div style="text-align:center;padding:60px 20px;color:#F87171;">تعذّر تحميل الكأس — تأكد من الإنترنت وحدّث الصفحة</div>'; });
    } else if (tabName === 'lineups') {
        const el = document.getElementById('lineupsTab');
        if (el) el.classList.add('active');
        if (window.LL) window.LL.show();
    } else if (tabName === 'settings') {
        const el = document.getElementById('settingsTab');
        if (el) el.classList.add('active');
    } else {
        const el = document.getElementById('fixturesTab');
        if (el) el.classList.add('active');
    }
    tgNavSync();
}

function tgNavSync() {
    var cur = (typeof activeTab !== 'undefined' && activeTab) ? activeTab : 'fixtures';
    document.body.classList.toggle('is-settings-tab', cur === 'settings');
    document.querySelectorAll('.tg-bottom-nav-item').forEach(function (btn) {
        btn.classList.toggle('active', btn.dataset.tab === cur);
    });
}


/* =========================================================
   SECRET PANEL — Edit Mode فقط
========================================================= */

function unlockSecretPanel() {

    const pass = prompt('Enter password:');

    if (pass === null) return;

    if (pass === '1999') {

        editMode = true;

        localStorage.setItem('tg_admin', 'true');

        const panel = document.getElementById('editPanel');
        if (panel) panel.style.display = 'flex';

        renderFixtures();

        showToast('Edit mode enabled', true);

        return;
    }

    alert('Incorrect password!');
}


function unlockEditWithPassword() {
    unlockSecretPanel();
}


function exitEditMode() {
    editMode = false;

    const panel = document.getElementById('editPanel');
    if (panel) panel.style.display = 'none';

    renderFixtures();
    renderStandings();
}


function updateScore(round, idx, type, val) {
    scoresStorage['r' + round + '_m' + idx + '_' + type] = val;
}


/* =========================================================
   RENDER FIXTURES
========================================================= */

function renderFixtures() {
    try {
        const list = document.getElementById('fixturesList');
        const title = document.getElementById('currentRoundTitle');
        const selectEl = document.getElementById('roundSelect');
        const fixturesTitle = document.getElementById('fixturesBannerTitle');

        if (!list) return;

        if (title) title.innerText = 'MATCHWEEK ' + currentRound;
        if (selectEl) selectEl.value = currentRound;
        if (fixturesTitle) fixturesTitle.innerText = 'MATCHWEEK ' + currentRound;

        list.innerHTML = '';

        const matches = matchweeks[currentRound] || [];

        matches.forEach(function(match, idx) {
            const home = teamsMap[match[0]] || { name: match[0], logo: '' };
            const away = teamsMap[match[1]] || { name: match[1], logo: '' };

            const homeScore = scoresStorage['r' + currentRound + '_m' + idx + '_home'];
            const awayScore = scoresStorage['r' + currentRound + '_m' + idx + '_away'];

            const homeScoreStr = (homeScore === undefined || homeScore === null) ? '' : homeScore;
            const awayScoreStr = (awayScore === undefined || awayScore === null) ? '' : awayScore;

            let scoreContent = '';

            if (editMode) {
                scoreContent =
                    '<input type="number" class="score-input" id="home_r' + currentRound + '_m' + idx + '" value="' + homeScoreStr + '" placeholder="0" oninput="updateScore(' + currentRound + ',' + idx + ',\'home\',this.value)">' +
                    '<span class="vs-text">-</span>' +
                    '<input type="number" class="score-input" id="away_r' + currentRound + '_m' + idx + '" value="' + awayScoreStr + '" placeholder="0" oninput="updateScore(' + currentRound + ',' + idx + ',\'away\',this.value)">';
            } else {
                const hDisplay = homeScoreStr !== '' ? homeScoreStr : '-';
                const aDisplay = awayScoreStr !== '' ? awayScoreStr : '-';

                scoreContent =
                    '<span class="score-display">' + hDisplay + '</span>' +
                    '<span class="vs-text">-</span>' +
                    '<span class="score-display">' + aDisplay + '</span>';
            }

            const imgOnError = 'this.style.display=\'none\'';

            list.innerHTML +=
                '<div class="fixture-row">' +
                    '<div class="team-box home">' +
                        '<span>' + home.name + '</span>' +
                        '<span class="logo-24">' +
                            '<img src="./' + home.logo + '" alt="' + home.name + '" onerror="' + imgOnError + '">' +
                        '</span>' +
                    '</div>' +
                    '<div class="match-score-center">' + scoreContent + '</div>' +
                    '<div class="team-box away">' +
                        '<span class="logo-24">' +
                            '<img src="./' + away.logo + '" alt="' + away.name + '" onerror="' + imgOnError + '">' +
                        '</span>' +
                        '<span>' + away.name + '</span>' +
                    '</div>' +
                '</div>';
        });
        if (typeof llAfterRenderFixtures === 'function') { try { llAfterRenderFixtures(currentRound, matches); } catch (e) {} }
    } catch (e) {
        console.error('renderFixtures error:', e);
    }
}


/* =========================================================
   SAVE
========================================================= */

async function saveCurrentRound() {
    if (isSaving) return;

    isSaving = true;
    showToast('Saving...', false);

    const saveBtn = document.getElementById('saveRoundBtn');
    const clearBtn = document.getElementById('clearRoundBtn');
    if (saveBtn) saveBtn.disabled = true;
    if (clearBtn) clearBtn.disabled = true;

    const matches = matchweeks[currentRound] || [];

    matches.forEach(function(match, idx) {
        const homeInput = document.getElementById('home_r' + currentRound + '_m' + idx);
        const awayInput = document.getElementById('away_r' + currentRound + '_m' + idx);

        if (homeInput && awayInput) {
            scoresStorage['r' + currentRound + '_m' + idx + '_home'] = homeInput.value;
            scoresStorage['r' + currentRound + '_m' + idx + '_away'] = awayInput.value;
        }
    });

    localStorage.setItem('fpl_scores', JSON.stringify(scoresStorage));
    localStorage.setItem('fpl_last_round', currentRound);

    let result = { ok: true };

    try {
        result = await saveRoundToSupabase(currentRound, matchweeks, scoresStorage);
    } catch (e) {
        result = { ok: false, error: e };
    }

    if (result.ok && typeof saveManualTOTW === 'function') {
        try {
            await saveManualTOTW(currentRound);
        } catch (e) {
            console.warn('TOTW snapshot failed:', e);
        }
    }

    if (result.ok && typeof saveCurrentRanks === 'function') {
        try {
            await saveCurrentRanks(currentRound);
        } catch (e) {
            console.warn('Save ranks failed:', e);
        }
    }

    isSaving = false;
    if (saveBtn) saveBtn.disabled = false;
    if (clearBtn) clearBtn.disabled = false;

    if (result.ok) {
        showToast('Saved successfully', true);
        exitEditMode();
    } else {
        let errMsg = 'Unknown error';
        if (result.error && result.error.message) errMsg = result.error.message;
        else if (result.error) errMsg = String(result.error);
        showToast('Save failed: ' + errMsg, false, 20000);
    }
}


/* =========================================================
   CLEAR
========================================================= */

async function clearCurrentRound() {
    if (isSaving) return;

    const confirmed = confirm('Clear round ' + currentRound + '?');
    if (!confirmed) return;

    isSaving = true;
    showToast('Clearing...', false);

    const saveBtn = document.getElementById('saveRoundBtn');
    const clearBtn = document.getElementById('clearRoundBtn');
    if (saveBtn) saveBtn.disabled = true;
    if (clearBtn) clearBtn.disabled = true;

    const matches = matchweeks[currentRound] || [];

    matches.forEach(function(match, idx) {
        delete scoresStorage['r' + currentRound + '_m' + idx + '_home'];
        delete scoresStorage['r' + currentRound + '_m' + idx + '_away'];
    });

    localStorage.setItem('fpl_scores', JSON.stringify(scoresStorage));

    let result = { ok: true };

    try {
        result = await clearRoundFromSupabase(currentRound);
    } catch (e) {
        result = { ok: false, error: e };
    }

    isSaving = false;
    if (saveBtn) saveBtn.disabled = false;
    if (clearBtn) clearBtn.disabled = false;

    if (result.ok) {
        showToast('Round cleared', true);
        exitEditMode();
    } else {
        let errMsg = 'Unknown error';
        if (result.error && result.error.message) errMsg = result.error.message;
        else if (result.error) errMsg = String(result.error);
        showToast('Clear failed: ' + errMsg, false, 20000);
    }
}


setInterval(function() {
    if (Object.keys(scoresStorage).length > 0) {
        localStorage.setItem('fpl_scores', JSON.stringify(scoresStorage));
    }
}, 5000);


function setupEruda() {
    let clickCount = 0;
    let clickTimer = null;

    const titleEl = document.getElementById('currentRoundTitle');
    if (!titleEl) return;

    titleEl.addEventListener('click', function() {
        clickCount++;
        clearTimeout(clickTimer);

        if (clickCount >= 5) {
            clickCount = 0;
            var openEruda = function() {
                try { eruda.init(); eruda.show(); } catch (e) {}
            };
            if (typeof eruda !== 'undefined' && eruda.init) {
                openEruda();
            } else {
                var sc = document.createElement('script');
                sc.src = 'https://cdn.jsdelivr.net/npm/eruda@2.4.1/eruda.js';
                sc.onload = openEruda;
                document.head.appendChild(sc);
            }
        }

        clickTimer = setTimeout(function() { clickCount = 0; }, 2000);
    });
}
