
const BaseController = require('../../core/BaseController');
const ApiResponse = require('../../core/ApiResponse');
const UserModel = require('../../models/base/user.model');
const asyncHandler = require('../../core/asyncHandler');
const httpStatus = require('http-status');
const bcrypt = require('bcrypt');


class UserController extends BaseController {
  constructor() {
    super(UserModel, 'User', {
      searchableFields: ['name', 'email'],
    });

    this.findByEmail = asyncHandler(this.findByEmail.bind(this));
  }

  async beforeCreate(data) {
    if (data.email) {
      data.email = data.email.toLowerCase();
    }

    if (data.password) {
      data.passwordHash = await bcrypt.hash(data.password, 12);
      delete data.password;
    }

    return data;
  }

  async beforeUpdate(id, data) {
    if (data.email) {
      data.email = data.email.toLowerCase();
    }
    if (data.password) {
      data.passwordHash = await bcrypt.hash(data.password, 12);
      delete data.password;
    }

    return data;
  }

  async findByEmail(req, res) {
    const { email } = req.query;
    if (!email) return new ApiResponse(httpStatus.BAD_REQUEST, null, 'email required').send(res);
    const user = await this.model.findOne({ email: email.toLowerCase() });
    return new ApiResponse(httpStatus.OK, user).send(res);
  }
}

module.exports = new UserController();