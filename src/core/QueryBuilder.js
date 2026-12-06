'use strict';
/**
 * QueryBuilder — turns a request (query string OR JSON body) into a safe Mongoose
 * find() description, and can run it.
 *
 * RECOMMENDED USAGE:
 *   const result = await QueryBuilder
 *     .fromBody(req.body, { model: Patient, searchableFields: ['name', 'phone'] })
 *     .exec(Patient);
 *   // -> { data, total, page, limit, totalPages, hasNextPage }
 *
 * `build()` still returns { filter, sort, select, populate, page, limit, skip } as before.
 *
 * Pass `model` to enable schema-aware protection: fields declared `select: false`
 * (password hashes, tokens ...) can't be filtered on, sorted on, searched, or selected.
 * Without it, client-sent "+field" selects are still refused, but hidden fields can't be known.
 */
const mongoose = require('mongoose');
const ApiError = require('./ApiError');
const S = require('./QueryBuilderShared');

class QueryBuilder {
  constructor(spec = {}, options = {}) {
    spec = S.isPlainObject(spec) ? spec : {};
    this.filterInput = spec.filter === undefined || spec.filter === null ? {} : spec.filter;
    this.searchTerm = spec.search;
    this.sortInput = spec.sort;
    this.fieldsInput = spec.fields;
    this.populateInput = spec.populate;
    this.pageInput = spec.page;
    this.limitInput = spec.limit;
    this.withCount = spec.withCount !== false && spec.withCount !== 'false';

    const defined = Object.fromEntries(Object.entries(options).filter(([, v]) => v !== undefined));
    this.opts = {
      ...S.DEFAULTS,
      defaultSort: '-createdAt',
      stableSort: true,
      searchableFields: [],
      model: null,
      denyFields: [],
      // Mongoose already casts filter values to the schema type in find()/countDocuments().
      // Casting here as well corrupts string fields ("0123" -> 123), so it is opt-in.
      castValues: false,
      ...defined,
    };
    this.searchableFields = this.opts.searchableFields;
    this.hidden = S.hiddenPathsOf(this.opts.model, this.opts.denyFields);
  }

  /** GET /resource?price[gte]=100&sort=-createdAt&page=2 */
  static fromQuery(query = {}, options = {}) {
    const { page, limit, sort, fields, search, populate, withCount, ...filter } = S.isPlainObject(query) ? query : {};
    return new QueryBuilder({ filter, page, limit, sort, fields, search, populate, withCount }, options);
  }

  /**
   * POST /resource/search
   * body: {
   *   filter: { price: { gte: 100, lte: 500 }, address: { city: 'Mumbai' } },
   *   search: 'running shoes',
   *   sort: '-createdAt,name' | ['-createdAt', 'name'],
   *   fields: 'name,price,-_id' | ['name','price'],
   *   populate: [{ path: 'author', select: 'name email' }],
   *   page: 2, limit: 20, withCount: false
   * }
   */
  static fromBody(body = {}, options = {}) {
    return new QueryBuilder(body, options);
  }

  _assertAllowed(path, label) {
    S.assertSafePath(path, label);
    if (S.isHiddenPath(this.hidden, path)) throw ApiError.badRequest(`Field "${path}" cannot be used in ${label}s`);
  }

  // ------------------------------------------------------------------ filter
  buildFilter() {
    if (!S.isPlainObject(this.filterInput)) throw ApiError.badRequest('"filter" must be an object');
    const filter = {};
    Object.keys(this.filterInput).forEach((key) => {
      this._parseFieldValue(filter, key, this.filterInput[key], 0);
    });

    const term = S.normalizeSearch(this.searchTerm, this.opts.maxSearchLength);
    if (term && this.searchableFields.length) {
      this.searchableFields.forEach((f) => this._assertAllowed(f, 'search field'));
      const safe = S.escapeRegex(term);
      filter.$or = this.searchableFields.map((f) => ({ [f]: { $regex: safe, $options: 'i' } }));
    }
    return filter;
  }

