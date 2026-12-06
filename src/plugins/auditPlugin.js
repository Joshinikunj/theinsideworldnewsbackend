
const mongoose = require('mongoose');
const { getCurrentUserId } = require('../middlewares/requestContext');

function auditPlugin(schema, options = {}) {
    const debug = options.debug || false;

    function log(...args) {
        if (debug) {
            console.log('[AUDIT]', ...args);
        }
    }

    schema.add({
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: options.userRef || 'User',
            default: null,
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: options.userRef || 'User',
            default: null,
        },
        updatedAt: {
            type: Date,
            default: Date.now,
        },
        deletedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: options.userRef || 'User',
            default: null,
        },
        deletedAt: {
            type: Date,
            default: null,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        isDeleted: {
            type: Boolean,
            default: false,
            index: true,
        },
    });

    // ===========================
    // SAVE / CREATE
    // ===========================
    schema.pre('save', function (next) {
        const currentUserId = getCurrentUserId();

        log('---------------------------------------');
        log('HOOK : pre(save)');
        log('MODEL:', this.constructor.modelName);
        log('isNew:', this.isNew);
        log('Current User:', currentUserId);
        log('Document ID:', this._id);

        if (this.isNew) {
            this.createdBy = this.createdBy || currentUserId;
            this.createdAt = this.createdAt || new Date();

            log('CreatedBy =>', this.createdBy);
        }

        this.updatedBy = currentUserId || this.updatedBy;
        this.updatedAt = new Date();

        log('UpdatedBy =>', this.updatedBy);
        log('---------------------------------------');

        next();
    });

    // ===========================
    // UPDATE
    // ===========================
    // ['findOneAndUpdate', 'updateOne', 'updateMany'].forEach((hook) => {
    //     schema.pre(hook, function (next) {
    //         const currentUserId = getCurrentUserId();

    //         log('---------------------------------------');
    //         log(`HOOK : pre(${hook})`);
    //         log('MODEL:', this.model.modelName);
    //         log('Current User:', currentUserId);
    //         log('Filter:', JSON.stringify(this.getFilter(), null, 2));
    //         log('Update Before:', JSON.stringify(this.getUpdate(), null, 2));

    //         this.set({
    //             updatedBy: currentUserId,
    //             updatedAt: new Date(),
    //         });

    //         log('Update After:', JSON.stringify(this.getUpdate(), null, 2));
    //         log('---------------------------------------');

    //         next();
    //     });
    // });


    ['findOneAndUpdate', 'updateOne', 'updateMany', 'findByIdAndUpdate'].forEach((hook) => {
        schema.pre(hook, function (next) {
            const currentUserId = getCurrentUserId();

            const update = this.getUpdate() || {};

            // Support both direct update and $set
            const $set = update;
            // const $set = update.$set || update;

            log('Raw Update:', update);

            const isSoftDeleting = $set.isDeleted === true;
            const isRestoring = $set.isDeleted === false;
            log('---------------------------------------');
            log(`HOOK : pre(${hook})`);
            log('MODEL:', this.model.modelName);
            log('Current User:', currentUserId);
            log('Filter:', JSON.stringify(this.getFilter(), null, 2));
            log('Update Before:', JSON.stringify(update, null, 2));

            if (isSoftDeleting) {
                // Soft Delete
                this.set({
                    deletedBy: currentUserId,
                    deletedAt: new Date(),
                    isActive: false,
                });

                log('Soft Delete Detected');
            } else if (isRestoring) {
                // Restore
                this.set({
                    deletedBy: null,
                    deletedAt: null,
                    isActive: true,
                    updatedBy: currentUserId,
                    updatedAt: new Date(),
                });

                log('Restore Detected');
            } else {
                // Normal Update
                this.set({
                    updatedBy: currentUserId,
                    updatedAt: new Date(),
                });

                log('Normal Update');
            }

            log('Update After:', JSON.stringify(this.getUpdate(), null, 2));
            log('---------------------------------------');

            next();
        });
    });
}

module.exports = auditPlugin;