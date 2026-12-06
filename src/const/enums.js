// Poore project ke enums ek jagah. Apne existing const/enums.js me merge kar lo.
module.exports = {
    // Global role (platform level). App-level role AppUser me hota hai.
    USER_TYPE: { ROOT: 'ROOT', USER: 'USER' },

    APP_USER_STATUS: { ACTIVE: 'ACTIVE', BLOCKED: 'BLOCKED' },

    APP_STATUS: { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE', MAINTENANCE: 'MAINTENANCE' },

    PLATFORM: { ANDROID: 'ANDROID', IOS: 'IOS', WEB: 'WEB' },
};