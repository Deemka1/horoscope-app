const HOROSCOPE_DATA_VERSION = '2026.12.06.1';
const ASTRO_API = 'https://astro-calc.fit-for.workers.dev';
let selectedBirthPlace = null;
let currentNatalForTransits = null;
let currentNatalData = null;
let currentDailyForecastData = null;
let currentDailyForecastPlace = '';
let activeSavedChartId = null;
const NATAL_STORAGE_KEY = 'astro.savedNatalCharts.v1';
let horoscopeData = null;
let monthlyForecastData = null;
let monthlyForecastLoadError = false;
let selectedEditorialMonth = '01';
let currentSign = null;
let currentPeriod = 'today';
const SAVED_SIGN_KEY = 'astro.savedSunSign.v1';

const ANALYTICS_API = ASTRO_API + '/analytics';
const ANALYTICS_CONSENT_KEY = 'astro.analyticsConsent.v1';
const ANALYTICS_SESSION_KEY = 'astro.analyticsSession.v1';
const ANALYTICS_SOURCE_KEY = 'astro.analyticsSource.v1';
let analyticsConsentMemory = null;
const ANALYTICS_EVENTS = new Set([
    'page_view', 'tab_opened', 'horoscope_sign_selected', 'horoscope_period_selected',
    'natal_entry_cta_clicked', 'natal_city_search_started', 'natal_city_search_succeeded',
    'natal_city_search_failed', 'natal_city_selected',
    'natal_calculation_started', 'natal_calculation_succeeded', 'natal_calculation_failed',
    'personal_forecast_succeeded', 'personal_forecast_failed',
    'personal_transits_succeeded', 'personal_transits_failed',
    'natal_chart_saved', 'share_link_created', 'shared_chart_viewed', 'shared_chart_cta_clicked'
]);

function analyticsIsEnabled() {
    try { return localStorage.getItem(ANALYTICS_CONSENT_KEY) === 'yes'; }
    catch (error) { return analyticsConsentMemory === 'yes'; }
}

function getAnalyticsSessionId() {
    try {
        let id = sessionStorage.getItem(ANALYTICS_SESSION_KEY);
        if (!id) {
            id = crypto.randomUUID();
            sessionStorage.setItem(ANALYTICS_SESSION_KEY, id);
        }
        return id;
    } catch (error) {
        return '';
    }
}

function getAnalyticsSource() {
    const allowed = new Set(['direct', 'youtube', 'tiktok', 'instagram', 'pinterest', 'telegram', 'vk', 'dzen', 'search', 'other']);
    try {
        const saved = sessionStorage.getItem(ANALYTICS_SOURCE_KEY);
        if (allowed.has(saved)) return saved;

        const params = new URLSearchParams(window.location.search);
        const rawSource = (params.get('utm_source') || params.get('src') || '').toLowerCase();
        const key = rawSource.replace(/[^a-z0-9]/g, '');
        const aliases = {
            youtube: 'youtube', youtu: 'youtube', yt: 'youtube',
            tiktok: 'tiktok',
            instagram: 'instagram', inst: 'instagram', ig: 'instagram',
            pinterest: 'pinterest', pin: 'pinterest',
            telegram: 'telegram', tme: 'telegram', tg: 'telegram',
            vk: 'vk', vkontakte: 'vk',
            dzen: 'dzen', zen: 'dzen',
            google: 'search', yandex: 'search', bing: 'search', search: 'search'
        };
        let source = aliases[key] || '';
        if (!source && document.referrer) {
            const host = new URL(document.referrer).hostname.toLowerCase();
            const isHost = (domain) => host === domain || host.endsWith('.' + domain);
            if (isHost('youtube.com') || isHost('youtu.be')) source = 'youtube';
            else if (isHost('tiktok.com')) source = 'tiktok';
            else if (isHost('instagram.com')) source = 'instagram';
            else if (isHost('pinterest.com') || isHost('pin.it')) source = 'pinterest';
            else if (isHost('t.me') || isHost('telegram.me')) source = 'telegram';
            else if (isHost('vk.com')) source = 'vk';
            else if (isHost('dzen.ru')) source = 'dzen';
            else if (isHost('google.com') || isHost('yandex.ru') || isHost('bing.com') || isHost('duckduckgo.com')) source = 'search';
            else source = 'other';
        }
        if (!source) source = rawSource ? 'other' : (document.referrer ? 'other' : 'direct');
        sessionStorage.setItem(ANALYTICS_SOURCE_KEY, source);
        return source;
    } catch (error) {
        return 'direct';
    }
}

function trackEvent(eventName, page) {
    if (!analyticsIsEnabled() || !ANALYTICS_EVENTS.has(eventName)) return;
    const sessionId = getAnalyticsSessionId();
    if (!sessionId) return;
    fetch(ANALYTICS_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: eventName, page, sessionId, source: getAnalyticsSource() }),
        keepalive: true
    }).catch(() => {});
}

function renderAnalyticsConsent() {
    const banner = document.getElementById('analyticsConsentBanner');
    if (!banner) return;
    let choice = analyticsConsentMemory;
    try { choice = localStorage.getItem(ANALYTICS_CONSENT_KEY) || choice; } catch (error) {}
    banner.hidden = choice === 'yes' || choice === 'no';
}

function chooseAnalyticsConsent(allowed) {
    analyticsConsentMemory = allowed ? 'yes' : 'no';
    try { localStorage.setItem(ANALYTICS_CONSENT_KEY, allowed ? 'yes' : 'no'); } catch (error) {}
    renderAnalyticsConsent();
    if (allowed) {
        trackEvent('page_view', getCurrentAnalyticsPage());
    }
}

function openAnalyticsPreferences() {
    analyticsConsentMemory = null;
    const banner = document.getElementById('analyticsConsentBanner');
    if (!banner) return;
    try { localStorage.removeItem(ANALYTICS_CONSENT_KEY); } catch (error) {}
    banner.hidden = false;
}

function getCurrentAnalyticsPage() {
    if (window.location.hash.startsWith('#shared-chart=')) return 'shared';
    const active = document.querySelector('.screen.active');
    return active && active.id === 'screen-ascendant' ? 'natal' :
        active && active.id === 'screen-spheres' ? 'spheres' :
        active && active.id === 'screen-transits' ? 'transits' :
        active && active.id === 'screen-history' ? 'history' :
        active && active.id === 'screen-compatibility' ? 'compatibility' :
        active && active.id === 'screen-dictionary' ? 'dictionary' :
        active && active.id === 'screen-about' ? 'profile' : 'horoscope';
}



function readSavedNatalCharts() {
    try {
        const saved = JSON.parse(localStorage.getItem(NATAL_STORAGE_KEY) || '[]');
        return Array.isArray(saved) ? saved.filter(item => item && item.id && item.natalData) : [];
    } catch (error) {
        console.warn('Не удалось прочитать сохранённые карты:', error);
        return [];
    }
}

function writeSavedNatalCharts(charts) {
    try {
        localStorage.setItem(NATAL_STORAGE_KEY, JSON.stringify(charts));
        return true;
    } catch (error) {
        console.error('Не удалось сохранить карты на устройстве:', error);
        return false;
    }
}

function renderSavedNatalLibrary() {
    const container = document.getElementById('savedNatalLibrary');
    if (!container) return;
    const charts = readSavedNatalCharts();
    if (!charts.length) {
        container.innerHTML = '<section class="saved-library"><h3>Мои сохранённые карты</h3>' + renderNatalBackupControls() + '<p class="natal-muted">Здесь появятся карты и история прогнозов, которые сохранишь на этом устройстве.</p></section>';
        return;
    }
    container.innerHTML = '<section class="saved-library"><h3>Мои сохранённые карты · ' + charts.length + '</h3>' + renderNatalBackupControls() +
        charts.map(chart => {
            const data = chart.natalData;
            const label = (data.place && data.place.name ? data.place.name.split(',')[0] : 'Место не указано') +
                ' · ' + (data.calculation && data.calculation.localTime ? data.calculation.localTime : 'дата рождения');
            const history = Array.isArray(chart.forecasts) ? chart.forecasts : [];
            return '<article class="saved-chart-card"><div class="saved-chart-heading"><strong>' + escapeHtml(label) + '</strong>' +
                '<span>' + history.length + ' прогнозов</span></div><div class="saved-chart-actions">' +
                '<button type="button" class="segment saved-open-btn" data-chart-id="' + escapeHtml(chart.id) + '">Открыть карту</button>' +
                (history.length ? '<button type="button" class="segment saved-chart-history-btn" data-chart-id="' + escapeHtml(chart.id) + '">Открыть общую историю</button>' : '') +
                '<button type="button" class="saved-delete-btn saved-delete-chart-btn" data-chart-id="' + escapeHtml(chart.id) + '">Удалить</button></div></article>';
        }).join('') + '<p class="natal-footnote">Данные хранятся только в локальном хранилище этого браузера и не синхронизируются между устройствами.</p></section>';
    container.querySelectorAll('.saved-open-btn').forEach(button => {
        button.addEventListener('click', () => restoreSavedNatalChart(button.dataset.chartId));
    });
    container.querySelectorAll('.saved-delete-chart-btn').forEach(button => {
        button.addEventListener('click', () => deleteSavedNatalChart(button.dataset.chartId));
    });
    container.querySelectorAll('.saved-chart-history-btn').forEach(button => {
        button.addEventListener('click', openSavedForecastHistory);
    });
}

function renderNatalBackupControls() {
    return '<div class="natal-backup-actions">' +
        '<button type="button" class="segment" onclick="downloadNatalBackup()">Скачать резервную копию</button>' +
        '<button type="button" class="segment" onclick="document.getElementById(\'natalBackupFile\').click()">Импортировать файл</button>' +
        '<input type="file" id="natalBackupFile" accept=".json,application/json" hidden onchange="importNatalBackup(event)">' +
        '</div><p class="natal-muted">Перенеси JSON-файл на другое устройство или восстанови карты после очистки браузера.</p>';
}

function downloadNatalBackup() {
    const charts = readSavedNatalCharts();
    if (!charts.length) {
        alert('Пока нечего сохранять: сначала сохрани натальную карту.');
        return;
    }
    const backup = {
        format: 'astro-natal-backup',
        version: 1,
        exportedAt: new Date().toISOString(),
        charts
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'astro-natal-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function isValidImportedNatalChart(data) {
    const signs = Object.keys(NATAL_SIGN_GUIDES);
    const planetNames = Object.keys(NATAL_PLANET_GUIDES);
    const planetKeys = {
        sun: 'Солнце', moon: 'Луна', mercury: 'Меркурий', venus: 'Венера',
        mars: 'Марс', jupiter: 'Юпитер', saturn: 'Сатурн', uranus: 'Уран',
        neptune: 'Нептун', pluto: 'Плутон'
    };
    const aspectNames = Object.keys(NATAL_ASPECT_GUIDES);
    const finiteRange = (value, min, max) => Number.isFinite(Number(value)) && Number(value) >= min && Number(value) < max;
    const longitudeMatches = (longitude, sign, degree) => {
        const signIndex = signs.indexOf(sign);
        const normalizedLongitude = Number(longitude);
        const normalizedDegree = Number(degree);
        return signIndex >= 0 &&
            Math.floor(normalizedLongitude / 30) === signIndex &&
            Math.abs((normalizedLongitude % 30) - normalizedDegree) <= 0.02;
    };

    if (!data || !data.ascendant || !signs.includes(data.ascendant.sign) ||
        !finiteRange(data.ascendant.degree, 0, 30) || !finiteRange(data.ascendant.longitude, 0, 360) ||
        !longitudeMatches(data.ascendant.longitude, data.ascendant.sign, data.ascendant.degree)) return false;

    if (!Array.isArray(data.planets) || data.planets.length !== 10) return false;
    const seenPlanetNames = new Set();
    const seenPlanetKeys = new Set();
    if (!data.planets.every(planet => {
        if (!planet || planetKeys[planet.key] !== planet.name || !signs.includes(planet.sign) ||
            !Number.isInteger(Number(planet.house)) || Number(planet.house) < 1 || Number(planet.house) > 12 ||
            !finiteRange(planet.degree, 0, 30) || !finiteRange(planet.longitude, 0, 360) ||
            typeof planet.retrograde !== 'boolean' ||
            !longitudeMatches(planet.longitude, planet.sign, planet.degree)) return false;
        const expectedHouse = (signs.indexOf(planet.sign) - signs.indexOf(data.ascendant.sign) + 12) % 12 + 1;
        if (Number(planet.house) !== expectedHouse || seenPlanetNames.has(planet.name) || seenPlanetKeys.has(planet.key)) return false;
        seenPlanetNames.add(planet.name);
        seenPlanetKeys.add(planet.key);
        return true;
    }) || seenPlanetNames.size !== planetNames.length || seenPlanetKeys.size !== 10) return false;

    if (!Array.isArray(data.houses) || data.houses.length !== 12 || !data.houses.every((house, index) =>
        house && Number(house.number) === index + 1 &&
        house.sign === signs[(signs.indexOf(data.ascendant.sign) + index) % 12]
    )) return false;

    if (!Array.isArray(data.aspects) || data.aspects.length > 45 || !data.aspects.every(aspect =>
        aspect && planetNames.includes(aspect.planet1) && planetNames.includes(aspect.planet2) &&
        aspectNames.includes(aspect.aspect) && finiteRange(aspect.orb, 0, 180)
    )) return false;

    return Boolean(
        data.place && typeof data.place.name === 'string' && data.place.name.length > 0 &&
        data.calculation && typeof data.calculation.localTime === 'string' &&
        typeof data.calculation.timezone === 'string' && typeof data.calculation.utc === 'string' &&
        ['exact', 'approximate'].includes(data.calculation.timeAccuracy)
    );
}

function importNatalBackup(event) {
    const file = event && event.target && event.target.files && event.target.files[0];
    if (!file) return;
    const input = event.target;
    if (file.size > 5 * 1024 * 1024) {
        alert('Файл слишком большой. Размер резервной копии не должен превышать 5 МБ.');
        input.value = '';
        return;
    }
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const backup = JSON.parse(String(reader.result || ''));
            if (!backup || backup.format !== 'astro-natal-backup' || backup.version !== 1 || !Array.isArray(backup.charts)) {
                throw new Error('Файл не похож на резервную копию ASTRO.');
            }
            if (backup.charts.length > 5) {
                throw new Error('В резервной копии может быть не больше пяти натальных карт.');
            }
            const imported = backup.charts.filter(chart =>
                chart && typeof chart.id === 'string' && isValidImportedNatalChart(chart.natalData)
            ).map(chart => ({
                id: chart.id.slice(0, 100),
                savedAt: typeof chart.savedAt === 'string' ? chart.savedAt : new Date().toISOString(),
                natalData: chart.natalData,
                forecasts: Array.isArray(chart.forecasts) ? chart.forecasts.filter(item =>
                    item && ['day', 'week', 'month'].includes(item.period) &&
                    item.data && typeof item.data === 'object' && !Array.isArray(item.data) &&
                    typeof item.savedAt === 'string' && Number.isFinite(Date.parse(item.savedAt)) &&
                    typeof item.dayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dayKey)
                ).slice(-20) : []
            }));
            if (!imported.length) throw new Error('В файле не найдено корректных натальных карт.');
            const current = readSavedNatalCharts();
            const merged = new Map(current.map(chart => [chart.id, chart]));
            imported.forEach(chart => merged.set(chart.id, chart));
            const restored = Array.from(merged.values()).sort((a, b) =>
                new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
            ).slice(0, 5);
            if (!writeSavedNatalCharts(restored)) throw new Error('Не удалось записать данные. Возможно, в браузере закончилось место.');
            activeSavedChartId = null;
            renderSavedNatalLibrary();
            renderDailyHomeBrief();
            alert('Импортировано карт: ' + Math.min(imported.length, restored.length) + '.');
        } catch (error) {
            alert(error.message || 'Не удалось прочитать резервную копию.');
        } finally {
            if (input) input.value = '';
        }
    };
    reader.onerror = () => {
        alert('Не удалось прочитать выбранный файл.');
        if (input) input.value = '';
    };
    reader.readAsText(file);
}

function saveCurrentNatalChart() {
    if (!currentNatalData) return;
    const charts = readSavedNatalCharts();
    let chart = charts.find(item => item.id === activeSavedChartId);
    if (!chart) {
        chart = {
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            savedAt: new Date().toISOString(),
            natalData: currentNatalData,
            forecasts: []
        };
        charts.unshift(chart);
        activeSavedChartId = chart.id;
    } else {
        chart.natalData = currentNatalData;
    }
    if (charts.length > 5) charts.length = 5;
    if (!writeSavedNatalCharts(charts)) {
        alert('Не удалось сохранить данные. Возможно, в браузере закончилось место.');
        return;
    }
    const result = document.getElementById('ascendantResult');
    if (result) result.innerHTML = renderNatalChart(currentNatalData);
    renderSavedNatalLibrary();
    renderDailyHomeBrief();
    trackEvent('natal_chart_saved', 'natal');
}

function restoreSavedNatalChart(id) {
    const chart = readSavedNatalCharts().find(item => item.id === id);
    if (!chart) return;
    if (!isValidImportedNatalChart(chart.natalData)) {
        alert('Эта сохранённая карта повреждена или имеет неподдерживаемый формат. Если у тебя есть резервная копия, импортируй её заново.');
        return;
    }
    activeSavedChartId = chart.id;
    currentNatalData = chart.natalData;
    lifeSpheresData = null;
    currentNatalForTransits = {
        planets: chart.natalData.planets.map(planet => ({ key: planet.key, name: planet.name, house: planet.house, longitude: planet.longitude })),
        ascendant: { longitude: chart.natalData.ascendant.longitude }
    };
    const result = document.getElementById('ascendantResult');
    if (result) result.innerHTML = renderNatalChart(currentNatalData);
    const screen = document.getElementById('screen-ascendant');
    if (screen) {
        document.querySelectorAll('.tab-item').forEach(tab => tab.classList.toggle('active', tab.dataset.screen === 'ascendant'));
        document.querySelectorAll('.screen').forEach(item => item.classList.toggle('active', item.id === 'screen-ascendant'));
        document.querySelector('.content').scrollTop = 0;
    }
    renderSavedNatalLibrary();
    renderDailyHomeBrief();
}

function deleteSavedNatalChart(id) {
    const charts = readSavedNatalCharts().filter(item => item.id !== id);
    if (!writeSavedNatalCharts(charts)) {
        alert('Не удалось удалить сохранённую карту.');
        return;
    }
    if (activeSavedChartId === id) activeSavedChartId = null;
    renderSavedNatalLibrary();
    renderDailyHomeBrief();
}

function saveForecastToHistory(period, data) {
    if (!activeSavedChartId) return;
    const charts = readSavedNatalCharts();
    const chart = charts.find(item => item.id === activeSavedChartId);
    if (!chart) return;
    if (!Array.isArray(chart.forecasts)) chart.forecasts = [];
    const now = new Date();
    const dayKey = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    // Recalculation on the same day updates the snapshot instead of filling history with duplicates.
    const existing = chart.forecasts.findIndex(item => item.period === period && item.dayKey === dayKey);
    const snapshot = { period, dayKey, savedAt: now.toISOString(), data };
    if (existing >= 0) chart.forecasts[existing] = snapshot;
    else chart.forecasts.push(snapshot);
    chart.forecasts.sort((left, right) => new Date(left.savedAt) - new Date(right.savedAt));
    if (chart.forecasts.length > 20) chart.forecasts.splice(0, chart.forecasts.length - 20);
    if (writeSavedNatalCharts(charts)) {
        renderSavedNatalLibrary();
        renderSavedHistory();
        renderDailyHomeBrief();
    }
}


