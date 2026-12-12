

const freeze = (o) => Object.freeze(o);
const MB = 1024 * 1024;

module.exports = {
    USER_TYPE: { ROOT: 'ROOT', USER: 'USER' },

    APP_USER_STATUS: { ACTIVE: 'ACTIVE', BLOCKED: 'BLOCKED' },

    APP_STATUS: { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE', MAINTENANCE: 'MAINTENANCE' },

    PLATFORM: { ANDROID: 'ANDROID', IOS: 'IOS', WEB: 'WEB' },

    PLATFORM: freeze({ ANDROID: 'ANDROID', IOS: 'IOS', WEB: 'WEB' }),
    USER_STATUS: freeze({ ACTIVE: 'ACTIVE', BLOCKED: 'BLOCKED', DELETED: 'DELETED' }),

    OTP_PURPOSE: freeze({
        SIGNUP: 'SIGNUP',
        LOGIN: 'LOGIN',
        FORGOT_PASSWORD: 'FORGOT_PASSWORD',
        VERIFY_EMAIL: 'VERIFY_EMAIL',
    }),

    // News / Reels / E-Paper
    CONTENT_STATUS: freeze({
        DRAFT: 'DRAFT',
        SCHEDULED: 'SCHEDULED',
        PUBLISHED: 'PUBLISHED',
        ARCHIVED: 'ARCHIVED',
    }),

    // Polymorphic targets (Mongoose model names)
    TARGET_MODEL: freeze({ NEWS: 'News', REEL: 'Reel', COMMENT: 'Comment' }),

    COMMENT_STATUS: freeze({
        ACTIVE: 'ACTIVE',
        PENDING: 'PENDING',
        HIDDEN: 'HIDDEN',
        DELETED: 'DELETED',
    }),

    // Push notifications
    NOTIFICATION_AUDIENCE: freeze({
        ALL: 'ALL',
        USERS: 'USERS',
        PLATFORM: 'PLATFORM',
        LOCATION: 'LOCATION',
        CATEGORY: 'CATEGORY',
        PREMIUM: 'PREMIUM',
        FREE: 'FREE',
    }),
    NOTIFICATION_STATUS: freeze({
        DRAFT: 'DRAFT',
        SCHEDULED: 'SCHEDULED',
        SENDING: 'SENDING',
        SENT: 'SENT',
        FAILED: 'FAILED',
        CANCELLED: 'CANCELLED',
    }),
    NOTIFICATION_LINK_TYPE: freeze({
        NONE: 'NONE',
        NEWS: 'NEWS',
        REEL: 'REEL',
        EPAPER: 'EPAPER',
        CATEGORY: 'CATEGORY',
        URL: 'URL',
    }),

    // Static content / support
    FAQ_CATEGORY: freeze({
        GENERAL: 'GENERAL',
        ACCOUNT: 'ACCOUNT',
        SUBSCRIPTION: 'SUBSCRIPTION',
        NEWS: 'NEWS',
        TECHNICAL: 'TECHNICAL',
    }),
    STATIC_PAGE_TYPE: freeze({
        ABOUT_US: 'ABOUT_US',
        PRIVACY_POLICY: 'PRIVACY_POLICY',
        TERMS_CONDITIONS: 'TERMS_CONDITIONS',
    }),
    TICKET_STATUS: freeze({
        OPEN: 'OPEN',
        IN_PROGRESS: 'IN_PROGRESS',
        RESOLVED: 'RESOLVED',
        CLOSED: 'CLOSED',
    }),
    TICKET_PRIORITY: freeze({ LOW: 'LOW', MEDIUM: 'MEDIUM', HIGH: 'HIGH' }),
    TICKET_CATEGORY: freeze({
        GENERAL: 'GENERAL',
        BUG: 'BUG',
        PAYMENT: 'PAYMENT',
        CONTENT: 'CONTENT',
        FEEDBACK: 'FEEDBACK',
        OTHER: 'OTHER',
    }),

    // Monetization
    SUBSCRIPTION_STATUS: freeze({
        PENDING: 'PENDING',
        ACTIVE: 'ACTIVE',
        EXPIRED: 'EXPIRED',
        CANCELLED: 'CANCELLED',
    }),
    PAYMENT_STATUS: freeze({
        CREATED: 'CREATED',
        PENDING: 'PENDING',
        SUCCESS: 'SUCCESS',
        FAILED: 'FAILED',
        REFUNDED: 'REFUNDED',
    }),
    PAYMENT_GATEWAY: freeze({
        RAZORPAY: 'RAZORPAY',
        STRIPE: 'STRIPE',
        GOOGLE_PLAY: 'GOOGLE_PLAY',
        APP_STORE: 'APP_STORE',
    }),
    AD_TYPE: freeze({ BANNER: 'BANNER', INTERSTITIAL: 'INTERSTITIAL', NATIVE: 'NATIVE', VIDEO: 'VIDEO' }),
    AD_PLACEMENT: freeze({
        HOME_TOP: 'HOME_TOP',
        HOME_FEED: 'HOME_FEED',
        NEWS_DETAIL_TOP: 'NEWS_DETAIL_TOP',
        NEWS_DETAIL_BOTTOM: 'NEWS_DETAIL_BOTTOM',
        REELS_FEED: 'REELS_FEED',
        EPAPER: 'EPAPER',
        SPLASH: 'SPLASH',
    }),
    AD_STATUS: freeze({
        DRAFT: 'DRAFT',
        ACTIVE: 'ACTIVE',
        PAUSED: 'PAUSED',
        EXPIRED: 'EXPIRED',
    }),

    // Upload limits (bytes / counts)
    MEDIA_LIMITS: freeze({
        NEWS_IMAGE_MAX_COUNT: 5,
        NEWS_IMAGE_MAX_SIZE: 2 * MB,
        NEWS_VIDEO_MAX_SIZE: 10 * MB,
        REEL_VIDEO_MAX_SIZE: 10 * MB,
        EPAPER_PDF_MAX_SIZE: 5 * MB,
        AD_IMAGE_MAX_SIZE: 2 * MB,
        TICKET_IMAGE_MAX_COUNT: 3,
        TICKET_IMAGE_MAX_SIZE: 2 * MB,
    }),

};