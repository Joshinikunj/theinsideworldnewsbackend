const CryptoService = require('./crypto_service');

/**
 * encryption middleware
 * ----------------------
 * Request : { enc: true, data: "<cipher>" }  -> req.body me decrypt hoke aa jata hai
 * Response: koi bhi res.json(...)            -> { enc: true, data: "<cipher>" } ban ke jata hai
 *
 * Isse BaseController / ApiResponse / createResource me KUCH change nahi karna.
 *
 *   app.use(express.json());
 *   app.use(encryption());
 *
 */
function encryption({ enabled = false } = {}) {
    return (req, res, next) => {
        if (!enabled) return next();

        if (req.is('multipart/form-data')) return next();

        // ---- incoming: decrypt ----
        if (req.body && req.body.enc === true && typeof req.body.data === 'string') {
            try {
                req.body = CryptoService.decrypt(req.body.data);
            } catch (e) {
                return res.status(400).json({ success: false, message: 'Invalid encrypted payload' });
            }
        }

        // ---- outgoing: encrypt (success + error dono, kyunki sab res.json se jaate hain) ----
        const originalJson = res.json.bind(res);
        res.json = (payload) => originalJson({ enc: true, data: CryptoService.encrypt(payload) });

        next();
    };
}

module.exports = encryption;