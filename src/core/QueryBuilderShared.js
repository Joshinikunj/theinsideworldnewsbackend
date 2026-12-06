'use strict';
/**
 * Shared helpers for QueryBuilder and AggregateQueryBuilder.
 * Keeping validation in one place means both builders enforce identical rules.
 */
const ApiError = require('./ApiError');

// Own-property lookup only. A plain object literal would also "contain"
// inherited keys such as toString / valueOf / hasOwnProperty.
const OPERATOR_MAP = Object.assign(Object.create(null), {
    eq: '$eq', ne: '$ne', gt: '$gt', gte: '$gte', lt: '$lt', lte: '$lte',
    in: '$in', nin: '$nin', regex: '$regex', exists: '$exists', all: '$all', size: '$size',
});

const UNSAFE_KEY_RE = /^\$|^__proto__$|^constructor$|^prototype$/;
// Field paths: letters, digits, _ and - per segment, dot separated. No $, spaces, brackets.
const SAFE_PATH_RE = /^[\w-]+(\.[\w-]+)*$/;

const DEFAULTS = {
    defaultLimit: 20,
    maxLimit: 100,
    maxSkip: 50000,          // deep offset pagination gets slower linearly; refuse absurd pages
    maxFilterDepth: 5,
    maxLogicalBranches: 20,
    maxInListSize: 1000,
    maxSearchLength: 100,
    maxRegexLength: 100,
    maxListItems: 50,        // sort / fields / populate select tokens
    maxPopulateDepth: 3,
    maxPopulatePaths: 8,
    maxTimeMS: 15000,
};

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isPrimitive = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);

function assertSafePath(path, label = 'field') {
    if (typeof path !== 'string' || !SAFE_PATH_RE.test(path)
        || path.split('.').some((seg) => UNSAFE_KEY_RE.test(seg))) {
        throw ApiError.badRequest(`Invalid ${label}: "${String(path).slice(0, 60)}"`);
    }
    return path;
}

/** string | string[] | undefined -> string[] (400 on anything else, e.g. qs objects) */
function toList(input, label, max = DEFAULTS.maxListItems) {
    if (input === undefined || input === null || input === '') return [];
    let list;
    if (Array.isArray(input)) list = input;
    else if (typeof input === 'string') list = input.split(/[\s,]+/);
    else throw ApiError.badRequest(`"${label}" must be a string or an array of strings`);
    list = list.map((s) => (typeof s === 'string' ? s.trim() : s)).filter((s) => s !== '');
    if (list.some((s) => typeof s !== 'string')) {
        throw ApiError.badRequest(`"${label}" must contain only strings`);
    }
    if (list.length > max) throw ApiError.badRequest(`"${label}" has too many entries (max ${max})`);
    return list;
}

/**
 * -> { field: 1 | -1 }. Validates every key. Appends `_id` as a tiebreaker so
 * pages are deterministic (without it, rows with equal sort values can repeat
 * or vanish between page 1 and page 2).
 */
function parseSort(input, defaultSort, { stable = true } = {}) {
    const tokens = toList(input && (!Array.isArray(input) || input.length) ? input : defaultSort, 'sort');
    const sort = {};
    tokens.forEach((t) => {
        const desc = t.startsWith('-');
        const field = assertSafePath(desc ? t.slice(1) : t, 'sort field');
        if (!(field in sort)) sort[field] = desc ? -1 : 1;
    });
    if (!Object.keys(sort).length) sort._id = -1;
    if (stable && !('_id' in sort)) sort._id = sort[Object.keys(sort).pop()]; // same direction as last key
    return sort;
}

function parsePagination(pageInput, limitInput, opts = {}) {
    const defaultLimit = opts.defaultLimit || DEFAULTS.defaultLimit;
    const maxLimit = opts.maxLimit || DEFAULTS.maxLimit;
    const maxSkip = opts.maxSkip || DEFAULTS.maxSkip;
    let page = parseInt(pageInput, 10);
    let limit = parseInt(limitInput, 10);
    page = page > 0 ? page : 1;
    limit = limit > 0 ? limit : defaultLimit;
    limit = Math.min(limit, maxLimit);
    const skip = (page - 1) * limit;
    if (skip > maxSkip) {
        throw ApiError.badRequest('Requested page is too deep. Narrow the filters or search instead.');
    }
    return { page, limit, skip };
}

