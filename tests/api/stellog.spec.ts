import type { ApiResponse } from './client';
import { expect, test } from './fixtures';
import { UNKNOWN_UUID } from './helpers/constants';

function settled(response: ApiResponse, label: string) {
  expect(response.status, `${label} ${response.status} ${response.text}`).toBeLessThan(500);
}

test.describe('Stellog routes', () => {
  test('calls the operator, wallet, ledger, and ingest routes', async ({ admin, api, seed }) => {
    const window = { startAt: seed.range.startAt, endAt: seed.range.endAt };
    const websiteId = seed.website.id;

    const enrollment = await admin.get('/api/admin/enrollment');
    expect(enrollment.status).toBe(200);
    const kept = await admin.put('/api/admin/enrollment', { mode: enrollment.body.mode });
    expect(kept.status).toBe(200);

    const keys = await admin.get('/api/admin/operator-keys');
    expect(keys.status).toBe(200);
    const createdKey = await admin.post('/api/admin/operator-keys', { name: 'coverage' });
    expect(createdKey.status).toBe(200);
    const removedKey = await admin.del(`/api/admin/operator-keys/${createdKey.body.id}`);
    expect(removedKey.status).toBe(200);

    const projects = await admin.get('/api/admin/projects', { params: window });
    expect(projects.status).toBe(200);
    const ranked = await admin.get('/api/operator/projects', { params: window });
    expect(ranked.status).toBe(200);
    settled(
      await admin.del(`/api/admin/projects/team/${UNKNOWN_UUID}`),
      'DELETE /api/admin/projects/{type}/{id}',
    );
    settled(
      await admin.post(`/api/admin/projects/team/${UNKNOWN_UUID}/approve`),
      'POST /api/admin/projects/{type}/{id}/approve',
    );

    settled(await api.post('/api/auth/forgot', { username: 'nobody@example.com' }), 'forgot');
    settled(
      await api.post('/api/auth/register', {
        username: `coverage-${Date.now()}@example.com`,
        password: 'coverage-password',
      }),
      'register',
    );
    settled(
      await api.post('/api/auth/reset', {
        token: 'not-a-real-reset-token',
        password: 'coverage-password',
      }),
      'reset',
    );
    settled(
      await api.post('/api/auth/wallet/challenge', { address: 'not-an-address' }),
      'challenge',
    );
    expect((await api.get('/api/auth/wallet/config')).status).toBe(200);
    settled(
      await api.post('/api/auth/wallet/login', { transaction: 'not-a-transaction' }),
      'wallet login',
    );

    expect((await admin.get('/api/me/wallets')).status).toBe(200);
    settled(await admin.post('/api/me/wallets/link', { transaction: 'not-a-transaction' }), 'link');
    settled(await admin.post('/api/me/wallets/unlink', { address: 'not-an-address' }), 'unlink');

    settled(await api.post('/v1/logs', {}), 'logs');
    settled(await api.post('/v1/metrics', {}), 'metrics');
    settled(await api.post('/v1/traces', {}), 'traces');
    expect((await api.get('/api/health')).status).toBeLessThan(500);

    settled(
      await admin.post('/api/ai/summary', {
        scope: 'overview',
        startAt: seed.range.startAt,
        endAt: seed.range.endAt,
        apiKey: 'too-short',
      }),
      'summary',
    );

    settled(await admin.get('/api/me/ledger', { params: window }), 'ledger');
    settled(await admin.get('/api/me/overview', { params: window }), 'overview');
    settled(
      await admin.get('/api/me/reports', { params: { ...window, section: 'events' } }),
      'reports',
    );
    settled(await admin.get('/api/me/traffic', { params: window }), 'traffic');
    settled(await admin.get(`/api/projects/${seed.team.id}`, { params: window }), 'project');
    settled(
      await admin.get(`/api/websites/${websiteId}/api-metrics`, { params: window }),
      'api-metrics',
    );
    settled(
      await admin.get(`/api/websites/${websiteId}/ledger`, { params: window }),
      'website ledger',
    );

    const listed = await admin.get(`/api/websites/${websiteId}/ingest-keys`);
    expect(listed.status).toBe(200);
    const created = await admin.post(`/api/websites/${websiteId}/ingest-keys`, {
      name: 'coverage',
    });
    settled(created, 'POST ingest-keys');
    const keyId = created.status === 200 ? created.body.id : UNKNOWN_UUID;
    const rotated = await admin.post(`/api/websites/${websiteId}/ingest-keys/${keyId}/rotate`);
    settled(rotated, 'rotate ingest key');
    const removed = await admin.del(
      `/api/websites/${websiteId}/ingest-keys/${rotated.status === 200 ? rotated.body.id : keyId}`,
    );
    settled(removed, 'DELETE ingest key');
  });
});
