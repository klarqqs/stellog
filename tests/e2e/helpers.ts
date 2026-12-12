import { type APIRequestContext, expect, type Page } from '@playwright/test';
import { uuid } from '../../src/lib/crypto';

export type Auth = {
  token: string;
  authorization: string;
};

/** Password the migration seeds; admin.setup.ts replaces it with umamiUser.password. */
export const DEFAULT_ADMIN_PASSWORD = 'umami';

export const umamiUser = {
  username: process.env.UMAMI_USER ?? 'admin',
  password: process.env.UMAMI_PASSWORD ?? 'umami-e2e-password',
  id: process.env.UMAMI_USER_ID ?? '41e2b680-648e-4b09-bcd7-3e2b10c06264',
};

export const authHeaders = (auth: Auth) => ({
  'Content-Type': 'application/json',
  Authorization: auth.authorization,
});

export async function loginViaApi(
  request: APIRequestContext,
  username = umamiUser.username,
  password = umamiUser.password,
): Promise<Auth> {
  const response = await request.post('/api/auth/login', {
    data: { username, password },
  });

  expect(response.status()).toBe(200);

  const body = await response.json();

  return {
    token: body.token,
    authorization: `bearer ${body.token}`,
  };
}

async function installLoginSeed(page: Page) {
  const marked = page as Page & { __e2eSeed?: boolean };
  if (marked.__e2eSeed) {
    return;
  }
  marked.__e2eSeed = true;
  // One navigation consumes the token. Later loads, including the login form
  // after logout, do not have the admin token written back in.
  await page.addInitScript(() => {
    const raw = sessionStorage.getItem('umami.e2e-token');
    if (!raw) return;
    sessionStorage.removeItem('umami.e2e-token');
    localStorage.setItem('umami.auth', raw);
  });
}

export async function loginPage(page: Page, request: APIRequestContext): Promise<Auth> {
  const auth = await loginViaApi(request);

  await installLoginSeed(page);
  // The marketing page does not call the login query, so a failed verify
  // cannot clear the token we are about to plant.
  await page.goto('/');
  await page.evaluate(token => {
    sessionStorage.setItem('umami.e2e-token', JSON.stringify(token));
  }, auth.token);
  await page.goto('/overview');
  await expect(page.getByTestId('button-profile')).toBeVisible({ timeout: 15000 });

  return auth;
}

export async function logout(page: Page) {
  await page.getByTestId('button-profile').click();
  await page.getByRole('menuitem', { name: /Logout/i }).click();
  await expect(page).toHaveURL(/\/login$/);
}

export async function addWebsite(
  request: APIRequestContext,
  auth: Auth,
  name: string,
  domain: string,
  teamId?: string,
) {
  const id = uuid();
  const response = await request.post('/api/websites', {
    headers: authHeaders(auth),
    data: {
      id,
      createdBy: umamiUser.id,
      name,
      domain,
      teamId,
    },
  });

  expect(response.status()).toBe(200);
  return id;
}

export async function deleteWebsite(request: APIRequestContext, auth: Auth, websiteId: string) {
  const response = await request.delete(`/api/websites/${websiteId}`, {
    headers: authHeaders(auth),
  });

  expect(response.status()).toBe(200);
}

export async function addUser(
  request: APIRequestContext,
  auth: Auth,
  username: string,
  password: string,
  role: string,
) {
  const response = await request.post('/api/users', {
    headers: authHeaders(auth),
    data: { username, password, role },
  });

  expect(response.status()).toBe(200);
}

export async function deleteUser(request: APIRequestContext, auth: Auth, userId: string) {
  const response = await request.delete(`/api/users/${userId}`, {
    headers: authHeaders(auth),
  });

  expect(response.status()).toBe(200);
}

export async function addTeam(request: APIRequestContext, auth: Auth, name: string) {
  const response = await request.post('/api/teams', {
    headers: authHeaders(auth),
    data: { name },
  });

  expect(response.status()).toBe(200);
  const body = await response.json();
  return body[0].id as string;
}

export async function deleteTeam(request: APIRequestContext, auth: Auth, teamId: string) {
  const response = await request.delete(`/api/teams/${teamId}`, {
    headers: authHeaders(auth),
  });

  expect(response.status()).toBe(200);
}
