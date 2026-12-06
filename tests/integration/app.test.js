const { expect } = require('chai');
const request = require('supertest');
const app = require('../../src/app'); // adjust path to your app.js

describe('App - core middleware & routes', () => {

    describe('GET /', () => {
        it('responds with 200 and service metadata', async () => {
            const res = await request(app).get('/');

            expect(res.status).to.equal(200);
            expect(res.body).to.have.property('service', 'Setup Node');
            expect(res.body).to.have.property('version', 'v1');
            expect(res.body).to.have.property('environment');
        });
    });

    describe('GET /health', () => {
        it('responds with 200 and status ok', async () => {
            const res = await request(app).get('/api/v1/health');

            expect(res.status).to.equal(200);
            expect(res.body.status).to.equal('ok');
        });
    });

    describe('Security headers (helmet)', () => {
        it('sets standard security headers', async () => {
            const res = await request(app).get('/api/v1/health');

            // helmet sets these by default
            expect(res.headers).to.have.property('x-content-type-options', 'nosniff');
            expect(res.headers).to.have.property('x-dns-prefetch-control');
            expect(res.headers).to.not.have.property('x-powered-by'); // helmet removes this
        });
    });

    describe('CORS', () => {
        it('reflects allowed origin in response headers', async () => {
            const res = await request(app)
                .get('/api/v1/health')
                .set('Origin', 'http://localhost:6001'); // adjust to match env.corsOrigin in test env

            expect(res.headers).to.have.property('access-control-allow-credentials', 'true');
        });
    });

    describe('Body size limits', () => {
        it('rejects JSON payloads over 10kb', async () => {
            const bigPayload = { data: 'x'.repeat(20000) }; // ~20kb, over the 10kb limit

            const res = await request(app)
                .post('/api/v1/some-route') // any route under your apiPrefix
                .send(bigPayload)
                .set('Content-Type', 'application/json');

            expect(res.status).to.equal(413); // Payload Too Large
        });
    });

    describe('404 handler', () => {
        it('returns 404 for unknown routes', async () => {
            const res = await request(app).get('/this-route-does-not-exist');

            expect(res.status).to.equal(404);
        });
    });

    describe('Rate limiting', () => {
        it('blocks requests after exceeding the limit', async function () {
            this.timeout(20000);
            const maxRequests = 200;
            let lastRes;

            for (let i = 0; i < maxRequests + 1; i++) {
                lastRes = await request(app).get('/api/v1/health');
            }

            expect(lastRes.status).to.equal(429);
            expect(lastRes.body.success).to.equal(false);
        });
    });

});