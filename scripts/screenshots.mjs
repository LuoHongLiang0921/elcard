import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
const page = await context.newPage();
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1300);
await page.screenshot({ path: 'docs/screenshots/gallery.png', fullPage: true });

await page.locator('.card-tile').first().click();
await page.waitForTimeout(900);

const paper = await page.locator('.paper').boundingBox();
const toPage = (x, y) => ({
  x: paper.x + (x / 900) * paper.width,
  y: paper.y + (y / 1200) * paper.height,
});

async function setSize(value) {
  await page.locator('input[aria-label="笔刷大小"]').evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
  await page.waitForTimeout(120);
}

async function pick(index) {
  await page.locator('.swatch').nth(index).click();
  await page.waitForTimeout(60);
}

async function arc(radius, fromDeg, toDeg, colorIndex) {
  await pick(colorIndex);
  const steps = 12;
  const start = toPage(
    450 + Math.cos((fromDeg * Math.PI) / 180) * radius,
    600 + Math.sin((fromDeg * Math.PI) / 180) * radius,
  );
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    const angle = ((fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI) / 180;
    const p = toPage(450 + Math.cos(angle) * radius, 600 + Math.sin(angle) * radius);
    await page.mouse.move(p.x, p.y);
  }
  await page.mouse.up();
  await page.waitForTimeout(40);
}

await setSize(40);
const deep = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
const light = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23];
for (let i = 0; i < 12; i += 1) {
  const start = -90 + i * 30 + 2;
  const end = -90 + (i + 1) * 30 - 2;
  await arc(258, start, end, deep[i]);
}
for (let i = 0; i < 12; i += 1) {
  const start = -90 + i * 30 + 2;
  const end = -90 + (i + 1) * 30 - 2;
  await arc(175, start, end, light[i]);
}
// 用块涂把圆心整块填色，顺便展示二期工具
await page.getByRole('button', { name: '块涂', exact: true }).click();
await pick(0);
const center = toPage(450, 600);
await page.mouse.click(center.x, center.y);
await page.mouse.move(10, 10);
await page.waitForTimeout(700);

await page.screenshot({ path: 'docs/screenshots/studio.png' });

await page.getByRole('button', { name: '保存版本' }).click();
await page.waitForTimeout(250);
await page.locator('.modal').getByRole('button', { name: '保存', exact: true }).click();
await page.waitForTimeout(700);

// 第二版加一点细节
await page.getByRole('button', { name: '画笔', exact: true }).click();
await setSize(16);
await pick(24);
for (let i = 0; i < 6; i += 1) {
  const angle = (-90 + i * 60) * (Math.PI / 180);
  const from = toPage(450 + Math.cos(angle) * 60, 600 + Math.sin(angle) * 60);
  const to = toPage(450 + Math.cos(angle) * 120, 600 + Math.sin(angle) * 120);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(50);
}
await page.getByRole('button', { name: '保存版本' }).click();
await page.waitForTimeout(250);
await page.locator('.modal').getByRole('button', { name: '保存', exact: true }).click();
await page.waitForTimeout(900);
await page.mouse.move(10, 10);
await page.waitForTimeout(300);
await page.screenshot({ path: 'docs/screenshots/versions.png' });

// 缩放展示
for (let i = 0; i < 3; i += 1) {
  await page.getByRole('button', { name: '放大画卡' }).click();
}
await page.mouse.move(10, 10);
await page.waitForTimeout(500);
await page.screenshot({ path: 'docs/screenshots/zoom.png' });
await page.locator('.zoom-value').click();
await page.waitForTimeout(300);

// 移动端
const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const mobile = await mobileContext.newPage();
await mobile.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await mobile.waitForTimeout(1000);
await mobile.locator('.card-tile').nth(1).click();
await mobile.waitForTimeout(800);
const mbox = await mobile.locator('.paper').boundingBox();
const mToPage = (x, y) => ({
  x: mbox.x + (x / 900) * mbox.width,
  y: mbox.y + (y / 1200) * mbox.height,
});
async function mStroke(x1, y1, x2, y2, colorIndex) {
  await mobile.locator('.swatch').nth(colorIndex).tap();
  const a = mToPage(x1, y1);
  const b = mToPage(x2, y2);
  await mobile.mouse.move(a.x, a.y);
  await mobile.mouse.down();
  await mobile.mouse.move(b.x, b.y, { steps: 10 });
  await mobile.mouse.up();
  await mobile.waitForTimeout(100);
}
await mobile.locator('input[aria-label="笔刷大小"]').evaluate((el) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, '34');
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await mStroke(150, 300, 750, 300, 0);
await mStroke(750, 300, 750, 900, 2);
await mStroke(750, 900, 150, 900, 4);
await mStroke(150, 900, 150, 300, 6);
await mStroke(260, 420, 640, 420, 9);
await mStroke(640, 420, 640, 780, 12);
await mStroke(640, 780, 260, 780, 15);
await mStroke(260, 780, 260, 420, 18);

// 移动端块涂中心
await mobile.getByRole('button', { name: '块涂', exact: true }).tap();
await mobile.locator('.swatch').nth(0).tap();
const mcenter = mToPage(450, 600);
await mobile.mouse.click(mcenter.x, mcenter.y);
await mobile.waitForTimeout(600);
await mobile.evaluate(() => {
  const panel = document.querySelector('.palette-panel');
  if (panel) panel.scrollTop = 0;
});
await mobile.mouse.move(5, 5);
await mobile.waitForTimeout(500);
await mobile.screenshot({ path: 'docs/screenshots/mobile.png' });

await browser.close();
