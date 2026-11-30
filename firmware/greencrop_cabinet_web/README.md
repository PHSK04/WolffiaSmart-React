# เฟิร์มแวร์ตู้ปั๊ม + ส่งค่าขึ้นเว็บ (greencrop_cabinet_web)

ตู้ทำงานเหมือนเดิมทุกอย่าง (MANUAL/AUTO, START/STOP, ลูกลอยถัง 1/2, ปั๊ม, ไฟ, LCD, FAULT) ส่วนที่เพิ่มมาส่งค่าขึ้นเว็บ WolffiaSmart ผ่าน HiveMQ อย่างเดียว เว็บสั่งงานตู้ไม่ได้

## ตั้งค่าก่อนอัปโหลด

1. แก้บรรทัดบนสุดของ `greencrop_cabinet_web.ino`:
   - `WIFI_SSID`, `WIFI_PASSWORD`
   - `MQTT_PASSWORD` (รหัส HiveMQ ของ `GreenCropnat`)
   - `DEVICE_ID` รหัสเครื่อง ตัวพิมพ์ใหญ่ เช่น `GREENCROP01`
2. ไลบรารี: LiquidCrystal_I2C, OneWire, DallasTemperature, PubSubClient
3. บอร์ด ESP32 Dev Module (ทดสอบ compile แล้วกับ esp32 core 3.3.11)
4. อัปโหลด แล้วที่เว็บ [WolffiaSmart](https://phsk04.github.io/WolffiaSmart/) ไปหน้า **อุปกรณ์ → เพิ่มอุปกรณ์**
   - รหัสอุปกรณ์: ตรงกับ `DEVICE_ID`
   - รหัสจับคู่: ตั้งเองได้
   - ถ้าขึ้น "Device already claimed by another account" แปลว่ารหัสนี้มีบัญชีอื่นจับคู่ไว้แล้ว ให้ล็อกอินบัญชีนั้น หรือเปลี่ยน `DEVICE_ID` เป็นรหัสใหม่

Serial Monitor (115200) จะขึ้น `WEB: topic tenants/public/devices/<DEVICE_ID>/sensors` และ `WEB: MQTT connected` เมื่อต่อสำเร็จ

## สิ่งที่เปลี่ยนจาก greencrop_web_telemetry.ino

- โค้ดควบคุมตู้ `setup()` และ `loop()` เหมือนเดิมทุกบรรทัด เปลี่ยนเฉพาะส่วน WEB TELEMETRY
- WiFi/MQTT ย้ายไปทำงานใน task แยกบน core 0 ของเดิมรอ WiFi สูงสุด 15 วินาทีทุกรอบ `loop()` ตอนเน็ตหลุด ซึ่งระหว่างนั้นปุ่ม STOP ลูกลอย และตัวตัดปั๊ม 10 นาทีไม่ทำงาน ตอนนี้ `loop()` ไม่ต้องรอเน็ตแล้ว
- ส่งไปที่ `tenants/public/devices/<DEVICE_ID>/sensors` แทน `smartfarm/sensors` backend ส่งข้อมูลเครื่องนี้ให้เฉพาะบัญชีที่จับคู่ `DEVICE_ID` ไว้ จึงไม่ต้องใส่รหัสบัญชีในโค้ด
- ส่งทุก 1 วินาที และส่งทันทีเมื่อสถานะตู้เปลี่ยน (ไม่ถี่กว่า 250 ms)

## ข้อมูลที่ส่ง

```json
{"device_id":"GREENCROP01","msg_id":"GREENCROP01-1A2B3C4D-42",
 "ph_value":6.55,"ec_value":1.23,"temp_c":27.4,"temp_valid":true,
 "wls1":true,"wls2":false,"pump1_on":true,"pump_run_s":42,
 "mode":"AUTO","state":"AUTO_PUMPING","selector":"AUTO",
 "alarm_on":false,"stop_pressed":false,"fault":false,"fault_code":null,
 "uptime_seconds":1234,"rssi":-61}
```

- `wls1` / `wls2` = ลูกลอยถัง 1 / ถัง 2 เต็ม
- `temp_c` เป็น `null` เมื่ออ่าน DS18B20 ไม่ได้ (จอตู้แสดง `T:ERR`)
- `fault_code`: `pump_timeout` หรือ `selector_invalid` เดาจากสถานะก่อนเข้า FAULT เพราะ `enterFault()` เดิมไม่เก็บสาเหตุไว้ (ดูสาเหตุจริงได้ที่ Serial)
- `probe_in_water`: `false` เมื่อหัววัดไม่ได้จุ่มน้ำ ตอนนั้น pH, EC และอุณหภูมิส่งเป็น 0

## หัววัดไม่ได้จุ่มน้ำ = 0 (แยกทีละหัว)

หัวไหนไม่ได้จุ่มน้ำ ค่าของหัวนั้นเป็น 0 บนจอ LCD, Serial และเว็บ ส่วนหัวอื่นยังแสดงค่าจริง

- **EC**: ไม่ได้จุ่ม = EC ต่ำกว่า `EC_DRY_ENTER_MS` (0.05 mS/cm) หรือแรงดันขา EC แกว่งเกิน `EC_UNSTABLE_SPREAD_V` (0.25 V) ใน 2.5 วินาที ซึ่งเป็นอาการของขาลอยหรือสายหลวม
- **pH**: ไม่ได้จุ่ม = pH นอกช่วง 2–12 (เช่นเกินสเกล) หรือแรงดันแกว่งเกิน `PH_UNSTABLE_SPREAD_V` (0.15 V) ถ้าหัว pH ในอากาศอ่านได้นิ่งและอยู่ในช่วงพอดี จะแยกไม่ออก
- **อุณหภูมิ**: DS18B20 วัดได้ทั้งในน้ำและในอากาศ จึงแสดงค่าจริงเสมอ (สายหลุด = `T:ERR`)
- เปลี่ยนสถานะเมื่อได้ผลเดิมติดกัน 3 ครั้ง ค่าจะไม่กระพริบ
- Serial แสดงบรรทัด `PROBE EC: ... || PROBE pH: ...` ทุกรอบ พร้อมค่าดิบ แรงดัน และการแกว่ง ใช้ปรับเกณฑ์ได้
- ข้อมูลที่ส่งขึ้นเว็บมี `ph_in_water`, `ec_in_water`, `ec_raw`, `ec_voltage`, `ec_swing`, `ph_raw`, `ph_voltage`, `ph_swing`
- แนะนำใส่ตัวต้านทาน 100kΩ จาก GPIO34 และ GPIO32 ลง GND ถ้าสายหลุดจะอ่านได้ 0 นิ่งๆ แทนสัญญาณรบกวน
- ส่วนควบคุมปั๊มไม่ได้ใช้ค่าเหล่านี้ ตู้จึงทำงานเหมือนเดิม

## ข้อจำกัด

- ใช้ `setInsecure()` กับ HiveMQ เหมือนของเดิม คือไม่ตรวจใบรับรอง TLS
- ใครมีรหัส HiveMQ ก็ส่งข้อมูลเข้า tenant ไหนก็ได้ ระบบตรวจเจ้าของอุปกรณ์ฝั่งเซิร์ฟเวอร์ยังอยู่ใน draft PR (ดู `docs/telemetry-isolation.md`)
