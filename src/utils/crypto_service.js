const crypto = require('crypto');

/**
 * CryptoService (Backend)
 * ------------------------
 * Format: base64( iv(12 bytes) | ciphertext | authTag(16 bytes) )
 * Algo  : AES-256-GCM  (encrypt + tamper-proof)
 * Key   : process.env.ENCRYPTION_KEY  (base64 of 32 random bytes)
 *   generate: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
 *
 * Interface (Flutter side pe bhi same):
 *   CryptoService.encrypt(anyJsonValue) -> String
 *   CryptoService.decrypt(String)       -> anyJsonValue
 */
const ALGO = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;

function getKey() {
    //   const key = Buffer.from(process.env.ENCRYPTION_KEY || '', 'base64');
    const key = Buffer.from('12Cgo8zWj6tKkoi3UkM8NVOh46px3tFoRjv3Ivdof4E=', 'base64');
    if (key.length !== 32) {
        throw new Error('ENCRYPTION_KEY must be base64 of exactly 32 bytes');
    }
    return key;
}

const CryptoService = {
    encrypt(value) {
        const iv = crypto.randomBytes(IV_LEN);
        const cipher = crypto.createCipheriv(ALGO, getKey(), iv);
        const ct = Buffer.concat([
            cipher.update(JSON.stringify(value), 'utf8'),
            cipher.final(),
        ]);
        const tag = cipher.getAuthTag();
        return Buffer.concat([iv, ct, tag]).toString('base64');
    },

    decrypt(payload) {
        const buf = Buffer.from(payload, 'base64');
        const iv = buf.subarray(0, IV_LEN);
        const tag = buf.subarray(buf.length - TAG_LEN);
        const ct = buf.subarray(IV_LEN, buf.length - TAG_LEN);
        const decipher = crypto.createDecipheriv(ALGO, getKey(), iv);
        decipher.setAuthTag(tag);
        const plain = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
        return JSON.parse(plain);
    },
};

module.exports = CryptoService;