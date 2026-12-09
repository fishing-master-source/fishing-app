// 共用：頁面與 service worker 都用
const CORE = (() => {
  const R = 111320;
  const dest = (lat, lon, brg, m) => {
    const b = brg * Math.PI / 180;
    return [lat + m * Math.cos(b) / R, lon + m * Math.sin(b) / (R * Math.cos(lat * Math.PI / 180))];
  };
  const dist = (a, b, c, d) => {
    const x = (d - b) * R * Math.cos((a + c) / 2 * Math.PI / 180), y = (c - a) * R;
    return Math.hypot(x, y);
  };
  // 月齡 → 潮名
  const moonAge = t => {
    const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14);
    let a = ((t - ref) / 864e5) % syn; if (a < 0) a += syn; return a;
  };
  const tideName = t => {
    const d = Math.floor(moonAge(t)) + 1;
    if ([1, 2, 3, 15, 16, 17, 18, 30].includes(d)) return '大潮';
    if ((d >= 8 && d <= 10) || (d >= 22 && d <= 25)) return '小潮';
    return '中潮';
  };
  // 時間字串（台北時間）→ ms
  const T = s => Date.parse(s + ':00+08:00');
  // 北向流速（節）
  const north = (kmh, dir) => kmh / 1.852 * Math.cos(dir * Math.PI / 180);
  const curLabel = n => n == null || isNaN(n) ? '—' : n < 0 ? '南流' : n < 0.5 ? '弱' : n <= 1.5 ? '中' : '強';
  // 土魠出魚指數（經驗規則）
  const score = (month, sst, n) => {
    let s = 0;
    if ([12, 1, 2].includes(month)) s += 2; else if ([11, 3].includes(month)) s += 1;
    if (sst != null && !isNaN(sst)) { if (sst <= 25) s += 2; else if (sst <= 26) s += 1; else if (sst > 27) s -= 1; }
    if (n != null && !isNaN(n)) { if (n < 0) s += 2; else if (n < 0.5) s += 1; else if (n > 1.5) s -= 1; }
    return s;
  };
  const scoreLabel = s => s >= 5 ? '好' : s >= 3 ? '普通' : '差';
  // 由洋流點的逐時資料算 7 天指數
  const daily = (h) => {
    const by = {};
    h.time.forEach((t, i) => {
      const d = t.slice(0, 10), v = h.ocean_current_velocity[i], dir = h.ocean_current_direction[i], s = h.sea_surface_temperature[i];
      (by[d] = by[d] || { sst: [], n: [] });
      if (s != null) by[d].sst.push(s);
      if (v != null && dir != null) by[d].n.push(north(v, dir));
    });
    const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    return Object.keys(by).sort().map(d => {
      const sst = mean(by[d].sst), n = mean(by[d].n), m = +d.slice(5, 7);
      const sc = score(m, sst, n);
      return { date: d, sst, n, score: sc, label: scoreLabel(sc) };
    });
  };
  const marineURL = (pts, days = 7) =>
    'https://marine-api.open-meteo.com/v1/marine?latitude=' + pts.map(p => p[0].toFixed(4)).join(',') +
    '&longitude=' + pts.map(p => p[1].toFixed(4)).join(',') +
    '&hourly=sea_level_height_msl,ocean_current_velocity,ocean_current_direction,sea_surface_temperature' +
    '&timezone=Asia%2FTaipei&past_days=1&forecast_days=' + days;
  const weatherURL = (lat, lon) =>
    'https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(4) + '&longitude=' + lon.toFixed(4) +
    '&hourly=temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code' +
    '&wind_speed_unit=ms&timezone=Asia%2FTaipei&forecast_days=7';
  return { dest, dist, moonAge, tideName, T, north, curLabel, score, scoreLabel, daily, marineURL, weatherURL };
})();
if (typeof self !== 'undefined') self.CORE = CORE;
