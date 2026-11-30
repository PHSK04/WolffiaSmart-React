// Browser integration checks. Start the Vite server first; API checks mock all server writes.
const BASE_URL = process.env.BASE_URL || 'http://localhost:3011';
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({
    headless: true,
    ...(process.env.BROWSER_EXECUTABLE
      ? { executablePath: process.env.BROWSER_EXECUTABLE }
      : { channel: 'chrome' }),
  });
  const p = await b.newPage();
  const requests = [];
  const user = {
    id: 'qa-user',
    name: 'QA Farmer',
    email: 'qa@example.com',
    role: 'user',
    createdAt: Date.now(),
  };
  await p.route('**/api/**', async route => {
    const req = route.request(),
      url = new URL(req.url());
    requests.push({ path: url.pathname, method: req.method(), body: req.postDataJSON() });
    let payload = {};
    if (url.pathname.endsWith('/login')) payload = { token: 'qa-test-session', user };
    else if (url.pathname.endsWith('/devices/my'))
      payload = [
        { id: 1, device_id: 'qa-board', device_name: 'QA ESP32', is_primary: true, status: 'online' },
      ];
    else if (url.pathname.endsWith('/sensor-data'))
      payload = [
        {
          timestamp: new Date().toISOString(),
          device_id: 'qa-board',
          ph_value: 6.75,
          ec_value: 1.33,
          temp_c: 28.2,
          pump1_on: true,
          pump2_on: false,
          locked: false,
          lock_reported: true,
          server_now: new Date().toISOString(),
        },
      ];
    else if (url.pathname.endsWith('/health')) payload = { mqtt: { connected: true } };
    else if (url.pathname.includes('/crop-yields')) payload = [];
    else if (url.pathname.endsWith('/forgot-password'))
      payload = { message: 'If an account exists, a reset link has been sent' };
    else if (url.pathname.endsWith('/reset-password')) payload = { message: 'Password updated' };
    else if (url.pathname.startsWith('/api/users/')) payload = { user: { ...user, ...req.postDataJSON() } };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
  });
  await p.goto(`${BASE_URL}/`);
  await p.getByLabel('อีเมล', { exact: true }).fill('qa@example.com');
  await p.getByLabel('รหัสผ่าน', { exact: true }).fill('Test1234!');
  await p.getByRole('button', { name: 'เข้าสู่ระบบ →' }).click();
  await p.getByRole('button', { name: 'ไปที่แดชบอร์ด →' }).click();
  await p.locator('.wf-value').filter({ hasText: '28.2' }).waitFor();
  assert.equal(await p.evaluate(() => localStorage.getItem('active_device_id:qa-user')), 'qa-board');
  assert(requests.some(r => r.path === '/api/login' && r.body.email === 'qa@example.com'));
  await p.getByRole('navigation').getByRole('button', { name: 'รายงาน', exact: true }).click();
  await p.getByLabel('น้ำหนักที่เก็บได้ (kg)').fill('0.5');
  await p.getByRole('button', { name: 'บันทึกผลผลิต', exact: true }).click();
  await p.locator('td').filter({ hasText: '0.50 kg' }).waitFor();
  assert(
    requests.some(
      r =>
        r.path === '/api/crop-yields/me' &&
        r.method === 'POST' &&
        r.body.yield === 500 &&
        r.body.device_id === 'qa-board' &&
        r.body.temp === 28.2,
    ),
  );
  await p.getByRole('button', { name: 'โปรไฟล์ของฉัน', exact: true }).click();
  await p.getByLabel('ชื่อ', { exact: true }).fill('Edited');
  await p.getByRole('button', { name: 'บันทึกการเปลี่ยนแปลง' }).click();
  await p.getByRole('heading', { name: 'Edited Farmer' }).waitFor();
  assert(
    requests.some(
      r => r.path === '/api/users/qa-user' && r.method === 'PUT' && r.body.name === 'Edited Farmer',
    ),
  );
  await p.evaluate(() => {
    localStorage.clear();
  });
  await p.goto(`${BASE_URL}/#reset_token=test-reset-token`);
  await p.locator('[data-screen="reset"]').waitFor();
  assert.equal(new URL(p.url()).hash, '#reset');
  await p.getByLabel('รหัสผ่านใหม่', { exact: true }).fill('NewPassword123!');
  await p.getByLabel('ยืนยันรหัสผ่านใหม่', { exact: true }).fill('NewPassword123!');
  await p.getByRole('button', { name: 'บันทึกรหัสผ่านใหม่' }).click();
  await p.locator('[data-screen="reset-success"]').waitFor();
  assert(requests.some(r => r.path === '/api/reset-password' && r.body.token === 'test-reset-token'));
  await p.getByRole('button', { name: 'ไปหน้าเข้าสู่ระบบ' }).click();
  await p.getByRole('button', { name: 'ลืมรหัสผ่าน?' }).click();
  await p.getByLabel('อีเมล', { exact: true }).fill('qa@example.com');
  await p.getByRole('button', { name: 'ส่งลิงก์ตั้งรหัสผ่าน' }).click();
  await p.getByRole('status').filter({ hasText: 'หากอีเมลนี้มีบัญชีอยู่' }).waitFor();
  assert(requests.some(r => r.path === '/api/forgot-password' && r.body.email === 'qa@example.com'));
  console.log(
    'PASS: mocked API login, active device, real telemetry, grams/kg harvest mapping, profile update, hash reset-token link, password reset, recovery email. No real API writes.',
  );
  await b.close();
})();