function buildDailyReturnBrief(charts) {
    const daily = [];
    const allForecasts = [];
    charts.forEach(chart => {
        (Array.isArray(chart.forecasts) ? chart.forecasts : []).forEach(item => {
            if (!item || !item.data || !['day', 'week', 'month'].includes(item.period)) return;
            allForecasts.push({ chart, ...item });
            if (item.period === 'day' && item.dayKey) daily.push({ chart, ...item });
        });
    });
    daily.sort((a, b) => String(b.dayKey).localeCompare(String(a.dayKey)) ||
        new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
    const latest = daily[0];
    const previous = latest ? daily.find(item => item.chart.id === latest.chart.id && item.dayKey !== latest.dayKey) : null;
    let changeHtml = '<p class="daily-return-muted">Сравнение появится после сохранения прогнозов за разные дни. Загляни сюда завтра и обнови прогноз на день.</p>';
    if (latest && previous) {
        const keyOf = event => [event.transitPlanet, event.aspect, event.natalPlanet, event.natalHouse].map(value => String(value || '').toLowerCase()).join('|');
        const currentEvents = Array.isArray(latest.data.events)
            ? latest.data.events.filter(event => event && typeof event === 'object') : [];
        const oldEvents = Array.isArray(previous.data.events)
            ? previous.data.events.filter(event => event && typeof event === 'object') : [];
        const oldKeys = new Set(oldEvents.map(keyOf));
        const currentKeys = new Set(currentEvents.map(keyOf));
        const added = currentEvents.filter(event => !oldKeys.has(keyOf(event)));
        const eased = oldEvents.filter(event => !currentKeys.has(keyOf(event)));
        const oldDate = new Date(previous.savedAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
        const newDate = new Date(latest.savedAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
        changeHtml = '<p class="daily-return-muted">Сравнение прогнозов: ' + escapeHtml(oldDate) + ' → ' + escapeHtml(newDate) + '.</p>' +
            '<div class="daily-return-stats"><div><strong>' + added.length + '</strong><span>новых тем</span></div><div><strong>' + eased.length + '</strong><span>тем больше нет в списке</span></div><div><strong>' + currentEvents.length + '</strong><span>активных тем сейчас</span></div></div>' +
            (added.length ? '<ul class="daily-return-list">' + added.slice(0, 3).map(event => '<li><strong>' + escapeHtml(event.transitPlanet || 'Транзит') + ' · ' + escapeHtml(event.aspect || '') + ' · ' + escapeHtml(event.natalPlanet || '') + '</strong><span>' + escapeHtml((event.interpretation && event.interpretation.title) || 'Новая транзитная тема') + '</span></li>').join('') + '</ul>' :
            '<p class="daily-return-muted">Состав значимых тем не изменился — можно сравнить детали прогноза ниже.</p>');
    }
    const now = Date.now();
    const upcoming = allForecasts.flatMap(item => (Array.isArray(item.data.events) ? item.data.events : [])
        .filter(event => event && typeof event === 'object')
        .map(event => ({ event, timestamp: Date.parse(event.closestAt) })))
        .filter(item => Number.isFinite(item.timestamp) && item.timestamp > now)
        .sort((a, b) => a.timestamp - b.timestamp)[0];
    let nextHtml = '<p class="daily-return-muted">Ближайшее событие пока не найдено. Обнови прогноз на неделю или месяц — здесь появится ближайшее окно транзита, если оно есть в расчёте.</p>';
    if (upcoming) {
        const event = upcoming.event;
        const meaning = event.interpretation || {};
        const date = new Date(upcoming.timestamp).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
        nextHtml = '<div class="daily-return-next-date">' + escapeHtml(date) + '</div><h3>' +
            escapeHtml(meaning.title || [event.transitPlanet, event.aspect, event.natalPlanet].filter(Boolean).join(' · ')) +
            '</h3><p>' + escapeHtml(meaning.meaning || 'Аспект связывает темы транзитной и натальной планет.') + '</p>' +
            (meaning.advice ? '<p><strong>На что обратить внимание:</strong> ' + escapeHtml(meaning.advice) + '</p>' : '') +
            '<p class="daily-return-muted">Это астрологическое окно, а не обещание события.</p>';
    }
    return '<details class="daily-return-progressive"><summary>Что изменилось и что впереди</summary>' +
        '<section class="daily-return-brief"><div class="daily-return-heading"><span>ТВОЙ ЕЖЕДНЕВНЫЙ ОРИЕНТИР</span><h2>Что изменилось и что впереди</h2></div>' +
        '<div class="daily-return-grid"><article><h3>Со вчерашнего прогноза</h3>' + changeHtml + '</article>' +
        '<article><h3>Ближайшее астрологическое окно</h3>' + nextHtml + '</article></div></section></details>';
}

let dailyHomeRequestChartId = null;
let dailyHomeRequestInFlight = false;

function syncHomeProgressiveSections() {
    const hasSavedCharts = readSavedNatalCharts().length > 0;
    const generalForecastPanel = document.getElementById('generalForecastPanel');
    if (generalForecastPanel) {
        generalForecastPanel.open = !hasSavedCharts;
        generalForecastPanel.classList.toggle('first-visit', !currentSign);
    }
    const natalEntryCard = document.querySelector('.natal-entry-card');
    if (natalEntryCard) natalEntryCard.classList.toggle('hidden', hasSavedCharts);
}

function renderDailyHomeBrief() {
    const container = document.getElementById('dailyHomeBrief');
    if (!container) return;
    syncHomeProgressiveSections();
    const charts = readSavedNatalCharts();
    if (!charts.length) {
        activeSavedChartId = null;
        currentNatalData = null;
        currentNatalForTransits = null;
        // Keep the free general horoscope as the first experience; the natal CTA already follows it.
        container.innerHTML = '';
        return;
    }

    charts.sort((a, b) => new Date(b.savedAt || 0).getTime() - new Date(a.savedAt || 0).getTime());
    const chart = charts[0];
    const natal = chart.natalData;
    if (!natal || !Array.isArray(natal.planets) || !natal.ascendant) {
        container.innerHTML = '<section class="daily-home-empty"><div><span>ТВОЙ ЛИЧНЫЙ ОРИЕНТИР</span><h2>Не удалось открыть сохранённую карту</h2><p>Открой раздел «Натальная карта» и проверь сохранённые данные.</p></div><button type="button" class="primary-btn" id="dailyHomeChartCta">Мои карты</button></section>';
        const button = document.getElementById('dailyHomeChartCta');
        if (button) button.addEventListener('click', openNatalCalculator);
        return;
    }

    activeSavedChartId = chart.id;
    currentNatalData = natal;
    currentNatalForTransits = {
        planets: natal.planets.map(planet => ({ key: planet.key, name: planet.name, house: planet.house, longitude: planet.longitude })),
        ascendant: { longitude: natal.ascendant.longitude }
    };
    const place = natal.place && natal.place.name ? natal.place.name.split(',')[0] : 'Моя натальная карта';
    const dayKey = [new Date().getFullYear(), String(new Date().getMonth() + 1).padStart(2, '0'), String(new Date().getDate()).padStart(2, '0')].join('-');
    const history = Array.isArray(chart.forecasts) ? chart.forecasts : [];
    const today = history.find(item => item && item.period === 'day' && item.dayKey === dayKey && item.data);

    if (today) {
        container.innerHTML = renderDailyHomeForecast(today.data, place);
        bindDailyHomeActions(today.data);
        return;
    }

    if (dailyHomeRequestInFlight && dailyHomeRequestChartId === chart.id) return;
    dailyHomeRequestInFlight = true;
    dailyHomeRequestChartId = chart.id;
    container.innerHTML = '<section class="daily-home-loading"><span class="daily-home-kicker">ТВОЙ ЛИЧНЫЙ ПРОГНОЗ НА СЕГОДНЯ</span><h2>Сверяем транзиты с твоей картой…</h2><p>Это займёт несколько секунд. Данные рождения остаются в этом браузере и используются только для расчёта.</p><div class="daily-home-loader" aria-hidden="true"></div></section>';
    fetch(ASTRO_API + '/forecast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ natal: currentNatalForTransits, period: 'day' })
    }).then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Не удалось рассчитать персональный прогноз');
        if (activeSavedChartId !== chart.id) return;
        saveForecastToHistory('day', data);
        const currentContainer = document.getElementById('dailyHomeBrief');
        if (currentContainer) {
            currentContainer.innerHTML = renderDailyHomeForecast(data, place);
            bindDailyHomeActions(data);
        }
        trackEvent('personal_forecast_succeeded', 'horoscope');
    }).catch(error => {
        if (activeSavedChartId !== chart.id) return;
        const currentContainer = document.getElementById('dailyHomeBrief');
        if (currentContainer) {
            currentContainer.innerHTML = '<section class="daily-home-empty"><div><span>ТВОЙ ЛИЧНЫЙ ОРИЕНТИР</span><h2>Личный прогноз пока не загрузился</h2><p>' + escapeHtml(error.message || 'Проверь соединение и попробуй ещё раз.') + '</p></div><button type="button" class="primary-btn" id="dailyHomeRetryBtn">Повторить расчёт</button></section>';
            const button = document.getElementById('dailyHomeRetryBtn');
            if (button) button.addEventListener('click', () => {
                dailyHomeRequestInFlight = false;
                dailyHomeRequestChartId = null;
                renderDailyHomeBrief();
            });
        }
        trackEvent('personal_forecast_failed', 'horoscope');
    }).finally(() => {
        if (dailyHomeRequestChartId === chart.id) {
            dailyHomeRequestInFlight = false;
            dailyHomeRequestChartId = null;
        }
    });
}

function renderDailyHomeNextEvent(data) {
    const events = data && Array.isArray(data.events) ? data.events : [];
    const now = Date.now();
    const next = events.map(event => ({ event, timestamp: Date.parse(event && event.closestAt) }))
        .filter(item => Number.isFinite(item.timestamp) && item.timestamp > now)
        .sort((a, b) => a.timestamp - b.timestamp)[0];
    if (!next) return '<section class="daily-home-next"><span>БЛИЖАЙШЕЕ ОКНО</span><h3>Ближайшее событие не выделено</h3><p>В сегодняшнем расчёте нет будущего точного среза. Для более широкой картины открой прогноз на неделю или месяц.</p></section>';
    const event = next.event;
    const reading = event.interpretation || {};
    const date = new Date(next.timestamp).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const title = reading.title || [event.transitPlanet, event.aspect, event.natalPlanet].filter(Boolean).join(' · ') || 'Астрологический аспект';
    return '<section class="daily-home-next"><span>БЛИЖАЙШЕЕ АСТРОЛОГИЧЕСКОЕ ОКНО</span><div class="daily-home-next-date">' +
        escapeHtml(date) + '</div><h3>' + escapeHtml(title) + '</h3><p>' +
        escapeHtml(reading.meaning || 'Транзит связывает темы планет и соответствующих домов натальной карты.') + '</p>' +
        (reading.advice ? '<p><strong>Практический ориентир:</strong> ' + escapeHtml(reading.advice) + '</p>' : '') +
        (reading.opportunity ? '<p><strong>Возможность:</strong> ' + escapeHtml(reading.opportunity) + '</p>' : '') +
        (reading.risk ? '<p><strong>Риск:</strong> ' + escapeHtml(reading.risk) + '</p>' : '') +
        '<small class="daily-home-next-note">Астрологическая интерпретация, а не обещание события.</small></section>';
}

function renderDailyHomeForecast(data, place) {
    currentDailyForecastData = data;
    currentDailyForecastPlace = place || '';
    const narrative = data && data.narrative && typeof data.narrative === 'object' ? data.narrative : {};
    const events = data && Array.isArray(data.events) ? data.events : [];
    const first = events.find(event => event && event.interpretation) || events[0];
    const interpretation = first && first.interpretation ? first.interpretation : {};
    const headline = narrative.headline || 'Твой день в контексте натальной карты';
    const overview = narrative.overview || 'Сегодняшний личный прогноз рассчитан по транзитам к планетам и домам твоей натальной карты.';
    const normalizeForecastText = value => String(value || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru-RU');
    const overviewText = normalizeForecastText(overview);
    const skyEvent = events.find(event => event && event.interpretation &&
      normalizeForecastText(event.interpretation.meaning) &&
      normalizeForecastText(event.interpretation.meaning) !== overviewText);
    const skyInterpretation = skyEvent && skyEvent.interpretation ? skyEvent.interpretation : {};
    const seenRhythmTexts = new Set();
    const rows = [
      narrative.focus ? {label:'ФОКУС', value:narrative.focus, tone:'lavender'} : null,
      narrative.advice ? {label:'ПОДСКАЗКА', value:narrative.advice, tone:'gold'} : null,
      interpretation.title ? {label:'ТРАНЗИТ', value:interpretation.title, tone:'sage'} : null
    ].filter(Boolean).filter(row => {
      const normalized = String(row.value).replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru-RU');
      if (!normalized || seenRhythmTexts.has(normalized)) return false;
      seenRhythmTexts.add(normalized);
      return true;
    });
    const rhythm = rows.length ? '<section class="figma-home-rhythm"><div class="figma-home-section-title"><h3>РИТМ ДНЯ</h3><span>' + rows.length + ' ориентира</span></div>' +
      rows.map(row => '<div class="figma-home-rhythm-row"><i class="' + row.tone + '"></i><div><span>' + row.label + '</span><p>' + escapeHtml(row.value) + '</p></div><b>↗</b></div>').join('') + '</section>' : '';
    const sky = '<section class="figma-home-sky"><div class="figma-home-section-title"><h3>НЕБО СЕЙЧАС</h3><button type="button" class="figma-home-transits-link" id="dailyHomeOpenTransitsBtn">Все транзиты →</button></div>' +
      (skyEvent ? '<article><i></i><div><span>' + escapeHtml([skyEvent.transitPlanet, skyEvent.aspect, skyEvent.natalPlanet].filter(Boolean).join(' · ') || 'АСТРОЛОГИЧЕСКИЙ АКЦЕНТ') + '</span><p>' + escapeHtml(skyInterpretation.meaning) + '</p>' +
        (skyInterpretation.advice ? '<p><strong>Подсказка:</strong> ' + escapeHtml(skyInterpretation.advice) + '</p>' : '') +
        (skyInterpretation.opportunity ? '<p><strong>Возможность:</strong> ' + escapeHtml(skyInterpretation.opportunity) + '</p>' : '') +
        (skyInterpretation.risk ? '<p><strong>Риск:</strong> ' + escapeHtml(skyInterpretation.risk) + '</p>' : '') +
        '</div></article>' :
      '<p class="figma-home-sky-empty">Главный транзит уже отражён в основной карточке. Открой все транзиты, чтобы посмотреть остальные астрологические акценты.</p>') + '</section>';
    return '<section class="daily-home-personal figma-home-card"><span class="daily-home-kicker">СЕГОДНЯ ДЛЯ ТЕБЯ</span><h2>' + escapeHtml(headline) + '</h2><p class="figma-home-overview">' + escapeHtml(overview) + '</p><div class="figma-home-card-footer"><div><span>ПО НАТАЛЬНОЙ КАРТЕ</span><strong>' + escapeHtml(place || 'Твоя карта') + '</strong></div><button type="button" id="dailyHomeOpenForecastBtn">Подробнее ↗</button></div></section>' +
      rhythm + sky +
      '<div class="figma-home-quick-actions"><button type="button" id="dailyHomeSpheresBtn">Сферы</button><button type="button" id="dailyHomeHistoryBtn">История</button><button type="button" id="dailyHomeShareBtn">Поделиться</button></div>' +
      '<p class="daily-home-disclaimer">Астрологическая интерпретация — символический ориентир, а не обещание конкретных событий.</p>';
}

function renderDailyForecastScreen(data, place) {
    const narrative = data && data.narrative && typeof data.narrative === 'object' ? data.narrative : {};
    const events = Array.isArray(data && data.events) ? data.events : [];
    const date = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
    const eventCards = events.filter(event => event && typeof event === 'object').slice(0, 8).map(event => {
        const reading = event.interpretation || {};
        const title = reading.title || [event.transitPlanet, event.aspect, event.natalPlanet].filter(Boolean).join(' · ') || 'Астрологическая тема';
        const time = event.closestAt && Number.isFinite(Date.parse(event.closestAt))
            ? new Date(event.closestAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
        return '<article class="daily-reading-event"><div class="daily-reading-event-top"><span>' +
            escapeHtml([event.transitPlanet, event.aspect, event.natalPlanet].filter(Boolean).join(' · ') || 'ТРАНЗИТ') +
            '</span>' + (time ? '<time>' + escapeHtml(time) + '</time>' : '') + '</div><h3>' +
            escapeHtml(title) + '</h3><p>' + escapeHtml(reading.meaning || 'Аспект связывает темы планет и домов натальной карты.') +
            '</p>' + (reading.advice ? '<p class="daily-reading-advice"><strong>Подсказка:</strong> ' + escapeHtml(reading.advice) + '</p>' : '') +
            (reading.opportunity ? '<p class="daily-reading-opportunity"><strong>Возможность:</strong> ' + escapeHtml(reading.opportunity) + '</p>' : '') +
            (reading.risk ? '<p class="daily-reading-risk"><strong>Риск:</strong> ' + escapeHtml(reading.risk) + '</p>' : '') + '</article>';
    }).join('');
    return '<div class="daily-reading-toolbar"><button type="button" class="daily-reading-back" id="dailyForecastBackBtn">← На главную</button><span>' +
        escapeHtml(date) + '</span></div><section class="daily-reading-hero"><span class="daily-home-kicker">ТВОЙ ПЕРСОНАЛЬНЫЙ ПРОГНОЗ</span><p class="daily-reading-place">Натальная карта · ' +
        escapeHtml(place || 'личные транзиты') + '</p><h2>' + escapeHtml(narrative.headline || 'Твой день в контексте натальной карты') +
        '</h2><p class="daily-reading-overview">' + escapeHtml(narrative.overview || 'Сегодняшний прогноз рассчитан по транзитам к твоей натальной карте.') +
        '</p>' + (narrative.focus ? '<div class="daily-reading-focus"><span>ГЛАВНАЯ ТЕМА ДНЯ</span><p>' + escapeHtml(narrative.focus) + '</p></div>' : '') +
        (narrative.advice ? '<div class="daily-reading-tip"><span>ТВОЯ ПОДСКАЗКА</span><p>' + escapeHtml(narrative.advice) + '</p></div>' : '') +
        '</section><section class="daily-reading-timeline"><div class="daily-reading-section-heading"><span>КАК ПРОЖИТЬ ДЕНЬ</span><h2>Астрологические акценты</h2></div>' +
        (eventCards || '<p class="daily-reading-empty">На сегодня нет выделенных аспектов в заданных орбисах. Это не означает, что день будет пустым или лишённым возможностей.</p>') +
        '</section><p class="daily-reading-disclaimer">Астрологическая интерпретация — символический ориентир, а не обещание конкретных событий.</p>';
}

function openDailyForecastScreen(data, place) {
    const screen = document.getElementById('screen-daily');
    if (!screen) return;
    screen.innerHTML = renderDailyForecastScreen(data || currentDailyForecastData, place || currentDailyForecastPlace);
    document.querySelectorAll('.screen').forEach(item => item.classList.toggle('active', item.id === 'screen-daily'));
    document.querySelectorAll('.tab-item').forEach(tab => tab.classList.toggle('active', tab.dataset.screen === 'horoscope'));
    const back = document.getElementById('dailyForecastBackBtn');
    if (back) back.addEventListener('click', () => {
        document.querySelectorAll('.screen').forEach(item => item.classList.toggle('active', item.id === 'screen-horoscope'));
        const content = document.querySelector('.content');
        if (content) content.scrollTop = 0;
    });
    const content = document.querySelector('.content');
    if (content) content.scrollTop = 0;
}

function bindDailyHomeActions(data) {
    const openForecastButton = document.getElementById('dailyHomeOpenForecastBtn');
    if (openForecastButton) openForecastButton.addEventListener('click', () => openDailyForecastScreen(data, currentDailyForecastPlace));
    const shareButton = document.getElementById('dailyHomeShareBtn');
    if (shareButton) shareButton.addEventListener('click', async () => {
        shareButton.disabled = true;
        shareButton.textContent = 'Готовим карточку…';
        try {
            const narrative = data && data.narrative && typeof data.narrative === 'object' ? data.narrative : {};
            const first = Array.isArray(data && data.events) ? data.events.find(event => event && event.interpretation) : null;
            const reading = first && first.interpretation ? first.interpretation : {};
            const result = await shareAstroCard({
                eyebrow: 'Личный прогноз · ' + new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }),
                title: narrative.headline || 'Твой день в контексте натальной карты',
                body: [narrative.overview, narrative.focus, narrative.advice, reading.title ? reading.title + ': ' + (reading.meaning || '') : reading.meaning, reading.advice, reading.opportunity ? 'Возможность: ' + reading.opportunity : '', reading.risk ? 'Риск: ' + reading.risk : ''].filter(Boolean).join('  '),
                footer: 'ЛИЧНЫЙ ПРОГНОЗ · ASTRO'
            });
            if (result === 'downloaded') alert('Карточка сохранена. Её можно опубликовать в соцсетях.');
        } catch (error) {
            if (!error || error.name !== 'AbortError') alert('Не удалось подготовить карточку. Попробуй ещё раз.');
        } finally {
            shareButton.disabled = false;
            shareButton.textContent = 'Поделиться личным прогнозом';
        }
    });
    const spheresButton = document.getElementById('dailyHomeSpheresBtn');
    if (spheresButton) spheresButton.addEventListener('click', () => {
        currentLifePeriod = 'day';
        lifeSpheresData = null;
        // Spheres are a Today subview; keep the four-item primary navigation intact.
        document.querySelectorAll('.tab-item').forEach(tab => tab.classList.toggle('active', tab.dataset.screen === 'horoscope'));
        document.querySelectorAll('.screen').forEach(screen => screen.classList.toggle('active', screen.id === 'screen-spheres'));
        renderLifeSpheres();
        calculateLifeSpheres();
        const content = document.querySelector('.content');
        if (content) content.scrollTop = 0;
    });
    const historyButton = document.getElementById('dailyHomeHistoryBtn');
    if (historyButton) historyButton.addEventListener('click', openSavedForecastHistory);
    const transitsButton = document.getElementById('dailyHomeOpenTransitsBtn');
    if (transitsButton) transitsButton.addEventListener('click', () => {
        document.querySelectorAll('.tab-item').forEach(tab => tab.classList.toggle('active', tab.dataset.screen === 'transits'));
        document.querySelectorAll('.screen').forEach(screen => screen.classList.toggle('active', screen.id === 'screen-transits'));
        openTransitsScreen();
        const content = document.querySelector('.content');
        if (content) content.scrollTop = 0;
    });
}

