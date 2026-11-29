const VERSION = '2026.11.29.4';
let horoscopeData = null;
let currentSign = null;
let currentPeriod = 'today';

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

fetch('horoscope.json?v=' + VERSION)
    .then(r => r.json())
    .then(data => { horoscopeData = data; if (currentSign) renderForecast(); })
    .catch(err => console.error('Ошибка загрузки:', err));

document.querySelectorAll('.tab-item').forEach(tab => {
    tab.addEventListener('click', () => {
        const screenId = tab.dataset.screen;
        document.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById('screen-' + screenId).classList.add('active');
        document.querySelector('.content').scrollTop = 0;
    });
});

document.querySelectorAll('.sign-card').forEach(card => {
    card.addEventListener('click', () => {
        document.querySelectorAll('.sign-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        currentSign = card.dataset.sign;
        renderForecast();
    });
});

function renderForecast() {
    const container = document.getElementById('forecastContainer');
    
    if (!currentSign) {
        container.innerHTML = '';
        return;
    }
    
    if (!horoscopeData) {
        container.innerHTML = '<div class="empty-state">Загрузка данных...</div>';
        return;
    }
    
    let html = '<div class="segmented">';
    PERIODS.forEach(p => {
        const active = p.id === currentPeriod ? 'active' : '';
        html += `<button class="segment ${active}" data-period="${p.id}">${p.label}</button>`;
    });
    html += '</div>';
    
    const data = horoscopeData[currentSign][currentPeriod];
    if (data) {
        const planetRows = Array.isArray(data.planet_positions)
            ? data.planet_positions.map(planet => {
                const signName = SIGN_NAMES[planet.sign.toLowerCase()] || planet.sign;
                const retrograde = planet.retrograde ? ' · ретроградный' : '';
                return `${planet.name}: ${signName} ${Number(planet.degree).toFixed(2)}°${retrograde}`;
            }).join('<br>')
            : '';

        const houseRows = Array.isArray(data.solar_houses)
            ? data.solar_houses.map(item =>
                `${item.planet} — ${item.house}-й дом: ${item.topic}${item.retrograde ? ' (ретроградный)' : ''}`
            ).join('<br>')
            : '';

        const aspectRows = Array.isArray(data.major_aspects) && data.major_aspects.length
            ? data.major_aspects.slice(0, 5).map(item =>
                `${item.planet1} — ${item.planet2}: ${item.aspect}, орб ${Number(item.orb).toFixed(2)}°; дома ${item.house1} и ${item.house2}`
            ).join('<br>')
            : 'На выбранный момент значимых мажорных аспектов в заданных орбисах нет.';

        const transitInterpretations = Array.isArray(data.transit_interpretations) && data.transit_interpretations.length
            ? data.transit_interpretations.map(item => `
                <div class="transit-insight">
                    <div class="transit-insight-title">${item.title} · ${item.strength} аспект · орб ${Number(item.orb).toFixed(2)}°</div>
                    <div class="forecast-text">${item.interpretation}</div>
                </div>
            `).join('')
            : '<div class="forecast-text">На эту дату нет аспектов, для которых подготовлена интерпретация.</div>';

        const timeline = data.period_timeline;
        const timelineAspectRows = timeline && Array.isArray(timeline.aspect_events) && timeline.aspect_events.length
            ? timeline.aspect_events.slice(0, 8).map(item => `
                <div class="timeline-event">
                    <div class="timeline-event-title">${item.planet1} — ${item.planet2}: ${item.aspect}</div>
                    <div class="timeline-event-meta">Наблюдался: ${item.first_seen}–${item.last_seen} · ближе всего к точному: ${item.closest_date} · орб ${Number(item.closest_orb).toFixed(2)}°</div>
                    <div class="timeline-event-phase">${item.phase}</div>
                    <div class="forecast-text">${item.interpretation}</div>
                </div>
            `).join('')
            : '<div class="forecast-text">В выбранных дневных срезах мажорные аспекты в заданных орбисах не обнаружены.</div>';

        const timelineChangeRows = timeline && Array.isArray(timeline.planet_sign_changes) && timeline.planet_sign_changes.length
            ? timeline.planet_sign_changes.slice(0, 8).map(item => `
                <div class="timeline-change">
                    <strong>${item.planet}</strong>: ${item.from_sign} → ${item.to_sign}
                    <span>Первый срез с новым знаком: ${item.observed_on} · ${item.house}-й дом — ${item.house_topic}</span>
                </div>
            `).join('')
            : '<div class="forecast-text">Смен знаков между дневными срезами не обнаружено.</div>';

        const exactAspectRows = timeline && Array.isArray(timeline.exact_aspect_events) && timeline.exact_aspect_events.length
            ? timeline.exact_aspect_events.slice(0, 10).map(item => `
                <div class="timeline-event">
                    <div class="timeline-event-title">${item.planet1} — ${item.planet2}: ${item.aspect}</div>
                    <div class="timeline-event-meta">Точное соединение аспектов: ${item.exact_at} МСК · ${item.house1}-й и ${item.house2}-й дома</div>
                </div>
            `).join('')
            : '<div class="forecast-text">Точных мажорных аспектов в выбранном периоде не найдено.</div>';

        const exactIngressRows = timeline && Array.isArray(timeline.exact_planet_ingresses) && timeline.exact_planet_ingresses.length
            ? timeline.exact_planet_ingresses.slice(0, 10).map(item => `
                <div class="timeline-change">
                    <strong>${item.planet}</strong>: ${item.from_sign} → ${item.to_sign}
                    <span>Точный переход: ${item.exact_at} МСК · ${item.house}-й дом — ${item.house_topic}</span>
                </div>
            `).join('')
            : '<div class="forecast-text">Переходов планет в другие знаки в выбранном периоде не найдено.</div>';

        const periodTimelineBlock = timeline ? `
            <div class="forecast-section timeline-section">
                <div class="forecast-label">Динамика транзитов в течение периода</div>
                <div class="timeline-note">Ежедневные срезы: ${timeline.sample_count} · ${timeline.sample_start} — ${timeline.sample_end}</div>
                <div class="timeline-subtitle">Точные аспекты · ${timeline.event_time_precision || 'уточняются'}</div>
                ${exactAspectRows}
                <div class="timeline-subtitle">Точные переходы планет · МСК</div>
                ${exactIngressRows}
                <div class="timeline-subtitle">Общая динамика орбисов</div>
                ${timelineAspectRows}
                <div class="timeline-subtitle">Дневные наблюдения смены знаков</div>
                ${timelineChangeRows}
                <div class="timeline-note">${timeline.sampling_note}</div>
            </div>
        ` : '';

        html += `
            <div class="forecast-card">
                <div class="forecast-meta">
                    <span class="forecast-date">${SIGN_NAMES[currentSign]} · ${data.date_ref}</span>
                    <span class="forecast-astro">${data.astro_fact}</span>
                </div>
                
                <div class="forecast-section" style="margin-top: 18px;">
                    <div class="forecast-label">Положения планет</div>
                    <div class="forecast-text">${planetRows}</div>
                </div>
                <div class="forecast-section">
                    <div class="forecast-label">Главные аспекты на дату</div>
                    <div class="forecast-text">${aspectRows}</div>
                </div>
                <div class="forecast-section">
                    <div class="forecast-label">Как читать транзиты</div>
                    ${transitInterpretations}
                    <div class="forecast-text" style="opacity: .65; margin-top: 6px;">Это символическая интерпретация транзитов в общем солнечном гороскопе, а не персональный прогноз по натальной карте.</div>
                </div>
                ${periodTimelineBlock}
                <div class="forecast-section">
                    <div class="forecast-label">Сферы знака</div>
                    <div class="forecast-text">${houseRows}</div>
                    <div class="forecast-text" style="opacity: .65; margin-top: 6px;">Дома рассчитаны по системе целых знаков от Солнца. Это общий прогноз по знаку, а не персональная натальная карта.</div>
                </div>

                <div class="planet-row venus">
                    <div class="planet-label">Венера</div>
                    <div class="planet-text">${data.venus}</div>
                </div>
                <div class="planet-row mars">
                    <div class="planet-label">Марс</div>
                    <div class="planet-text">${data.mars}</div>
                </div>
                
                <div class="forecast-section" style="margin-top: 18px;">
                    <div class="forecast-label">Фокус периода</div>
                    <div class="forecast-text">${data.focus}</div>
                </div>
                <div class="forecast-section">
                    <div class="forecast-label">Рекомендуется</div>
                    <div class="forecast-text">${data.do}</div>
                </div>
                <div class="forecast-section">
                    <div class="forecast-label">Категорически избегать</div>
                    <div class="forecast-text">${data.avoid}</div>
                </div>
            </div>
            
            <div class="premium-teaser">
                <span class="premium-badge">Скоро</span>
                <h3 class="premium-title">Полный разбор натальной карты</h3>
                <p class="premium-text">
                    Бесплатный гороскоп показывает лишь поверхностные транзиты. 
                    Полный разбор раскроет ваши кармические задачи, сильные стороны и точки роста.
                </p>
                <ul class="premium-features">
                    <li>Все 12 домов гороскопа с детальной интерпретацией</li>
                    <li>Аспекты между планетами и их влияние на судьбу</li>
                    <li>Кармические узлы и задачи воплощения</li>
                    <li>Прогноз на 12 месяцев с точными датами событий</li>
                    <li>Совместимость с партнёром (синастрия)</li>
                </ul>
                <div class="premium-placeholder">Функция в разработке</div>
            </div>
        `;
    }
    
    container.innerHTML = html;
    
    container.querySelectorAll('.segment').forEach(btn => {
        btn.addEventListener('click', () => {
            currentPeriod = btn.dataset.period;
            renderForecast();
        });
    });
}

function toggleTimeInput() {
    const isApproximate = document.getElementById('approximateTime').checked;
    document.getElementById('exactTimeBlock').classList.toggle('hidden', isApproximate);
    document.getElementById('approximateTimeBlock').classList.toggle('hidden', !isApproximate);
}

async function calculateAscendant() {
    if (!document.getElementById('consentCheckbox').checked) {
        showAscendantError('Подтвердите согласие на обработку данных');
        return;
    }

    const city = document.getElementById('cityInput').value.trim();
    const day = document.getElementById('dayInput').value;
    const month = document.getElementById('monthInput').value;
    const year = document.getElementById('yearInput').value;
    const isApproximate = document.getElementById('approximateTime').checked;
    
    let hour, minute;
    if (isApproximate) {
        [hour, minute] = document.getElementById('timeOfDay').value.split(':');
    } else {
        hour = document.getElementById('hourInput').value;
        minute = document.getElementById('minuteInput').value;
    }

    if (!city || !day || !month || !year) {
        showAscendantError('Заполните все поля');
        return;
    }

    const btn = document.getElementById('calcBtn');
    const resultDiv = document.getElementById('ascendantResult');
    
    btn.disabled = true;
    btn.textContent = 'Считаем...';
    resultDiv.innerHTML = '';

    try {
        const url = `https://astro-calc.fit-for.workers.dev/?city=${encodeURIComponent(city)}&year=${year}&month=${month}&day=${day}&hour=${hour}&minute=${minute}&v=${VERSION}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Ошибка сети');
        const data = await response.json();

        if (data.error) {
            showAscendantError(data.error);
        } else {
            const timeLabel = isApproximate ? ' (примерно)' : '';
            resultDiv.innerHTML = `
                <div class="result-card">
                    <h3 class="result-title">Асцендент в знаке ${data.ascendant.sign}</h3>
                    <div class="result-row">
                        <span class="result-label">Градус</span>
                        <span class="result-value">${data.ascendant.degree_in_sign}</span>
                    </div>
                    <div class="result-row">
                        <span class="result-label">Время</span>
                        <span class="result-value">${hour}:${minute}${timeLabel}</span>
                    </div>
                    <div class="result-row">
                        <span class="result-label">Город</span>
                        <span class="result-value">${data.city.split(',')[0]}</span>
                    </div>
                    <div class="result-interpretation">${data.interpretation}</div>
                </div>
            `;
        }
    } catch (error) {
        showAscendantError('Ошибка соединения. Попробуйте позже.');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Рассчитать';
    }
}

function showAscendantError(message) {
    document.getElementById('ascendantResult').innerHTML = `<div class="error-msg">${message}</div>`;
}