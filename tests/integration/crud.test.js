const { expect } = require('chai');
const request = require('supertest');
const app = require('../../src/app'); // adjust path to your app.js

describe('crud', () => {

    describe('GET /', () => {
        it('responds with 200 and service metadata', async () => {
            const res = await request(app).get('/');

            expect(res.status).to.equal(200);
            expect(res.body).to.have.property('service', 'Setup Node');
            expect(res.body).to.have.property('version', 'v1');
            expect(res.body).to.have.property('environment');
        });
    });


});