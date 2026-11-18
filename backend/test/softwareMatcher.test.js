const { test } = require('node:test');
const assert = require('node:assert/strict');
const m = require('../utils/softwareMatcher');
const sample = {
  appIdentifier: '40078385-F676-4C61-9A9C-F9028599D6D3_is1',
  DisplayName: 'NVM for Windows 1.2.2', appName: 'NVM for Windows 1.2.2',
  DisplayVersion: '1.2.2', appVersion: '1.2.2', Publisher: 'Author Software Inc.',
  URLInfoAbout: 'https://github.com/coreybutler/nvm-windows',
  InstallLocation: 'C:\\Users\\NHATIT\\AppData\\Local\\nvm',
};
const tags = (...values) => values.map((tag) => ({ tag }));
const rule = (extra = {}) => ({ _id: 'rule-nvm', identify: 'NVM for Windows', isCheck: true,
  levelViolation: 'high_rick', keywords: [], excludes: [], ...extra });

test('matches supplied NVM inventory by identifier, publisher, URL and version with evidence', () => {
  const result = m.matchSoftware(sample, [rule({ identifiers: tags(sample.appIdentifier),
    publishers: tags(sample.Publisher), productUrls: tags(sample.URLInfoAbout), versionMin: '1.2.0', versionMax: '1.2.9' })]);
  assert.equal(result.match.confidence, 'HIGH');
  assert.deepEqual(result.match.matchedBy, ['identifier', 'productUrl', 'name', 'publisher', 'version']);
  assert.equal(result.match.evidence.version, '1.2.2');
  assert.equal(result.match.evidence.rawName, sample.DisplayName);
});
test('identifier still identifies a renamed app, but mismatched mandatory fields cannot be bypassed by name', () => {
  const r = rule({ identifiers: tags(sample.appIdentifier), publishers: tags(sample.Publisher) });
  assert.ok(m.matchSoftware({ ...sample, DisplayName: 'Renamed Application' }, [r]));
  assert.equal(m.matchSoftware({ ...sample, appIdentifier: 'another-id' }, [r]), null);
  assert.equal(m.matchSoftware({ ...sample, Publisher: 'another-publisher' }, [r]), null);
  assert.equal(m.matchSoftware({ DisplayName: sample.DisplayName }, [r]), null);
});
test('fallback aliases, casing and empty primary fields are supported', () => {
  const r = rule({ publishers: tags('author software inc.') });
  assert.ok(m.matchSoftware({ DisplayName: '', appName: sample.appName,
    Publisher: '', appPublisher: sample.Publisher, appVersion: '1.2.2' }, [r]));
  assert.equal(m.normalizeProgram(sample).identifier, sample.appIdentifier);
});
test('keywords work and substring false positives are rejected', () => {
  assert.ok(m.matchSoftware('RustDesk', [rule({ identify: 'Remote tools', keywords: tags('rustdesk') })]));
  assert.equal(m.matchSoftware('Digital Tools', [rule({ identify: 'git' })]), null);
  assert.ok(m.matchSoftware('git-scm', [rule({ identify: 'git' })]));
});
test('excludes always win, including strong fingerprints', () => {
  assert.equal(m.matchSoftware(sample, [rule({ identifiers: tags(sample.appIdentifier), excludes: tags('windows') })]), null);
  assert.equal(m.matchSoftware('AnyDesk Service', [rule({ identify: 'anydesk', excludes: tags('service') })]), null);
});
test('normalization preserves punctuation, Unicode, editions and years and is idempotent', () => {
  for (const name of ['C++ Builder 12.0 (64-bit)', 'C# Tools', 'Autodesk 3ds Max 2024 (64-bit)', 'Phần mềm 1.2.3 (x64)']) {
    assert.equal(m.normalizeAppName(name), m.normalizeAppName(m.normalizeAppName(name)));
  }
  assert.equal(m.matchSoftware('C Builder', [rule({ identify: 'C++ Builder' })]), null);
  assert.equal(m.matchSoftware('C++ Builder', [rule({ identify: 'C' })]), null);
  assert.equal(m.normalizeAppName('App Professional 2024'), 'app professional 2024');
  assert.ok(m.matchSoftware('Phần mềm 1.2.3', [rule({ identify: 'Phần mềm' })]));
});
test('version comparisons are numeric, inclusive and missing or malformed versions fail constrained rules', () => {
  assert.equal(m.compareVersions('1.10', '1.2'), 1);
  assert.equal(m.compareVersions('v1.2', '1.2.0'), 0);
  assert.equal(m.compareVersions('1.beta', '1'), null);
  assert.equal(m.compareVersions('999999999999999999999', '1'), null);
  assert.ok(m.matchSoftware(sample, [rule({ versionMin: '1.2.2', versionMax: '1.2.2' })]));
  assert.equal(m.matchSoftware(sample, [rule({ versionMin: '2.0' })]), null);
  assert.equal(m.matchSoftware({ ...sample, DisplayVersion: 'unknown', appVersion: '' }, [rule({ versionMax: '2.0' })]), null);
  assert.equal(m.matchSoftware({ DisplayName: sample.DisplayName }, [rule({ versionMax: '2.0' })]), null);
});
test('product URLs are parsed, exact by path, and resist lookalike hosts and prefixes', () => {
  const r = rule({ productUrls: tags(sample.URLInfoAbout) });
  assert.ok(m.matchSoftware({ ...sample, URLInfoAbout: sample.URLInfoAbout + '/?utm_source=inventory' }, [r]));
  for (const url of ['https://github.com.evil.test/coreybutler/nvm-windows',
    'https://github.com/coreybutler/nvm-windows-fake', 'https://github.com@evil.test/coreybutler/nvm-windows', 'javascript:alert(1)']) {
    assert.equal(m.matchSoftware({ ...sample, URLInfoAbout: url }, [r]), null);
  }
  assert.equal(m.normalizeUrl('file:///C:/app'), '');
  assert.notEqual(m.normalizeUrl('https://example.com/app?id=1'), m.normalizeUrl('https://example.com/app?id=2'));
});
test('specific evidence wins and tied severities resolve independently of DB order', () => {
  const generic = rule({ _id: 'generic', identify: 'NVM', levelViolation: 'critical' });
  const specific = rule({ identifiers: tags(sample.appIdentifier), levelViolation: 'low_rick' });
  for (const rules of [[generic, specific], [specific, generic]]) assert.equal(m.matchSoftware(sample, rules)._id, 'rule-nvm');
  const critical = rule({ _id: 'critical', levelViolation: 'critical' });
  for (const rules of [[rule(), critical], [critical, rule()]]) assert.equal(m.matchSoftware(sample, rules)._id, 'critical');
});
test('legacy rules remain usable and disabled/removed rules cannot match', () => {
  assert.ok(m.matchSoftware(sample, [rule()]));
  assert.equal(m.matchSoftware(sample, [rule({ isCheck: false })]), null);
  assert.equal(m.matchSoftware(sample, [rule({ removed: true })]), null);
  assert.equal(m.matchSoftware(sample, []), null);
});
test('deduplication preserves distinct publishers and versions, while avoiding duplicate entries', () => {
  const found = m.computeDeviceViolations([sample, sample, { ...sample, Publisher: 'Other publisher' },
    { ...sample, DisplayVersion: '1.2.3' }], [rule()]);
  assert.equal(found.length, 3);
  assert.equal(found[0].softwareCheckId, 'rule-nvm');
});
test('existing per-device exceptions remain authoritative and do not leak to other devices', () => {
  assert.equal(m.evaluateSoftware([sample], [rule()]).hasUnlicensed, true);
  const result = m.evaluateSoftware([sample], [rule()], [{ identify: ' NVM FOR WINDOWS ', approvedBy: 'Admin' }]);
  assert.equal(result.hasUnlicensed, false);
  assert.equal(result.violations[0].license.approvedBy, 'Admin');
  assert.equal(m.evaluateSoftware([sample], [rule()], [{ identify: 'Other Product' }]).hasUnlicensed, true);
});
test('invalid inventory values never crash the pure matcher', () => {
  for (const value of [undefined, null, 42, {}, { DisplayName: {} }, { DisplayName: false }]) {
    assert.equal(m.matchSoftware(value, [rule()]), null);
  }
  assert.deepEqual(m.computeDeviceViolations(null, [rule()]), []);
  assert.equal(m.isProgramInventory([null]), false);
  assert.equal(m.isProgramInventory([{}]), false);
  assert.equal(m.isProgramInventory([]), true);
  assert.equal(m.isProgramInventory([sample]), true);
});
test('matcher never executes an uninstall command or inspects arbitrary file paths', () => {
  const dangerous = { ...sample, UninstallString: 'powershell.exe Remove-Item C:\\*',
    QuietUninstallString: 'shutdown /s', InstallLocation: '\\\\untrusted\\share' };
  assert.ok(m.matchSoftware(dangerous, [rule()]));
  assert.deepEqual(dangerous.UninstallString, 'powershell.exe Remove-Item C:\\*');
});
test('new licenses survive rule renames through stable ids; different rule cannot inherit them', () => {
  const license = [{ softwareCheckId: 'rule-nvm', identify: 'Old name' }];
  assert.equal(m.evaluateSoftware([sample], [rule()], license).hasUnlicensed, false);
  assert.equal(m.evaluateSoftware([sample], [rule({ _id: 'other' })], license).hasUnlicensed, true);
});
test('notifications only return new or changed unlicensed findings', () => {
  const current = m.evaluateSoftware([sample], [rule()]).violations;
  assert.equal(m.newUnlicensedViolations(current, []).length, 1);
  assert.equal(m.newUnlicensedViolations(current, current).length, 0);
  assert.equal(m.newUnlicensedViolations(current, [{ ...current[0], isLicensed: true }]).length, 1);
  assert.equal(m.newUnlicensedViolations(current, [{ ...current[0], levelViolation: 'low_rick' }]).length, 1);
});
