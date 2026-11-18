const text = (v) => (v === null || v === undefined ? '' : String(v).trim());
const key = (v) => text(v).toLowerCase().replace(/\s+/g, ' ');
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const stable = (v) => JSON.stringify(v);
const comparableValues = (value, other) =>
  Array.isArray(value)
    ? value.map((v, i) =>
        v === undefined ||
        v === null ||
        v === '' ||
        other[i] === undefined ||
        other[i] === null ||
        other[i] === ''
          ? null
          : v
      )
    : value;
const size = (v) => {
  if (v === undefined || v === null || v === '') return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return text(v);
  return n >= 1073741824 ? `${Number((n / 1073741824).toFixed(1))} GB` : `${n} B`;
};
const describe = (values) => values.map(text).filter(Boolean).join(' · ');
const serial = (v) => (/^(?:0+|unknown|default string|none)$/i.test(text(v)) ? '' : key(v));

export const snapshotId = (v) => text(v?._id);
export const snapshotTime = (v) => v?.created || v?.updated;

function software(program) {
  const name = text(program.DisplayName || program.appName);
  const version = text(program.DisplayVersion || program.appVersion);
  let canonical = key(name).replace(/\s*\((?:x64|x86|64-bit|32-bit)\)$/i, '');
  if (version && canonical.endsWith(' ' + key(version)))
    canonical = canonical.slice(0, -version.length).trim();
  const publisher = text(program.Publisher || program.appPublisher);
  return {
    id: key(program.appIdentifier),
    fallback: `${canonical}|${key(publisher)}`,
    name,
    publisher,
    values: { name: canonical, version, publisher: key(publisher) },
    display: describe([name, version && !name.includes(version) ? version : '', publisher]),
  };
}

// Match stable identities first; pair changed installer identifiers only when the
// product+publisher fallback is unambiguous. Never pair by array position.
function collectionChanges(before, after, normalize, group, label, rows) {
  const unique = (values) => [
    ...new Map(
      list(values)
        .map(normalize)
        .map((v) => [stable(v), v])
    ).values(),
  ];
  const old = unique(before),
    next = unique(after),
    usedOld = new Set(),
    usedNew = new Set();
  const pair = (a, b) => {
    usedOld.add(a);
    usedNew.add(b);
    if (
      stable(comparableValues(a.values, b.values)) !== stable(comparableValues(b.values, a.values))
    )
      rows.push({
        group,
        component: b.name || a.name || label,
        label,
        status: 'changed',
        before: a.display,
        after: b.display,
      });
  };
  for (const a of old) {
    const identical = next.find(
      (b) => !usedNew.has(b) && a.id === b.id && stable(a.values) === stable(b.values)
    );
    if (identical) pair(a, identical);
  }
  for (const a of old.filter((v) => !usedOld.has(v))) {
    const oldMatches = old.filter((v) => !usedOld.has(v) && a.id && v.id === a.id);
    const matches = next.filter((b) => !usedNew.has(b) && a.id && b.id === a.id);
    if (oldMatches.length === 1 && matches.length === 1) pair(a, matches[0]);
  }
  for (const a of old.filter((v) => !usedOld.has(v))) {
    const oldMatches = old.filter((v) => !usedOld.has(v) && v.fallback === a.fallback);
    const matches = next.filter((v) => !usedNew.has(v) && v.fallback && v.fallback === a.fallback);
    if (oldMatches.length === 1 && matches.length === 1) pair(a, matches[0]);
  }
  for (const a of old.filter((v) => !usedOld.has(v)))
    rows.push({
      group,
      label,
      component: a.name || label,
      status: 'removed',
      before: a.display,
      after: '',
    });
  for (const b of next.filter((v) => !usedNew.has(v)))
    rows.push({
      group,
      label,
      component: b.name || label,
      status: 'added',
      before: '',
      after: b.display,
    });
}

