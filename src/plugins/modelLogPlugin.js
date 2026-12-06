const { getCurrentUserId } = require('../middlewares/requestContext');

const DEFAULT_IGNORE = ['_id', '__v', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy'];

function diff(oldDoc = {}, newDoc = {}, ignore = []) {
    const keys = new Set([...Object.keys(oldDoc), ...Object.keys(newDoc)]);
    const changes = [];
    keys.forEach((key) => {
        if (ignore.includes(key)) return;
        const o = oldDoc[key] ?? null;
        const n = newDoc[key] ?? null;
        if (JSON.stringify(o) !== JSON.stringify(n)) {
            changes.push({ field: key, oldValue: o, newValue: n });
        }
    });
    return changes;
}

function detectAction(changes) {
    const del = changes.find((c) => c.field === 'isDeleted');
    if (del && del.newValue === true) return 'DELETE';
    if (del && del.newValue === false) return 'RESTORE';
    return 'UPDATE';
}

/**
 * Usage:
 *   schema.plugin(modelLogPlugin, {
 *       entityType: 'flags',            // required - log me kis naam se save hoga
 *       labelField: 'flagKey',          // optional - readable name
 *       logModel: ActivityLog,          // optional - default: models/activityLogModel
 *       ignoreFields: ['someField'],    // optional - in fields ka diff nahi banega
 *       actions: ['CREATE','UPDATE','DELETE','RESTORE'], // optional - kaun se actions log honge
 *       getMeta: () => ({ ip: '...' }), // optional - extra data
 *   });
 */
function modelLogPlugin(schema, options = {}) {
    const {
        entityType,
        labelField = null,
        logModel = null,
        ignoreFields = [],
        actions = ['CREATE', 'UPDATE', 'DELETE', 'RESTORE'],
        getMeta = null,
    } = options;

    if (!entityType) throw new Error('modelLogPlugin: entityType is required');

    const ignore = [...DEFAULT_IGNORE, ...ignoreFields];
    const getLogModel = () => logModel || require('../models/activityLog.model');

    const writeLog = async ({ entityId, entityLabel, action, changes }) => {
        if (!actions.includes(action)) return;
        try {
            await getLogModel().create({
                entityType,
                entityId,
                entityLabel: entityLabel ?? null,
                action,
                changes,
                performedBy: getCurrentUserId() || null,
                meta: getMeta ? getMeta() : null,
            });
        } catch (err) {
            // Log fail hone se main operation fail nahi hona chahiye
            console.error(`[LOG:${entityType}] failed:`, err.message);
        }
    };

    // ---------- save() : create + update ----------
    schema.pre('save', async function () {
        this.$locals.__wasNew = this.isNew;
        if (!this.isNew) {
            this.$locals.__old = await this.constructor.findById(this._id).lean();
        }
    });

    schema.post('save', async function (doc) {
        const obj = doc.toObject();
        const label = labelField ? obj[labelField] : null;

        if (this.$locals.__wasNew) {
            return writeLog({
                entityId: doc._id,
                entityLabel: label,
                action: 'CREATE',
                changes: diff({}, obj, ignore),
            });
        }

        if (!this.$locals.__old) return;
        const changes = diff(this.$locals.__old, obj, ignore);
        if (!changes.length) return;

        await writeLog({
            entityId: doc._id,
            entityLabel: label,
            action: detectAction(changes),
            changes,
        });
    });

    // ---------- query updates ----------
    ['findOneAndUpdate', 'updateOne'].forEach((hook) => {
        schema.pre(hook, async function () {
            this._oldDoc = await this.model.findOne(this.getFilter()).lean();
        });

        schema.post(hook, async function () {
            const old = this._oldDoc;
            if (!old) return;

            const fresh = await this.model.findById(old._id).lean();
            if (!fresh) return;

            const changes = diff(old, fresh, ignore);
            if (!changes.length) return;

            await writeLog({
                entityId: old._id,
                entityLabel: labelField ? fresh[labelField] : null,
                action: detectAction(changes),
                changes,
            });
        });
    });

    // ---------- updateMany : har affected record ka alag log ----------
    schema.pre('updateMany', async function () {
        this._oldDocs = await this.model.find(this.getFilter()).lean();
    });

    schema.post('updateMany', async function () {
        const olds = this._oldDocs || [];
        if (!olds.length) return;

        const freshDocs = await this.model.find({ _id: { $in: olds.map((d) => d._id) } }).lean();
        const freshMap = new Map(freshDocs.map((d) => [String(d._id), d]));

        for (const old of olds) {
            const fresh = freshMap.get(String(old._id));
            if (!fresh) continue;
            const changes = diff(old, fresh, ignore);
            if (!changes.length) continue;

            await writeLog({
                entityId: old._id,
                entityLabel: labelField ? fresh[labelField] : null,
                action: detectAction(changes),
                changes,
            });
        }
    });
}

module.exports = modelLogPlugin;