import { test, expect } from '@playwright/test';

test('keyboard users can skip repeated navigation to the main content', async ({ page }) => {
  await page.goto('/guides');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page.getByRole('main')).toHaveAttribute('id', 'main-content');
  await expect(
    page
      .getByRole('navigation', { name: 'Main navigation', includeHidden: true })
      .getByRole('link', {
        name: 'Charging guides',
        includeHidden: true,
      }),
  ).toHaveAttribute('aria-current', 'page');
});

test('mobile navigation is a keyboard-accessible dismissible disclosure', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/explore');
  const trigger = page.getByRole('button', { name: /navigation/ });
  const menu = page.getByRole('navigation', { name: 'Mobile menu', includeHidden: true });
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeHidden();
  expect(await trigger.getAttribute('aria-controls')).toBe(await menu.getAttribute('id'));

  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Tab');
  const explore = menu.getByRole('link', { name: 'Find a charger' });
  await expect(explore).toBeFocused();
  await expect(explore).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await trigger.click();
  await expect(menu).toBeVisible();
  await page.getByRole('heading', { name: /A charging spot for every stop/ }).click();
  await expect(menu).toBeHidden();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await trigger.click();
  await menu.getByRole('link', { name: 'How it works' }).click();
  await expect(page).toHaveURL(/\/how-it-works$/);
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeHidden();
});

test('resizing to desktop closes mobile navigation without leaving focus hidden', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/guides');
  const trigger = page.getByRole('button', { name: /navigation/ });
  const menu = page.getByRole('navigation', { name: 'Mobile menu', includeHidden: true });
  await trigger.click();
  await menu.getByRole('link', { name: 'Charging guides' }).focus();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(menu).toBeHidden();
  await expect(page.getByRole('main')).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeHidden();
});
