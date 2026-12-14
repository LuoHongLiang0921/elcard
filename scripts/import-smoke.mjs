import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const url = process.env.ELCARD_URL ?? 'http://127.0.0.1:5173/';
const testImage = path.join(os.tmpdir(), 'elcard-import-smoke.png');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().includes('favicon')) {
    errors.push(message.text());
  }
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(600);

const dataUrl = await page.evaluate(() => {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 1600;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeRect(90, 90, 1020, 1420);
  ctx.strokeRect(300, 650, 600, 520);
  ctx.beginPath();
  ctx.arc(600, 380, 160, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(300, 650);
  ctx.lineTo(600, 380);
  ctx.lineTo(900, 650);
  ctx.stroke();
  return canvas.toDataURL('image/png');
});
fs.writeFileSync(testImage, Buffer.from(dataUrl.split(',')[1], 'base64'));

const alphaCount = () =>
  page.evaluate(() => {
    const canvas = document.querySelector('.paint-layer');
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
    return count;
  });

console.log('✓ 生成测试线稿');

await page.getByRole('button', { name: '导入画卡' }).click();
await page.locator('input[type=file]').setInputFiles(testImage);
await page.locator('.import-preview-card img').waitFor({ state: 'visible', timeout: 10000 });
await page.locator('.import-settings .field input').fill('导入测试卡');
await page.getByRole('button', { name: '导入并开始创作' }).click();
await page.waitForTimeout(1200);
assert.equal(await page.locator('.studio-title h1').textContent(), '导入测试卡');
assert.equal(await page.locator('.paper').evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(251, 246, 234)');
console.log('✓ 导入画卡并进入创作台');

const box = await page.locator('.paper').boundingBox();
await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.55, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(400);
assert.ok((await alphaCount()) > 0, '导入画卡上应能绘制');
await page.getByRole('button', { name: '保存版本' }).click();
await page.locator('.modal').getByRole('button', { name: '保存', exact: true }).click();
await page.waitForTimeout(700);
assert.equal(await page.locator('.version-item').count(), 1);
console.log('✓ 在导入画卡上绘制并保存版本');

await page.getByRole('button', { name: '返回画卡库' }).click();
await page.waitForTimeout(800);
assert.equal(await page.locator('.card-tile').count(), 3);
assert.equal(await page.locator('.card-import-badge').count(), 1);
console.log('✓ 首页出现导入画卡');

await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(900);
assert.equal(await page.locator('.card-tile').count(), 3, '刷新后导入画卡应保留');
await page.locator('.card-cell').filter({ hasText: '导入测试卡' }).locator('.card-tile').click();
await page.waitForTimeout(1000);
assert.equal(await page.locator('.studio-title h1').textContent(), '导入测试卡');
assert.equal(await page.locator('.version-item').count(), 1);
console.log('✓ 刷新后画卡与版本仍在');

await page.getByRole('button', { name: '返回画卡库' }).click();
await page.waitForTimeout(700);
const cell = page.locator('.card-cell').filter({ hasText: '导入测试卡' });
await cell.hover();
await cell.locator('.card-action.danger').click();
await page.getByRole('dialog').filter({ hasText: '移除这张画卡' }).waitFor({ state: 'visible' });
await page.getByRole('button', { name: '移除画卡', exact: true }).click();
await page.waitForTimeout(700);
assert.equal(await page.locator('.card-tile').count(), 2);
console.log('✓ 移除导入画卡');

const dbState = await page.evaluate(async () => {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('elcard');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const stores = ['cards', 'artworks', 'versions', 'drafts'];
  const tx = db.transaction(stores, 'readonly');
  const counts = {};
  for (const name of stores) {
    counts[name] = await new Promise((resolve, reject) => {
      const request = tx.objectStore(name).count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  db.close();
  return counts;
});
assert.equal(dbState.cards, 0, '画卡记录应被删除');
assert.equal(dbState.artworks, 0, '作品记录应被删除');
assert.equal(dbState.versions, 0, '版本记录应被删除');
assert.equal(dbState.drafts, 0, '草稿记录应被删除');
console.log('✓ 删除后清理画卡、作品、版本与草稿');

assert.deepEqual(errors, [], `页面出现错误: ${errors.join(' | ')}`);
console.log('\n导入链路全部通过');
await browser.close();
