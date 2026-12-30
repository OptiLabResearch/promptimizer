import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

for (const width of [375, 1280]) {
  test('Engine v2 settings, refinement and comparison at ' + width, async ({ page }) => {
    const errors: string[] = [];
    const calls: any[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/*', async route => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (new URL(req.url()).hostname !== 'localhost') return route.fulfill({ status:204 });
      if (path === '/') return route.fulfill({ contentType:'text/html', body:readFileSync('public/index.html') });
      if (/^\/vendor\/[\w.-]+$/.test(path)) return route.fulfill({ path:'public' + path });
      if (req.method() !== 'POST' || !path.startsWith('/api/optimize-prompt')) return route.fulfill({ json:{ ok:true, model:'fixture' } });
      calls.push(req.postDataJSON());
      const result = {ok:true, optimized_prompt:'Review the patch.', explanation:'Clear objective', health:'Check scope', missing_context:'Which branch?', model:'fixture'};
      if (path.endsWith('/stream')) return route.fulfill({contentType:'text/event-stream', body:'event: done\ndata: '+JSON.stringify(result)+'\n\n'});
      if (path.endsWith('/test')) return route.fulfill({json:{ok:true, model:'chosen', original_output:'A', optimized_output:'B', original_truncated:true}});
      return route.fulfill({json:{...result, optimized_prompt:'Review only the patch.', review:'kept'}});
    });
    await page.goto('http://localhost/');
    await page.locator('#optionsToggle').click();
    await page.locator('#intendedUse').selectOption('coding');
    await page.locator('[data-technique="verify"]').check();
    await page.locator('#healthCheck').check();
    await page.locator('#rawPrompt').fill('Review patch');
    await page.locator('#optimizeBtn').click();
    await expect(page.locator('#prettyView')).toContainText('Review the patch.');
    await expect(page.locator('#engineFeedback')).toContainText('Which branch?');
    await page.locator('#engineFeedback summary').last().click();
    await expect(page.locator('#engineFeedback')).toContainText('Check scope');
    await page.locator('#intendedUse').selectOption('chat');
    await page.locator('#devMenuBtn').click();
    await page.locator('#refineBtn').click();
    await page.locator('#refineInput').fill('Only the patch');
    await page.locator('#refineSubmitBtn').click();
    await expect(page.locator('#prettyView')).toContainText('Review only the patch.');
    expect(calls[1]).toMatchObject({intended_use:'coding', health:true, techniques:['verify'], previous_prompt:'Review the patch.'});
    await page.locator('#devMenuBtn').click();
    await page.locator('#testBenchBtn').click();
    await page.locator('#benchModel').selectOption('google/gemini-3.5-flash');
    await page.locator('#benchRun').click();
    await expect(page.locator('#benchBodyA')).toContainText('Output truncated');
    await page.locator('#benchTie').click();
    await expect(page.locator('#benchTie')).toHaveAttribute('aria-pressed','true');
    expect(calls[2]).toMatchObject({provider:'google', model:'gemini-3.5-flash', max_tokens:4000});
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('promptimizerLibrary') || '[]')[0]);
    expect(saved.test).toMatchObject({winner:'tie',model:'chosen',original_truncated:true});
    expect(saved.options.intendedUse).toBe('coding');
    await page.locator('#benchClose').click();
    if (width > 900) {
      await page.locator('#historyBtn').click();
      await page.locator('.history-btn-primary').first().click();
      await expect(page.locator('#intendedUse')).toHaveValue('coding');
      await expect(page.locator('#healthCheck')).toBeChecked();
    }
    await page.locator('[data-group="quality"] [data-value="deep"]').click();
    await page.locator('#optimizeBtn').click();
    await expect(page.locator('#engineFeedback')).toContainText('Deep review kept');
    expect(calls.at(-1)).toMatchObject({depth:'deep'});
    if (width <= 900) await page.getByRole('button', { name: 'Open menu' }).click();
    const picker = page.locator(width <= 900 ? '.mobile-menu-appearance wt-appearance-picker' : '.topbar-actions wt-appearance-picker');
    await picker.getByRole('button', { name: 'Appearance', exact: true }).click();
    const darkMode = picker.getByRole('radio', { name: 'Dark', exact: true });
    await darkMode.click();
    await expect(darkMode).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-resolved-mode', 'dark');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('promptimizer:preferences') || '{}').mode)).toBe('dark');
    await picker.getByRole('button', { name: 'Close appearance settings' }).click();
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
