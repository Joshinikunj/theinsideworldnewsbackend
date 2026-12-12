const { Schema } = require('mongoose');
const ref = (model) => ({ type: Schema.Types.ObjectId, ref: model, default: null });

// Reusable sub-document: Country → State → District → Taluka → Village
const locationSchema = new Schema(
  {
    country: ref('Country'),
    state: ref('State'),
    district: ref('District'),
    taluka: ref('Taluka'),
    village: ref('Village'),
  },
  { _id: false }
);

module.exports = { locationSchema };