function openSavedForecastHistory() {
    // History is a profile subview now, so keep the Profile destination selected.
    document.querySelectorAll('.tab-item').forEach(tab => tab.classList.toggle('active', tab.dataset.screen === 'about'));
    document.querySelectorAll('.screen').forEach(screen => screen.classList.toggle('active', screen.id === 'screen-history'));
    renderSavedHistory();
    const content = document.querySelector('.content');
    if (content) content.scrollTop = 0;
}

let currentHistoryFilter = 'all';

function renderSavedHistory() {
    const container = document.getElementById('savedHistoryContent');
    if (!container) return;
    const entries = [];
    readSavedNatalCharts().forEach(chart => {
        const natal = chart.natalData || {};
        const chartLabel = (natal.place && natal.place.name ? natal.place.name.split(',')[0] : 'Натальная карта') +
            ' · ' + (natal.calculation && natal.calculation.localTime ? natal.calculation.localTime : '');
        (Array.isArray(chart.forecasts) ? chart.forecasts : []).forEach(item => {
            if (!item || !item.data || !['day', 'week', 'month'].includes(item.period)) return;
            entries.push({ chartId: chart.id, chartLabel, ...item });
        });
    });
    entries.sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
    if (!entries.length) {
        container.innerHTML = '<section class="sphere-empty"><h3>История пока пуста</h3><p>Сохрани натальную карту и рассчитай личный прогноз. Он появится здесь автоматически.</p><button type="button" class="primary-btn" id="historyNatalCta">Построить натальную карту</button></section>';
        const cta = document.getElementById('historyNatalCta');
        if (cta) cta.addEventListener('click', openNatalCalculator);
        return;
    }
    const counts = { all: entries.length, day: 0, week: 0, month: 0 };
    entries.forEach(item => { counts[item.period] += 1; });
    const visibleEntries = currentHistoryFilter === 'all'
        ? entries : entries.filter(item => item.period === currentHistoryFilter);
    const filters = [['all', 'Все'], ['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц']];
    const filterHtml = '<div class="history-toolbar"><div class="history-filter-group" role="group" aria-label="Фильтр истории прогнозов">' +
        filters.map(([key, label]) => '<button type="button" class="history-filter' +
            (currentHistoryFilter === key ? ' active' : '') + '" data-history-filter="' + key +
            '" aria-pressed="' + (currentHistoryFilter === key) + '">' + label +
            '<span>' + counts[key] + '</span></button>').join('') +
        '</div><button type="button" class="history-today-link" id="historyTodayBtn">К прогнозу на сегодня</button></div>';
    const listHtml = visibleEntries.length ? visibleEntries.map(item => {
        const period = ({ day: 'День', week: 'Неделя', month: 'Месяц' })[item.period];
        const date = new Date(item.savedAt).toLocaleString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        const narrative = item.data.narrative || {};
        return '<article class="saved-chart-card history-entry"><div class="saved-chart-heading"><strong>' +
            period + ' · ' + escapeHtml(date) + '</strong><span>' + escapeHtml(item.chartLabel) + '</span></div>' +
            (narrative.headline ? '<h3>' + escapeHtml(narrative.headline) + '</h3>' : '') +
            (narrative.overview ? '<p>' + escapeHtml(narrative.overview) + '</p>' : '') +
            '<details class="saved-forecast-details"><summary>Открыть полный прогноз</summary>' + renderPersonalForecast(item.data) + '</details>' +
            '<div class="saved-chart-actions"><button type="button" class="segment history-open-chart" data-chart-id="' + escapeHtml(item.chartId) + '">Карта</button>' +
            '<button type="button" class="saved-delete-btn history-delete-entry" data-chart-id="' + escapeHtml(item.chartId) + '" data-saved-at="' + escapeHtml(item.savedAt) + '">Удалить прогноз</button></div></article>';
    }).join('') : '<section class="history-filter-empty"><h3>Таких прогнозов пока нет</h3><p>Здесь появятся сохранённые прогнозы за выбранный период.</p><button type="button" class="segment" data-history-filter="all">Показать всю историю</button></section>';
    container.innerHTML = buildDailyReturnBrief(readSavedNatalCharts()) + filterHtml +
        '<p class="natal-muted">Показано ' + visibleEntries.length + ' из ' + entries.length +
        ' прогнозов. Хранится на этом устройстве. До 20 последних прогнозов для каждой карты.</p>' + listHtml;
    container.querySelectorAll('.history-entry').forEach((entry, index) => {
        const savedForecast = visibleEntries[index];
        if (savedForecast) bindForecastShareButtons(entry, savedForecast.data);
    });
    container.querySelectorAll('[data-history-filter]').forEach(button => button.addEventListener('click', () => {
        currentHistoryFilter = button.dataset.historyFilter;
        renderSavedHistory();
    }));
    const todayButton = document.getElementById('historyTodayBtn');
    if (todayButton) todayButton.addEventListener('click', () => {
        const tab = document.querySelector('.tab-item[data-screen="horoscope"]');
        if (tab) tab.click();
    });
    container.querySelectorAll('.history-open-chart').forEach(button => button.addEventListener('click', () => restoreSavedNatalChart(button.dataset.chartId)));
    container.querySelectorAll('.history-delete-entry').forEach(button => button.addEventListener('click', () => {
        const charts = readSavedNatalCharts();
        const chart = charts.find(item => item.id === button.dataset.chartId);
        if (!chart) return;
        chart.forecasts = (Array.isArray(chart.forecasts) ? chart.forecasts : []).filter(item => item.savedAt !== button.dataset.savedAt);
        if (writeSavedNatalCharts(charts)) {
            renderSavedHistory();
            renderSavedNatalLibrary();
        }
    }));
}

const SIGN_NAMES = {
    'aries': 'Овен', 'taurus': 'Телец', 'gemini': 'Близнецы', 'cancer': 'Рак',
    'leo': 'Лев', 'virgo': 'Дева', 'libra': 'Весы', 'scorpio': 'Скорпион',
    'sagittarius': 'Стрелец', 'capricorn': 'Козерог', 'aquarius': 'Водолей', 'pisces': 'Рыбы'
};

const PERIODS = [
    { id: 'today', label: 'День' },
    { id: 'this_week', label: 'Неделя' },
    { id: 'this_month', label: 'Месяц' },
    { id: 'this_year', label: 'Год' }
];

// Remember only the selected solar sign on this device; no birth data is stored here.
try {
    const savedSign = localStorage.getItem(SAVED_SIGN_KEY);
    if (savedSign && Object.prototype.hasOwnProperty.call(SIGN_NAMES, savedSign)) currentSign = savedSign;
} catch (error) {}

const signPickerPanel = document.getElementById('signPickerPanel');
const signPickerSummaryLabel = document.getElementById('signPickerSummaryLabel');
if (signPickerPanel) signPickerPanel.open = !currentSign;
function updateSignPickerSummary() {
    if (!signPickerSummaryLabel) return;
    signPickerSummaryLabel.textContent = currentSign
        ? 'Солнечный знак: ' + SIGN_NAMES[currentSign]
        : 'Солнечный знак';
    const action = signPickerPanel && signPickerPanel.querySelector('.sign-picker-summary-action');
    if (action) action.innerHTML = currentSign
        ? 'Изменить <span aria-hidden="true">⌄</span>'
        : 'Выбрать знак <span aria-hidden="true">⌄</span>';
}
updateSignPickerSummary();

fetch('horoscope.json?v=' + HOROSCOPE_DATA_VERSION)
    .then(r => r.json())
    .then(data => {
        horoscopeData = data;
        if (currentSign) {
            const savedCard = document.querySelector(`.sign-card[data-sign="${currentSign}"]`);
            if (savedCard) savedCard.classList.add('active');
            renderForecast();
        }
    })
    .catch(err => console.error('Ошибка загрузки:', err));

fetch('monthly_forecasts.json?v=' + HOROSCOPE_DATA_VERSION)
    .then(response => {
        if (!response.ok) throw new Error('Не удалось загрузить годовые прогнозы');
        return response.json();
    })
    .then(data => {
        monthlyForecastData = data;
        monthlyForecastLoadError = false;
        if (currentPeriod === 'this_year') renderForecast();
    })
    .catch(error => {
        monthlyForecastLoadError = true;
        console.error('Ошибка загрузки годовых прогнозов:', error);
        if (currentPeriod === 'this_year') renderForecast();
    });

