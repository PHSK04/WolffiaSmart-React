# WolffiaSmart

React + TypeScript implementation of the active flows in [the supplied Figma file](https://www.figma.com/design/zDOjo3rv4ZGcGp4Y3HXQkM/new?node-id=0-1).

Run `npm run dev:web -- --port 3011` and open:

- `/`: the new login and authenticated application.
- `/?preview=1#overview`: interactive sample data; change screens with the menu or the `#page` hash. No hardware commands or account writes occur in this mode.
- `/?legacy=1`: the existing GreenCrop application, retained for access to features outside this Figma file.

## Design coverage

| Figma nodes                                | React implementation                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| 19:379, 19:438, 54:1472                    | Login, inline error, success                                           |
| 19:496, 38:1167, 38:1380, 38:1553, 38:1753 | Registration, duplicate email, email verification, farm setup, welcome |
| 19:570, 20:494, 20:567, 20:648             | Recovery email, OTP, new password, success                             |
| 11:3                                       | Camera illustration, sensor cards, control panel                       |
| 14:48, 14:253, 14:458                      | Temperature, EC, pH: 24 h/7 d/30 d or custom chart period, thresholds  |
| 15:184                                     | Devices, refresh, device details; existing pairing API                 |
| 21:628                                     | Profile, image selection, password recovery, login history, logout     |
| 21:869, 76:1606, 76:1796, 76:1986, 76:2176 | Notifications and all category/unread filters                          |
| 22:786 (redesigned)                        | Reports and analysis: alerts, monthly averages, daily trend, PDF       |
| P4 · ผลผลิต                                | Harvest entry, monthly summary, history, CSV/PDF download with photos  |
| 20:685, 20:719                             | Network error and idle session dialog                                  |
| 71:1660, 71:1679                           | Dosing and logout confirmation dialogs                                 |
| 71:1578–71:1647                            | Success toasts after corresponding actions                             |
| 78:2076, 78:2232                           | Existing date/time picker components in the harvest form               |

Frames in the Figma section labelled “งานเดิม (ก่อนปรับดีไซน์)” and component-library presentation boards are reference material, not additional product routes. Shared controls implement their behaviors in the current screens.

## Existing services and practical limits

- Authentication, profile updates, paired devices, telemetry and device commands reuse existing services and `MachineProvider`. Hardware controls remain disabled while offline or interlocked. The user must confirm dosing.
- When the board runs `firmware/greencrop_cabinet_web`, its payload carries `mode`/`state`/`fault` (kept in `raw_payload`). The control panel then mirrors the pump cabinet read-only (`CabinetPanel.tsx`): mode, pump, tank 1/2 float switches, alarm, STOP and FAULT. Without those fields the original pump/dosing controls remain. The board needs only `DEVICE_ID`: it publishes to the shared `public` tenant, and the backend returns those rows only to the account that paired the device, so the web accepts them alongside the account's own rows.
- Password recovery preserves the server's signed email-link flow (`#reset_token=…`). The token is removed from the address bar and kept in React memory. The OTP flow from Figma is available in preview; this change does not add email delivery or a production OTP-verification backend. Production registration uses the existing registration endpoint.
- Camera imagery is the exported Figma illustration and is labelled as an illustration in live mode. A camera-stream endpoint is not present in the existing API. Sample water levels and fixed farm counts appear only in preview; live mode shows unavailable values as `—`.
- Local notification preferences, thresholds, phone number, and farm setup use account-scoped browser storage. They do not reconfigure ESP32 firmware or send push notifications.
- Mock-up stage: the harvest and reports pages use repeatable sample data from `sampleData.ts` and are labelled ข้อมูลจำลอง; harvest saves stay in the page and are not sent to the API. Sensor trend charts plot the board's readings and fall back to labelled sample data when the chosen period has none. PDF exports use pdf-lib's built-in Helvetica (Latin text only, so PDFs are in English). The reports PDF reuses the project's PDF utility; the harvest PDF (`harvestPdf.ts`) lists each round with its photo, and sample rounds use the page's bowl photo.
- All raster/SVG assets are local Figma exports under `assets/`, referenced from `designAssets.ts`; no expiring asset URLs are used at runtime. SVG dimensions are retained. Charts use Recharts. The harvest photo is cropped from the P4 design screenshot because the Figma file was not accessible.

## Verification

`npm run build` checks TypeScript and the production bundle.

With Playwright installed or `PLAYWRIGHT_MODULE` pointing to its package, run:

```sh
node scripts/tests/wolffia-figma.cjs
node scripts/tests/wolffia-api.cjs
```

Optional environment variables: `BASE_URL` (defaults to `http://localhost:3011`) and `BROWSER_EXECUTABLE` (otherwise uses installed Chrome). The first script checks 24 routes/states at 1280px and 390px, images, overflow, navigation and interactive flows, and writes screenshots under `/tmp/wolffia-qa`. The second verifies API payloads with mocked responses; it does not write to a real server.
