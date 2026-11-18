const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function scalar(query, key, max = 200) {
  const v = query[key];
  if (v === undefined || v === '') return undefined;
  if (typeof v !== 'string' || v.length > max) throw new Error('Invalid filter: ' + key);
  return v;
}
function integer(value, fallback, max) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(String(value)) || Number(value) < 1 || Number(value) > max)
    throw new Error('Invalid pagination');
  return Number(value);
}
function catalogQuery(model, query) {
  const filter = { removed: false };
  const searchable = {
    Factory: ['name'],
    Part: ['name'],
    ToolVersion: ['title', 'version', 'note'],
    SoftwareCheck: ['identify', 'keywords.tag', 'publishers.tag', 'identifiers.tag', 'note'],
  }[model];
  const q = scalar(query, 'q');
  if (q)
    filter.$or = searchable.map((field) => ({
      [field]: { $regex: escapeRegex(q.trim()), $options: 'i' },
    }));
  for (const key of ['name', 'title', 'identify', 'version']) {
    const value = scalar(query, key);
    if (value && searchable.includes(key))
      filter[key] = { $regex: escapeRegex(value), $options: 'i' };
  }
  for (const [key, allowed] of Object.entries({
    windows: ['windows7', 'windows10'],
    isCheck: ['true', 'false'],
    levelViolation: ['none', 'low_rick', 'medium_rick', 'high_rick', 'critical', 'undefined_rick'],
  })) {
    const value = scalar(query, key);
    if (value) {
      if (!allowed.includes(value)) throw new Error('Invalid filter: ' + key);
      filter[key] = key === 'isCheck' ? value === 'true' : value;
    }
  }
  return { filter, page: integer(query.page, 1, 100000), items: integer(query.items, 20, 100) };
}
async function listCatalog(Model, req, res) {
  let parsed;
  try {
    parsed = catalogQuery(Model.modelName, req.query);
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
  const { filter, page, items } = parsed;
  const [result, count] = await Promise.all([
    Model.find(filter)
      .sort({ created: -1, _id: -1 })
      .skip((page - 1) * items)
      .limit(items)
      .lean(),
    Model.countDocuments(filter),
  ]);
  return res.json({
    success: true,
    result,
    pagination: { page, items, count, pages: Math.ceil(count / items) },
  });
}
module.exports = { escapeRegex, scalar, integer, catalogQuery, listCatalog };
