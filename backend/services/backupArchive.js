const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { createHash } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { Readable, Transform } = require('node:stream');
const { EJSON, serialize } = require('mongoose').mongo.BSON;
const MAX_LINE = 96 * 1024 * 1024;
const encode = (doc) => EJSON.stringify(doc, { relaxed: false });
const decode = (line) => EJSON.parse(line, { relaxed: false });
async function* lines(stream) {
  stream.setEncoding('utf8');
  let remaining = '';
  for await (const chunk of stream) {
    remaining += chunk;
    let pos;
    while ((pos = remaining.indexOf('\n')) >= 0) {
      if (pos > MAX_LINE) throw Error('Archive record exceeds maximum size');
      const line = remaining.slice(0, pos);
      remaining = remaining.slice(pos + 1);
      if (line.trim()) yield line;
    }
    if (remaining.length > MAX_LINE) throw Error('Archive record exceeds maximum size');
  }
  if (remaining.trim()) yield remaining;
}
function validDocument(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || !doc._id)
    throw Error('Archive contains a document without an ID');
  return doc;
}
async function* readArchive(file) {
  const source = fs.createReadStream(file),
    gunzip = zlib.createGunzip();
  const done = pipeline(source, gunzip);
  // Attach a rejection handler immediately; parser errors also destroy the stream.
  done.catch(() => {});
  try {
    for await (const line of lines(gunzip)) yield validDocument(decode(line));
    await done;
  } finally {
    source.destroy();
    gunzip.destroy();
    await done.catch(() => {});
  }
}
async function digest(file) {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of fs.createReadStream(file)) {
    hash.update(chunk);
    bytes += chunk.length;
  }
  return { sha256: hash.digest('hex'), bytes };
}
async function flush(file) {
  const handle = await fs.promises.open(file, 'r+');
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}
async function writeArchive(directory, documents) {
  await fs.promises.mkdir(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, 'data.ejsonl.gz'),
    temp = file + '.tmp';
  let count = 0;
  const hash = createHash('sha256');
  async function* data() {
    for await (const doc of documents) {
      const line = encode(validDocument(doc));
      if (!serialize(doc).equals(serialize(decode(line))))
        throw Error('Document BSON types cannot round-trip through this archive format');
      count++;
      yield line + '\n';
    }
  }
  const checksum = new Transform({
    transform(chunk, encoding, callback) {
      hash.update(chunk);
      callback(null, chunk);
    },
  });
  try {
    await pipeline(
      Readable.from(data()),
      zlib.createGzip(),
      checksum,
      fs.createWriteStream(temp, { flags: 'wx', mode: 0o600 })
    );
    await flush(temp);
    await fs.promises.rename(temp, file);
    return { file, count, sha256: hash.digest('hex'), bytes: (await fs.promises.stat(file)).size };
  } catch (error) {
    await fs.promises.unlink(temp).catch(() => {});
    throw error;
  }
}
async function verify(file, manifest, touch = async () => {}) {
  const actual = await digest(file);
  if (actual.sha256 !== manifest.sha256 || actual.bytes !== manifest.bytes)
    throw Error('Backup checksum or file size does not match');
  let count = 0;
  for await (const doc of readArchive(file)) {
    validDocument(doc);
    if (++count % 200 === 0) await touch();
  }
  if (count !== manifest.count) throw Error('Backup record count does not match');
  await touch();
  return actual;
}
async function atomicJson(file, value) {
  const temp = file + '.tmp';
  await fs.promises.writeFile(temp, JSON.stringify(value, null, 2), { flag: 'wx', mode: 0o600 });
  await flush(temp);
  await fs.promises.rename(temp, file);
}
// Stream legacy JSON arrays without retaining an entire multi-GB archive in memory.
async function* legacyDocuments(file, format) {
  const source = fs.createReadStream(file),
    unzip = zlib.createGunzip();
  const done = pipeline(source, unzip);
  done.catch(() => {});
  try {
    if (format === 'jsonl') {
      for await (const line of lines(unzip)) yield validDocument(JSON.parse(line));
    } else {
      unzip.setEncoding('utf8');
      let state = 'start',
        depth = 0,
        inString = false,
        escaped = false,
        buffer = '';
      for await (const chunk of unzip)
        for (const char of chunk) {
          if (state === 'done') {
            if (!/\s/.test(char)) throw Error('Trailing legacy archive data');
            continue;
          }
          if (depth === 0) {
            if (/\s/.test(char)) continue;
            if (state === 'start' && char === '[') {
              state = 'first';
              continue;
            }
            if ((state === 'first' || state === 'separator') && char === ']') {
              state = 'done';
              continue;
            }
            if (state === 'separator' && char === ',') {
              state = 'value';
              continue;
            }
            if (!['first', 'value'].includes(state) || char !== '{')
              throw Error('Invalid legacy archive array');
            depth = 1;
            buffer = char;
            continue;
          }
          buffer += char;
          if (buffer.length > MAX_LINE) throw Error('Legacy record exceeds maximum size');
          if (inString) {
            if (escaped) escaped = false;
            else if (char === '\\') escaped = true;
            else if (char === '"') inString = false;
          } else if (char === '"') inString = true;
          else if (char === '{' || char === '[') depth++;
          else if (char === '}' || char === ']') depth--;
          if (depth === 0) {
            yield validDocument(JSON.parse(buffer));
            buffer = '';
            state = 'separator';
          }
        }
      if (state !== 'done' || depth) throw Error('Incomplete legacy archive');
    }
    await done;
  } finally {
    source.destroy();
    unzip.destroy();
    await done.catch(() => {});
  }
}
module.exports = {
  encode,
  decode,
  writeArchive,
  readArchive,
  verify,
  atomicJson,
  legacyDocuments,
  digest,
};