  _parseFieldValue(filter, path, value, depth) {
    if (depth > this.opts.maxFilterDepth) throw ApiError.badRequest('Filter is nested too deeply');
    this._assertAllowed(path, 'filter field');

    if (value === null || typeof value !== 'object') {
      filter[path] = this._castValue(value);
      return;
    }
    if (Array.isArray(value)) {
      filter[path] = this._list(path, value, 'value');
      return;
    }

    const condition = {};
    Object.keys(value).forEach((k) => {
      const op = S.OPERATOR_MAP[k];
      const sub = value[k];
      if (!op) {
        this._parseFieldValue(filter, `${path}.${k}`, sub, depth + 1);
        return;
      }
      if (op === '$in' || op === '$nin' || op === '$all') {
        let list = sub;
        if (!Array.isArray(list)) list = typeof list === 'string' ? list.split(',') : [list];
        condition[op] = this._list(path, list, k);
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
        condition[op] = this._castValue(sub);
      }
    });
    if (Object.keys(condition).length) filter[path] = condition;
  }

  _list(path, list, label) {
    if (list.length > this.opts.maxInListSize) {
      throw ApiError.badRequest(`"${label}" on "${path}" has too many values (max ${this.opts.maxInListSize})`);
    }
    return list.map((v) => {
      if (!S.isPrimitive(v)) throw ApiError.badRequest(`"${label}" on "${path}" accepts only plain values`);
      return this._castValue(v);
    });
  }

