// // Ek jagah se sab models import karne ke liye
// module.exports = {
//   User: require('./base/user.model'),
//   Sessions: require('./base/session.model'),
//   ActivityLog: require('./activityLog.model'),
// };



// Ek jagah se sab models import karne ke liye
module.exports = {
  // ---------- base ----------
  User: require('./base/user.model'),
  Sessions: require('./base/session.model'),
  ActivityLog: require('./activityLog.model'),

  // ---------- system ----------
  Language: require('./language.model'),
  AppVersion: require('./appVersion.model'),
  StaticPage: require('./staticPage.model'),
  Faq: require('./faq.model'),
  SupportTicket: require('./supportTicket.model'),

  // ---------- location ----------
  Country: require('./country.model'),
  State: require('./state.model'),
  District: require('./district.model'),
  Taluka: require('./taluka.model'),
  Village: require('./village.model'),

  // ---------- content ----------
  Category: require('./category.model'),
  SubCategory: require('./subCategory.model'),
  Tag: require('./tag.model'),
  Author: require('./author.model'),
  News: require('./news.model'),
  Reel: require('./reel.model'),
  Comment: require('./comment.model'),
  Like: require('./like.model'),
  Bookmark: require('./bookmark.model'),
  EPaper: require('./ePaper.model'),

  // ---------- notification ----------
  PushNotification: require('./pushNotification.model'),
  UserNotification: require('./userNotification.model'),

  // ---------- monetization ----------
  SubscriptionPlan: require('./subscriptionPlan.model'),
  UserSubscription: require('./userSubscription.model'),
  Payment: require('./payment.model'),
  Advertisement: require('./advertisement.model'),
};