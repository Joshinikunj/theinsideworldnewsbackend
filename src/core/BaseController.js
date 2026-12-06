
const httpStatus = require('http-status');
const asyncHandler = require('./asyncHandler');
const ApiResponse = require('./ApiResponse');
const ApiError = require('./ApiError');
const QueryBuilder = require('./QueryBuilder');
const AggregateQueryBuilder = require('./AggreBuilder');

/**
 * BaseController (all-in-one: DB access + hooks + HTTP handling)
 * -----------------------------------------------------------------
 * Ek Mongoose model pass karo, poora CRUD + pagination + hooks +
 *
 * Usage:
 *   class UserController extends BaseController {
 *     constructor() {
 *       super(UserModel, 'User', { searchableFields: ['name','email'],  });
 *     }
 *     async beforeCreate(data) { ... }
 *   }
 */
class BaseController {
  constructor(model, entityName = 'Resource', options = {}) {
    if (!model) throw new Error('BaseController requires a Mongoose model');

    this.model = model;
    this.entityName = entityName;
    this.searchableFields = options.searchableFields || [];
    this.defaultLimit = options.defaultLimit || 20;
    this.maxLimit = options.maxLimit || 100;

    // ---- bind standard handlers ----
    this.create = asyncHandler(this.create.bind(this));
    this.createMany = asyncHandler(this.createMany.bind(this));

    this.query = asyncHandler(this.query.bind(this));

    this.getById = asyncHandler(this.getById.bind(this));
    this.update = asyncHandler(this.update.bind(this));
    this.bulkUpdate = asyncHandler(this.bulkUpdate.bind(this));
    this.remove = asyncHandler(this.remove.bind(this));
    this.removeMany = asyncHandler(this.removeMany.bind(this));
  }
 
  // ---- Hooks: no-op by default, module override karega jo chahiye ----
  async beforeCreate(data) { return data; }
  async afterCreate(doc) { return doc; } 
  async beforeUpdate(id, data) { return data; }
  async afterUpdate(doc) { return doc; }
  async beforeDelete(id) { return id; } 
  async afterDelete(doc) { return doc; }

  // =========================================================
  // ---------------------- HTTP HANDLERS -----------------------
  // =========================================================

  async create(req, res) {
    const prepared = await this.beforeCreate(req.body);
    const [doc] = await this.model.create([prepared]);
    const finalDoc = await this.afterCreate(doc);
    return new ApiResponse(httpStatus.CREATED, finalDoc, `${this.entityName} created`).send(res);
  }

  async createMany(req, res) {
    const items = req.body.items || req.body;
    if (!Array.isArray(items) || !items.length) {
      throw ApiError.badRequest('createMany expects a non-empty array');
    }
    const prepared = await Promise.all(items.map((d) => this.beforeCreate(d)));
    const docs = await this.model.insertMany(prepared, { ordered: false });
    return new ApiResponse(httpStatus.CREATED, docs, `${docs.length} ${this.entityName}(s) created`).send(res);
  }

  async query(req, res) {
    const aqb = AggregateQueryBuilder.fromBody(this.model, req.body, {
      searchableFields: this.searchableFields,
      defaultLimit: this.defaultLimit,
      maxLimit: this.maxLimit,
    });

    const { pipeline, page, limit } = aqb.build();
    const [result] = await this.model.aggregate(pipeline);

    const data = result?.data || [];
    const total = result?.totalCount?.[0]?.count || 0;
    const totalPages = Math.ceil(total / limit) || 1;

    const meta = {
      total, page, limit, totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    };

    return new ApiResponse(httpStatus.OK, data, `${this.entityName} query`, meta).send(res);
  }

  async getById(req, res) {
    let q = this.model.findById(req.params.id);
    const doc = await q.exec();
    if (!doc) throw ApiError.notFound(`${this.entityName} not found`);
    return new ApiResponse(httpStatus.OK, doc, `${this.entityName} fetched`).send(res);
  }

  async update(req, res) {
    const prepared = await this.beforeUpdate(req.params.id, req.body);
    const doc = await this.model.findByIdAndUpdate(req.params.id, prepared, {
      new: true,
      runValidators: true,
    });


    if (!doc) throw ApiError.notFound(`${this.entityName} not found`);
    const finalDoc = await this.afterUpdate(doc);
    return new ApiResponse(httpStatus.OK, finalDoc, `${this.entityName} updated`).send(res);
  }

  async bulkUpdate(req, res) {
    const operations = req.body.operations;
    if (!Array.isArray(operations) || !operations.length) {
      throw ApiError.badRequest('bulkUpdate expects a non-empty array of { filter, update }');
    }
    // const bulkOps = operations.map(({ filter, update, upsert = false }) => ({
    //   updateOne: { filter, update, upsert },
    // }));
    const bulkOps = operations.map(
      //        "updateOne"
      ({ type = "updateMany", filter, update, upsert = false }) => ({
        [type]: {
          filter,
          update,
          upsert,
        },
      })
    );
    const result = await this.model.bulkWrite(bulkOps);
    return new ApiResponse(httpStatus.OK, result, `${this.entityName}(s) bulk updated`).send(res);
  }

  async remove(req, res) {
    await this.beforeDelete(req.params.id);

    let doc;
    doc = await this.model.findByIdAndDelete(req.params.id);
    if (!doc) throw ApiError.notFound(`${this.entityName} not found`);

    const finalDoc = await this.afterDelete(doc);
    return new ApiResponse(httpStatus.OK, finalDoc, `${this.entityName} deleted`).send(res);
  }

  async removeMany(req, res) {
    const filter = req.body.filter || {};
    let result;
    result = await this.model.deleteMany(filter);
    return new ApiResponse(httpStatus.OK, result, `${this.entityName}(s) deleted`).send(res);
  }
}

module.exports = BaseController;