document.querySelectorAll('.tab-item').forEach(tab => {
    tab.addEventListener('click', () => {
        const screenId = tab.dataset.screen;
        const targetScreen = document.getElementById('screen-' + screenId);
        if (!targetScreen) return;
        document.querySelectorAll('.tab-item').forEach(t => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.screen').forEach(screen => screen.classList.toggle('active', screen === targetScreen));
        const content = document.querySelector('.content');
        if (content) content.scrollTop = 0;
        if (screenId === 'spheres') renderLifeSpheres();
        if (screenId === 'history') renderSavedHistory();
        if (screenId === 'transits') openTransitsScreen();
        if (screenId === 'compatibility') renderSynastryChartOptions();
    });
});
document.getElementById('profileHistoryBtn')?.addEventListener('click', openSavedForecastHistory);
document.getElementById('transitsOpenNatalBtn')?.addEventListener('click', () => {
    const tab = document.querySelector('.tab-item[data-screen="ascendant"]');
    if (tab) tab.click();
});
document.getElementById('transitsNatalSelect')?.addEventListener('change', event => {
    const chart = readSavedNatalCharts().find(item => item.id === event.target.value);
    const hint = document.getElementById('transitsNatalHint');
    const result = document.getElementById('transitsForecastResult');
    const buttons = document.querySelectorAll('#screen-transits [data-transit-period]');
    buttons.forEach(button => { button.disabled = !chart; button.classList.toggle('active', button.dataset.transitPeriod === 'day'); });
    if (!chart) {
        activeSavedChartId = null;
        currentNatalData = null;
        currentNatalForTransits = null;
        if (hint) hint.textContent = 'Карта хранится только на этом устройстве. Сначала рассчитай и сохрани её в разделе «Карта».';
        if (result) result.innerHTML = '<p class="natal-muted">Выбери карту, чтобы рассчитать персональные транзиты.</p>';
        return;
    }
    activeSavedChartId = chart.id;
    currentNatalData = chart.natalData;
    currentNatalForTransits = {
        planets: chart.natalData.planets.map(planet => ({ key: planet.key, name: planet.name, house: planet.house, longitude: planet.longitude })),
        ascendant: { longitude: chart.natalData.ascendant.longitude }
    };
    if (hint) hint.textContent = 'Выбрана карта: ' + (chart.natalData.place?.name || 'Моя карта') + '. Расчёт использует сохранённые положения планет.';
    if (result) result.innerHTML = '<p class="natal-muted">Карта выбрана. Нажми «День», «Неделя» или «Месяц».</p>';
});
document.querySelectorAll('#screen-transits [data-transit-period]').forEach(button => button.addEventListener('click', () => {
    if (!currentNatalForTransits) return;
    document.querySelectorAll('#screen-transits [data-transit-period]').forEach(item => item.classList.toggle('active', item === button));
    const result = document.getElementById('transitsForecastResult');
    const buttons = document.querySelectorAll('#screen-transits [data-transit-period]');
    buttons.forEach(item => item.disabled = true);
    result.innerHTML = '<p class="natal-muted">Рассчитываем транзиты…</p>';
    const period = button.dataset.transitPeriod;
    fetch(`${ASTRO_API}/forecast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ natal: currentNatalForTransits, period })
    }).then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Не удалось рассчитать прогноз');
        result.innerHTML = renderPersonalForecast(data);
        bindForecastShareButtons(result, data);
        trackEvent('personal_forecast_succeeded', 'transits');
        saveForecastToHistory(period, data);
    }).catch(error => {
        result.innerHTML = '<p class="error-msg">' + escapeHtml(error.message || 'Ошибка соединения. Попробуй позже.') + '</p>';
    }).finally(() => buttons.forEach(item => item.disabled = false));
}));
function openTransitsScreen() {
    const select = document.getElementById('transitsNatalSelect');
    if (!select) return;
    const charts = readSavedNatalCharts();
    const previous = activeSavedChartId;
    select.innerHTML = '<option value="">Выбери сохранённую карту</option>' + charts.map(chart => {
        const label = (chart.natalData.place?.name || 'Моя карта') + ' · ' + (chart.natalData.calculation?.localTime || 'дата рождения');
        return '<option value="' + escapeHtml(chart.id) + '">' + escapeHtml(label) + '</option>';
    }).join('');
    if (previous && charts.some(chart => chart.id === previous)) {
        select.value = previous;
        select.dispatchEvent(new Event('change'));
    } else {
        const hint = document.getElementById('transitsNatalHint');
        if (hint) hint.textContent = charts.length
            ? 'Выбери карту из списка, чтобы рассчитать персональные транзиты.'
            : 'Сохранённых карт пока нет. Сначала рассчитай и сохрани натальную карту в разделе «Карта».';
    }
}

document.querySelectorAll('.sign-card').forEach(card => {
    card.addEventListener('click', () => {
        document.querySelectorAll('.sign-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        currentSign = card.dataset.sign;
        try { localStorage.setItem(SAVED_SIGN_KEY, currentSign); } catch (error) {}
        const generalForecastPanel = document.getElementById('generalForecastPanel');
        if (generalForecastPanel) generalForecastPanel.classList.remove('first-visit');
        if (signPickerPanel) signPickerPanel.open = false;
        updateSignPickerSummary();
        trackEvent('horoscope_sign_selected', 'horoscope');
        renderForecast();
    });
});

function renderEditorialYearForecast(container) {
    const year = monthlyForecastData && monthlyForecastData.year;
    const months = [
        ['01', 'Янв'], ['02', 'Фев'], ['03', 'Мар'], ['04', 'Апр'],
        ['05', 'Май'], ['06', 'Июн'], ['07', 'Июл'], ['08', 'Авг'],
        ['09', 'Сен'], ['10', 'Окт'], ['11', 'Ноя'], ['12', 'Дек']
    ];
    let html = '<div class="forecast-switcher" aria-label="Период прогноза">';
    PERIODS.forEach(period => {
        html += `<button class="segment ${period.id === currentPeriod ? 'active' : ''}" data-period="${period.id}">${period.label}</button>`;
    });
    html += '</div>';

    if (!monthlyForecastData) {
        html += monthlyForecastLoadError
            ? '<section class="year-forecast-state"><h2>Годовой прогноз пока недоступен</h2><p>Не удалось загрузить редакционный календарь. Проверь подключение и попробуй ещё раз.</p><button type="button" class="primary-btn" data-retry-year>Повторить загрузку</button></section>'
            : '<section class="year-forecast-state"><span class="year-forecast-kicker">ASTRO' + (year ? ' · ' + year : '') + '</span><h2>Готовим твой годовой прогноз</h2><p>Загружаем 12 месяцев и календарь астрологических событий.</p><div class="year-forecast-loading" aria-hidden="true"></div></section>';
        container.innerHTML = html;
        bindYearForecastControls(container);
        const retry = container.querySelector('[data-retry-year]');
        if (retry) retry.addEventListener('click', () => {
            monthlyForecastLoadError = false;
            renderForecast();
            fetch('monthly_forecasts.json?v=' + HOROSCOPE_DATA_VERSION + '&retry=' + Date.now())
                .then(response => { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); })
                .then(data => { monthlyForecastData = data; monthlyForecastLoadError = false; renderForecast(); })
                .catch(error => { monthlyForecastLoadError = true; console.error('Ошибка загрузки годовых прогнозов:', error); renderForecast(); });
        });
        return;
    }

    const signMonths = monthlyForecastData.signs && monthlyForecastData.signs[currentSign];
    const record = signMonths && signMonths[selectedEditorialMonth];
    if (!record) {
        html += '<section class="year-forecast-state"><h2>Для этого знака пока нет прогноза</h2><p>Проверь выбор знака или попробуй позже.</p></section>';
        container.innerHTML = html;
        bindYearForecastControls(container);
        return;
    }

    const monthName = months.find(([key]) => key === selectedEditorialMonth)?.[1] || selectedEditorialMonth;
    const monthFull = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'][Number(selectedEditorialMonth) - 1];
    html += `
        <section class="year-forecast">
            <header class="year-forecast-header">
                <div><span class="year-forecast-kicker">ГОДОВОЙ ПРОГНОЗ${year ? ' · ' + year : ''}</span>
                <h2>${escapeHtml(SIGN_NAMES[currentSign])}: год в 12 главах</h2></div>
                <span class="year-forecast-count">12 месяцев</span>
            </header>
            <nav class="year-month-nav" aria-label="Выбери месяц">
                ${months.map(([key, label]) => `<button type="button" class="year-month-button ${key === selectedEditorialMonth ? 'active' : ''}" data-year-month="${key}" aria-pressed="${key === selectedEditorialMonth}">${label}</button>`).join('')}
            </nav>
            <article class="year-month-story">
                <div class="year-month-heading"><span class="year-forecast-kicker">${monthName.toUpperCase()}${year ? ' · ' + year : ''}</span><h3>${escapeHtml(monthFull)}</h3><p>${escapeHtml(record.theme)}</p></div>
                <p class="year-month-overview">${escapeHtml(record.overview)}</p>
            </article>
            <section class="year-content-section">
                <div class="year-section-heading"><span>01</span><div><h3>Как будет развиваться месяц</h3><p>Три этапа — от первых сигналов до итогов</p></div></div>
                <div class="year-phase-grid">
                    <article class="year-phase-card"><span>НАЧАЛО МЕСЯЦА</span><p>${escapeHtml(record.phases.beginning)}</p></article>
                    <article class="year-phase-card"><span>СЕРЕДИНА МЕСЯЦА</span><p>${escapeHtml(record.phases.middle)}</p></article>
                    <article class="year-phase-card"><span>КОНЕЦ МЕСЯЦА</span><p>${escapeHtml(record.phases.end)}</p></article>
                </div>
            </section>
            <section class="year-content-section">
                <div class="year-section-heading"><span>02</span><div><h3>Главные сферы</h3><p>На что направить внимание в повседневной жизни</p></div></div>
                <div class="year-sphere-grid">
                    <article class="year-sphere-card"><span>РАБОТА И ДЕНЬГИ</span><p>${escapeHtml(record.spheres.work_money)}</p></article>
                    <article class="year-sphere-card"><span>ОТНОШЕНИЯ</span><p>${escapeHtml(record.spheres.relationships)}</p></article>
                    <article class="year-sphere-card"><span>ЭНЕРГИЯ И РЕСУРС</span><p>${escapeHtml(record.spheres.energy)}</p></article>
                </div>
            </section>
            <aside class="year-recommendation"><span>ЛИЧНЫЙ ОРИЕНТИР МЕСЯЦА</span><p>${escapeHtml(record.recommendation)}</p></aside>
            <details class="year-events-details">
                <summary><span>Астрологические события месяца</span><span class="year-events-count">${record.source_events.length} событий</span></summary>
                <div class="year-events-list">
                    ${record.source_events.map(event => {
                        const kind = event.kind === 'exact_aspect' ? 'АСПЕКТ' : event.kind === 'exact_ingress' ? 'ПЕРЕХОД' : event.kind === 'exact_station' ? 'СТАНЦИЯ' : 'ПЕРИОД';
                        return `<article class="year-event"><span class="year-event-date">${escapeHtml(event.at || event.date)}</span><span class="year-event-kind">${kind}</span><p>${escapeHtml(event.event)}</p></article>`;
                    }).join('')}
                </div>
                <p class="year-events-note">Даты и положения рассчитаны по эфемеридам; дома указаны относительно солнечного знака. Это общий прогноз, не индивидуальная натальная карта.</p>
            </details>
        </section>`;
    container.innerHTML = html;
    bindYearForecastControls(container);
}

function bindYearForecastControls(container) {
    container.querySelectorAll('[data-period]').forEach(button => button.addEventListener('click', () => {
        currentPeriod = button.dataset.period;
        trackEvent('horoscope_period_selected', 'horoscope');
        renderForecast();
    }));
    container.querySelectorAll('[data-year-month]').forEach(button => button.addEventListener('click', () => {
        selectedEditorialMonth = button.dataset.yearMonth;
        renderForecast();
    }));
}

function renderForecast() {
    const container = document.getElementById('forecastContainer');
    if (!container) return;
    if (!currentSign) {
        container.innerHTML = '<p class="forecast-empty-hint">Выбери знак выше, чтобы открыть общий прогноз на выбранный период.</p>';
        return;
    }
    if (currentPeriod === 'this_year') {
        renderEditorialYearForecast(container);
        return;
    }
    if (!horoscopeData) {
        container.innerHTML = '<div class="empty-state">Загрузка прогноза...</div>';
        return;
    }

    const signData = horoscopeData[currentSign];
    const data = signData && signData[currentPeriod];
    if (!data) {
        container.innerHTML = '<div class="empty-state">Для этого периода пока нет прогноза.</div>';
        return;
    }

    let html = '<div class="forecast-switcher" aria-label="Период прогноза">';
    PERIODS.forEach(p => {
        html += `<button class="segment ${p.id === currentPeriod ? 'active' : ''}" data-period="${p.id}">${p.label}</button>`;
    });
    html += '</div>';

    const planetRows = Array.isArray(data.planet_positions)
        ? data.planet_positions.map(planet => {
            const signName = SIGN_NAMES[String(planet.sign).toLowerCase()] || planet.sign;
            const retrograde = planet.retrograde ? ' · ретроградный' : '';
            return `${planet.name}: ${signName} ${Number(planet.degree).toFixed(2)}°${retrograde}`;
        }).join('<br>')
        : 'Нет данных о положениях планет.';

    const houseRows = Array.isArray(data.solar_houses)
        ? data.solar_houses.map(item => `${item.planet} — ${item.house}-й дом: ${item.topic}${item.retrograde ? ' (ретроградный)' : ''}`).join('<br>')
        : '';

    const aspectRows = Array.isArray(data.major_aspects) && data.major_aspects.length
        ? data.major_aspects.slice(0, 8).map(item =>
            `${item.planet1} — ${item.planet2}: ${item.aspect}, орб ${Number(item.orb).toFixed(2)}°`
        ).join('<br>')
        : 'На выбранный момент значимых мажорных аспектов в заданных орбисах нет.';

    const transitInterpretations = Array.isArray(data.transit_interpretations) && data.transit_interpretations.length
        ? data.transit_interpretations.map(item => `
            <article class="transit-insight">
                <div class="transit-insight-title">${item.title}</div>
                <div class="forecast-text">${item.interpretation}</div>
            </article>`).join('')
        : '<p class="forecast-text">Для этого периода пока нет отдельных интерпретаций транзитов.</p>';

    const timeline = data.period_timeline;
    const timelineEvents = timeline && Array.isArray(timeline.aspect_events) && timeline.aspect_events.length
        ? timeline.aspect_events.slice(0, 8).map(item => `
            <article class="timeline-event">
                <div class="timeline-event-title">${item.planet1} — ${item.planet2}: ${item.aspect}</div>
                <div class="timeline-event-meta">${item.first_seen}–${item.last_seen} · ближайшая дата: ${item.closest_date}</div>
                <div class="timeline-event-phase">${item.phase}</div>
                <p class="forecast-text">${item.interpretation}</p>
            </article>`).join('')
        : '<p class="forecast-text">В выбранных срезах значимые аспекты не обнаружены.</p>';
    const timelineChanges = timeline && Array.isArray(timeline.planet_sign_changes) && timeline.planet_sign_changes.length
        ? timeline.planet_sign_changes.slice(0, 8).map(item => `
            <div class="timeline-change"><strong>${item.planet}</strong>: ${item.from_sign} → ${item.to_sign}
            <span>${item.observed_on} · ${item.house}-й дом — ${item.house_topic}</span></div>`).join('')
        : '';

    const astroSnapshotDate = typeof data.astro_fact === 'string'
        ? (data.astro_fact.match(/^Срез на ([^:]+):/) || [])[1] || ''
        : '';
    const astroSnapshotSuffix = astroSnapshotDate ? ` · срез на ${astroSnapshotDate}` : '';
    const annualSnapshotNote = currentPeriod === 'this_year'
        ? `<p class="forecast-disclaimer">Показанные положения и аспекты относятся к ${astroSnapshotDate || 'дате формирования'} и не описывают весь год.</p>`
        : '';

    html += `
        <p class="forecast-return-note">Твой знак запомнен на этом устройстве — в следующий раз прогноз откроется сразу. Выбор можно изменить выше.</p>
        <article class="forecast-card">
            <div class="forecast-meta">
                <span class="forecast-date">${SIGN_NAMES[currentSign]} · ${data.date_ref}</span>
                <span class="forecast-kind">ОБЩИЙ ПРОГНОЗ</span>
            </div>
            <p class="forecast-explainer">Прогноз по солнечному знаку. Он описывает общий астрологический фон и не заменяет персональный прогноз по натальной карте.</p>

            <section class="forecast-lead">
                <span class="forecast-label">Главная тема периода</span>
                <p>${data.focus || data.astro_fact || 'Наблюдай за тем, какие темы выходят на первый план.'}</p>
            </section>
            <button type="button" class="share-card-btn" data-share-forecast>Поделиться карточкой</button>

            <div class="forecast-practical-grid">
                <section class="forecast-practical">
                    <span class="forecast-label">На что направить внимание</span>
                    <p>${data.do || 'Действуй последовательно и оставляй время на обдуманные решения.'}</p>
                </section>
                <section class="forecast-practical forecast-practical-muted">
                    <span class="forecast-label">Чего лучше избегать</span>
                    <p>${data.avoid || 'Не принимай решения под давлением момента.'}</p>
                </section>
            </div>

            <details class="forecast-details">
                <summary>Астрологические детали и расчёт</summary>
                ${annualSnapshotNote}
                <section class="forecast-section">
                    <div class="forecast-label">Астрологический фон${astroSnapshotSuffix}</div>
                    ${transitInterpretations}
                </section>
                <section class="forecast-section">
                    <div class="forecast-label">Темы солнечных домов</div>
                    <div class="forecast-text">${houseRows || 'Сферы солнечного гороскопа не указаны для этого периода.'}</div>
                    <p class="forecast-disclaimer">Дома отсчитываются от солнечного знака. Это общий, не персональный прогноз.</p>
                </section>
                <section class="forecast-section">
                    <div class="forecast-label">Положения планет${astroSnapshotSuffix}</div>
                    <div class="forecast-text">${planetRows}</div>
                </section>
                <section class="forecast-section">
                    <div class="forecast-label">Главные аспекты${astroSnapshotSuffix}</div>
                    <div class="forecast-text">${aspectRows}</div>
                </section>
                ${timeline ? `<section class="forecast-section">
                    <div class="forecast-label">Движение в течение периода</div>
                    <p class="timeline-note">Дневные срезы: ${timeline.sample_count} · ${timeline.sample_start} — ${timeline.sample_end}</p>
                    ${timelineEvents}${timelineChanges}
                    <p class="timeline-note">${timeline.sampling_note || ''}</p>
                </section>` : ''}
            </details>
        </article>`;

    container.innerHTML = html;
    container.querySelectorAll('[data-period]').forEach(btn => {
        btn.addEventListener('click', () => {
            currentPeriod = btn.dataset.period;
            trackEvent('horoscope_period_selected', 'horoscope');
            renderForecast();
        });
    });
    const shareButton = container.querySelector('[data-share-forecast]');
    if (shareButton) shareButton.addEventListener('click', async () => {
        shareButton.disabled = true;
        shareButton.textContent = 'Готовим карточку…';
        try {
            const result = await shareAstroCard({
                eyebrow: SIGN_NAMES[currentSign] + ' · ' + data.date_ref,
                title: data.focus || data.astro_fact || 'Главная тема периода',
                body: [data.do ? 'На что направить внимание: ' + data.do : '', data.avoid ? 'Чего избегать: ' + data.avoid : ''].filter(Boolean).join('  '),
                footer: 'ОБЩИЙ ПРОГНОЗ · ' + SIGN_NAMES[currentSign].toUpperCase()
            });
            if (result === 'downloaded') alert('Карточка сохранена. Её можно опубликовать в соцсетях.');
        } catch (error) {
            if (!error || error.name !== 'AbortError') alert('Не удалось подготовить карточку. Попробуй ещё раз.');
        } finally {
            shareButton.disabled = false;
            shareButton.textContent = 'Поделиться карточкой';
        }
    });
}

async function shareAstroCard({ eyebrow, title, body, footer = 'ASTRO · ТВОЙ ЛИЧНЫЙ КОСМОС', shareUrl, shareTitle, shareText }) {
    const width = 1080;
    const height = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Не удалось подготовить изображение');

    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, '#0d1428');
    background.addColorStop(0.52, '#1b1930');
    background.addColorStop(1, '#080d19');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(850, 240, 20, 850, 240, 650);
    glow.addColorStop(0, 'rgba(174,150,230,0.28)');
    glow.addColorStop(1, 'rgba(174,150,230,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, 950);

    // A restrained star field gives the card a recognizable ASTRO signature.
    let seed = 37;
    for (let i = 0; i < 125; i++) {
        seed = (seed * 9301 + 49297) % 233280;
        const x = (seed / 233280) * width;
        seed = (seed * 9301 + 49297) % 233280;
        const y = (seed / 233280) * height;
        ctx.beginPath();
        ctx.arc(x, y, i % 11 === 0 ? 3 : 1.35, 0, Math.PI * 2);
        ctx.fillStyle = i % 8 === 0 ? 'rgba(232,211,170,0.85)' : 'rgba(225,222,244,0.42)';
        ctx.fill();
    }

    // Editorial frame and orbital motif.
    ctx.strokeStyle = 'rgba(220,205,177,0.24)';
    ctx.lineWidth = 2;
    ctx.strokeRect(38, 38, width - 76, height - 76);
    ctx.strokeStyle = 'rgba(220,205,177,0.42)';
    ctx.beginPath();
    ctx.arc(860, 250, 112, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(860, 250, 137, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(740, 250);
    ctx.lineTo(980, 250);
    ctx.moveTo(860, 130);
    ctx.lineTo(860, 370);
    ctx.strokeStyle = 'rgba(220,205,177,0.15)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(860, 113, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#e8d3aa';
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8d3aa';
    ctx.font = '600 30px Arial, sans-serif';
    ctx.fillText('A S T R O', 84, 116);

    ctx.fillStyle = 'rgba(232,211,170,0.92)';
    ctx.font = '600 23px Arial, sans-serif';
    const eyebrowLines = wrapCardText(ctx, String(eyebrow || 'АСТРОЛОГИЧЕСКИЙ ПРОГНОЗ').toUpperCase(), 850, 2);
    eyebrowLines.forEach((line, index) => ctx.fillText(line, 84, 224 + index * 34));

    ctx.fillStyle = '#e8d3aa';
    ctx.fillRect(84, 278, 74, 4);
    ctx.fillStyle = 'rgba(245,240,232,0.55)';
    ctx.font = '600 20px Arial, sans-serif';
    ctx.fillText('ТВОЯ ТЕМА', 84, 335);

    ctx.fillStyle = '#f7f1e8';
    ctx.font = '56px Georgia, serif';
    const titleLines = wrapCardText(ctx, String(title || 'Твой астрологический прогноз').replace(/\s+/g, ' ').trim(), 900, 3);
    let y = 420;
    titleLines.forEach(line => { ctx.fillText(line, 84, y); y += 76; });

    const normalizedBody = String(body || 'Посмотри, какие темы дня выходят на первый план.').replace(/\s+/g, ' ').trim();
    ctx.fillStyle = 'rgba(245,240,232,0.88)';
    ctx.font = '32px Arial, sans-serif';
    const bodyLines = wrapCardText(ctx, normalizedBody, 900, 8);
    y += 28;
    bodyLines.forEach(line => {
        if (y <= 1055) {
            ctx.fillText(line, 84, y);
            y += 52;
        }
    });

    ctx.strokeStyle = 'rgba(220,205,177,0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(84, 1150);
    ctx.lineTo(996, 1150);
    ctx.stroke();

    ctx.fillStyle = '#e8d3aa';
    ctx.font = '600 25px Arial, sans-serif';
    ctx.fillText(String(footer || 'ASTRO · ТВОЙ ЛИЧНЫЙ КОСМОС').slice(0, 90), 84, 1210);
    ctx.fillStyle = 'rgba(245,240,232,0.68)';
    ctx.font = '22px Arial, sans-serif';
    ctx.fillText('deemka1.github.io/horoscope-app', 84, 1260);

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Не удалось создать изображение карточки');
    const file = new File([blob], 'astro-prognoz.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        const destination = shareUrl || window.location.href.split('#')[0];
        await navigator.share({ title: shareTitle || 'Мой прогноз · ASTRO', text: shareText || 'Открой свой прогноз в ASTRO: ' + destination, url: destination, files: [file] });
        return 'shared';
    }
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = 'astro-prognoz.png';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    return 'downloaded';
}

function wrapCardText(ctx, text, maxWidth, maxLines = 10) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    const pushLongWord = word => {
        let part = '';
        for (const character of word) {
            if (part && ctx.measureText(part + character).width > maxWidth) {
                lines.push(part);
                part = character;
            } else {
                part += character;
            }
        }
        return part;
    };

    words.forEach(word => {
        if (lines.length >= maxLines) return;
        let candidate = line ? line + ' ' + word : word;
        if (ctx.measureText(candidate).width > maxWidth) {
            if (line) {
                lines.push(line);
                line = '';
            }
            if (ctx.measureText(word).width > maxWidth) {
                line = pushLongWord(word);
            } else {
                line = word;
            }
        } else {
            line = candidate;
        }
    });
    if (line && lines.length < maxLines) lines.push(line);

    const allWordsFit = words.length === 0 || lines.join(' ').replace(/…$/, '').length >= words.join(' ').length;
    if (!allWordsFit && lines.length) {
        let last = lines[lines.length - 1];
        while (last && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
        lines[lines.length - 1] = last.trimEnd() + '…';
    }
    return lines;
}

function toggleTimeInput() {
    const isApproximate = document.getElementById('approximateTime').checked;
    document.getElementById('exactTimeBlock').classList.toggle('hidden', isApproximate);
    document.getElementById('approximateTimeBlock').classList.toggle('hidden', !isApproximate);
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[character]));
}

document.getElementById('cityInput')?.addEventListener('input', () => {
    selectedBirthPlace = null;
    document.getElementById('citySearchStatus').textContent = 'Выбери город из списка';
    document.getElementById('citySuggestions').innerHTML = '';
});

document.getElementById('cityInput')?.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
        event.preventDefault();
        const button = document.getElementById('citySearchBtn');
        if (button && !button.disabled) searchBirthCity();
    }
});

async function searchBirthCity() {
    const input = document.getElementById('cityInput');
    const status = document.getElementById('citySearchStatus');
    const suggestions = document.getElementById('citySuggestions');
    const button = document.getElementById('citySearchBtn');
    const query = input.value.trim();

    if (query.length < 2) {
        status.textContent = 'Введи название города';
        return;
    }

    trackEvent('natal_city_search_started', 'natal');
    button.disabled = true;
    button.textContent = 'Ищем...';
    status.textContent = 'Ищем город и определяем координаты...';
    suggestions.innerHTML = '';

    try {
        const response = await fetch(`${ASTRO_API}/geocode?q=${encodeURIComponent(query)}`);
        const data = await response.json();
        // Ignore stale results if the user changed the query while the request was in flight.
        if (input.value.trim() !== query) return;
        if (!response.ok) throw new Error(data.error || 'Не удалось найти город');
        if (!Array.isArray(data.places) || data.places.length === 0) {
            throw new Error('Город не найден. Попробуй указать страну.');
        }

        trackEvent('natal_city_search_succeeded', 'natal');
        data.places.forEach(place => {
            const option = document.createElement('button');
            option.type = 'button';
            option.className = 'city-option';
            option.textContent = place.name;
            option.addEventListener('click', () => {
                selectedBirthPlace = place;
                trackEvent('natal_city_selected', 'natal');
                input.value = place.name;
                suggestions.innerHTML = '';
                status.textContent = 'Место рождения выбрано';
            });
            suggestions.appendChild(option);
        });
        status.textContent = 'Нашли варианты. Выбери правильный город из списка.';
    } catch (error) {
        trackEvent('natal_city_search_failed', 'natal');
        status.textContent = error.message || 'Ошибка поиска города';
    } finally {
        button.disabled = false;
        button.textContent = 'Найти город';
    }
}

const NATAL_PLANET_GUIDES = {
    'Солнце': { theme: 'твой стержень', focus: 'то, без чего ты перестаёшь быть собой' },
    'Луна': { theme: 'твоя эмоциональная батарейка', focus: 'то, что тебя успокаивает и даёт чувство безопасности' },
    'Меркурий': { theme: 'твой внутренний переводчик', focus: 'как ты превращаешь мысли в слова' },
    'Венера': { theme: 'твой компас в мире симпатий', focus: 'что тебя цепляет и что ты ценишь в людях' },
    'Марс': { theme: 'твой двигатель', focus: 'как ты идёшь к цели и защищаешь своё' },
    'Юпитер': { theme: 'твой горизонт', focus: 'где ты чувствуешь рост и смысл' },
    'Сатурн': { theme: 'твой скульптор', focus: 'где ты учишься терпению и строишь мастерство' },
    'Уран': { theme: 'твой внутренний бунтарь', focus: 'где тебе важно быть не таким, как все' },
    'Нептун': { theme: 'твой внутренний туман', focus: 'где ты чувствуешь тонкое и невидимое' },
    'Плутон': { theme: 'твой трансформатор', focus: 'где ты проходишь через глубокие изменения' }
};

const NATAL_SIGN_GUIDES = {
    'Овен': 'сразу, без фильтра. Говоришь, что думаешь, и не жалеешь',
    'Телец': 'медленно, но веско. Каждое слово взвешено',
    'Близнецы': 'легко, играючи. Перескакиваешь с темы на тему',
    'Рак': 'мягко, с заботой. Сначала чувствуешь, потом говоришь',
    'Лев': 'ярко, с достоинством. Хочешь, чтобы услышали',
    'Дева': 'точно, с деталями. Замечаешь то, что другие пропустили',
    'Весы': 'дипломатично. Ищешь формулировку, которая никого не обидит',
    'Скорпион': 'глубоко, с подтекстом. Говоришь не всё, но каждый поймёт',
    'Стрелец': 'широко, с оптимизмом. Обещаешь больше, чем можешь',
    'Козерог': 'сухо, по делу. Без лишних эмоций',
    'Водолей': 'нестандартно. Говоришь то, что другие боятся сказать',
    'Рыбы': 'образно, с чувством. Слова плывут, как музыка'
};

const NATAL_HOUSE_GUIDES = [
    'твоё лицо и первое впечатление. Как ты входишь в комнату',
    'твои деньги и ресурсы. Что для тебя ценно',
    'твои будни и общение. Как ты говоришь и учишься',
    'твой дом и корни. Где ты чувствуешь себя в безопасности',
    'твоё творчество и романтика. Что приносит радость',
    'твоя работа и привычки. Как ты заботишься о себе',
    'твои партнёры и близкие союзы. Как ты договариваешься',
    'твои общие ресурсы и глубокие перемены. Что скрыто за фасадом',
    'твои путешествия и мировоззрение. Что расширяет горизонты',
    'твоя карьера и репутация. Как тебя видят в мире',
    'твои друзья и планы. Кто рядом и куда ты идёшь',
    'твоё уединение и восстановление. Что помогает закрыть циклы'
];

const NATAL_ASPECT_GUIDES = {
    'соединение': 'Две темы сливаются. Они работают как одно целое, усиливая друг друга',
    'секстиль': 'Между темами есть возможность. Если сделаешь шаг, она откроется',
    'квадрат': 'Темы конфликтуют. Это напряжение, которое требует действия',
    'трин': 'Темы поддерживают друг друга. Это лёгкость, которую не надо принимать как должное',
    'оппозиция': 'Темы тянут в разные стороны. Задача — найти баланс, а не выбирать одну навсегда'
};

const NATAL_SIGN_KEYS = {
    'Овен': 'aries', 'Телец': 'taurus', 'Близнецы': 'gemini', 'Рак': 'cancer',
    'Лев': 'leo', 'Дева': 'virgo', 'Весы': 'libra', 'Скорпион': 'scorpio',
    'Стрелец': 'sagittarius', 'Козерог': 'capricorn', 'Водолей': 'aquarius', 'Рыбы': 'pisces'
};

let natalBigThree = { sun: {}, moon: {}, ascendant: {} };

function getNatalBigThreeText(section, sign) {
    const signKey = NATAL_SIGN_KEYS[sign];
    const entry = signKey && natalBigThree[section] && natalBigThree[section][signKey];
    if (!entry || typeof entry !== 'object') return null;

    return [
        typeof entry.meaning === 'string' && entry.meaning.trim() ? entry.meaning.trim() : '',
        typeof entry.advice === 'string' && entry.advice.trim() ? 'Практический ориентир: ' + entry.advice.trim() : '',
        typeof entry.risk === 'string' && entry.risk.trim() ? 'На что обратить внимание: ' + entry.risk.trim() : ''
    ].filter(Boolean).join(' ');
}

function loadNatalBigThree() {
    return fetch('./workers/astro-calc/src/natal_big_three.json', { cache: 'no-store' })
        .then(response => {
            if (!response.ok) throw new Error('Не удалось загрузить библиотеку трёх главных точек');
            return response.json();
        })
        .then(data => {
            natalBigThree = {
                sun: data && data.sun && typeof data.sun === 'object' ? data.sun : {},
                moon: data && data.moon && typeof data.moon === 'object' ? data.moon : {},
                ascendant: data && data.ascendant && typeof data.ascendant === 'object' ? data.ascendant : {}
            };

            if (currentNatalData) {
                const result = document.getElementById('ascendantResult');
                if (result) result.innerHTML = renderNatalChart(currentNatalData);
            }
            if (window.location.hash.startsWith('#shared-chart=')) renderSharedNatalChartFromHash();
        })
        .catch(error => console.warn('Библиотека натальных текстов пока недоступна; используются прежние трактовки.', error));
}

function buildNatalReading(data) {
    const ascBigThree = getNatalBigThreeText('ascendant', data.ascendant.sign);
    const ascStyle = NATAL_SIGN_GUIDES[data.ascendant.sign] || 'в свойственном этому знаку стиле';
    const ascendant = ascBigThree || ('Асцендент описывает первое впечатление и привычный способ входить в новые ситуации. В ' +
        escapeHtml(data.ascendant.sign) + ' это может проявляться ' + ascStyle + '.');

    const planets = data.planets.map(planet => {
        const section = planet.key === 'sun' ? 'sun' : planet.key === 'moon' ? 'moon' : null;
        const bigThreeText = section ? getNatalBigThreeText(section, planet.sign) : null;
        const guide = NATAL_PLANET_GUIDES[planet.name];
        const signStyle = NATAL_SIGN_GUIDES[planet.sign] || 'в характерной для этого знака манере';
        const houseTheme = NATAL_HOUSE_GUIDES[planet.house - 1] || 'жизненные обстоятельства';
        const retrograde = planet.retrograde
            ? ' Ретроградность в астрологической традиции связывают с более внутренним способом проживания этой темы и возвращением к ней для переоценки; это не означает проблему или недостаток.'
            : '';
        const interpretation = bigThreeText
            ? bigThreeText
            : escapeHtml(guide.theme) + ' — ' + escapeHtml(guide.focus) + '. В ' +
                escapeHtml(planet.sign) + ' эта тема может проявляться ' + escapeHtml(signStyle) +
                '. В ' + escapeHtml(planet.house) + '-м доме она особенно связана со сферой: ' +
                escapeHtml(houseTheme) + '.' + escapeHtml(retrograde);
        return '<article class="natal-interpretation"><strong>' + escapeHtml(planet.name) + ' в ' +
            escapeHtml(planet.sign) + ' · ' + escapeHtml(planet.house) + '-й дом</strong><p>' +
            (bigThreeText ? escapeHtml(interpretation) : interpretation) + '</p></article>';
    }).join('');

    const houses = data.houses.map(house =>
        '<div class="natal-house"><span>' + escapeHtml(house.number) + ' дом</span><strong>' +
        escapeHtml(house.sign) + '</strong></div>'
    ).join('');
    const houseGuides = data.houses.map(house =>
        '<div class="natal-guide-row"><strong>' + escapeHtml(house.number) + '-й дом · ' +
        escapeHtml(house.sign) + '</strong><span>' +
        escapeHtml(NATAL_HOUSE_GUIDES[house.number - 1]) + '</span></div>'
    ).join('');

    const aspects = data.aspects.length
        ? data.aspects.map(aspect => {
            const first = NATAL_PLANET_GUIDES[aspect.planet1];
            const second = NATAL_PLANET_GUIDES[aspect.planet2];
            const meaning = NATAL_ASPECT_GUIDES[aspect.aspect] || 'Планеты взаимодействуют между собой.';
            return '<article class="natal-interpretation"><strong>' +
                escapeHtml(aspect.planet1) + ' — ' + escapeHtml(aspect.aspect) + ' — ' +
                escapeHtml(aspect.planet2) + ' <span class="natal-orb">' +
                Number(aspect.orb).toFixed(2) + '°</span></strong><p>' +
                escapeHtml(meaning) + ' Здесь взаимодействуют темы: ' +
                escapeHtml(first.theme) + ' и ' + escapeHtml(second.theme) + '.</p></article>';
        }).join('')
        : '<p class="natal-muted">В заданных орбисах главные аспекты не найдены.</p>';

    return { ascendant, planets, houses, houseGuides, aspects };
}


function buildNatalWheel(data) {
    const zodiac = ['Овен', 'Телец', 'Близнецы', 'Рак', 'Лев', 'Дева', 'Весы', 'Скорпион', 'Стрелец', 'Козерог', 'Водолей', 'Рыбы'];
    const glyphs = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
    const planetMarks = {
        'Солнце': 'Со', 'Луна': 'Лу', 'Меркурий': 'Ме', 'Венера': 'Ве', 'Марс': 'Ма',
        'Юпитер': 'Юп', 'Сатурн': 'Са', 'Уран': 'Ур', 'Нептун': 'Не', 'Плутон': 'Пл'
    };
    const ascSignIndex = zodiac.indexOf(data.ascendant.sign);
    if (ascSignIndex < 0 || !Array.isArray(data.houses) || !Array.isArray(data.planets)) return '';
    const ascDegree = Number(data.ascendant.degree || 0);
    const ascLongitude = ascSignIndex * 30 + ascDegree;
    const point = (angle, radius) => {
        const radians = angle * Math.PI / 180;
        return { x: 180 + Math.cos(radians) * radius, y: 180 + Math.sin(radians) * radius };
    };
    const angleForLongitude = longitude => ((longitude - ascLongitude + 180) % 360 + 360) % 360;
    const signLabels = data.houses.map((house, index) => {
        const signIndex = zodiac.indexOf(house.sign);
        const label = signIndex >= 0 ? glyphs[signIndex] : escapeHtml(house.number);
        const p = point(180 + (index * 30 + 15 - ascDegree), 134);
        return '<text class="natal-wheel-sign" x="' + p.x.toFixed(2) + '" y="' + p.y.toFixed(2) + '">' + label + '</text>';
    }).join('');
    const houseLines = Array.from({ length: 12 }, (_, index) => {
        const angle = 180 + (index * 30 - ascDegree);
        const inner = point(angle, 76);
        const outer = point(angle, 118);
        return '<line class="natal-wheel-house-line" x1="' + inner.x.toFixed(2) + '" y1="' + inner.y.toFixed(2) + '" x2="' + outer.x.toFixed(2) + '" y2="' + outer.y.toFixed(2) + '"/>';
    }).join('');
    const houseLabels = data.houses.map((house, index) => {
        const p = point(180 + (index * 30 + 15 - ascDegree), 94);
        return '<text class="natal-wheel-house" x="' + p.x.toFixed(2) + '" y="' + p.y.toFixed(2) + '">' + escapeHtml(house.number) + '</text>';
    }).join('');

    const planetPositions = data.planets.map(planet => {
        const signIndex = zodiac.indexOf(planet.sign);
        if (signIndex < 0) return null;
        return {
            planet,
            angle: angleForLongitude(signIndex * 30 + Number(planet.degree || 0))
        };
    }).filter(Boolean).sort((a, b) => a.angle - b.angle);

    // Nearby planets are placed on alternating radial lanes so their labels remain readable.
    const lanes = [58, 76, 94];
    const clusters = [];
    planetPositions.forEach(item => {
        let cluster = clusters[clusters.length - 1];
        if (!cluster || item.angle - cluster[cluster.length - 1].angle > 13) {
            cluster = [];
            clusters.push(cluster);
        }
        cluster.push(item);
    });
    if (clusters.length > 1) {
        const first = clusters[0];
        const last = clusters[clusters.length - 1];
        if (first[0].angle + 360 - last[last.length - 1].angle <= 13) {
            clusters[0] = last.concat(first);
            clusters.pop();
        }
    }
    clusters.forEach(cluster => {
        cluster.forEach((item, index) => {
            item.radius = cluster.length === 1 ? 76 : lanes[index % lanes.length];
        });
    });

    const positions = {};
    planetPositions.forEach(item => { positions[item.planet.name] = item.angle; });
    const aspectLines = data.aspects.map(aspect => {
        const first = positions[aspect.planet1];
        const second = positions[aspect.planet2];
        if (!Number.isFinite(first) || !Number.isFinite(second)) return '';
        const a = point(first, 45);
        const b = point(second, 45);
        const kind = aspect.aspect === 'трин' || aspect.aspect === 'секстиль' ? 'supportive' :
            (aspect.aspect === 'квадрат' || aspect.aspect === 'оппозиция' ? 'tense' : 'neutral');
        return '<line class="natal-wheel-aspect ' + kind + '" x1="' + a.x.toFixed(2) + '" y1="' + a.y.toFixed(2) + '" x2="' + b.x.toFixed(2) + '" y2="' + b.y.toFixed(2) + '"/>';
    }).join('');
    const planetNodes = planetPositions.map(item => {
        const planet = item.planet;
        const p = point(item.angle, item.radius);
        const anchor = point(item.angle, 67);
        const mark = planetMarks[planet.name] || planet.name.slice(0, 2);
        const leader = item.radius === 76 ? '' :
            '<line class="natal-wheel-leader" x1="' + anchor.x.toFixed(2) + '" y1="' + anchor.y.toFixed(2) + '" x2="' + p.x.toFixed(2) + '" y2="' + p.y.toFixed(2) + '"/>';
        return leader + '<g class="natal-wheel-planet" transform="translate(' + p.x.toFixed(2) + ' ' + p.y.toFixed(2) + ')"><circle r="9"/><text y="3.5">' + escapeHtml(mark) + '</text>' +
            (planet.retrograde ? '<text class="natal-wheel-retro" x="8" y="-7">℞</text>' : '') +
            '<title>' + escapeHtml(planet.name + ' в ' + planet.sign + ', ' + Number(planet.degree).toFixed(2) + '°' + (planet.retrograde ? ', ретроградный' : '')) + '</title></g>';
    }).join('');

    const planetLegend = Object.entries(planetMarks).map(([name, mark]) =>
        '<span class="natal-legend-planet"><b>' + escapeHtml(mark) + '</b>' + escapeHtml(name) + '</span>'
    ).join('');
    return '<section class="natal-wheel-section"><h4>Карта рождения</h4>' +
        '<p class="natal-muted">Знаки зодиака показаны по внешнему кольцу, номера домов — внутри. Планеты обозначены сокращениями; ℞ означает ретроградное движение. При близком расположении планеты разведены по радиальным уровням.</p>' +
        '<div class="natal-wheel-wrap"><svg class="natal-wheel" viewBox="0 0 360 360" role="img" aria-label="Круг натальной карты с планетами, знаками и домами">' +
        '<circle class="natal-wheel-outer" cx="180" cy="180" r="151"/><circle class="natal-wheel-ring" cx="180" cy="180" r="118"/>' +
        '<circle class="natal-wheel-inner" cx="180" cy="180" r="76"/>' + houseLines + signLabels + houseLabels + aspectLines + planetNodes +
        '<line class="natal-wheel-asc" x1="20" y1="180" x2="105" y2="180"/><text class="natal-wheel-asc-label" x="24" y="169">ASC</text>' +
        '<text class="natal-wheel-center" x="180" y="176">ASTRO</text><text class="natal-wheel-center-sub" x="180" y="192">NATAL</text>' +
        '</svg></div><div class="natal-wheel-legend">' +
        '<div class="natal-legend-aspects"><span><i class="legend-supportive"></i> Гармоничный аспект</span><span><i class="legend-tense"></i> Напряжённый аспект</span><span><i class="legend-neutral"></i> Соединение</span></div>' +
        '<div class="natal-legend-planets">' + planetLegend + '</div>' +
        '<p class="natal-muted natal-legend-note">ASC — Асцендент · ℞ — ретроградная планета</p></div></section>';
}

function buildShareableNatalData(data) {
    return {
        version: 1,
        ascendant: { sign: data.ascendant.sign, degree: Number(data.ascendant.degree) },
        planets: data.planets.map(planet => ({
            name: planet.name, sign: planet.sign, degree: Number(planet.degree),
            house: Number(planet.house), retrograde: Boolean(planet.retrograde)
        })),
        houses: data.houses.map(house => ({ number: Number(house.number), sign: house.sign })),
        aspects: data.aspects.map(aspect => ({
            planet1: aspect.planet1, planet2: aspect.planet2,
            aspect: aspect.aspect, orb: Number(aspect.orb)
        }))
    };
}

function encodeSharedNatalData(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    let binary = '';
    bytes.forEach(byte => { binary += String.fromCharCode(byte); });
    return btoa(binary).split('+').join('-').split('/').join('_').replace(/=+$/g, '');
}

function decodeSharedNatalData(token) {
    if (!token || token.length > 20000 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
    try {
        const base64 = token.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - token.length % 4) % 4);
        const binary = atob(base64);
        const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
        const data = JSON.parse(new TextDecoder().decode(bytes));
        const allowedSigns = Object.keys(NATAL_SIGN_GUIDES);
        const allowedPlanets = Object.keys(NATAL_PLANET_GUIDES);
        const allowedAspects = Object.keys(NATAL_ASPECT_GUIDES);
        if (!data || data.version !== 1 || !data.ascendant || !allowedSigns.includes(data.ascendant.sign) ||
            !Number.isFinite(data.ascendant.degree) || data.ascendant.degree < 0 || data.ascendant.degree >= 30 ||
            !Array.isArray(data.planets) || data.planets.length !== 10 ||
            !Array.isArray(data.houses) || data.houses.length !== 12 ||
            !Array.isArray(data.aspects) || data.aspects.length > 45) return null;

        const seenPlanets = new Set();
        const planetsValid = data.planets.every(planet => {
            if (!planet || !allowedPlanets.includes(planet.name) || seenPlanets.has(planet.name) ||
                !allowedSigns.includes(planet.sign) || !Number.isFinite(planet.degree) ||
                planet.degree < 0 || planet.degree >= 30 || !Number.isInteger(planet.house) ||
                planet.house < 1 || planet.house > 12 || typeof planet.retrograde !== 'boolean') return false;
            const expectedHouse = (allowedSigns.indexOf(planet.sign) - allowedSigns.indexOf(data.ascendant.sign) + 12) % 12 + 1;
            if (planet.house !== expectedHouse) return false;
            seenPlanets.add(planet.name);
            return true;
        }) && seenPlanets.size === allowedPlanets.length;

        const housesValid = data.houses.every((house, index) => house &&
            house.number === index + 1 &&
            house.sign === allowedSigns[(allowedSigns.indexOf(data.ascendant.sign) + index) % 12]);
        const aspectsValid = data.aspects.every(aspect => aspect && allowedPlanets.includes(aspect.planet1) &&
            allowedPlanets.includes(aspect.planet2) && allowedAspects.includes(aspect.aspect) &&
            Number.isFinite(aspect.orb) && aspect.orb >= 0 && aspect.orb <= 30);
        return planetsValid && housesValid && aspectsValid ? data : null;
    } catch (error) {
        return null;
    }
}

function renderSharedNatalChart(data) {
    const reading = buildNatalReading(data);
    const planets = data.planets.map(planet =>
        '<div class="result-row"><span class="result-label">' + escapeHtml(planet.name) +
        (planet.retrograde ? ' ℞' : '') + '</span><span class="result-value">' +
        escapeHtml(planet.sign) + ' ' + Number(planet.degree).toFixed(2) + '° · ' +
        escapeHtml(planet.house) + ' дом</span></div>'
    ).join('');
    return '<main class="shared-chart-page"><a class="shared-chart-back" href="./index.html">← Открыть ASTRO</a>' +
        '<header class="shared-chart-header"><div class="shared-chart-emblem" aria-hidden="true">✦</div>' +
        '<p class="shared-chart-kicker">ASTRO · ТВОЯ НАТАЛЬНАЯ КАРТА</p>' +
        '<h1>Небесный рисунок твоего рождения</h1>' +
        '<p class="shared-chart-sign">Асцендент в знаке <strong>' + escapeHtml(data.ascendant.sign) + '</strong></p>' +
        '<p class="shared-chart-lead">Положение планет, 12 домов и главные аспекты — символическая карта небесного момента, с которого началась твоя история.</p></header>' +
        '<section class="shared-chart-card"><p class="shared-chart-privacy">В этой ссылке нет даты, времени и места рождения, имени или истории прогнозов.</p>' +
        '<div class="result-row"><span class="result-label">Градус Асцендента</span><span class="result-value">' +
        Number(data.ascendant.degree).toFixed(2) + '°</span></div>' +
        '<div class="natal-section"><h4>Положения планет</h4>' + planets + '</div>' +
        buildNatalWheel(data) +
        '<details class="natal-details" open><summary>Как читать положения</summary>' +
        '<p class="natal-reading-intro">' + escapeHtml(reading.ascendant) + '</p>' +
        '<div class="natal-interpretation-list">' + reading.planets + '</div></details>' +
        '<details class="natal-details"><summary>Все 12 домов и их темы · Whole Sign</summary>' +
        '<div class="natal-house-grid">' + reading.houses + '</div><div class="natal-guide-list">' +
        reading.houseGuides + '</div></details>' +
        '<details class="natal-details"><summary>Главные аспекты · ' + data.aspects.length + '</summary>' +
        '<div class="natal-interpretation-list">' + reading.aspects + '</div></details>' +
        '<p class="natal-footnote">Тропический зодиак · геоцентрические положения · система домов Whole Sign. ' +
        'Астрологические трактовки носят символический и развлекательный характер.</p></section>' +
        '<section class="shared-chart-invite"><span class="shared-chart-invite-mark" aria-hidden="true">☾</span>' +
        '<h2>Хочешь узнать свою карту?</h2>' +
        '<p>Рассчитай Асцендент, положение планет и аспекты по дате, времени и месту рождения.</p>' +
        '<a class="shared-chart-cta" href="./index.html#start-natal">Рассчитать свою натальную карту <span aria-hidden="true">↗</span></a>' +
        '<p class="shared-chart-invite-note">Бесплатно · Без регистрации</p></section></main>';
}

function openNatalSharePreview() {
    if (!currentNatalData) return;
    const shareData = buildShareableNatalData(currentNatalData);
    const dialog = document.createElement('dialog');
    dialog.className = 'natal-share-dialog';
    dialog.innerHTML = '<div class="natal-share-dialog-inner"><h3>Предпросмотр публикации</h3>' +
        '<p>По ссылке будут доступны Асцендент, положения планет, дома, аспекты и их трактовки.</p>' +
        '<p><strong>Не включаются:</strong> имя, дата и время рождения, город, координаты, сохранённые карты и история прогнозов.</p>' +
        '<div class="natal-share-preview">' + renderSharedNatalChart(shareData) + '</div>' +
        '<label class="natal-share-consent"><input type="checkbox" id="natalShareConsent"> Я проверил(а) состав данных и согласен(на) создать публичную ссылку. Её сможет открыть любой, кому я её отправлю.</label>' +
        '<div class="natal-share-dialog-actions"><button type="button" class="segment" data-share-cancel>Отмена</button>' +
        '<button type="button" class="primary-btn" data-share-confirm disabled>Создать ссылку</button></div></div>';
    document.body.appendChild(dialog);
    const checkbox = dialog.querySelector('#natalShareConsent');
    const confirmButton = dialog.querySelector('[data-share-confirm]');
    checkbox.addEventListener('change', () => { confirmButton.disabled = !checkbox.checked; });
    dialog.querySelector('[data-share-cancel]').addEventListener('click', () => {
        dialog.close(); dialog.remove();
    });
    confirmButton.addEventListener('click', async () => {
        if (!checkbox.checked) return;
        const token = encodeSharedNatalData(shareData);
        trackEvent('share_link_created', 'natal');
        const url = window.location.href.split('#')[0] + '#shared-chart=' + token;
        dialog.close(); dialog.remove();
        if (navigator.share) {
            try {
                await navigator.share({ title: 'Моя натальная карта · ASTRO', text: 'Посмотри мою натальную карту в ASTRO', url });
                return;
            } catch (error) {
                if (error && error.name === 'AbortError') return;
            }
        }
        try {
            await navigator.clipboard.writeText(url);
            alert('Ссылка скопирована. Отправь её тому, с кем хочешь поделиться картой.');
        } catch (error) {
            window.prompt('Скопируй публичную ссылку на натальную карту:', url);
        }
    });
    dialog.addEventListener('click', event => {
        if (event.target === dialog) { dialog.close(); dialog.remove(); }
    });
    dialog.showModal();
}

function renderSharedNatalChartFromHash() {
    const prefix = '#shared-chart=';
    if (!window.location.hash.startsWith(prefix)) return false;
    const sharedData = decodeSharedNatalData(window.location.hash.slice(prefix.length));
    const content = document.querySelector('.content');
    const navigation = document.querySelector('.tab-bar');
    if (!content) return true;
    if (navigation) navigation.hidden = true;
    document.body.classList.add('shared-chart-mode');
    content.innerHTML = sharedData
        ? renderSharedNatalChart(sharedData)
        : '<main class="shared-chart-page"><a class="shared-chart-back" href="./index.html">← Открыть ASTRO</a><h1>Ссылка недействительна</h1><p>Не удалось прочитать данные натальной карты. Попроси отправителя создать новую ссылку.</p></main>';
    return true;
}

function renderNatalChart(data) {
    const approximate = data.calculation.timeAccuracy === 'approximate';
    const reading = buildNatalReading(data);
    const keyPlanets = ['Солнце', 'Луна'];
    const placements = keyPlanets.map(name => data.planets.find(planet => planet.name === name)).filter(Boolean);
    const placementCard = (planet, label) =>
        '<article class="natal-core-placement"><span>' + label + '</span><strong>' +
        escapeHtml(planet.sign) + '</strong><small>' + escapeHtml(planet.house) + '-й дом</small></article>';
    const corePlacements = placements.map(planet => placementCard(planet, planet.name)).join('') +
        '<article class="natal-core-placement natal-core-asc"><span>Асцендент</span><strong>' +
        escapeHtml(data.ascendant.sign) + '</strong><small>восходящий знак</small></article>';
    const planets = data.planets.map(planet =>
        '<div class="result-row"><span class="result-label">' + escapeHtml(planet.name) +
        (planet.retrograde ? ' ℞' : '') + '</span><span class="result-value">' +
        escapeHtml(planet.sign) + ' ' + Number(planet.degree).toFixed(2) + '° · ' +
        escapeHtml(planet.house) + ' дом</span></div>'
    ).join('');

    return '<div class="result-card natal-result">' +
        '<header class="natal-result-hero"><span class="natal-eyebrow">ТВОЯ НАТАЛЬНАЯ КАРТА</span>' +
        '<h3 class="result-title">Три главные точки твоей карты</h3>' +
        '<p class="natal-reading-intro">Солнце отражает самоощущение, Луна — эмоциональные потребности, Асцендент — то, как ты проявляешь себя в новых ситуациях. Это основа для чтения карты.</p>' +
        '<div class="natal-core-grid">' + corePlacements + '</div></header>' +
        '<section class="natal-section natal-first-reading"><h4>Твой Асцендент</h4>' +
        '<p class="natal-reading-intro">' + escapeHtml(reading.ascendant) + '</p>' +
        '<p class="natal-muted">Точный градус: ' + Number(data.ascendant.degree).toFixed(2) + '°</p></section>' +
        (approximate ? '<div class="natal-warning">Время рождения указано приблизительно. Асцендент и распределение планет по домам могут отличаться.</div>' : '') +
        '<section class="natal-share-actions"><button type="button" class="segment" onclick="openNatalSharePreview()">Поделиться натальной картой</button><p class="natal-muted">Перед отправкой ссылки ты сможешь проверить, какие данные станут публичными.</p></section>' +
        '<details class="natal-details natal-progressive"><summary>Положения всех планет · ' + data.planets.length + '</summary><div class="natal-details-content">' + planets + '</div></details>' +
        '<details class="natal-details natal-progressive"><summary>Как читать положения планет</summary><div class="natal-details-content"><p class="natal-muted">Планета описывает тему, знак — стиль её проявления, а дом — жизненную сферу, где тема заметнее всего.</p>' +
        '<div class="natal-interpretation-list">' + reading.planets + '</div></div></details>' +
        '<section class="natal-wheel-feature" aria-label="Визуальная схема натальной карты"><div class="natal-wheel-feature-heading"><span>КАРТА РОЖДЕНИЯ</span><h4>Небесный рисунок твоего рождения</h4><p>Планеты, знаки и аспекты в одном круге</p></div>' + buildNatalWheel(data) + '<p class="natal-wheel-caption">Схема помогает увидеть общую структуру карты. Подробные значения каждого положения — ниже.</p></section>' +
        '<details class="natal-details natal-progressive"><summary>Все 12 домов и их темы · Whole Sign</summary><div class="natal-details-content">' +
        '<div class="natal-house-grid">' + reading.houses + '</div><div class="natal-guide-list">' + reading.houseGuides + '</div></div></details>' +
        '<details class="natal-details natal-progressive"><summary>Главные аспекты · ' + data.aspects.length + '</summary><div class="natal-details-content"><div class="natal-interpretation-list">' + reading.aspects + '</div></div></details>' +
        '<details class="natal-details natal-progressive"><summary>Данные расчёта и точность времени</summary><div class="natal-details-content">' +
        '<div class="result-row"><span class="result-label">Место рождения</span><span class="result-value">' + escapeHtml(data.place.name.split(',')[0]) + '</span></div>' +
        '<div class="result-row"><span class="result-label">Местное время</span><span class="result-value">' + escapeHtml(data.calculation.localTime) + (approximate ? ' (примерно)' : '') + '</span></div>' +
        '<div class="result-row"><span class="result-label">Часовой пояс</span><span class="result-value">' + escapeHtml(data.calculation.timezone) + ' · UTC' + escapeHtml(data.calculation.utcOffset) + '</span></div>' +
        '<p class="natal-footnote">Тропический зодиак · геоцентрические положения · система домов Whole Sign. Трактовки описывают символические астрологические значения, а не научную диагностику или неизбежные события. Время UTC: ' + escapeHtml(data.calculation.utc) + '.</p></div></details>' +
        '<div class="save-natal-actions"><button type="button" class="primary-btn" onclick="saveCurrentNatalChart()">' + (activeSavedChartId ? 'Обновить сохранённую карту' : 'Сохранить карту на этом устройстве') + '</button><p class="natal-muted">Карта появится в профиле. Данные останутся только в этом браузере — повторно вводить их не придётся.</p></div>' +
        '<section class="personal-transits-section"><h4>Персональный прогноз</h4><p class="natal-muted">Прогноз строится по транзитам к планетам и домам твоей карты. Выбери период:</p>' +
        '<div class="forecast-period-buttons"><button type="button" class="segment active" onclick="calculatePersonalForecast(\'day\')">День</button><button type="button" class="segment" onclick="calculatePersonalForecast(\'week\')">Неделя</button><button type="button" class="segment" onclick="calculatePersonalForecast(\'month\')">Месяц</button></div>' +
        '<div id="personalTransitResult" aria-live="polite"></div></section></div>';
}
async function calculateAscendant() {
    if (!document.getElementById('consentCheckbox').checked) {
        showAscendantError('Подтверди согласие на обработку данных');
        return;
    }

    if (!selectedBirthPlace) {
        showAscendantError('Сначала найди город и выбери правильный вариант из списка.');
        return;
    }

    const year = Number(document.getElementById('yearInput').value);
    const month = Number(document.getElementById('monthInput').value);
    const day = Number(document.getElementById('dayInput').value);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (!Number.isInteger(year) || year < 1900 || year > 2030 ||
        !Number.isInteger(month) || month < 1 || month > 12 ||
        !Number.isInteger(day) || day < 1 ||
        date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
        showAscendantError('Укажи корректную дату рождения: день, месяц и год.');
        return;
    }

    const isApproximate = document.getElementById('approximateTime').checked;
    let hour, minute;
    if (isApproximate) {
        [hour, minute] = document.getElementById('timeOfDay').value.split(':').map(Number);
    } else {
        const hourValue = document.getElementById('hourInput').value;
        const minuteValue = document.getElementById('minuteInput').value;
        if (hourValue === '' || minuteValue === '') {
            showAscendantError('Укажи время рождения или отметь «Не помню точное время».');
            return;
        }
        hour = Number(hourValue);
        minute = Number(minuteValue);
        if (!Number.isInteger(hour) || hour < 0 || hour > 23 ||
            !Number.isInteger(minute) || minute < 0 || minute > 59) {
            showAscendantError('Проверь время рождения: часы от 0 до 23, минуты от 0 до 59.');
            return;
        }
    }

    trackEvent('natal_calculation_started', 'natal');
    const birth = { year, month, day, hour, minute, approximate: isApproximate };

    const btn = document.getElementById('calcBtn');
    const resultDiv = document.getElementById('ascendantResult');
    btn.disabled = true;
    btn.textContent = 'Считаем...';
    resultDiv.innerHTML = '';

    try {
        const response = await fetch(`${ASTRO_API}/calculate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ place: selectedBirthPlace, birth })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Не удалось рассчитать натальную карту');
        currentNatalData = data;
        lifeSpheresData = null;
        trackEvent('natal_calculation_succeeded', 'natal');
        activeSavedChartId = null;
        currentNatalForTransits = {
            planets: data.planets.map(planet => ({ key: planet.key, name: planet.name, house: planet.house, longitude: planet.longitude })),
            ascendant: { longitude: data.ascendant.longitude }
        };
        resultDiv.innerHTML = renderNatalChart(data);
    } catch (error) {
        trackEvent('natal_calculation_failed', 'natal');
        showAscendantError(error.message || 'Ошибка соединения. Попробуй позже.');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Рассчитать натальную карту';
    }
}

function showAscendantError(message) {
    const result = document.getElementById('ascendantResult');
    result.innerHTML = '';
    const error = document.createElement('div');
    error.className = 'error-msg';
    error.textContent = message;
    result.appendChild(error);
}

const TRANSIT_ASPECT_MEANINGS = {
    'соединение': 'Две темы оказываются рядом и заметно усиливают взаимное влияние. Важно смотреть, какие именно сферы жизни они затрагивают.',
    'секстиль': 'Появляется возможность для конструктивного шага. Результат легче получить, если проявить инициативу.',
    'квадрат': 'Может ощущаться напряжение или необходимость выбрать способ действия. Полезно не торопиться с реакцией и найти практичный выход.',
    'трин': 'Обстоятельства могут складываться естественнее обычного. Хорошее время, чтобы использовать поддержку осознанно.',
    'оппозиция': 'На первый план выходит баланс между разными потребностями или людьми. Постарайся учесть обе стороны ситуации.'
};

function renderPersonalTransits(data) {
    const moment = new Date(data.calculation.moment);
    const dateLabel = moment.toLocaleString('ru-RU', {
        day: 'numeric', month: 'long', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
    const planets = data.transitPlanets.map(planet =>
        '<div class="transit-planet-row"><span><strong>' + escapeHtml(planet.name) + '</strong>' +
        (planet.retrograde ? ' <span class="transit-retro">℞</span>' : '') +
        '<small>' + escapeHtml(planet.sign) + ' ' + Number(planet.degree).toFixed(2) + '°</small></span>' +
        '<span class="transit-house">' + planet.house + ' дом</span></div>'
    ).join('');
    const aspects = data.aspects.slice(0, 8).map(aspect =>
        '<article class="transit-aspect-card"><div class="transit-aspect-title"><strong>' +
        escapeHtml(aspect.transitPlanet) + ' · ' + escapeHtml(aspect.aspect) + ' · ' +
        escapeHtml(aspect.natalPlanet) + '</strong><span>' + Number(aspect.orb).toFixed(2) +
        '° · ' + escapeHtml(aspect.phase) + '</span></div><p>' +
        escapeHtml(TRANSIT_ASPECT_MEANINGS[aspect.aspect] || 'Аспект связывает темы двух планет и подчёркивает их взаимодействие.') +
        '</p></article>'
    ).join('');
    return '<div class="transit-result"><p class="transit-time">Срез на ' + escapeHtml(dateLabel) +
        '</p><h5>Планеты сейчас</h5><div class="transit-planet-grid">' + planets +
        '</div><h5>Твои активные аспекты · ' + data.aspects.length + '</h5>' +
        (aspects || '<p class="natal-muted">На выбранный момент нет точных мажорных аспектов в заданных орбисах.</p>') +
        '<p class="natal-footnote">Астрологическая интерпретация символическая и не предсказывает неизбежные события.</p></div>';
}


function renderPersonalForecast(data) {
    const periodNames = { day: 'на день', week: 'на неделю', month: 'на месяц' };
    const calculation = data && data.calculation && typeof data.calculation === 'object' ? data.calculation : {};
    const narrative = data && data.narrative && typeof data.narrative === 'object' ? data.narrative : {};
    const eventList = data && Array.isArray(data.events) ? data.events : [];
    const snapshots = data && Array.isArray(data.snapshots) ? data.snapshots : [];
    const now = Date.now();
    const parseTime = value => {
        const timestamp = Date.parse(value);
        return Number.isFinite(timestamp) ? timestamp : null;
    };
    const formatDate = (value, options) => {
        const date = new Date(value);
        return Number.isFinite(date.getTime())
            ? date.toLocaleString('ru-RU', options || { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
            : 'Дата уточняется';
    };
    const houseTopics = {
        1:'личность и инициатива',2:'ресурсы и деньги',3:'общение и обучение',4:'дом и семья',
        5:'творчество и романтика',6:'работа и привычки',7:'партнёрства',8:'общие ресурсы и доверие',
        9:'обучение и путешествия',10:'карьера и цели',11:'друзья и планы',12:'отдых и внутренние процессы'
    };
    const events = eventList.filter(event => event && typeof event === 'object')
        .map(event => ({ event, timestamp: parseTime(event.closestAt) }))
        .sort((a, b) => (a.timestamp ?? Number.MAX_SAFE_INTEGER) - (b.timestamp ?? Number.MAX_SAFE_INTEGER))
        .slice(0, 12);
    const seenForecastCopy = new Set([narrative.overview, narrative.focus, narrative.advice]
        .map(value => String(value || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru-RU'))
        .filter(Boolean));
    const renderUniqueForecastText = (value, className, label) => {
        const text = String(value || '').trim();
        const normalized = text.replace(/\s+/g, ' ').toLocaleLowerCase('ru-RU');
        if (!normalized || seenForecastCopy.has(normalized)) return '';
        seenForecastCopy.add(normalized);
        return '<p class="' + className + '">' +
            (label ? '<strong>' + escapeHtml(label) + ':</strong> ' : '') +
            escapeHtml(text) + '</p>';
    };
    const eventCard = ({ event, timestamp }, index) => {
        const interpretation = event.interpretation || {};
        const first = parseTime(event.firstSeen);
        const last = parseTime(event.lastSeen);
        const isActive = first !== null && last !== null && now >= first && now <= last;
        const isUpcoming = timestamp !== null && timestamp >= now;
        const status = isActive ? 'Сейчас' : isUpcoming ? 'Скоро' : 'Недавно';
        const statusClass = isActive ? 'is-active' : isUpcoming ? 'is-upcoming' : 'is-past';
        const dateLabel = timestamp === null ? 'Дата уточняется' : formatDate(timestamp);
        const title = interpretation.title || [event.transitPlanet, event.aspect, event.natalPlanet].filter(Boolean).join(' · ') || 'Астрологическая тема';
        const meaning = renderUniqueForecastText(
            interpretation.meaning || 'Аспект связывает темы транзитной и натальной планет.',
            'astro-event-meaning',
            ''
        );
        const advice = renderUniqueForecastText(
            interpretation.advice || 'Наблюдай за обстоятельствами и соотноси решения с реальной ситуацией.',
            'astro-event-advice',
            'Ориентир'
        );
        const opportunity = renderUniqueForecastText(interpretation.opportunity, 'astro-event-opportunity', 'Возможность');
        const risk = renderUniqueForecastText(interpretation.risk, 'astro-event-risk', 'Риск');
        const house = Number.parseInt(event.natalHouse, 10);
        return '<li class="astro-event-item"><span class="astro-event-marker" aria-hidden="true"></span>' +
            '<article class="astro-event-card"><div class="astro-event-top"><time>' + escapeHtml(dateLabel) +
            '</time><span class="astro-event-status ' + statusClass + '">' + status + '</span></div>' +
            '<h4>' + escapeHtml(title) + '</h4><p class="astro-event-planets">' +
            escapeHtml([event.transitPlanet, event.aspect, event.natalPlanet].filter(Boolean).join(' · ')) +
            '</p>' + meaning + advice + opportunity + risk +
            '<button type="button" class="share-card-btn astro-event-share" data-share-event="' + index + '">Поделиться событием</button>' +
            '<details class="astro-event-more"><summary>Почему это событие здесь</summary>' +
            '<div><p>Период влияния в расчёте: ' + escapeHtml(formatDate(event.firstSeen, {day:'numeric',month:'long'})) +
            ' — ' + escapeHtml(formatDate(event.lastSeen, {day:'numeric',month:'long'})) + '.</p>' +
            '<p>Транзит: ' + escapeHtml(event.transitPlanet || '—') + ' · ' + escapeHtml(event.aspect || '—') +
            ' · натальная планета: ' + escapeHtml(event.natalPlanet || '—') + '.</p>' +
            '<p>Орбис в ближайшей точке: ' + escapeHtml(Number.isFinite(Number(event.closestOrb)) ? Number(event.closestOrb).toFixed(2) + '°' : 'не указан') +
            '. Дом натальной карты: ' + escapeHtml(Number.isInteger(house) ? house + '-й' : 'не указан') +
            (houseTopics[house] ? ' — ' + houseTopics[house] : '') + '.</p>' +
            '<p>Фаза: ' + escapeHtml(interpretation.phase || event.phase || 'не указана') + '.</p></div></details></article></li>';
    };
    const activeDays = snapshots.map(sample => sample && Number(sample.activeAspects) > 0
        ? '<span class="forecast-sample-chip">' + escapeHtml(formatDate(sample.moment)) +
          ': ' + escapeHtml(Number(sample.activeAspects)) + '</span>' : '').filter(Boolean).join('');
    const overview = narrative.overview
        ? '<div class="personal-forecast-reading-block personal-forecast-overview"><span class="personal-forecast-reading-label">ОБЩАЯ КАРТИНА</span><p>' + escapeHtml(narrative.overview) + '</p></div>'
        : '';
    const focus = narrative.focus
        ? '<div class="personal-forecast-reading-block personal-forecast-focus"><span class="personal-forecast-reading-label">ГЛАВНЫЙ ФОКУС</span><p>' + escapeHtml(narrative.focus) + '</p></div>'
        : '';
    const advice = narrative.advice
        ? '<div class="personal-forecast-reading-block personal-forecast-advice"><span class="personal-forecast-reading-label">ПРАКТИЧЕСКИЙ ОРИЕНТИР</span><p>' + escapeHtml(narrative.advice) + '</p></div>'
        : '';
    const primaryEvents = events.slice(0, 2);
    const additionalEvents = events.slice(2);
    const timeline = events.length
        ? '<ol class="astro-event-timeline" aria-label="Астрологические события по времени">' + primaryEvents.map(eventCard).join('') + '</ol>' +
          (additionalEvents.length
              ? '<details class="astro-events-more"><summary>Ещё события · ' + additionalEvents.length + '</summary><ol class="astro-event-timeline">' +
                additionalEvents.map((item, index) => eventCard(item, index + 2)).join('') + '</ol></details>'
              : '')
        : '<section class="astro-events-empty"><h4>Выраженных аспектов пока нет</h4><p>На выбранный период расчёт не выявил значимых аспектов к планетам твоей карты.</p></section>';
    return '<div class="transit-result personal-forecast-result">' +
        '<section class="personal-forecast-hero"><div class="personal-forecast-kicker">ТВОЙ ЛИЧНЫЙ ПРОГНОЗ ' + escapeHtml(periodNames[calculation.period] || '') + '</div>' +
        '<h3>' + escapeHtml(narrative.headline || 'Главные темы периода') + '</h3>' + overview + focus + advice +
        '<div class="personal-forecast-stats"><span><strong>' + events.length + '</strong> астрологических тем</span><span><strong>' +
        escapeHtml(Number(calculation.sampleCount) || 0) + '</strong> контрольных срезов</span></div></section>' +
        '<section class="astro-events-section"><div class="personal-forecast-section-label">ВРЕМЕННАЯ ЛИНИЯ</div>' +
        '<h4 class="astro-events-heading">Что происходит и когда</h4><p class="astro-events-intro">События расположены по ближайшей расчётной точке. Даты показывают астрологические окна, а не гарантированные события.</p>' +
        timeline + '</section>' +
        '<details class="personal-forecast-details"><summary>Динамика по контрольным датам</summary><div class="personal-forecast-details-content">' +
        '<p class="natal-muted">Количество активных аспектов в контрольных точках выбранного периода.</p><div class="forecast-sample-list">' +
        (activeDays || '<span class="natal-muted">В контрольных точках активных аспектов нет.</span>') +
        '</div></div></details>' +
        '<details class="personal-forecast-details"><summary>Методика и точность прогноза</summary><div class="personal-forecast-details-content">' +
        '<p class="natal-footnote">' + escapeHtml(calculation.method || '') +
        ' Прогноз сопоставляет транзиты с твоей натальной картой. Интерпретация астрологических символов не является научным прогнозом событий и не означает неизбежность описанных ситуаций.</p></div></details></div>';
}
const LIFE_SPHERES = {
    relationships: {
        title: 'Отношения',
        subtitle: 'Романтика, партнёрство, близость и доверие',
        houses: [5, 7, 8],
        houseNames: '5-й, 7-й и 8-й дома'
    },
    career: {
        title: 'Карьера',
        subtitle: 'Работа, профессиональные цели и сотрудничество',
        houses: [6, 10, 11],
        houseNames: '6-й, 10-й и 11-й дома'
    },
    money: {
        title: 'Деньги',
        subtitle: 'Личные ресурсы, общие финансы и долгосрочные цели',
        houses: [2, 8, 10],
        houseNames: '2-й, 8-й и 10-й дома'
    },
    energy: {
        title: 'Энергия',
        subtitle: 'Личная инициатива, повседневный ритм и восстановление',
        houses: [1, 6, 12],
        houseNames: '1-й, 6-й и 12-й дома'
    }
};
let currentLifeSphere = 'relationships';
let currentLifePeriod = 'week';
let lifeSpheresData = null;
let lifeSpheresRequestId = 0;

function buildSphereNarrative(events, periodLabel) {
    if (!events.length) {
        return { headline: '', overview: '', focus: '', advice: '' };
    }
    const top = events.slice(0, 3);
    const lead = top[0];
    const uniqueMeanings = [...new Map(top
        .map(event => String(event?.interpretation?.meaning || '').trim())
        .filter(Boolean)
        .map(meaning => [meaning.toLocaleLowerCase('ru-RU'), meaning])).values()];
    const overview = uniqueMeanings[0] || '';
    const focus = uniqueMeanings.slice(1).join(' ');
    const advice = lead?.interpretation?.advice || '';
    const headline = lead ? (lead.transitPlanet + ' задаёт главный акцент периода') : '';
    return { headline, overview, focus, advice };
}

function renderLifeSpheres() {
    const container = document.getElementById('lifeSpheresContent');
    if (!container) return;
    const sphere = LIFE_SPHERES[currentLifeSphere];
    const noSphereEventsMessage = 'В выбранном периоде нет выделенных транзитных аспектов в домах этой сферы.';
    const buttons = Object.entries(LIFE_SPHERES).map(([key, item]) =>
        '<button type="button" class="sphere-choice ' + (key === currentLifeSphere ? 'active' : '') +
        '" data-sphere="' + key + '" aria-pressed="' + (key === currentLifeSphere) + '">' + item.title + '</button>'
    ).join('');
    const periods = [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц']].map(([key, label]) =>
        '<button type="button" class="segment ' + (key === currentLifePeriod ? 'active' : '') +
        '" data-sphere-period="' + key + '" aria-pressed="' + (key === currentLifePeriod) + '">' + label + '</button>'
    ).join('');
    let content = '<div class="sphere-switcher" role="group" aria-label="Выбери сферу жизни">' + buttons + '</div>' +
        '<div class="forecast-period-buttons sphere-periods" role="group" aria-label="Период персонального прогноза">' + periods + '</div>';
    if (!currentNatalForTransits) {
        content += '<section class="sphere-empty"><h3>Сначала нужна натальная карта</h3>' +
            '<p>Сферы рассчитываются по домам и планетам именно твоей карты. Общий прогноз не выдаётся за персональный.</p>' +
            '<button type="button" class="primary-btn" id="sphereNatalCta">Построить натальную карту</button></section>';
    } else if (!lifeSpheresData) {
        content += '<section class="sphere-empty"><h3>' + sphere.title + '</h3><p>' + sphere.subtitle +
            '</p><p>Период прогноза: ' + ({day:'день',week:'неделя',month:'месяц'}[currentLifePeriod]) +
            '.</p><button type="button" class="primary-btn" id="sphereLoadBtn">Рассчитать мой прогноз</button>' +
            '<p class="sphere-note">Расчёт учитывает транзиты к натальным планетам и дома твоей карты.</p></section>';
    } else {
        const events = (Array.isArray(lifeSpheresData.events) ? lifeSpheresData.events : [])
            .filter(event => event && sphere.houses.includes(Number.parseInt(event.natalHouse, 10)));
        const narrative = buildSphereNarrative(events, currentLifePeriod);
        const seenSphereTexts = new Set();
        const renderUniqueSphereText = (value, className, prefix) => {
            const text = String(value || '').trim();
            const normalized = text.replace(/\s+/g, ' ').toLocaleLowerCase('ru-RU');
            if (!normalized || seenSphereTexts.has(normalized)) return '';
            seenSphereTexts.add(normalized);
            return '<p' + (className ? ' class="' + className + '"' : '') + '>' +
                (prefix || '') + escapeHtml(text) + '</p>';
        };
        content += '<section class="sphere-summary"><span class="forecast-label">ТВОЙ ПЕРСОНАЛЬНЫЙ ПРОГНОЗ · ' +
            ({day:'ДЕНЬ',week:'НЕДЕЛЯ',month:'МЕСЯЦ'}[currentLifePeriod]) + '</span>' +
            '<h3>' + sphere.title + '</h3><p>' + sphere.subtitle + '</p>' +
            (events.length
                ? renderUniqueSphereText(narrative.overview, 'sphere-overview', '') +
                    renderUniqueSphereText(narrative.focus, 'sphere-focus', '') +
                    renderUniqueSphereText(narrative.advice, 'sphere-advice', '<strong>Практический ориентир:</strong> ')
                : '<p>' + noSphereEventsMessage + '</p>') +
            '<p class="sphere-method">Учитываются дома натальной карты: ' + sphere.houseNames + '</p></section>';
        if (events.length) {
            const renderEvent = event => {
                const interpretation = event.interpretation || {};
                const closestDate = event.closestAt ? new Date(event.closestAt) : null;
                const closest = closestDate && Number.isFinite(closestDate.getTime())
                    ? closestDate.toLocaleDateString('ru-RU', {day:'numeric',month:'long'}) : 'Период уточняется';
                return '<article class="sphere-event"><div class="sphere-event-top"><strong>' +
                    escapeHtml(event.transitPlanet || 'Транзит') + ' · ' + escapeHtml(event.aspect || '') +
                    ' · ' + escapeHtml(event.natalPlanet || 'натальная планета') + '</strong><span>' +
                    escapeHtml(closest) + '</span></div><h4>' + escapeHtml(interpretation.title || 'Тема периода') +
                    '</h4>' + renderUniqueSphereText(interpretation.meaning || 'Аспект подчёркивает взаимодействие планетных тем.', '', '') +
                    renderUniqueSphereText(interpretation.advice || 'Наблюдай за обстоятельствами и выбирай действия осознанно.', '', '<strong>Возможный конструктивный шаг:</strong> ') +
                    '<p class="sphere-event-house">Натальный дом ' + escapeHtml(event.natalHouse) +
                    ' · ' + escapeHtml(event.phase || interpretation.phase || '') + '</p></article>';
            };
            content += '<div class="sphere-results-heading"><strong>' + events.length + '</strong><span>' +
                (events.length === 1 ? 'выделенная транзитная тема' : 'выделенных транзитных тем') +
                ' в этой сфере</span></div>' + renderEvent(events[0]);
            if (events.length > 1) {
                content += '<details class="sphere-more-events"><summary>Другие темы этой сферы · ' + (events.length - 1) +
                    '</summary><div class="sphere-more-events-content">' + events.slice(1).map(renderEvent).join('') + '</div></details>';
            }
        } else {
            content += '<section class="sphere-empty"><h3>Ярко выраженных аспектов пока нет</h3>' +
                '<p>В выбранном периоде расчёт не обнаружил транзитных аспектов к натальным планетам в домах этой сферы. Это не означает, что в жизни ничего не происходит.</p>' +
                '<p class="sphere-note">Для более широкой картины открой общий персональный прогноз во вкладке «Натальная карта».</p></section>';
        }
        content += '<button type="button" class="share-card-btn" data-share-sphere>Поделиться карточкой</button>';
        content += '<p class="sphere-disclaimer">Это астрологическая интерпретация транзитов, а не обещание событий и не рекомендация принимать финансовые, медицинские или иные важные решения.</p>';
    }
    container.innerHTML = content;
    container.querySelectorAll('[data-sphere]').forEach(button => button.addEventListener('click', () => {
        currentLifeSphere = button.dataset.sphere;
        // The forecast response contains events for every sphere; only the view needs to change.
        renderLifeSpheres();
    }));
    container.querySelectorAll('[data-sphere-period]').forEach(button => button.addEventListener('click', () => {
        currentLifePeriod = button.dataset.spherePeriod;
        lifeSpheresData = null;
        renderLifeSpheres();
        calculateLifeSpheres();
    }));
    const natalCta = document.getElementById('sphereNatalCta');
    if (natalCta) natalCta.addEventListener('click', openNatalCalculator);
    const loadButton = document.getElementById('sphereLoadBtn');
    if (loadButton) loadButton.addEventListener('click', calculateLifeSpheres);
    const shareSphereButton = container.querySelector('[data-share-sphere]');
    if (shareSphereButton) shareSphereButton.addEventListener('click', async () => {
        shareSphereButton.disabled = true;
        shareSphereButton.textContent = 'Готовим карточку…';
        try {
            const matchingEvents = Array.isArray(lifeSpheresData.events)
                ? lifeSpheresData.events.filter(event => event && sphere.houses.includes(Number.parseInt(event.natalHouse, 10)))
                : [];
            const narrative = buildSphereNarrative(matchingEvents, currentLifePeriod);
            const periodLabel = ({day:'день',week:'неделя',month:'месяц'}[currentLifePeriod]);
            const focusedDetails = matchingEvents.slice(0, 2).map(event => {
                const reading = event.interpretation || {};
                return [reading.title, reading.meaning, reading.advice ? 'Ориентир: ' + reading.advice : ''].filter(Boolean).join('. ');
            }).filter(Boolean).join('  ');
            const destination = window.location.href.split('#')[0] + '#sphere=' + encodeURIComponent(currentLifeSphere);
            const result = await shareAstroCard({
                eyebrow: 'Персональный прогноз · ' + periodLabel,
                title: sphere.title,
                body: matchingEvents.length
                    ? [sphere.subtitle, narrative.overview, narrative.focus ? 'Фокус: ' + narrative.focus : '',
                        narrative.advice ? 'Практический ориентир: ' + narrative.advice : '', focusedDetails]
                        .filter(Boolean).join('  ')
                    : [sphere.subtitle, noSphereEventsMessage].join('  '),
                footer: 'ПЕРСОНАЛЬНАЯ СФЕРА · ASTRO',
                shareUrl: destination,
                shareTitle: sphere.title + ' · ASTRO',
                shareText: 'Посмотри персональный астрологический прогноз по сфере «' + sphere.title + '» в ASTRO: ' + destination
            });
            if (result === 'downloaded') alert('Карточка сохранена. Её можно опубликовать в соцсетях.');
        } catch (error) {
            if (!error || error.name !== 'AbortError') {
                alert('Не удалось подготовить карточку. Попробуй ещё раз.');
            }
        } finally {
            shareSphereButton.disabled = false;
            shareSphereButton.textContent = 'Поделиться карточкой';
        }
    });
}
async function calculateLifeSpheres() {
    const container = document.getElementById('lifeSpheresContent');
    if (!currentNatalForTransits || !container) {
        renderLifeSpheres();
        return;
    }
    const requestId = ++lifeSpheresRequestId;
    const natal = currentNatalForTransits;
    const period = currentLifePeriod;
    const button = document.getElementById('sphereLoadBtn');
    if (button) { button.disabled = true; button.textContent = 'Рассчитываем…'; }
    try {
        const response = await fetch(`${ASTRO_API}/forecast`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ natal, period })
        });
        const data = await response.json();
        if (requestId !== lifeSpheresRequestId) return;
        if (!response.ok) throw new Error(data.error || 'Не удалось рассчитать сферы жизни');
        lifeSpheresData = data;
        trackEvent('personal_forecast_succeeded', 'spheres');
    } catch (error) {
        if (requestId !== lifeSpheresRequestId) return;
        lifeSpheresData = null;
        container.innerHTML = '<p class="error-msg">' + escapeHtml(error.message || 'Ошибка соединения. Попробуй ещё раз.') + '</p>' +
            '<button type="button" class="segment" id="sphereRetryBtn">Повторить расчёт</button>';
        const retry = document.getElementById('sphereRetryBtn');
        if (retry) retry.addEventListener('click', calculateLifeSpheres);
        return;
    }
    if (requestId === lifeSpheresRequestId) renderLifeSpheres();
}

function bindForecastShareButtons(container, data) {
    if (!container) return;
    const shareableEvents = (Array.isArray(data.events) ? data.events : [])
        .filter(event => event && typeof event === 'object')
        .map(event => ({ event, timestamp: Date.parse(event.closestAt) }))
        .sort((a, b) => (Number.isFinite(a.timestamp) ? a.timestamp : Number.MAX_SAFE_INTEGER) -
            (Number.isFinite(b.timestamp) ? b.timestamp : Number.MAX_SAFE_INTEGER))
        .slice(0, 12);
    container.querySelectorAll('[data-share-event]').forEach(shareButton => {
        shareButton.addEventListener('click', async () => {
            const index = Number.parseInt(shareButton.dataset.shareEvent, 10);
            const item = shareableEvents[index];
            if (!item) return;
            const event = item.event;
            const interpretation = event.interpretation || {};
            const eventDate = Number.isFinite(item.timestamp)
                ? new Date(item.timestamp).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
                : 'Дата уточняется';
            const eventTitle = interpretation.title || [event.transitPlanet, event.aspect, event.natalPlanet].filter(Boolean).join(' · ') || 'Астрологическая тема';
            shareButton.disabled = true;
            shareButton.textContent = 'Готовим карточку…';
            try {
                const shareResult = await shareAstroCard({
                    eyebrow: 'ЛИЧНЫЙ АСТРОЛОГИЧЕСКИЙ АКЦЕНТ · ' + eventDate,
                    title: eventTitle,
                    body: [interpretation.meaning || 'Аспект связывает темы транзитной и натальной планет.',
                        interpretation.advice ? 'Практический ориентир: ' + interpretation.advice : 'Наблюдай за темой без ожидания неизбежных событий.'].join('  '),
                    footer: 'ТРАНЗИТЫ · ASTRO'
                });
                if (shareResult === 'downloaded') alert('Карточка события сохранена. Её можно опубликовать в соцсетях.');
            } catch (error) {
                if (!error || error.name !== 'AbortError') alert('Не удалось подготовить карточку события. Попробуй ещё раз.');
            } finally {
                shareButton.disabled = false;
                shareButton.textContent = 'Поделиться событием';
            }
        });
    });
}

async function calculatePersonalForecast(period) {
    const result = document.getElementById('personalTransitResult');
    const buttons = document.querySelectorAll('.forecast-period-buttons .segment');
    if (!currentNatalForTransits || !result) return;
    buttons.forEach(button => {
        button.classList.toggle('active', button.textContent.trim().toLowerCase() ===
            ({ day: 'день', week: 'неделя', month: 'месяц' }[period]));
        button.disabled = true;
    });
    result.innerHTML = '<p class="natal-muted">Рассчитываем транзиты на выбранный период…</p>';
    try {
        const response = await fetch(`${ASTRO_API}/forecast`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ natal: currentNatalForTransits, period })
        });
        const data = await response.json();
        if (!response.ok) {
            const requestError = new Error(data.error || 'Не удалось рассчитать персональный прогноз');
            requestError.status = response.status;
            throw requestError;
        }
        result.innerHTML = renderPersonalForecast(data);
        bindForecastShareButtons(result, data);
        trackEvent('personal_forecast_succeeded', 'natal');
        saveForecastToHistory(period, data);
    } catch (error) {
        trackEvent('personal_forecast_failed', 'natal');
        const isNotDeployed = error && (error.status === 404 || /not found|404/i.test(error.message || ''));
        const message = isNotDeployed
            ? 'Персональный прогноз временно недоступен: сервер расчётов ещё обновляется. Натальная карта сохранена — попробуй снова немного позже.'
            : (error.message || 'Ошибка соединения. Проверь интернет и попробуй ещё раз.');
        result.innerHTML = '<p class="error-msg">' + escapeHtml(message) + '</p>';
    } finally {
        buttons.forEach(button => { button.disabled = false; });
    }
}

async function calculatePersonalTransits() {
    const button = document.getElementById('transitCalcBtn');
    const result = document.getElementById('personalTransitResult');
    if (!currentNatalForTransits || !button || !result) return;

    button.disabled = true;
    button.textContent = 'Рассчитываем транзиты...';
    result.innerHTML = '<p class="natal-muted">Сопоставляем сегодняшнее небо с твоей натальной картой.</p>';
    try {
        const response = await fetch(`${ASTRO_API}/transits`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ natal: currentNatalForTransits })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Не удалось рассчитать персональные транзиты');
        result.innerHTML = renderPersonalTransits(data);
        trackEvent('personal_transits_succeeded', 'natal');
    } catch (error) {
        trackEvent('personal_transits_failed', 'natal');
        result.innerHTML = '';
        const message = document.createElement('p');
        message.className = 'error-msg';
        message.textContent = error.message || 'Ошибка соединения. Попробуй позже.';
        result.appendChild(message);
    } finally {
        button.disabled = false;
        button.textContent = 'Обновить персональные транзиты';
    }
}



