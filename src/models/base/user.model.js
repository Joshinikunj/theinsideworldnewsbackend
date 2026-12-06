const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { Schema } = mongoose;
const {
  USER_TYPE,
  PLATFORM,
} = require('../../const/enums');
const auditPlugin = require('../../plugins/auditPlugin');

// Device sub-document schema (for push notifications & multi-device tracking)
const deviceSchema = new Schema(
  {
    deviceId: { type: String, },
    platform: { type: String, enum: Object.values(PLATFORM) },
    fcmToken: { type: String, default: null },
    appVersion: { type: String, default: null },
    lastActiveAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new Schema(
  {
    // ==========================================
    // 1. Identity & Credentials (Base User)
    // ==========================================
    userType: {
      type: String,
      enum: Object.values(USER_TYPE),
      default: USER_TYPE.USER,
      index: true,
    }, // ROOT / USER
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
    },
    mobile: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    devices: {
      type: [deviceSchema],
      default: [],
    },


  },
  { collection: 'users' }
);

userSchema.plugin(auditPlugin);


// Instance methods for password handling
userSchema.methods.setPassword = async function (raw) {
  this.passwordHash = await bcrypt.hash(raw, 12);
};

userSchema.methods.comparePassword = async function (raw) {
  return bcrypt.compare(raw, this.passwordHash);
};

module.exports = mongoose.model('User', userSchema);
 