import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const url = process.env.ELCARD_URL ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });

const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().includes('favicon')) {
    errors.push(message.text());
  }
});

const alphaCount = () =>
  page.evaluate(() => {
    const canvas = document.querySelector('.paint-layer');
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
    return count;
  });

const paperBox = async () => page.locator('.paper').boundingBox();
const drawLine = async (x1, y1, x2, y2) => {
  const box = await paperBox();
  const from = { x: box.x + (x1 / 900) * box.width, y: box.y + (y1 / 1200) * box.height };
  const to = { x: box.x + (x2 / 900) * box.width, y: box.y + (y2 / 1200) * box.height };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 14 });
  await page.mouse.up();
  await page.waitForTimeout(250);
};

await page.goto(`${url}#/card/circle-garden`, { waitUntil: 'networkidle' });
await page.locator('.loading-veil').waitFor({ state: 'detached', timeout: 10000 });

await drawLine(300, 450, 600, 750);
assert.ok((await alphaCount()) > 0, '绘制后应出现像素');
const firstAlpha = await alphaCount();
console.log('✓ 绘制');

await page.getByRole('button', { name: '撤销' }).click();
await page.waitForTimeout(300);
assert.equal(await alphaCount(), 0, '撤销后应回到空白');
await page.getByRole('button', { name: '重做' }).click();
await page.waitForTimeout(300);
assert.ok((await alphaCount()) > 0, '重做后应恢复像素');
console.log('✓ 撤销 / 重做');

await page.getByRole('button', { name: '保存版本' }).click();
await page.locator('.modal').getByRole('button', { name: '保存', exact: true }).click();
await page.waitForTimeout(700);
assert.equal(await page.locator('.version-item').count(), 1, '应有 1 个版本');
assert.match(await page.locator('.toast').textContent(), /已保存/);
console.log('✓ 保存 v1');

await drawLine(300, 800, 600, 800);
await page.locator('.version-item').last().getByRole('button', { name: '继续创作' }).click();
await page.waitForTimeout(350);
assert.ok(await page.getByRole('dialog').filter({ hasText: '回到这个版本' }).isVisible(), '有未保存改动时应二次确认');
await page.getByRole('button', { name: '先保存并恢复' }).click();
await page.waitForTimeout(900);
assert.equal(await page.locator('.version-item').count(), 2, '应自动保留当前稿');
assert.equal(await page.locator('.version-item.current strong').textContent(), 'v1');
assert.ok(Math.abs((await alphaCount()) - firstAlpha) < firstAlpha * 0.02, '恢复后像素应与 v1 一致');
console.log('✓ 未保存确认 / 保存并恢复');

await drawLine(450, 300, 450, 900);
await page.getByRole('button', { name: '保存版本' }).click();
await page.locator('.modal').getByRole('button', { name: '保存', exact: true }).click();
await page.waitForTimeout(800);
const newest = page.locator('.version-item').first();
assert.match((await newest.textContent()).replace(/\s+/g, ' '), /基于 v1/);
console.log('✓ 版本分支（v3 基于 v1）');

// 缩放：125%，纸张应明显变大
const baseBox = await paperBox();
await page.getByRole('button', { name: '放大画卡' }).click();
await page.waitForTimeout(300);
assert.equal(await page.locator('.zoom-value').textContent(), '125%');
const zoomBox = await paperBox();
assert.ok(zoomBox.width > baseBox.width + 10, '放大后画纸应变大');
console.log('✓ 画卡放大');

// 放大状态下块涂圆心，再撤销 / 重做
const alphaBeforeFill = await alphaCount();
const zoomCenterX = zoomBox.x + zoomBox.width / 2;
const zoomCenterY = zoomBox.y + zoomBox.height / 2;
await page.getByRole('button', { name: '块涂', exact: true }).click();
await page.mouse.click(zoomCenterX, zoomCenterY);
await page.waitForTimeout(500);
const alphaAfterFill = await alphaCount();
assert.ok(alphaAfterFill > alphaBeforeFill + 8000, '块涂应增加一整块颜色');
await page.getByRole('button', { name: '撤销' }).click();
await page.waitForTimeout(400);
assert.ok(Math.abs((await alphaCount()) - alphaBeforeFill) < alphaBeforeFill * 0.02, '撤销块涂应恢复');
await page.getByRole('button', { name: '重做' }).click();
await page.waitForTimeout(500);
assert.ok(Math.abs((await alphaCount()) - alphaAfterFill) < alphaAfterFill * 0.02, '重做块涂应恢复');
console.log('✓ 块涂 / 撤销 / 重做');

await page.locator('.zoom-value').click();
await page.waitForTimeout(300);
assert.equal(await page.locator('.zoom-value').textContent(), '100%', '点击百分比应回到 100%');

// 保存含块涂的 v4
await page.getByRole('button', { name: '保存版本' }).click();
await page.locator('.modal').getByRole('button', { name: '保存', exact: true }).click();
await page.waitForTimeout(800);
assert.equal(await page.locator('.version-item').count(), 4, '应保存第 4 个版本');
console.log('✓ 保存含块涂的 v4');

const downloadPromise = page.waitForEvent('download');
await page.getByRole('button', { name: '导出 PNG' }).click();
const download = await downloadPromise;
const exported = path.join(os.tmpdir(), 'elcard-smoke-export.png');
await download.saveAs(exported);
const header = fs.readFileSync(exported).subarray(0, 24);
assert.equal(header.toString('ascii', 1, 4), 'PNG');
assert.equal(header.readUInt32BE(16), 1800);
assert.equal(header.readUInt32BE(20), 2400);
console.log('✓ 导出 1800×2400 PNG');

await page.reload({ waitUntil: 'networkidle' });
await page.locator('.loading-veil').waitFor({ state: 'detached', timeout: 10000 });
assert.equal(await page.locator('.version-item').count(), 4, '刷新后版本应保留');
assert.ok((await alphaCount()) > 0, '刷新后草稿应恢复');
assert.equal(await page.locator('.version-item.current strong').textContent(), 'v4');
console.log('✓ 刷新恢复草稿与版本');

assert.deepEqual(errors, [], `页面出现错误: ${errors.join(' | ')}`);
console.log('\n全部通过');
await browser.close();