let selectedSynastryPlace = null;
function openProfileScreen() {
    const tab = document.querySelector('.tab-item[data-screen="about"]');
    if (tab) tab.click();
}

function openCompatibilityScreen() {
 document.querySelectorAll('.tab-item').forEach(tab=>tab.classList.toggle('active',tab.dataset.screen==='about'));
 document.querySelectorAll('.screen').forEach(screen=>screen.classList.toggle('active',screen.id==='screen-compatibility'));
 const content=document.querySelector('.content'); if(content) content.scrollTop=0;
 renderSynastryChartOptions();
 trackEvent('tab_opened', 'compatibility');
}

function openDictionaryScreen() {
 document.querySelectorAll('.tab-item').forEach(tab=>tab.classList.toggle('active',tab.dataset.screen==='about'));
 document.querySelectorAll('.screen').forEach(screen=>screen.classList.toggle('active',screen.id==='screen-dictionary'));
 const content=document.querySelector('.content'); if(content) content.scrollTop=0;
 trackEvent('tab_opened', 'dictionary');
}
function renderSynastryChartOptions() {
 const select=document.getElementById('synastryOwnChart'),hint=document.getElementById('synastryOwnHint'); if(!select)return;
 const charts=readSavedNatalCharts();
 select.innerHTML='<option value="">Выбери карту</option>'+charts.map(chart=>{const label=(chart.natalData.place?.name||'Моя карта')+' · '+(chart.natalData.calculation?.localTime||'дата рождения');return '<option value="'+escapeHtml(chart.id)+'">'+escapeHtml(label)+'</option>';}).join('');
 if(activeSavedChartId&&charts.some(chart=>chart.id===activeSavedChartId))select.value=activeSavedChartId;
 hint.textContent=charts.length?'Карта хранится только в этом браузере.':'Сначала построй и сохрани свою натальную карту на экране «Моя карта».';
}
document.getElementById('synastryCity')?.addEventListener('input',()=>{selectedSynastryPlace=null;document.getElementById('synastryCityStatus').textContent='';document.getElementById('synastryCityOptions').innerHTML='';});
async function searchSynastryCity(){
 const input=document.getElementById('synastryCity'),status=document.getElementById('synastryCityStatus'),options=document.getElementById('synastryCityOptions'),button=document.getElementById('synastryCitySearch'),query=input.value.trim();
 if(!document.getElementById('synastryConsent').checked){status.textContent='Сначала подтверди согласие на передачу данных для поиска города и расчёта.';return;}
 if(query.length<2){status.textContent='Введи название города';return;}
 button.disabled=true;button.textContent='Ищем…';options.innerHTML='';status.textContent='Определяем координаты и часовой пояс…';
 try{const response=await fetch(`${ASTRO_API}/geocode?q=${encodeURIComponent(query)}`),data=await response.json();
 if(input.value.trim()!==query)return;
 if(!response.ok)throw new Error(data.error||'Не удалось найти город');
 (data.places||[]).forEach(place=>{const option=document.createElement('button');option.type='button';option.className='city-option';option.textContent=place.name;option.addEventListener('click',()=>{selectedSynastryPlace=place;input.value=place.name;options.innerHTML='';status.textContent='Место рождения выбрано';});options.appendChild(option);});
 if(!data.places?.length)throw new Error('Город не найден. Уточни страну.');status.textContent='Выбери правильный вариант из списка.';
 }catch(error){status.textContent=error.message||'Ошибка поиска города';}finally{button.disabled=false;button.textContent='Найти';}
}
async function calculateCompatibility(){
 const result=document.getElementById('synastryResult'),button=document.getElementById('synastryCalculate'),charts=readSavedNatalCharts(),own=charts.find(chart=>chart.id===document.getElementById('synastryOwnChart').value);
 if(!own){result.innerHTML='<p class="error-msg">Сначала выбери свою сохранённую натальную карту.</p>';return;}
 if(!isValidImportedNatalChart(own.natalData)){result.innerHTML='<p class="error-msg">Сохранённая карта повреждена или устарела. Открой экран «Моя карта» и сохрани её заново.</p>';return;}
 if(!selectedSynastryPlace){result.innerHTML='<p class="error-msg">Найди город второго человека и выбери вариант из списка.</p>';return;}
 if(!document.getElementById('synastryConsent').checked){result.innerHTML='<p class="error-msg">Подтверди согласие на передачу данных для расчёта.</p>';return;}
 const dateValue=document.getElementById('synastryBirthDate').value,timeValue=document.getElementById('synastryBirthTime').value,approximate=document.getElementById('synastryApproximate').checked;
 if(!dateValue||(!timeValue&&!approximate)){result.innerHTML='<p class="error-msg">Укажи дату и время рождения или отметь, что точное время неизвестно.</p>';return;}
 const [year,month,day]=dateValue.split('-').map(Number),date=new Date(Date.UTC(year,month-1,day));
 if(!Number.isInteger(year)||year<1900||year>2030||!Number.isInteger(month)||month<1||month>12||!Number.isInteger(day)||date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day){result.innerHTML='<p class="error-msg">Укажи корректную дату рождения в диапазоне с 1900 по 2030 год.</p>';return;}
 if(timeValue&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(timeValue)){result.innerHTML='<p class="error-msg">Проверь время рождения: часы от 0 до 23, минуты от 0 до 59.</p>';return;}
 const [hour,minute]=(timeValue||'12:00').split(':').map(Number);
 button.disabled=true;button.textContent='Считаем карты…';result.innerHTML='<p class="natal-muted">Рассчитываем две карты и сравниваем положения планет…</p>';
 try{
 const chartResponse=await fetch(`${ASTRO_API}/calculate`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({place:selectedSynastryPlace,birth:{year,month,day,hour,minute,approximate}})});
 const second=await chartResponse.json();if(!chartResponse.ok)throw new Error(second.error||'Не удалось рассчитать вторую карту');
 const response=await fetch(`${ASTRO_API}/compatibility`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({first:{planets:own.natalData.planets,ascendant:own.natalData.ascendant,calculation:own.natalData.calculation},second:{planets:second.planets,ascendant:second.ascendant,calculation:second.calculation}})});
 const data=await response.json();if(!response.ok)throw new Error(data.error||'Не удалось рассчитать совместимость');
 const allAspects=Array.isArray(data.aspects)?data.aspects:[];
 const renderAspect=item=>'<article class="synastry-result-card"><h3>'+escapeHtml(item.firstPlanet+' — '+item.aspect+' — '+item.secondPlanet)+'</h3><p class="synastry-aspect-meta">'+escapeHtml(item.category+' · орбис '+item.orb+'°')+'</p><p>'+escapeHtml(item.meaning)+'</p>'+(item.advice?'<p><strong>Совет:</strong> '+escapeHtml(item.advice)+'</p>':'')+(item.opportunity?'<p><strong>Возможность:</strong> '+escapeHtml(item.opportunity)+'</p>':'')+(item.risk?'<p><strong>Риск:</strong> '+escapeHtml(item.risk)+'</p>':'')+'<p>'+escapeHtml((item.themes||[]).join(' · '))+'</p></article>';
 const aspects=allAspects.slice(0,4).map(renderAspect).join('');
 const additionalAspects=allAspects.slice(4);
 const moreAspects=additionalAspects.length?'<details class="synastry-more-details"><summary>Остальные аспекты · '+additionalAspects.length+'</summary><div>'+additionalAspects.map(renderAspect).join('')+'</div></details>':'';
 const houseOverlays=data.calculation.houseOverlaysAvailable?(()=>{const overlays=Array.isArray(data.houseOverlays)?data.houseOverlays:[];const secondInFirst=overlays.filter(item=>item.direction!=="first-in-second");const firstInSecond=overlays.filter(item=>item.direction==="first-in-second");const renderGroup=(title,items)=>'<section class="synastry-result-card"><h3>'+title+'</h3><ul class="synastry-house-list">'+items.map(item=>'<li><strong>'+escapeHtml(item.planet)+'</strong> — '+item.inFirstHouse+' дом</li>').join('')+'</ul></section>';return '<details class="synastry-more-details"><summary>Планеты в домах друг друга</summary><div>'+renderGroup('Планеты второго человека в твоих домах',secondInFirst)+renderGroup('Твои планеты в домах второго человека',firstInSecond)+'</div></details>';})():'<p class="natal-muted">Из-за приблизительного времени рождения хотя бы одного человека наложение по домам не показываем.</p>';
 result.innerHTML='<section class="synastry-result-card"><h3>Что показывают две натальные карты</h3><p>Найдено аспектов: '+data.summary.aspectCount+' · поддерживающих: '+data.summary.supportive+' · напряжённых: '+data.summary.challenging+' · соединений: '+data.summary.closeConnections+'</p><p>Это символическая астрологическая интерпретация, а не оценка качества отношений.</p></section>'+(aspects||'<p class="synastry-empty">В выбранных орбисах основных межкартных аспектов не найдено. Это не означает отсутствие совместимости.</p>')+moreAspects+houseOverlays;
 result.scrollIntoView({behavior:'smooth',block:'start'});
 }catch(error){result.innerHTML='<p class="error-msg">'+escapeHtml(error.message||'Ошибка расчёта. Попробуй ещё раз.')+'</p>';}finally{button.disabled=false;button.textContent='Рассчитать взаимодействия';}
}

