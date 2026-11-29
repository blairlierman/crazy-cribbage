import { expect, test } from '@playwright/test';

test('spins the wheel after the board preview and for the next hand', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?twoHandE2EScenario=wheel_of_fortune&twoHandE2EDisableBoardModal=1');
  await page.getByRole('button', { name: 'Start Twin Hands Run' }).click();
  await page
    .getByRole('button', { name: / of (clubs|diamonds|hearts|spades)$/ })
    .first()
    .click();
  await page
    .getByRole('button', { name: /^Choose .+:/ })
    .first()
    .click();

  await expect(page.getByText('Round Board Preview')).toBeVisible();
  await expect(page.getByText('Spinning for hand 1')).not.toBeVisible();
  await page.getByRole('button', { name: 'Continue to Play' }).click();
  await expect(page.getByText('Spinning for hand 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).not.toBeVisible();
  const wheel = page.getByLabel('Wheel of Fortune options');
  await expect(wheel.locator('svg').first().locator('path')).toHaveCount(6);
  await expect(
    page.getByText('Lucky Fifteens — +1 per fifteen (max 3)', { exact: true }),
  ).toBeVisible();
  const arrowRotation = await wheel
    .locator('svg')
    .nth(1)
    .evaluate((svg) => {
      const matrix = new DOMMatrix(getComputedStyle(svg.parentElement!).transform);
      return { cos: matrix.a, sin: matrix.b };
    });
  expect(arrowRotation.cos).toBeCloseTo(-0.5, 2);
  expect(arrowRotation.sin).toBeCloseTo(-Math.sqrt(3) / 2, 2);
  await expect(page.getByText(/P\+ · Lucky Pairs/)).toBeVisible();
  await expect(page.getByText(/15- · Unlucky Fifteens/)).toBeVisible();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();

  const ability = page.getByRole('button', {
    name: /Wheel of Fortune:.*Current effect: Lucky Fifteens/,
  });
  await expect(ability).toBeVisible();
  await expect(ability.getByText('Lucky Fifteens — +1 per fifteen (max 3)')).toBeVisible();
  await expect(page.getByText('Halfway Reward')).toBeVisible();
  await page
    .getByRole('button', { name: / of (clubs|diamonds|hearts|spades)$/ })
    .first()
    .click();
  await page
    .getByRole('button', { name: /^Choose .+:/ })
    .first()
    .click();
  await expect(page.getByText('Hand Results')).toBeVisible();
  await page.evaluate(() => {
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        const nodes = [mutation.target, ...Array.from(mutation.addedNodes)];
        if (nodes.some((node) => node.textContent?.includes('The round ended during pegging at'))) {
          document.documentElement.dataset.unexpectedPeggingResult = 'true';
        }
      }
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
  });
  await page.getByText('Next Hand →').click();

  await expect(page.getByText('Spinning for hand 2')).toBeVisible();
  await expect(page.getByText('Hand Results')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(
    page.getByRole('button', { name: /Wheel of Fortune:.*Current effect:/ }),
  ).toBeVisible();
  await expect(page.getByText('Spinning for hand 2')).not.toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-unexpected-pegging-result', 'true');
});

test('Classic presents the spin before play and keeps the effect beside its ability icon', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/?classicE2EScenario=wheel_of_fortune');
  await page.getByRole('button', { name: 'Start Classic Run' }).click();
  await page
    .getByRole('button', { name: / of (clubs|diamonds|hearts|spades)$/ })
    .first()
    .click();
  await page
    .getByRole('button', { name: /^Choose .+:/ })
    .first()
    .click();

  await expect(page.getByText('Spinning for hand 1')).toBeVisible();
  const continueButton = page.getByRole('button', { name: 'Continue', exact: true });
  await expect(continueButton).toBeVisible();
  const result = await page
    .locator(
      'text=/^(Good Fortune|Hard Times|Lucky Pairs|Broken Pairs|Lucky Fifteens|Unlucky Fifteens) —/',
    )
    .first()
    .textContent();
  expect(result).toBeTruthy();
  await continueButton.click();
  const ability = page.getByRole('button', { name: /Wheel of Fortune:.*Current effect:/ });
  await expect(ability).toBeVisible();
  await expect(ability).toContainText(result!);
  await expect(page.getByText('Spinning for hand 1')).not.toBeVisible();
});
