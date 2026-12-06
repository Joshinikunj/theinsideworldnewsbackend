'use strict';
/**
 * AggregateQueryBuilder — builds a paginated, filterable, "populate"-capable
 * aggregation for a Mongoose model.
 *
 * RECOMMENDED USAGE (two lean queries, runs in parallel, count is optional):
 *
 *   const result = await AggregateQueryBuilder
 *     .fromBody(Patient, req.body, { searchableFields: ['name', 'phone'], extraMatch: { isDeleted: { $ne: true } } })
 *     .exec();
 *   // -> { data, total, page, limit, totalPages, hasNextPage }
 *
 * `build()` still returns the legacy `{ pipeline, page, limit }` ($facet) shape,
 * so existing controllers keep working while you migrate to `exec()`.
 *
 * Body: { filter, search, sort, fields, populate, page, limit, withCount }
 *   withCount:false  -> skips the count query (fetches limit+1 to compute hasNextPage);
 *                       use it for "load more" / infinite-scroll lists.
 *
 * Requires: no extra indexes to be *correct*; to be *fast* index the filter fields and
 * use compound indexes that end in `_id` for your usual sorts, e.g. { createdAt: -1, _id: -1 }.
 */
const mongoose = require('mongoose');
const ApiError = require('./ApiError');
const S = require('./QueryBuilderShared');

const LOGICAL_OPS = new Set(['$and', '$or', '$nor']);

const { refNameOf } = S;
const isArrayType = (st) => st && (st.instance === 'Array' || st.$isMongooseArray);

/** true if any ancestor of `path` is an array (e.g. `items.product` where `items` is an array of sub-docs) */
const insideArray = (model, path) => {
    const parts = path.split('.');
    for (let i = 1; i < parts.length; i += 1) {
        if (isArrayType(model.schema.path(parts.slice(0, i).join('.')))) return true;
    }
    return false;
};

const buildPick = (paths) => {
    const pick = { _id: '$$doc._id' };
    paths.forEach((p) => {
        if (p === '_id') return;
        const parts = p.split('.');
        let cur = pick;
        parts.forEach((seg, i) => {
            if (i === parts.length - 1) cur[seg] = `$$doc.${p}`;
            else {
                if (!cur[seg] || typeof cur[seg] !== 'object') cur[seg] = {};
                cur = cur[seg];
            }
        });
    });
    return pick;
};

class AggregateQueryBuilder {
    constructor(model, spec = {}, options = {}) {
        if (!model || !model.schema) throw new TypeError('AggregateQueryBuilder requires a Mongoose model');
        spec = S.isPlainObject(spec) ? spec : {};
        this.model = model;
        this.filterInput = spec.filter === undefined || spec.filter === null ? {} : spec.filter;
        this.searchTerm = spec.search;
        this.sortInput = spec.sort;
        this.fieldsInput = spec.fields;
        this.populateInput = spec.populate === undefined || spec.populate === null ? [] : spec.populate;
        this.pageInput = spec.page;
        this.limitInput = spec.limit;
        this.withCount = spec.withCount !== false;

        const defined = Object.fromEntries(Object.entries(options).filter(([, v]) => v !== undefined));
        this.opts = {
            ...S.DEFAULTS,
            defaultSort: '-createdAt',
            stableSort: true,
            strictPopulate: true,   // unknown / non-ref populate paths -> 400 instead of silently returning raw ids
            allowedPopulate: null,  // optional whitelist of absolute populate paths, e.g. ['patient', 'patient.city']
            alwaysExclude: [],      // field names stripped from the base AND populated docs (e.g. ['password'])
            searchableFields: [],   // may include populated dot-paths, e.g. 'city.state.name'
            extraMatch: {},         // server-side constraints (soft delete, tenant). ANDed, never overridable by the client
            ...defined,
        };
        this.searchableFields = this.opts.searchableFields;
        this.extraMatch = this.opts.extraMatch;
        this._hiddenCache = new Map();
        this._planned = null;
    }

    static fromBody(model, body = {}, options = {}) {
        return new AggregateQueryBuilder(model, body, options);
    }

    // ------------------------------------------------------------------ hidden fields
    _hiddenFor(model) {
        if (!this._hiddenCache.has(model)) {
            this._hiddenCache.set(model, S.hiddenPathsOf(model, this.opts.alwaysExclude));
        }
        return this._hiddenCache.get(model);
    }

