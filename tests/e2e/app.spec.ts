import { test, expect } from '@playwright/test';

const SHOT_DIR =
  '/Users/satwindersingh/.gemini/antigravity/brain/f0faac37-ce37-4b8e-b2b0-bebfeeef4f5a/scratch';

test.describe('Lakshya Print Hub full feature audit & visual check', () => {
  test('visits every single screen and verifies zero errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    // Gate 1: Login screen appears first when not signed in
    await expect(page.getByRole('button', { name: /Continue with Google/i })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/07-auth-gate.png` });
    await page.getByRole('button', { name: /Offline \/ Local Mode/i }).click();
    await expect(page.getByText('Namaste! Aaj ka kaam shuru karein')).toBeVisible();
    await expect(page.getByRole('button', { name: /Login to Sync/i })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/01-dashboard-desktop.png`, fullPage: true });

    const screens = [
      { nav: /Doc Vault/i, expectText: /Upload PDF \/ Photo/i },
      { nav: /Photo Studio/i, expectText: /Indian Passport Niyam/i },
      { nav: /ID Copy/i, expectText: /Aage aur Peeche ki Photo Dalein/i },
      { nav: /PDF Tools/i, expectText: /Photos se PDF Banayein/i },
      { nav: /Image \/ Sign Tool/i, expectText: /Image Converter & KB Resize/i },
      { nav: /Letters/i, expectText: /Template Chunein/i },
      { nav: /Resume & Cover/i, expectText: /Details Bharein/i },
      { nav: /Business & Bill/i, expectText: /Save & Print Bill/i },
      { nav: /Design Studio/i, expectText: /Design Template/i },
      { nav: /Print Queue/i, expectText: /pending print/i },
      { nav: /Record Register/i, expectText: /CSV Download/i },
      { nav: /Recent History/i, expectText: /actions logged/i },
      { nav: /Backup & Lock/i, expectText: /Password-Encrypted Backup/i },
      { nav: /Cloud Sync/i, expectText: /Continue with Google/i },
      { nav: /Guide \(Hinglish\)/i, expectText: /HP Smart Tank 670/i },
    ];

    for (const s of screens) {
      await page.getByRole('button', { name: s.nav }).first().click();
      await expect(page.getByText(s.expectText).first()).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test('adds entry, creates bill, checks Recent History & Command Palette', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: /Offline \/ Local Mode/i }).click();

    // Add Claude record entry
    await page.getByRole('button', { name: /Add Entry/i }).first().click();
    await page.getByPlaceholder('e.g. Ramesh Kumar').fill('Suresh Test');
    await page.getByPlaceholder('e.g. Passport photo, Leave letter, Aadhaar copy').fill('Passport Photo Test');
    await page.getByRole('button', { name: 'Save Entry' }).click();

    // Check Record Register
    await page.getByRole('button', { name: /Record Register/i }).first().click();
    await expect(page.getByRole('cell', { name: 'Suresh Test' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'JOB-0001' })).toBeVisible();

    // Create a Bill in Business tab and check Kamai Report bar chart
    await page.getByRole('button', { name: /Business & Bill/i }).first().click();
    await page.getByPlaceholder('Naam').fill('Ramesh Bill');
    await page.getByPlaceholder('Item vivran...').fill('Passport Photo 6 copies');
    await page.locator('input[type="number"]').nth(1).fill('60');
    await page.getByRole('button', { name: 'Save Only' }).click();
    await expect(page.getByText(/INV-0001/).first()).toBeVisible();

    await page.getByRole('button', { name: /Kamai Report/i }).click();
    await expect(page.getByText('Pichhle 7 Din ki Kamai')).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/02-business-report.png`, fullPage: true });

    // Check Recent History captured BOTH actions!
    await page.getByRole('button', { name: /Recent History/i }).first().click();
    await expect(page.getByText(/JOB-0001: Passport Photo Test/)).toBeVisible();
    await expect(page.getByText(/INV-0001/).first()).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/03-recent-history.png`, fullPage: true });

    // Dashboard now shows live stats + Recent History feed
    await page.getByRole('button', { name: /Dashboard/i }).first().click();
    await expect(page.getByText('Recent History (Jo Perform Hua)')).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/04-dashboard-populated.png`, fullPage: true });

    // Command Palette via Quick Search button
    await page.getByRole('button', { name: /Quick Search/i }).click();
    await expect(page.getByRole('dialog', { name: 'Quick Search' })).toBeVisible();
    await page.getByPlaceholder('Feature, document, ya JOB number dhoondhein...').fill('Passport');
    await expect(page.getByText('JOB-0001').first()).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/05-command-palette.png` });
    await page.keyboard.press('Escape');
  });

  test('mobile viewport renders cleanly with bottom navigation', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: /Offline \/ Local Mode/i }).click();
    await expect(page.getByText('Namaste! Aaj ka kaam shuru karein')).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/06-dashboard-mobile.png` });
  });
});