  // Opt-in, and strict: only canonical numbers / booleans. "0123", "+9198...", "1e3", " " stay strings.
  _castValue(val) {
    if (!this.opts.castValues || typeof val !== 'string') return val;
    if (val === 'true') return true;
    if (val === 'false') return false;
    if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(val)) {
      const n = Number(val);
      if (Number.isFinite(n) && (!Number.isInteger(n) || Number.isSafeInteger(n))) return n;
    }
    return val;
  }

  // ------------------------------------------------------------------ sort / select / pagination
  buildSort() {
    const sort = S.parseSort(this.sortInput, this.opts.defaultSort, { stable: this.opts.stableSort });
    Object.keys(sort).forEach((k) => this._assertAllowed(k, 'sort field'));
    return sort;
  }

  buildSelect() {
    const tokens = S.toList(this.fieldsInput, 'fields').map(S.parseSelectToken);
    tokens.forEach((t) => this._assertAllowed(t.path, 'field'));
    const incl = tokens.filter((t) => !t.exclude);
    const excl = tokens.filter((t) => t.exclude && t.path !== '_id');
    if (incl.length && excl.length) throw ApiError.badRequest('"fields" cannot mix inclusion and exclusion');
    return tokens.map((t) => (t.exclude ? `-${t.path}` : t.path)).join(' ');
  }

  buildPagination() {
    return S.parsePagination(this.pageInput, this.limitInput, this.opts);
  }

  // ------------------------------------------------------------------ populate
  buildPopulate() {
    if (this.populateInput === undefined || this.populateInput === null || this.populateInput === '') return [];
    let tree;
    if (Array.isArray(this.populateInput)) {
      tree = this._sanitizePopulateArray(this.populateInput, 1, { count: 0 });
    } else if (typeof this.populateInput === 'string') {
      tree = this._finalizePopulate(this._parsePopulateDsl(this.populateInput), 1, { count: 0 });
    } else {
      throw ApiError.badRequest('"populate" must be an array or a string');
    }
    this._assertPopulateSelects(tree, this.opts.model);
    return tree;
  }

  _sanitizePopulateArray(arr, depth, budget) {
    if (depth > this.opts.maxPopulateDepth) {
      throw ApiError.badRequest(`Populate is nested too deeply (max ${this.opts.maxPopulateDepth})`);
    }
    return arr.map((p) => {
      if (!S.isPlainObject(p) || typeof p.path !== 'string') {
        throw ApiError.badRequest('Each populate entry needs a string "path"');
      }
      budget.count += 1;
      if (budget.count > this.opts.maxPopulatePaths) {
        throw ApiError.badRequest(`Too many populate paths (max ${this.opts.maxPopulatePaths})`);
      }
      const out = { path: S.assertSafePath(p.path, 'populate path') };
      if (p.select !== undefined && p.select !== null) {
        out.select = S.toList(p.select, 'select').map((t) => {
          const { path, exclude } = S.parseSelectToken(t);
          return exclude ? `-${path}` : path;
        }).join(' ');
      }
      if (p.populate !== undefined && p.populate !== null) {
        if (!Array.isArray(p.populate)) throw ApiError.badRequest('"populate" must be an array');
        out.populate = this._sanitizePopulateArray(p.populate, depth + 1, budget);
      }
      return out;
    });
  }

  /** "author:name|email,comments.user:name" */
  _parsePopulateDsl(str) {
    const tree = {};
    str.split(',').map((p) => p.trim()).filter(Boolean).forEach((entry) => {
      const [pathPart, selectPart] = entry.split(':');
      const segments = pathPart.split('.').map((s) => S.assertSafePath(s, 'populate path'));
      this._mergePopulate(tree, segments, selectPart);
    });
    return tree;
  }

  _mergePopulate(node, segments, selectPart) {
    const [head, ...rest] = segments;
    if (!head) return;
    if (!node[head]) node[head] = { children: {} };
    if (rest.length) this._mergePopulate(node[head].children, rest, selectPart);
    else if (selectPart) {
      node[head].select = selectPart.split(/[|\s]+/).filter(Boolean).map((t) => {
        const { path, exclude } = S.parseSelectToken(t);
        return exclude ? `-${path}` : path;
      }).join(' ');
    }
  }

  _finalizePopulate(node, depth, budget) {
    if (depth > this.opts.maxPopulateDepth) {
      throw ApiError.badRequest(`Populate is nested too deeply (max ${this.opts.maxPopulateDepth})`);
    }
    return Object.keys(node).map((key) => {
      budget.count += 1;
      if (budget.count > this.opts.maxPopulatePaths) {
        throw ApiError.badRequest(`Too many populate paths (max ${this.opts.maxPopulatePaths})`);
      }
      const entry = node[key];
      const out = { path: key };
      if (entry.select) out.select = entry.select;
      if (Object.keys(entry.children).length) out.populate = this._finalizePopulate(entry.children, depth + 1, budget);
      return out;
    });
  }

  /** a client must not be able to select a `select:false` field of a populated doc */
  _assertPopulateSelects(entries, model) {
    if (!model || !model.schema) return;
    entries.forEach((e) => {
      const refName = S.refNameOf(model.schema.path(e.path));
      const refModel = refName && mongoose.models[refName];
      if (!refModel) return;
      if (e.select) {
        const hidden = S.hiddenPathsOf(refModel, this.opts.denyFields);
        e.select.split(' ').forEach((t) => {
          if (S.isHiddenPath(hidden, t.replace(/^-/, ''))) {
            throw ApiError.badRequest(`Field "${t.replace(/^-/, '')}" cannot be selected`);
          }
        });
      }
      if (e.populate) this._assertPopulateSelects(e.populate, refModel);
    });
  }

  // ------------------------------------------------------------------ output
  build() {
    return {
      filter: this.buildFilter(),
      sort: this.buildSort(),
      select: this.buildSelect(),
      populate: this.buildPopulate(),
      ...this.buildPagination(),
    };
  }

  /**
   * Runs find + count in parallel, lean by default (plain objects: faster, far less memory).
   * Pass lean:false if you need Mongoose documents (virtuals, instance methods).
   */
  async exec(Model = this.opts.model, { lean = true } = {}) {
    if (!Model) throw new TypeError('QueryBuilder.exec(Model) needs a model');
    const { filter, sort, select, populate, page, limit, skip } = this.build();
    const take = this.withCount ? limit : limit + 1;

    const query = Model.find(filter).sort(sort).skip(skip).limit(take).maxTimeMS(this.opts.maxTimeMS);
    if (select) query.select(select);
    if (populate.length) query.populate(populate);
    if (lean) query.lean();

    const [rows, total] = await Promise.all([
      query,
      this.withCount ? Model.countDocuments(filter).maxTimeMS(this.opts.maxTimeMS) : null,
    ]);

    if (!this.withCount) {
      return { data: rows.slice(0, limit), total: null, page, limit, totalPages: null, hasNextPage: rows.length > limit };
    }
    return { data: rows, total, page, limit, totalPages: Math.ceil(total / limit), hasNextPage: page * limit < total };
  }
}

module.exports = QueryBuilder;