    // ------------------------------------------------------------------ path resolution
    /** Which model owns `path`? Longest populated prefix wins: `city.state.name` -> State model, `name`. */
    _resolve(path) {
        let best = null;
        (this._units || []).forEach((u) => {
            if (path.startsWith(`${u.as}.`) && (!best || u.as.length > best.as.length)) best = u;
        });
        return best ? { model: best.refModel, rest: path.slice(best.as.length + 1) } : { model: this.model, rest: path };
    }

    _schemaType(path) {
        const { model, rest } = this._resolve(path);
        return model.schema.path(rest) || null;
    }

    _assertFilterable(path, label = 'field') {
        S.assertSafePath(path, label);
        const { model, rest } = this._resolve(path);
        if (S.isHiddenPath(this._hiddenFor(model), rest)) {
            throw ApiError.badRequest(`Field "${path}" cannot be used in ${label}s`);
        }
    }

    // ------------------------------------------------------------------ casting
    // Aggregation does NOT cast like find() does: a string id or ISO date in $match never matches.
    _caster(st) {
        if (!st) return null;
        if (isArrayType(st)) {
            const emb = st.embeddedSchemaType || st.caster;
            if (st.$isMongooseDocumentArray || !emb || typeof emb.cast !== 'function') return null;
            return emb;
        }
        if (st.$isSingleNested || st.$isMongooseDocumentArray) return null;
        return typeof st.cast === 'function' ? st : null;
    }

    _cast(path, value) {
        if (value === null || value === undefined) return value;
        const c = this._caster(this._schemaType(path));
        if (!c) return value;
        try {
            return c.cast(value);
        } catch (e) {
            throw ApiError.badRequest(`Invalid value for "${path}"`);
        }
    }

    _castList(path, list, label) {
        if (list.length > this.opts.maxInListSize) {
            throw ApiError.badRequest(`"${label}" on "${path}" has too many values (max ${this.opts.maxInListSize})`);
        }
        return list.map((v) => {
            if (!S.isPrimitive(v)) throw ApiError.badRequest(`"${label}" on "${path}" accepts only plain values`);
            return this._cast(path, v);
        });
    }

    _castExtra(extra) {
        const out = {};
        if (!S.isPlainObject(extra)) return out;
        Object.keys(extra).forEach((k) => {
            const v = extra[k];
            if (!k.startsWith('$') && typeof v === 'string') {
                try { out[k] = this._cast(k, v); } catch (e) { out[k] = v; }
            } else out[k] = v;
        });
        return out;
    }

    // ------------------------------------------------------------------ filter
    buildMatch(input = this.filterInput, depth = 0) {
        if (!S.isPlainObject(input)) throw ApiError.badRequest('"filter" must be an object');
        if (depth > this.opts.maxFilterDepth) throw ApiError.badRequest('Filter is nested too deeply');
        const match = {};
        Object.keys(input).forEach((key) => {
            if (LOGICAL_OPS.has(key)) {
                const arr = input[key];
                if (!Array.isArray(arr) || !arr.length || arr.length > this.opts.maxLogicalBranches) {
                    throw ApiError.badRequest(`"${key}" must be a non-empty array (max ${this.opts.maxLogicalBranches})`);
                }
                match[key] = arr.map((sub) => this.buildMatch(sub, depth + 1));
                return;
            }
            if (key.startsWith('$')) throw ApiError.badRequest(`Disallowed filter key: "${key}"`);
            this._parseFieldValue(match, key, input[key], 0);
        });
        return match;
    }

    _parseFieldValue(out, path, value, depth) {
        if (depth > this.opts.maxFilterDepth) throw ApiError.badRequest('Filter is nested too deeply');
        this._assertFilterable(path, 'filter field');

        if (value === null || !(typeof value === 'object')) {
            out[path] = this._cast(path, value);
            return;
        }
        if (Array.isArray(value)) {
            out[path] = this._castList(path, value, 'value');
            return;
        }

        const condition = {};
        Object.keys(value).forEach((k) => {
            const op = S.OPERATOR_MAP[k];
            const sub = value[k];
            if (!op) {
                this._parseFieldValue(out, `${path}.${k}`, sub, depth + 1);
                return;
            }
            if (op === '$in' || op === '$nin' || op === '$all') {
                let list = sub;
                if (!Array.isArray(list)) list = typeof list === 'string' ? list.split(',') : [list];
                condition[op] = this._castList(path, list, k);
            } else if (op === '$regex') {
                condition.$regex = S.sanitizeRegex(sub, path, this.opts.maxRegexLength);
                condition.$options = 'i';
            } else if (op === '$exists') {
                condition.$exists = sub === true || sub === 'true';
            } else if (op === '$size') {
                const n = Number(sub);
                if (!Number.isInteger(n) || n < 0) throw ApiError.badRequest(`"size" on "${path}" must be a non-negative integer`);
                condition.$size = n;
            } else {
                if (!S.isPrimitive(sub)) throw ApiError.badRequest(`"${k}" on "${path}" accepts only plain values`);
                condition[op] = this._cast(path, sub);
            }
        });
        if (Object.keys(condition).length) out[path] = condition;
    }

