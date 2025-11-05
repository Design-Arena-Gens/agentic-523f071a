(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const statusEl = $('#status');
  const resultEl = $('#result');
  const tempEl = $('#temp');
  const humidityEl = $('#humidity');
  const rainEl = $('#rain');
  const cityNameEl = $('#city-name');
  const countryNameEl = $('#country-name');
  const adviceEl = $('#advice-text');

  function setStatus(message, type = 'info') {
    statusEl.textContent = message || '';
    statusEl.className = `status ${type}`;
  }

  function showResult(show) {
    resultEl.classList.toggle('hidden', !show);
  }

  function pickIndexForNow(timestamps) {
    // timestamps are ISO strings
    const now = new Date();
    let bestIndex = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < timestamps.length; i++) {
      const t = new Date(timestamps[i]);
      const diff = Math.abs(now - t);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIndex = i;
      }
    }
    return bestIndex;
  }

  function seasonNameByMonth(monthIndex) {
    // monthIndex: 0-11
    const m = monthIndex + 1;
    if (m >= 6 && m <= 9) return '????? ???';
    if (m === 3 || m === 4 || m === 5) return '????/??????? ????';
    if (m === 10 || m === 11) return '??? ???';
    return '??? ???';
  }

  function makeHindiAdvice({ temperatureC, humidityPct, rainProbPct }) {
    const now = new Date();
    const season = seasonNameByMonth(now.getMonth());

    let lines = [];
    lines.push(`???: ${season}`);

    if (rainProbPct != null && rainProbPct >= 60) {
      lines.push('????? ?? ??????? ???? ??? ????/?????? ??? ?????');
    } else if (rainProbPct != null && rainProbPct >= 30) {
      lines.push('????? ????? ????? ???? ?????? ??? ??????? ?????');
    }

    if (temperatureC >= 35) {
      lines.push('????? ??? ??? ???? ???? ???? ?? ??? ?? ?????');
    } else if (temperatureC <= 12) {
      lines.push('??? ???? ??? ??? ????? ????? ?? ???? ??? ????');
    } else {
      lines.push('???? ??????? ??? ??????? ?????????? ???? ?? ?????');
    }

    if (humidityPct >= 75 && temperatureC >= 30) {
      lines.push('???????? ???? ??? ????? ?????????? ????? ??????');
    }

    return lines.join(' ');
  }

  async function geocodeCity(cityName) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1&language=hi&format=json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Geocoding failed');
    const data = await res.json();
    if (!data || !data.results || data.results.length === 0) {
      throw new Error('??? ???? ????? ????? ??? ??? ??????');
    }
    const place = data.results[0];
    return {
      latitude: place.latitude,
      longitude: place.longitude,
      name: place.name,
      country: place.country || '',
    };
  }

  async function fetchWeather(lat, lon) {
    // Use hourly for temperature, humidity, precipitation_probability; daily for today's rain chance max
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', String(lat));
    url.searchParams.set('longitude', String(lon));
    url.searchParams.set('timezone', 'auto');
    url.searchParams.set('hourly', 'temperature_2m,relative_humidity_2m,precipitation_probability');
    url.searchParams.set('daily', 'precipitation_probability_max');

    const res = await fetch(url.toString());
    if (!res.ok) throw new Error('Weather fetch failed');
    const data = await res.json();

    const hourly = data.hourly || {};
    const daily = data.daily || {};

    const hourlyTimes = hourly.time || [];
    const idx = hourlyTimes.length ? pickIndexForNow(hourlyTimes) : 0;

    const temperatureC = Array.isArray(hourly.temperature_2m) ? Number(hourly.temperature_2m[idx]) : null;
    const humidityPct = Array.isArray(hourly.relative_humidity_2m) ? Number(hourly.relative_humidity_2m[idx]) : null;

    let rainProbPct = null;
    if (Array.isArray(hourly.precipitation_probability) && hourly.precipitation_probability.length) {
      rainProbPct = Number(hourly.precipitation_probability[idx]);
    } else if (Array.isArray(daily.precipitation_probability_max) && daily.precipitation_probability_max.length) {
      // fallback to today's max rain probability
      rainProbPct = Number(daily.precipitation_probability_max[0]);
    }

    return { temperatureC, humidityPct, rainProbPct };
  }

  function render({ city, country, temperatureC, humidityPct, rainProbPct }) {
    cityNameEl.textContent = city || '?';
    countryNameEl.textContent = country || '';

    tempEl.textContent = Number.isFinite(temperatureC) ? Math.round(temperatureC) : '?';
    humidityEl.textContent = Number.isFinite(humidityPct) ? Math.round(humidityPct) : '?';
    rainEl.textContent = Number.isFinite(rainProbPct) ? Math.round(rainProbPct) : '?';

    const advice = makeHindiAdvice({ temperatureC: Number(temperatureC), humidityPct: Number(humidityPct), rainProbPct: Number(rainProbPct) });
    adviceEl.textContent = advice;
  }

  async function handleGetWeather() {
    try {
      showResult(false);
      const cityInput = /** @type {HTMLInputElement} */ (document.getElementById('city-input'));
      const q = cityInput.value.trim();
      if (!q) {
        setStatus('????? ??? ?? ??? ??????', 'warn');
        return;
      }
      setStatus('??? ??? ????', 'info');

      const geo = await geocodeCity(q);
      setStatus('???? ???? ?? ??? ????', 'info');

      const wx = await fetchWeather(geo.latitude, geo.longitude);
      render({ city: geo.name, country: geo.country, ...wx });
      setStatus('');
      showResult(true);
    } catch (err) {
      console.error(err);
      setStatus(err && err.message ? err.message : '??? ?????? ??? ??? ??? ???? ?????? ?????', 'error');
    }
  }

  function wireUI() {
    const btn = document.getElementById('get-weather');
    const input = document.getElementById('city-input');
    btn.addEventListener('click', handleGetWeather);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        handleGetWeather();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', wireUI);
})();