function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeSearch(term, max = DEFAULTS.maxSearchLength) {
    if (term === undefined || term === null || term === '') return '';
    if (typeof term !== 'string' && typeof term !== 'number') {
        throw ApiError.badRequest('"search" must be a string');
    }
    const s = String(term).trim();
    if (s.length > max) throw ApiError.badRequest(`"search" is too long (max ${max} characters)`);
    return s;
}

// (a+)+ , (a*)* , (a+){2,} ... classic catastrophic-backtracking shapes
const NESTED_QUANTIFIER_RE = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,?\d*\})/;

/** User-supplied regex: string only, length capped, must compile, no nested quantifiers. */
function sanitizeRegex(value, path, max = DEFAULTS.maxRegexLength) {
    if (typeof value !== 'string') throw ApiError.badRequest(`"regex" on "${path}" must be a string`);
    if (value.length > max) throw ApiError.badRequest(`"regex" on "${path}" is too long (max ${max})`);
    if (NESTED_QUANTIFIER_RE.test(value)) throw ApiError.badRequest(`"regex" on "${path}" is too complex`);
    try { new RegExp(value); } catch (e) { throw ApiError.badRequest(`"regex" on "${path}" is invalid`); }
    return value;
}

/**
 * One token of a select / fields list. `+field` is the Mongoose syntax that
 * force-includes schema `select:false` fields (password hashes, tokens), so it
 * is never accepted from a client.
 */
function parseSelectToken(token) {
    if (token.startsWith('+')) throw ApiError.badRequest('Force-including fields ("+field") is not allowed');
    const exclude = token.startsWith('-');
    const path = assertSafePath(exclude ? token.slice(1) : token, 'field');
    return { path, exclude };
}

/** Drop paths already covered by a parent path in the same list (Mongo "path collision"). */
function dedupePaths(paths) {
    const set = new Set(paths);
    return paths.filter((p) => {
        const parts = p.split('.');
        for (let i = 1; i < parts.length; i += 1) if (set.has(parts.slice(0, i).join('.'))) return false;
        return true;
    });
}

/** Names of schema paths declared `select: false`, plus any extra names to always hide. */
function hiddenPathsOf(model, extra = []) {
    const hidden = new Set(extra);
    if (model && model.schema) {
        Object.keys(model.schema.paths).forEach((p) => {
            const o = model.schema.paths[p].options;
            if (o && o.select === false) hidden.add(p);
        });
    }
    return hidden;
}

/** true when `path` is a hidden path or sits underneath one */
function isHiddenPath(hidden, path) {
    if (!hidden || !hidden.size) return false;
    const parts = path.split('.');
    for (let i = 1; i <= parts.length; i += 1) if (hidden.has(parts.slice(0, i).join('.'))) return true;
    return false;
}

/** model name a schema path refers to (works for `ref`, `[{ ref }]`, and Model-class refs); null if not a static ref */
function refNameOf(schemaType) {
    if (!schemaType) return null;
    const emb = schemaType.embeddedSchemaType || schemaType.caster;
    let ref = (schemaType.options && schemaType.options.ref) || (emb && emb.options && emb.options.ref);
    if (typeof ref === 'function' && ref.modelName) ref = ref.modelName;
    return typeof ref === 'string' ? ref : null;
}

module.exports = {
    refNameOf,
    OPERATOR_MAP, UNSAFE_KEY_RE, DEFAULTS,
    isPlainObject, isPrimitive, assertSafePath, toList, parseSort, parsePagination,
    escapeRegex, normalizeSearch, sanitizeRegex, parseSelectToken, dedupePaths,
    hiddenPathsOf, isHiddenPath,
};