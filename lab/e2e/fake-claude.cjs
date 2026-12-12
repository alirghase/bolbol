/** Fakes a Claude reply that satisfies the JSON schema a structured-output request sends (e2e only, never real data). */
function fake(schema, defs, key = '') {
  if (!schema) return null;
  if (schema.$ref) return fake(defs[schema.$ref.split('/').pop()], defs, key);
  if (schema.anyOf) return fake(schema.anyOf.find((s) => s.type !== 'null') ?? schema.anyOf[0], defs, key);
  if (schema.const !== undefined) return schema.const;
  if (schema.enum) return schema.enum[0];
  const t = Array.isArray(schema.type) ? schema.type.find((x) => x !== 'null') : schema.type;
  if (t === 'object') {
    const o = {};
    for (const [k, v] of Object.entries(schema.properties ?? {})) o[k] = fake(v, defs, k);
    return o;
  }
  if (t === 'array') {
    const n = Math.max(schema.minItems ?? 0, Math.min(schema.maxItems ?? 6, 6));
    return Array.from({ length: n }, (_, i) => fake(schema.items, defs, key + i));
  }
  if (t === 'integer' || t === 'number') return Math.max(schema.minimum ?? 1, Math.min(schema.maximum ?? 2, 2));
  if (t === 'boolean') return false;
  if (t === 'string') {
    const fa = /fa|said|wrong|right|better|context|rewrite|text|line|word|phrase|spoken|formal|persian|corrected|q$/i.test(key) && !/en$|why|explanation|what|tr$|finglish|type|id$/i.test(key);
    let s = fa ? 'دیروز رفتم بازار' : 'ok ' + key;
    if (schema.minLength && s.length < schema.minLength) s = s.padEnd(schema.minLength, '.');
    return s;
  }
  return null;
}
module.exports = { fake };