    // ------------------------------------------------------------------ populate
    _buildUnits(entries, model, parent, depth, units) {
        if (!Array.isArray(entries)) throw ApiError.badRequest('"populate" must be an array');
        entries.forEach((entry) => {
            if (!S.isPlainObject(entry) || typeof entry.path !== 'string') {
                throw ApiError.badRequest('Each populate entry needs a string "path"');
            }
            S.assertSafePath(entry.path, 'populate path');
            const as = parent ? `${parent.as}.${entry.path}` : entry.path;

            if (depth > this.opts.maxPopulateDepth) {
                throw ApiError.badRequest(`Populate is nested too deeply (max ${this.opts.maxPopulateDepth})`);
            }
            if (this.opts.allowedPopulate && !this.opts.allowedPopulate.includes(as)) {
                throw ApiError.badRequest(`Populate not allowed: "${as}"`);
            }
            if (units.some((u) => u.as === as)) return;
            if (units.length >= this.opts.maxPopulatePaths) {
                throw ApiError.badRequest(`Too many populate paths (max ${this.opts.maxPopulatePaths})`);
            }

            const st = model.schema.path(entry.path);
            const refName = st && refNameOf(st);
            if (!refName) {
                if (this.opts.strictPopulate) throw ApiError.badRequest(`Cannot populate "${as}": it is not a ref path`);
                return;
            }
            if (insideArray(model, entry.path) || (parent && parent.isArrayRef)) {
                throw ApiError.badRequest(
                    `Cannot populate "${as}" through an array of sub-documents with the aggregate builder; use find().populate() for this one`
                );
            }

            const tokens = S.toList(entry.select, 'select').map(S.parseSelectToken);
            const refModel = mongoose.model(refName);
            const parts = as.split('.');
            const unit = {
                as,
                relPath: entry.path,
                container: parts.slice(0, -1).join('.'),
                leaf: parts[parts.length - 1],
                refModel,
                isArrayRef: isArrayType(st),
                parent: parent || null,
                depth,
                incl: tokens.filter((t) => !t.exclude).map((t) => t.path),
                excl: tokens.filter((t) => t.exclude).map((t) => t.path),
                hidden: S.hiddenPathsOf(refModel, this.opts.alwaysExclude),
            };
            units.push(unit);

            if (entry.populate !== undefined && entry.populate !== null) {
                const before = units.length;
                this._buildUnits(entry.populate, refModel, unit, depth + 1, units);
                // a parent whose select lists specific fields must keep the child's path, or the child vanishes
                if (unit.incl.length) units.slice(before).filter((c) => c.parent === unit).forEach((c) => unit.incl.push(c.relPath));
            }
        });
    }

    _setAt(u, expr) {
        if (!u.container) return { [u.as]: expr };
        // Writing `a.b` when `a` is null would turn it into { b: ... }; merge only into real objects.
        const c = `$${u.container}`;
        return {
            [u.container]: {
                $cond: [{ $eq: [{ $type: c }, 'object'] }, { $mergeObjects: [c, { [u.leaf]: expr }] }, c],
            },
        };
    }

    _lookupStages(u) {
        const from = u.refModel.collection.name;
        if (!u.container) {
            const st = [{ $lookup: { from, localField: u.as, foreignField: '_id', as: u.as } }];
            if (!u.isArrayRef) st.push({ $unwind: { path: `$${u.as}`, preserveNullAndEmptyArrays: true } });
            return st;
        }
        const tmp = `__pop_${u.as.replace(/\W/g, '_')}`;
        const value = u.isArrayRef ? `$${tmp}` : { $ifNull: [{ $arrayElemAt: [`$${tmp}`, 0] }, null] };
        return [
            { $lookup: { from, localField: u.as, foreignField: '_id', as: tmp } },
            { $set: this._setAt(u, value) },
            { $unset: tmp },
        ];
    }