export function compareSnapshots(before, after) {
  if (!before || !after || snapshotId(before) === snapshotId(after))
    return { rows: [], unavailable: [], comparable: false };
  const rows = [],
    unavailable = [];
  const scalar = (field, label, group, pick, format) => {
    if (
      before[field] === undefined ||
      before[field] === null ||
      after[field] === undefined ||
      after[field] === null
    ) {
      unavailable.push(label);
      return;
    }
    const a = pick(before[field]),
      b = pick(after[field]);
    if (a === null || b === null || a === undefined || b === undefined) {
      unavailable.push(label);
      return;
    }
    if (Array.isArray(a) && comparableValues(a, b).every((v) => v === null)) {
      unavailable.push(label);
      return;
    }
    if (stable(comparableValues(a, b)) !== stable(comparableValues(b, a)))
      rows.push({
        group,
        label,
        component: label,
        status: 'changed',
        before: format(a),
        after: format(b),
      });
  };
  const collection = (field, label, group, normalize, get = (d) => d[field]) => {
    if (!Array.isArray(get(before)) || !Array.isArray(get(after))) {
      unavailable.push(label);
      return;
    }
    collectionChanges(get(before), get(after), normalize, group, label, rows);
  };
  scalar(
    'cpu',
    'history_processor',
    'hardware',
    (v) => [v.manufacturer, v.brand, v.model, v.physicalCores, v.cores],
    describe
  );
  scalar('mem', 'history_memory_capacity', 'hardware', (v) => v.total ?? null, size);
  scalar(
    'baseboard',
    'history_mainboard',
    'hardware',
    (v) => [v.manufacturer, v.model, v.version, v.serial],
    describe
  );
  scalar(
    'bios',
    'history_firmware',
    'hardware',
    (v) => [v.vendor, v.version, v.releaseDate],
    describe
  );
  collection('memLayout', 'history_memory_module', 'hardware', (v) => {
    const values = [v.size, v.type, v.clockSpeed, v.manufacturer, v.serialNum];
    return {
      id: key(v.bank || v.locator) || serial(v.serialNum),
      fallback: stable(values),
      name: describe([v.bank || v.locator, v.manufacturer]),
      values,
      display: describe([size(v.size), v.type, v.clockSpeed && `${v.clockSpeed} MHz`, v.serialNum]),
    };
  });
  collection('diskLayout', 'history_disk', 'hardware', (v) => {
    const values = [v.name, v.size, v.type, v.interfaceType, v.serialNum];
    return {
      id: serial(v.serialNum),
      fallback: key(v.name) + '|' + v.size,
      name: text(v.name),
      values,
      display: describe([v.name, size(v.size), v.type, v.serialNum]),
    };
  });
  scalar(
    'osInfo',
    'history_operating_system',
    'system',
    (v) => [v.distro, v.release, v.build, v.arch],
    describe
  );
  collection(
    'graphics',
    'history_graphics',
    'hardware',
    (v) => {
      const values = [v.vendor, v.model, v.vram];
      return {
        id: key(v.busAddress),
        fallback: key(v.vendor) + '|' + key(v.model),
        name: text(v.model),
        values,
        display: describe([v.vendor, v.model, v.vram != null ? `${v.vram} MB` : '']),
      };
    },
    (d) => d.graphics?.controllers
  );
  collection(
    'graphics',
    'history_display',
    'hardware',
    (v) => {
      const values = [v.vendor, v.model, v.builtin, v.resolutionX, v.resolutionY];
      return {
        id: serial(v.serial),
        fallback: key(v.vendor) + '|' + key(v.model),
        name: text(v.model),
        values,
        display: describe([v.vendor, v.model, v.resolutionX && v.resolutionY ? `${v.resolutionX} × ${v.resolutionY}` : '']),
      };
    },
    (d) => d.graphics?.displays
  );
  for (const [field, label, idFields, valueFields] of [
    [
      'usb',
      'history_usb',
      ['deviceId', 'serialNumber'],
      ['name', 'manufacturer', 'vendor', 'serialNumber'],
    ],
    ['audio', 'history_audio', ['id'], ['name', 'manufacturer', 'type']],
    ['printer', 'history_printer', ['name'], ['name', 'model', 'shared', 'local']],
    ['bluetoothDevices', 'history_bluetooth', ['macDevice'], ['name', 'manufacturer', 'type']],
  ]) {
    collection(field, label, 'hardware', (v) => {
      const values = valueFields.map((f) => v[f]);
      return {
        id: idFields.map((f) => serial(v[f])).find(Boolean) || '',
        fallback: key(v.name || v.device),
        name: text(v.name || v.device),
        values,
        display: describe(
          valueFields.map((f) =>
            v[f] === undefined || v[f] === null || v[f] === '' ? '' : `${f}: ${text(v[f])}`
          )
        ),
      };
    });
  }
  scalar(
    'networkInterfaces',
    'history_network',
    'system',
    (v) => {
      const n = list(v).find((x) => x.default) || {};
      return [n.ip4, n.mac];
    },
    describe
  );
  collection('program', 'history_software', 'software', software);
  return {
    rows: rows.map((row, i) => ({ ...row, key: `${row.group}-${i}` })),
    unavailable,
    comparable: true,
  };
}

export function snapshotSoftware(snapshot) {
  return list(snapshot?.program).map((v, i) => ({
    ...software(v),
    key: `${text(v.appIdentifier)}-${i}`,
  }));
}
