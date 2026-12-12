/**
 * Multi-language field helper.
 * Stored as a Map keyed by language code:  { en: "Hello", hi: "नमस्ते", mr: "नमस्कार" }
 * Usage:  title: localized({ required: true, maxlength: 300 })
 * Query:  News.find({ 'title.hi': { $exists: true } })
 */
const LANG_KEY = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;

const localized = ({ required = false, maxlength } = {}) => ({
  type: Map,
  of: { type: String, trim: true, ...(maxlength ? { maxlength } : {}) },
  default: undefined,
  validate: [
    {
      validator: (m) => !m || [...m.keys()].every((k) => LANG_KEY.test(k)),
      message: 'Language keys must be valid codes like "en", "hi", "mr" or "pt-BR"',
    },
    {
      validator: (m) =>
        !required || (m && m.size > 0 && [...m.values()].some((v) => v && String(v).trim())),
      message: 'At least one translation is required',
    },
  ],
});

// Flatten a localized Map into one searchable string
const flattenLocalized = (m) => (m ? [...m.values()].join(' ') : '');

module.exports = localized;
module.exports.flattenLocalized = flattenLocalized;
