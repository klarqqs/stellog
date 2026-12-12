import { expect, type Page, test } from '@playwright/test';
import { addTeam, addWebsite, deleteTeam, deleteWebsite, loginPage } from './helpers';

function websiteRow(page: Page, name: string) {
  return page.getByRole('row').filter({ hasText: name });
}

async function openSettings(page: Page, name: string) {
  await websiteRow(page, name).getByTestId('link-button-edit').click();
  await expect(page).toHaveURL(/\/websites\/[^/]+\/settings$/);

  return new URL(page.url()).pathname.split('/')[2];
}

async function openProjectWebsites(page: Page, request: Parameters<typeof loginPage>[1]) {
  const auth = await loginPage(page, request);
  const teamId = await addTeam(request, auth, `Playwright ${Date.now()}`);
  await page.goto(`/projects/${teamId}/websites`);
  return { auth, teamId };
}

test.describe('Website tests', () => {
  test('adds a website', async ({ page, request }) => {
    const { auth, teamId } = await openProjectWebsites(page, request);

    await page.getByRole('button', { name: 'Add site' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Add site')).toBeVisible();
    await dialog.getByTestId('input-name').locator('input').fill('Add test');
    await dialog.getByTestId('input-domain').locator('input').fill('addtest.com');
    await dialog.getByTestId('button-submit').click();

    const row = websiteRow(page, 'Add test');
    await expect(row).toContainText('addtest.com');

    const websiteId = await openSettings(page, 'Add test');

    await deleteWebsite(request, auth, websiteId);
    await page.goto(`/projects/${teamId}/websites`);
    await expect(page.getByText('Add test')).toHaveCount(0);
    await deleteTeam(request, auth, teamId);
  });

  test('edits a website', async ({ page, request }) => {
    const { auth, teamId } = await openProjectWebsites(page, request);

    await addWebsite(request, auth, 'Update test', 'updatetest.com', teamId);
    await page.goto(`/projects/${teamId}/websites`);

    const websiteId = await openSettings(page, 'Update test');
    await page.getByTestId('input-name').locator('input').fill('Updated website');
    await page.getByTestId('input-domain').locator('input').fill('updatedwebsite.com');
    await page.getByTestId('button-submit').click();
    await expect(page.getByText(/Saved/i).first()).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('input-name').locator('input')).toHaveValue('Updated website');
    await expect(page.getByTestId('input-domain').locator('input')).toHaveValue(
      'updatedwebsite.com',
    );
    await expect(page.locator('textarea')).toContainText('/s/1.js');
    await expect(page.locator('textarea')).toContainText('integrity=');

    await deleteWebsite(request, auth, websiteId);
    await page.goto(`/projects/${teamId}/websites`);
    await expect(page.getByText('Updated website')).toHaveCount(0);
    await deleteTeam(request, auth, teamId);
  });

  test('deletes a website', async ({ page, request }) => {
    const { auth, teamId } = await openProjectWebsites(page, request);

    await addWebsite(request, auth, 'Delete test', 'deletetest.com', teamId);
    await page.goto(`/projects/${teamId}/websites`);

    await openSettings(page, 'Delete test');
    await expect(page.getByText(/All website data will be deleted./i)).toBeVisible();
    await page.getByTestId('button-delete').click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/Type DELETE in the box below to confirm./i)).toBeVisible();
    await dialog.locator('input[name="confirm"]').fill('DELETE');
    await dialog.getByRole('button', { name: /Delete/i }).click();

    await expect(page).toHaveURL(/\/projects$/);
    await page.goto(`/projects/${teamId}/websites`);
    await expect(page.getByText('Delete test')).toHaveCount(0);
    await deleteTeam(request, auth, teamId);
  });
});
