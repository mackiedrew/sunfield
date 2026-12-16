// Solar coordinates use the low-order solar ephemeris in Astronomical Algorithms.
// All angles returned to the map are degrees clockwise from true north or above the horizon.
const SunfieldSolar = (() => {
  const rad = Math.PI / 180;
  const position = (instant, lat, lon) => {
    const days = instant / 86400000 - 10957.5; // J2000 noon
    const anomaly = (357.5291 + 0.98560028 * days) * rad;
    const ecliptic = anomaly + (1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)
      + 0.0003 * Math.sin(3 * anomaly) + 102.9372 + 180) * rad;
    const obliquity = (23.4393 - 0.00000036 * days) * rad;
    const dec = Math.asin(Math.sin(ecliptic) * Math.sin(obliquity));
    const ra = Math.atan2(Math.sin(ecliptic) * Math.cos(obliquity), Math.cos(ecliptic));
    const hour = (280.16 + 360.9856235 * days + lon) * rad - ra;
    const phi = lat * rad;
    const elevation = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(hour));
    const azimuth = Math.atan2(Math.sin(hour), Math.cos(hour) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) / rad + 180;
    return {azimuth: (azimuth + 360) % 360, elevation: elevation / rad};
  };
  const formatters = new Map();
  function formatter(zone) {
    if (!formatters.has(zone)) formatters.set(zone, new Intl.DateTimeFormat('en-CA', {
      timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'
    }));
    return formatters.get(zone);
  }
  function parts(instant, zone) {
    return Object.fromEntries(formatter(zone).formatToParts(instant).map(p => [p.type, p.value]));
  }
  function localDate(instant, zone) {
    const p = parts(instant, zone);
    return [p.year, p.month, p.day].join('-');
  }
  // Find the first instant on the civil date. This also handles days with a DST change.
  function startOfDate(date, zone) {
    const noon = Date.parse(date + 'T12:00:00Z');
    let low = noon - 36 * 3600000, high = noon + 24 * 3600000;
    while (high - low > 60000) {
      const mid = Math.floor((low + high) / 120000) * 60000;
      if (localDate(mid, zone) < date) low = mid;
      else high = mid;
    }
    return high;
  }
  function day(date, zone, lat, lon) {
    const next = new Date(Date.parse(date+'T12:00:00Z') + 86400000).toISOString().slice(0,10);
    const start = startOfDate(date, zone), end = startOfDate(next, zone);
    const length = (end-start)/60000;
    let sunrise = null, sunset = null, maxElevation = -90, minElevation = 90;
    let prev = position(start,lat,lon).elevation;
    for (let i = 1; i <= length; i += 1) {
      const altitude = position(start + i*60000,lat,lon).elevation;
      if (prev < -0.833 && altitude >= -0.833) sunrise = i;
      if (prev >= -0.833 && altitude < -0.833) sunset = i;
      maxElevation = Math.max(maxElevation, altitude);
      minElevation = Math.min(minElevation, altitude);
      prev = altitude;
    }
    return {start, length, sunrise, sunset, maxElevation, minElevation};
  }
  function shadowVector(azimuth, elevation, height) {
    if (elevation <= 0) return null;
    const length = height / Math.tan(elevation * rad);
    return {east: -Math.sin(azimuth*rad)*length, north: -Math.cos(azimuth*rad)*length};
  }
  return {position, day, parts, localDate, shadowVector};
})();
if (typeof module !== 'undefined') module.exports = SunfieldSolar;