    /** populate `select` + hidden fields + `fields`, applied to the final page only */
    _finishStages(units) {
        const stages = [];
        const reshape = units
            .map((u) => ({ u, paths: S.dedupePaths(u.incl).filter((p) => !S.isHiddenPath(u.hidden, p)) }))
            .filter((x) => x.paths.length)
            .sort((a, b) => b.u.depth - a.u.depth); // children first, so the parent's pick sees the reshaped child
        reshape.forEach(({ u, paths }) => {
            const pick = buildPick(paths);
            const ref = `$${u.as}`;
            const expr = u.isArrayRef
                ? { $cond: [{ $isArray: ref }, { $map: { input: ref, as: 'doc', in: pick } }, ref] }
                : { $cond: [{ $eq: [{ $type: ref }, 'object'] }, { $let: { vars: { doc: ref }, in: pick } }, ref] };
            stages.push({ $set: this._setAt(u, expr) });
        });

        const unset = [...this._hiddenFor(this.model)];
        units.forEach((u) => {
            u.excl.forEach((e) => unset.push(`${u.as}.${e}`));
            u.hidden.forEach((h) => unset.push(`${u.as}.${h}`));
        });
        if (unset.length) stages.push({ $unset: [...new Set(unset)] });

        const tokens = S.toList(this.fieldsInput, 'fields').map(S.parseSelectToken);
        if (tokens.length) {
            const incl = S.dedupePaths(tokens.filter((t) => !t.exclude).map((t) => t.path));
            const excl = S.dedupePaths(tokens.filter((t) => t.exclude).map((t) => t.path));
            if (incl.length && excl.some((p) => p !== '_id')) {
                throw ApiError.badRequest('"fields" cannot mix inclusion and exclusion');
            }
            const proj = {};
            incl.forEach((p) => { proj[p] = 1; });
            excl.forEach((p) => { proj[p] = 0; });
            stages.push({ $project: proj });
        }
        return stages;
    }

    // ------------------------------------------------------------------ match partitioning
    _refsPopulated(key) {
        return this._units.some((u) => key.startsWith(`${u.as}.`));
    }

    _nodeRefsPopulated(node) {
        return Object.keys(node).some((k) => (LOGICAL_OPS.has(k)
            ? node[k].some((sub) => this._nodeRefsPopulated(sub))
            : this._refsPopulated(k)));
    }

    /** after a lookup the ref field holds a document, so `patient: <id>` must become `patient._id: <id>` */
    _toPostKeys(node) {
        const out = {};
        Object.keys(node).forEach((k) => {
            if (LOGICAL_OPS.has(k)) out[k] = node[k].map((sub) => this._toPostKeys(sub));
            else out[this._units.some((u) => u.as === k) ? `${k}._id` : k] = node[k];
        });
        return out;
    }

    _collectKeys(node, acc = []) {
        Object.keys(node).forEach((k) => {
            if (LOGICAL_OPS.has(k)) node[k].forEach((sub) => this._collectKeys(sub, acc));
            else acc.push(k);
        });
        return acc;
    }

    _closure(keys) {
        const need = new Set();
        this._units.forEach((u) => {
            if (keys.some((k) => k.startsWith(`${u.as}.`))) {
                for (let c = u; c; c = c.parent) need.add(c);
            }
        });
        return this._units.filter((u) => need.has(u));
    }

    static _and(parts) {
        const p = parts.filter((x) => x && Object.keys(x).length);
        if (!p.length) return null;
        return p.length === 1 ? p[0] : { $and: p };
    }

