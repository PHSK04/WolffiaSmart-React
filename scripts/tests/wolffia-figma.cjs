// Browser integration checks. Start the Vite server first; API checks mock all server writes.
const BASE_URL = process.env.BASE_URL || 'http://localhost:3011';
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('fs');
const assert = require('node:assert/strict');
(async () => {
  fs.mkdirSync('/tmp/wolffia-qa', { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.BROWSER_EXECUTABLE
      ? { executablePath: process.env.BROWSER_EXECUTABLE }
      : { channel: 'chrome' }),
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 832 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const scenes = [
    'login',
    'login-error',
    'login-success',
    'register',
    'register-error',
    'register-otp',
    'farm',
    'welcome',
    'forgot',
    'otp',
    'reset',
    'reset-success',
    'overview',
    'temperature',
    'ec',
    'ph',
    'devices',
    'profile',
    'notifications',
    'reports',
    'network',
    'session',
    'confirm-dose',
    'confirm-logout',
  ];
  const audit = [];
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 1280 ? 832 : 844 });
    for (const scene of scenes) {
      await page.goto(`${BASE_URL}/?preview=1#${scene}`);
      await page.locator('.wolffia').first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600);
      const info = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        broken: [...document.querySelectorAll('img')]
          .filter(i => !i.complete || !i.naturalWidth)
          .map(i => i.src),
        height: document.documentElement.scrollHeight,
      }));
      audit.push({ width, scene, ...info });
      if (
        [
          'login',
          'overview',
          'temperature',
          'ec',
          'ph',
          'devices',
          'profile',
          'notifications',
          'reports',
          'register',
          'farm',
        ].includes(scene)
      )
        await page.screenshot({ path: `/tmp/wolffia-qa/${width}-${scene}.png`, fullPage: true });
    }
  }
  console.log(
    JSON.stringify(
      { errors, issues: audit.filter(a => a.overflow || a.broken.length), screens: audit.length },
      null,
      2,
    ),
  );
  fs.writeFileSync('/tmp/wolffia-qa/audit.json', JSON.stringify(audit, null, 2));
  await page.setViewportSize({ width: 1280, height: 832 });
  await page.goto(`${BASE_URL}/?preview=1#overview`);
  await page.getByRole('button', { name: 'สั่งเติมสารละลายทันที' }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('button', { name: 'ยกเลิก', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'สั่งเติมสารละลายทันที' }).click();
  await page.getByRole('button', { name: 'ยืนยันเติมสารละลาย', exact: true }).click();
  assert.equal(
    await page.getByRole('switch', { name: 'ระบบเติมสารละลาย', exact: true }).getAttribute('data-state'),
    'checked',
  );
  await page.getByRole('navigation').getByRole('button', { name: 'อุณหภูมิ', exact: true }).click();
  assert.match(page.url(), /#temperature/);
  await page.getByLabel('ต่ำสุด', { exact: true }).fill('31');
  await page.getByRole('button', { name: 'บันทึกการตั้งค่า', exact: true }).click();
  await page.getByRole('alert').waitFor();
  await page.getByLabel('ต่ำสุด', { exact: true }).fill('24');
  await page.getByRole('button', { name: 'บันทึกการตั้งค่า', exact: true }).click();
  assert.match(
    await page.evaluate(() => localStorage.getItem('wolffia-thresholds:preview:temperature')),
    /24/,
  );
  await page.goto(`${BASE_URL}/?preview=1#notifications`);
  await page.getByRole('button', { name: 'ยังไม่อ่าน' }).click();
  assert.equal(await page.locator('.wf-notification').count(), 3);
  await page.getByRole('button', { name: 'ทำเครื่องหมายว่าอ่านแล้วทั้งหมด' }).click();
  assert.equal(await page.locator('.wf-notification').count(), 0);
  await page.goto(`${BASE_URL}/?preview=1#reports`);
  await page.getByLabel('น้ำหนักที่เก็บได้ (kg)').fill('1.25');
  await page.getByRole('button', { name: 'บันทึกผลผลิต', exact: true }).click();
  await page.locator('td').filter({ hasText: '1.25 kg' }).waitFor();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'ส่งออกรายงาน PDF' }).click();
  const file = await download;
  assert.equal(file.suggestedFilename(), 'wolffia-2026-10.pdf');
  await page.getByRole('button', { name: 'วันที่เก็บเกี่ยว', exact: true }).click();
  await page.getByRole('button', { name: 'วันนี้', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'เวลาเก็บเกี่ยว', exact: true }).click();
  await page.getByRole('button', { name: 'ตอนนี้', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.goto(`${BASE_URL}/?preview=1#register`);
  await page.getByLabel('ชื่อ', { exact: true }).fill('ทดสอบ');
  await page.getByLabel('นามสกุล', { exact: true }).fill('ระบบ');
  await page.getByLabel('อีเมล', { exact: true }).fill('test@example.com');
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill('Test1234!');
  await page.getByLabel('ยืนยันรหัสผ่าน', { exact: true }).fill('Test1234!');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'สร้างบัญชี →' }).click();
  assert.match(page.url(), /#register-otp/);
  for (let i = 0; i < 6; i++) await page.getByLabel(`รหัส OTP หลักที่ ${i + 1}`).fill(String(i));
  await page.getByRole('button', { name: 'ยืนยันอีเมล →' }).click();
  assert.match(page.url(), /#farm/);
  await page.getByRole('button', { name: 'เสร็จสิ้นการสมัคร →' }).click();
  assert.match(page.url(), /#welcome/);
  await page.getByRole('button', { name: 'ไปที่แดชบอร์ด →' }).click();
  assert.match(page.url(), /#overview/);
  await page.goto(`${BASE_URL}/#reports`);
  await page.locator('[data-screen="login"]').waitFor();
  console.log(
    'PASS: navigation, modal cancel/confirm, threshold validation/persistence, notifications, harvest, PDF, date/time pickers, registration, auth guard',
  );
  await browser.close();
  assert.equal(errors.length, 0);
  assert.equal(audit.filter(a => a.overflow || a.broken.length).length, 0);
})();
