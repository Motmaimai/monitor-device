// Read-only demonstration of the shared inventory matcher. No DB or network I/O.
// Run: node backend/scripts/audit-software-matching.js
const { evaluateSoftware } = require('../utils/softwareMatcher');
const sample = {
  appIdentifier: '40078385-F676-4C61-9A9C-F9028599D6D3_is1',
  DisplayName: 'NVM for Windows 1.2.2', DisplayVersion: '1.2.2',
  Publisher: 'Author Software Inc.', URLInfoAbout: 'https://github.com/coreybutler/nvm-windows',
};
const rule = { identify: 'NVM for Windows', levelViolation: 'high_rick',
  identifiers: [{ tag: sample.appIdentifier }], publishers: [{ tag: sample.Publisher }],
  productUrls: [{ tag: sample.URLInfoAbout }] };
console.log(JSON.stringify({ mode: 'offline demonstration; not fleet accuracy measurement',
  nvm: evaluateSoftware([sample], [rule]),
  wrongPublisher: evaluateSoftware([{ ...sample, Publisher: 'Other vendor' }], [rule]),
  licensed: evaluateSoftware([sample], [rule], [{ identify: rule.identify, approvedBy: 'Demo admin' }]),
  substringFalsePositive: evaluateSoftware([{ DisplayName: 'Digital Tools' }], [{ identify: 'git' }]),
}, null, 2));
