// Pure inventory matcher. Registry metadata is not a verified signature or license.
const text = (v) => typeof v === 'string' ? v.normalize('NFKC').trim() : '';
const key = (v) => text(v).toLowerCase().replace(/\s+/gu, ' ');
const tags = (v) => Array.isArray(v) ? v.map((x) => text(typeof x === 'string' ? x : x?.tag)).filter(Boolean) : [];
const PREPARED = Symbol('preparedSoftwareCheck');

function normalizeAppName(value) {
  let name = key(value), previous;
  do {
    previous = name;
    name = name.replace(/\s*\((?:x64|x86|arm64|32[ -]?bit|64[ -]?bit)\)\s*$/iu, '')
      .replace(/\s+v?\d+(?:\.\d+)+(?:[-+][a-z0-9.]+)?\s*$/iu, '').trim();
  } while (name !== previous);
  return name;
}
function wordPattern(needle) {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}_+#])${escaped}(?![\\p{L}\\p{N}_+#])`, 'u');
}
function normalizeUrl(value) {
  try {
    const url = new URL(text(value));
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
    for (const param of [...url.searchParams.keys()]) {
      if (/^utm_/i.test(param) || ['gclid', 'fbclid'].includes(param)) url.searchParams.delete(param);
    }
    url.searchParams.sort();
    const query = url.searchParams.toString();
    return `${url.origin}${url.pathname.replace(/\/+$/u, '')}${query ? '?' + query : ''}`;
  } catch { return ''; }
}
function parseVersion(value) {
  const raw = text(value).replace(/^v/i, '');
  if (!/^\d+(?:\.\d+){0,7}$/u.test(raw)) return null;
  const parts = raw.split('.').map(Number);
  return parts.every(Number.isSafeInteger) ? parts : null;
}
function compareVersions(a, b) {
  const left = parseVersion(a), right = parseVersion(b);
  if (!left || !right) return null;
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    if ((left[i] || 0) !== (right[i] || 0)) return (left[i] || 0) > (right[i] || 0) ? 1 : -1;
  }
  return 0;
}
function normalizeProgram(program) {
  const p = typeof program === 'string' ? { DisplayName: program } : program || {};
  const first = (...values) => values.map(text).find(Boolean) || '';
  const rawName = first(p.DisplayName, p.appName, p.rawName, p.name);
  return { rawName, name: normalizeAppName(rawName), publisher: first(p.Publisher, p.appPublisher, p.publisher),
    identifier: first(p.appIdentifier), version: first(p.DisplayVersion, p.appVersion, p.version),
    urls: [...new Set([p.URLInfoAbout, p.HelpLink, p.URLUpdateInfo].map(normalizeUrl).filter(Boolean))] };
}
function isProgramInventory(value) {
  return Array.isArray(value) && value.every((program) => {
    if (!program || typeof program !== 'object' || Array.isArray(program)) return false;
    const app = normalizeProgram(program);
    return Boolean(app.rawName || app.identifier);
  });
}
function prepareSoftwareCheck(value) {
  if (value?.[PREPARED]) return value;
  const rule = typeof value?.toObject === 'function' ? value.toObject() : value || {};
  const prepared = { ...rule, normalizedIdentify: normalizeAppName(rule.identify),
    normalizedKeywords: tags(rule.keywords).map(normalizeAppName).filter(Boolean),
    normalizedExcludes: tags(rule.excludes).map(normalizeAppName).filter(Boolean),
    normalizedPublishers: tags(rule.publishers).map(key), normalizedIdentifiers: tags(rule.identifiers).map(key),
    normalizedUrls: tags(rule.productUrls).map(normalizeUrl).filter(Boolean) };
  Object.defineProperty(prepared, PREPARED, { value: {
    names: [prepared.normalizedIdentify, ...prepared.normalizedKeywords].filter(Boolean).map(wordPattern),
    excludes: prepared.normalizedExcludes.map(wordPattern),
  } });
  return prepared;
}
const severity = { none: 0, undefined_rick: 1, low_rick: 2, medium_rick: 3, high_rick: 4, critical: 5 };
function matchSoftware(program, checks) {
  const app = normalizeProgram(program), candidates = [];
  for (const value of Array.isArray(checks) ? checks : []) {
    const rule = prepareSoftwareCheck(value);
    if (rule.removed || rule.isCheck === false) continue;
    const identifier = !!app.identifier && rule.normalizedIdentifiers.includes(key(app.identifier));
    const productUrl = rule.normalizedUrls.some((url) => app.urls.includes(url));
    const name = rule[PREPARED].names.some((pattern) => pattern.test(app.name));
    if (!identifier && !productUrl && !name) continue;
    // Configured fields are mandatory constraints; names cannot bypass them.
    if (tags(rule.identifiers).length && !identifier) continue;
    if (tags(rule.productUrls).length && !productUrl) continue;
    if (rule.normalizedPublishers.length && !rule.normalizedPublishers.includes(key(app.publisher))) continue;
    if (rule[PREPARED].excludes.some((pattern) => pattern.test(app.name))) continue;
    if (text(rule.versionMin) && (compareVersions(app.version, rule.versionMin) ?? -1) < 0) continue;
    if (text(rule.versionMax) && (compareVersions(app.version, rule.versionMax) ?? 1) > 0) continue;
    const matchedBy = [];
    if (identifier) matchedBy.push('identifier');
    if (productUrl) matchedBy.push('productUrl');
    if (name) matchedBy.push('name');
    if (rule.normalizedPublishers.length) matchedBy.push('publisher');
    if (text(rule.versionMin) || text(rule.versionMax)) matchedBy.push('version');
    const score = (identifier ? 100 : 0) + (productUrl ? 50 : 0) + (rule.normalizedPublishers.length ? 20 : 0) +
      (name ? 10 : 0) + (matchedBy.includes('version') ? 1 : 0);
    candidates.push({ ...rule, score, match: { engineVersion: 2,
      confidence: identifier || (name && rule.normalizedPublishers.length) ? 'HIGH' : 'MEDIUM', matchedBy,
      evidence: { rawName: app.rawName, publisher: app.publisher, identifier: app.identifier, version: app.version } } });
  }
  candidates.sort((a, b) => b.score - a.score || (severity[b.levelViolation] || 0) - (severity[a.levelViolation] || 0) ||
    key(String(a._id || a.identify)).localeCompare(key(String(b._id || b.identify))));
  if (!candidates.length) return null;
  const { score, ...result } = candidates[0];
  return result;
}
function computeDeviceViolations(programs, checks) {
  const found = new Map();
  for (const program of Array.isArray(programs) ? programs : []) {
    const app = normalizeProgram(program), matched = matchSoftware(program, checks);
    if (!matched) continue;
    const dedup = JSON.stringify([String(matched._id || matched.identify), key(app.identifier), app.name, key(app.publisher), app.version]);
    if (found.has(dedup)) continue;
    found.set(dedup, { appName: app.name || app.identifier, detectedName: app.rawName || app.identifier,
      identify: matched.identify, softwareCheckId: matched._id ? String(matched._id) : undefined,
      levelViolation: matched.levelViolation, note: matched.note || '', match: matched.match });
  }
  return [...found.values()];
}
function annotateViolations(violations, licenses = []) {
  return violations.map((v) => {
    const licensed = (Array.isArray(licenses) ? licenses : []).find((e) => e?.softwareCheckId
      ? !!v.softwareCheckId && String(e.softwareCheckId) === String(v.softwareCheckId)
      : e?.identify && key(e.identify) === key(v.identify));
    return { ...v, isLicensed: !!licensed, license: licensed ? {
      note: licensed.note || '', approvedBy: licensed.approvedBy || '', approvedAt: licensed.approvedAt || null } : null };
  });
}
function evaluateSoftware(programs, checks, licenses = []) {
  const violations = annotateViolations(computeDeviceViolations(programs, checks), licenses);
  return { violations, hasUnlicensed: violations.some((v) => !v.isLicensed) };
}
function newUnlicensedViolations(violations, previous = []) {
  const fingerprint = (v) => JSON.stringify([v.softwareCheckId || key(v.identify), v.appName,
    v.match?.evidence?.identifier || '', v.match?.evidence?.publisher || '', v.match?.evidence?.version || '', v.levelViolation]);
  const known = new Set((Array.isArray(previous) ? previous : []).filter((v) => !v.isLicensed).map(fingerprint));
  return violations.filter((v) => !v.isLicensed && !known.has(fingerprint(v)));
}
module.exports = { normalizeAppName, normalizeProgram, normalizeUrl, compareVersions, isProgramInventory,
  prepareSoftwareCheck, matchSoftware, computeDeviceViolations, annotateViolations, evaluateSoftware, newUnlicensedViolations };
