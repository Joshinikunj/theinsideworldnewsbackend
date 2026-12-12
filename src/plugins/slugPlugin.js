const crypto = require('crypto');

// Unicode-aware slug (keeps Hindi / Marathi / Gujarati letters & vowel signs)
const slugify = (t = '') =>
  String(t)
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

/**
 * Adds a unique `slug` and auto-generates it from a (localized) field.
 * options: { from: 'title', suffix: true }  → suffix appends a short random id
 */
module.exports = function slugPlugin(schema, { from = 'name', suffix = false } = {}) {
  schema.add({ slug: { type: String, required: true, unique: true, lowercase: true, trim: true } });

  schema.pre('validate', function () {
    if (this.slug) return;
    const v = this.get(from);
    const text = v instanceof Map ? v.get('en') || [...v.values()][0] : v;
    let slug = slugify(text);
    if (!slug || suffix) slug = [slug, crypto.randomBytes(3).toString('hex')].filter(Boolean).join('-');
    this.slug = slug;
  });
};
module.exports.slugify = slugify;