    // ------------------------------------------------------------------ plan
    _plan() {
        if (this._planned) return this._planned;

        const units = [];
        this._buildUnits(this.populateInput, this.model, null, 1, units);
        this._units = units;

        const { page, limit, skip } = S.parsePagination(this.pageInput, this.limitInput, this.opts);

        // filter -> pre-lookup part (can use indexes) and post-lookup part (needs joined docs)
        const userMatch = this.buildMatch();
        const pre = {};
        const postRaw = {};
        Object.keys(userMatch).forEach((k) => {
            const node = { [k]: userMatch[k] };
            (this._nodeRefsPopulated(node) ? postRaw : pre)[k] = userMatch[k];
        });
        const post = this._toPostKeys(postRaw);

        // search
        let searchPre = null;
        let searchPost = null;
        const term = S.normalizeSearch(this.searchTerm, this.opts.maxSearchLength);
        if (term && this.searchableFields.length) {
            this.searchableFields.forEach((f) => this._assertFilterable(f, 'search field'));
            const safe = S.escapeRegex(term);
            const or = { $or: this.searchableFields.map((f) => ({ [f]: { $regex: safe, $options: 'i' } })) };
            if (this.searchableFields.some((f) => this._refsPopulated(f))) searchPost = or;
            else searchPre = or;
        }

        // sort
        const sort = S.parseSort(this.sortInput, this.opts.defaultSort, { stable: this.opts.stableSort });
        Object.keys(sort).forEach((k) => this._assertFilterable(k, 'sort field'));

        const preMatch = AggregateQueryBuilder._and([this._castExtra(this.extraMatch), pre, searchPre]);
        const postMatch = AggregateQueryBuilder._and([post, searchPost]);

        // Joins are only done BEFORE pagination when the filter/search/sort needs them.
        // Everything else is joined after $limit, i.e. for <= `limit` documents instead of the whole result set.
        const filterKeys = [...this._collectKeys(post), ...(searchPost ? this._collectKeys(searchPost) : [])];
        const earlyCount = this._closure(filterKeys);
        const earlyData = this._closure([...filterKeys, ...Object.keys(sort)]);
        const lateData = units.filter((u) => !earlyData.includes(u));
        const lookups = (list) => list.flatMap((u) => this._lookupStages(u));

        const earlySet = new Set(earlyData.map((u) => u.as));
        const sortStage = {};
        Object.keys(sort).forEach((k) => { sortStage[earlySet.has(k) ? `${k}._id` : k] = sort[k]; });

        const head = [];
        if (preMatch) head.push({ $match: preMatch });
        head.push(...lookups(earlyData));
        if (postMatch) head.push({ $match: postMatch });

        const countHead = [];
        if (preMatch) countHead.push({ $match: preMatch });
        countHead.push(...lookups(earlyCount));
        if (postMatch) countHead.push({ $match: postMatch });

        this._planned = {
            page, limit, skip, head, countHead, sortStage,
            lateLookups: lookups(lateData),
            finish: this._finishStages(units),
        };
        return this._planned;
    }

    _dataTail(p, take) {
        const tail = [{ $sort: p.sortStage }];
        if (p.skip > 0) tail.push({ $skip: p.skip });
        tail.push({ $limit: take }, ...p.lateLookups, ...p.finish);
        return tail;
    }

    buildSort() { return this._plan().sortStage; }

    buildPagination() {
        const { page, limit, skip } = this._plan();
        return { page, limit, skip };
    }

    /** Two independent pipelines: the page of data, and the total count. */
    buildPipelines() {
        const p = this._plan();
        return {
            dataPipeline: [...p.head, ...this._dataTail(p, this.withCount ? p.limit : p.limit + 1)],
            countPipeline: [...p.countHead, { $count: 'count' }],
            page: p.page,
            limit: p.limit,
        };
    }

    /** Legacy shape: one $facet pipeline -> [{ data: [...], totalCount: [{ count }] }] */
    build() {
        const p = this._plan();
        return {
            pipeline: [...p.head, { $facet: { data: this._dataTail(p, p.limit), totalCount: [{ $count: 'count' }] } }],
            page: p.page,
            limit: p.limit,
        };
    }

    async exec() {
        const { dataPipeline, countPipeline, page, limit } = this.buildPipelines();
        const options = { maxTimeMS: this.opts.maxTimeMS, allowDiskUse: true };
        const run = (pipeline) => this.model.aggregate(pipeline).option(options);

        const [rows, countRows] = await Promise.all([run(dataPipeline), this.withCount ? run(countPipeline) : null]);

        if (!this.withCount) {
            return { data: rows.slice(0, limit), total: null, page, limit, totalPages: null, hasNextPage: rows.length > limit };
        }
        const total = countRows.length ? countRows[0].count : 0;
        return { data: rows, total, page, limit, totalPages: Math.ceil(total / limit), hasNextPage: page * limit < total };
    }
}

module.exports = AggregateQueryBuilder;