function openNatalCalculator() {
    trackEvent('natal_entry_cta_clicked', 'horoscope');
    document.querySelectorAll('.tab-item').forEach(tab =>
        tab.classList.toggle('active', tab.dataset.screen === 'ascendant')
    );
    document.querySelectorAll('.screen').forEach(screen =>
        screen.classList.toggle('active', screen.id === 'screen-ascendant')
    );
    const content = document.querySelector('.content');
    if (content) content.scrollTop = 0;
    trackEvent('tab_opened', 'natal');
}

function openNatalScreenFromHash() {
    const spherePrefix = '#sphere=';
    if (window.location.hash.startsWith(spherePrefix)) {
        const requestedSphere = window.location.hash.slice(spherePrefix.length).toLowerCase();
        if (!Object.prototype.hasOwnProperty.call(LIFE_SPHERES, requestedSphere)) return;
        currentLifeSphere = requestedSphere;
        document.querySelectorAll('.tab-item').forEach(tab =>
            tab.classList.toggle('active', tab.dataset.screen === 'spheres')
        );
        document.querySelectorAll('.screen').forEach(screen =>
            screen.classList.toggle('active', screen.id === 'screen-spheres')
        );
        const content = document.querySelector('.content');
        if (content) content.scrollTop = 0;
        renderLifeSpheres();
        // A thematic landing-page link should open the requested personal forecast directly.
        if (currentNatalForTransits) calculateLifeSpheres();
        return;
    }
    if (window.location.hash !== '#start-natal') return;
    document.querySelectorAll('.tab-item').forEach(tab =>
        tab.classList.toggle('active', tab.dataset.screen === 'ascendant')
    );
    document.querySelectorAll('.screen').forEach(screen =>
        screen.classList.toggle('active', screen.id === 'screen-ascendant')
    );
    const content = document.querySelector('.content');
    if (content) content.scrollTop = 0;
}

document.addEventListener('DOMContentLoaded', () => {
    loadNatalBigThree();
    renderAnalyticsConsent();
    syncHomeProgressiveSections();
    if (!renderSharedNatalChartFromHash()) {
        renderSavedNatalLibrary();
        renderDailyHomeBrief();
        openNatalScreenFromHash();
    }
    trackEvent('page_view', getCurrentAnalyticsPage());
    document.querySelectorAll('.tab-item').forEach(tab => tab.addEventListener('click', () => trackEvent('tab_opened', tab.dataset.screen === 'ascendant' ? 'natal' : tab.dataset.screen)));
    document.addEventListener('click', event => {
        if (event.target.closest('.shared-chart-cta')) trackEvent('shared_chart_cta_clicked', 'shared');
    });
    if (window.location.hash.startsWith('#shared-chart=')) trackEvent('shared_chart_viewed', 'shared');
});
