const mongoose = require('mongoose');
const httpStatus = require('http-status');
const asyncHandler = require('../core/asyncHandler');
const ApiResponse = require('../core/ApiResponse');

/**
 * POST /clean/tables
 * body: { tables: ['level_master', 'trade_master', 'order_log'] }
 * Diye gaye tables (collections) ka saara data delete ho jaata hai (collection rehti hai).
 */
const cleanTables = asyncHandler(async (req, res) => {
  const tables = req.body?.tables;

  if (!Array.isArray(tables) || !tables.length) {
    return new ApiResponse(httpStatus.BAD_REQUEST, null, '"tables" must be a non-empty array').send(res);
  }

  const db = mongoose.connection.db;
  const existing = (await db.listCollections().toArray()).map((c) => c.name);

  const result = {};
  for (const name of tables) {
    if (!existing.includes(name)) {
      result[name] = 'not found';
      continue;
    }
    const { deletedCount } = await db.collection(name).deleteMany({});
    result[name] = deletedCount;
  }

  return new ApiResponse(httpStatus.OK, result, 'Tables cleaned').send(res);
});

module.exports = { cleanTables };