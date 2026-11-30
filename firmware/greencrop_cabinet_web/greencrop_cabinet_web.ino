/*
  GreenCrop - ESP32 Manual / Auto + LCD 1602 I2C

  LCD แสดงเฉพาะ:
  - โหมด MAN/AUTO
  - อุณหภูมิ
  - pH
  - EC

  ไม่มีปั๊มโดสซิ่ง
  Emergency ตัดไฟทั้งตู้ทางฮาร์ดแวร์ ไม่ต่อ GPIO

  I2C ใช้ขากำหนดเองเพื่อไม่ชนไฟเหลืองและ Alarm:
  SDA = GPIO17
  SCL = GPIO5

  หมายเหตุด้านไฟฟ้า:
  LCD1602 I2C Backpack ส่วนมากใช้ไฟ 5V และมี Pull-up I2C ไป 5V
  ESP32 ไม่ทนสัญญาณ 5V จึงแนะนำใช้ I2C bidirectional level shifter
  ระหว่าง ESP32 กับ LCD Backpack
*/

#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>

// ======================== WEB TELEMETRY ========================
// ส่วนนี้ส่งค่าขึ้นเว็บผ่าน HiveMQ อย่างเดียว
// - ไม่รับคำสั่งจากเว็บ ไม่แตะปั๊ม ไฟ หรือ state ของตู้
// - WiFi/MQTT ทำงานใน task แยกบน core 0 ส่วน loop() ของตู้อยู่ core 1
//   เน็ตหลุดหรือ HiveMQ ล่ม ตู้ก็ทำงานเหมือนเดิม ไม่ต้องรอเน็ต
const char* WIFI_SSID = "พงศกร.ร";
const char* WIFI_PASSWORD = "Pphongsagon47."; 
const char* MQTT_SERVER = "862ddab18768410486982f71e1ac75bb.s1.eu.hivemq.cloud";
const int MQTT_PORT = 8883;
const char* MQTT_USERNAME = "GreenCropnat";
const char* MQTT_PASSWORD = "GreenCropnat123456";

// DEVICE_ID ต้องตรงกับรหัสอุปกรณ์ที่จับคู่ในเว็บ WolffiaSmart (อุปกรณ์ > เพิ่มอุปกรณ์)
// ใช้ตัวพิมพ์ใหญ่ ใครจับคู่รหัสนี้ก่อนจะเป็นเจ้าของเครื่อง จึงควรจับคู่ทันทีหลังอัปโหลด
const char* DEVICE_ID = "GREENCROP05";

WiFiClientSecure mqttSecureClient;
PubSubClient mqttClient(mqttSecureClient);
unsigned long lastMqttPublishMs = 0;
const unsigned long MQTT_PUBLISH_INTERVAL_MS = 1000;
const unsigned long WEB_MIN_GAP_MS = 250;     // สถานะเปลี่ยนแล้วส่งทันที แต่ไม่ถี่กว่านี้
const unsigned long WIFI_RETRY_MS = 15000;
const unsigned long MQTT_RETRY_MS = 5000;
const size_t WEB_PAYLOAD_SIZE = 640;

const uint8_t WEB_FAULT_NONE = 0;
const uint8_t WEB_FAULT_PUMP_TIMEOUT = 1;
const uint8_t WEB_FAULT_SELECTOR = 2;

// สำเนาสถานะตู้ที่ loop() เขียน แล้ว task ส่งเว็บอ่าน
struct WebSnapshot {
  bool sensorsReady;
  float temperatureC;
  bool temperatureValid;
  float pH;
  float ec;
  uint8_t mode;
  uint8_t state;
  uint8_t selector;
  bool tank1Full;
  bool tank2Full;
  bool pumpOn;
  uint32_t pumpRunS;
  bool alarmOn;
  bool stopPressed;
  uint8_t faultCode;
  bool phInWater;
  bool ecInWater;
  float ecRaw;
  float phRaw;
  float ecVolts;
  float phVolts;
  float ecSwing;
  float phSwing;
};

WebSnapshot webShared = {};
portMUX_TYPE webMux = portMUX_INITIALIZER_UNLOCKED;
TaskHandle_t webTaskHandle = nullptr;
char webTopic[128] = "";
char webClientId[40] = "";

// ======================== LCD ========================
const int PIN_I2C_SDA = 17;
const int PIN_I2C_SCL = 5;
const uint8_t LCD_ADDRESS = 0x27; // หากไม่ขึ้นให้ลอง 0x3F
LiquidCrystal_I2C lcd(LCD_ADDRESS, 16, 2);

// ======================== INPUT PINS ========================
const int PIN_TEMP = 4;
// สาย pH ต่อที่ GPIO34 (เหมือนโค้ดทดสอบ pH) และ EC ที่ GPIO32
// ตรวจจาก Serial: ขา 34 อ่านได้ ~2.89 V (= pH ~5.9) ขา 32 อ่านได้ ~0.35 V (= EC ~0.28)
const int PIN_PH = 34;
const int PIN_EC = 32;
const int PIN_FLOAT_TANK1 = 13;
const int PIN_FLOAT_TANK2 = 14;
const int PIN_START = 27;
const int PIN_STOP = 26;
const int PIN_MODE_MANUAL = 25;
const int PIN_MODE_AUTO = 16;

// ======================== OUTPUT PINS ========================
const int RELAY_PUMP1 = 33;
const int LAMP_WHITE = 18;
const int LAMP_GREEN = 19;
const int LAMP_YELLOW = 21;
const int LAMP_ALARM = 22;
const int LAMP_RED = 23;

// ======================== TIME SETTINGS ========================
const unsigned long FLOAT_CONFIRM_MS = 5000;
const unsigned long ALARM_TIME_MS = 5000;
const unsigned long MAX_PUMP_TIME_MS = 10UL * 60UL * 1000UL;
const unsigned long BUTTON_DEBOUNCE_MS = 40;
const unsigned long SELECTOR_DEBOUNCE_MS = 100;
const unsigned long SELECTOR_FAULT_DELAY_MS = 500;
const unsigned long SENSOR_INTERVAL_MS = 500;
const unsigned long TEMP_CONVERSION_MS = 200;
const unsigned long LCD_UPDATE_MS = 500;

// ======================== pH NA520/NA521 ========================
// ค่าปรับเทียบใหม่สำหรับจุดกึ่งกลาง pH 7.0 ที่แรงดัน 2.70V
// คำนวณจาก 7.0 + (5.70 * 2.70) = 22.39
// (โมดูลจริงอ่านได้ ~2.76 V ในน้ำ ถ้าใช้ 16.40 ของไฟ 3.3V ที่ 1.65 V จะได้ pH ~0.7)
const float PH_SLOPE = -5.70f;
const float PH_OFFSET = 22.39f;

// 1.0 เมื่อแรงดัน AO เข้าขา ESP32 โดยตรงและไม่เกิน 3.3V
// หากใช้ Voltage Divider ต้องเปลี่ยนตามอัตราส่วนจริง
const float PH_VOLTAGE_MULTIPLIER = 1.0f;

// อ่าน pH แบบเดียวกับโค้ดทดสอบ pH (ค่าปรับเทียบจะได้ใช้ตรงกัน):
// เก็บ analogRead 10 ค่า ห่างกัน 30 ms -> เรียงลำดับ -> ตัดสูงสุด 2 ต่ำสุด 2
// -> เฉลี่ย 6 ค่ากลาง -> แรงดัน = ค่าเฉลี่ย x 3.3 / 4095
// ต่างกันแค่เก็บทีละค่าใน loop() แทน delay(30) ตู้จะได้ไม่ค้าง 300 ms
const int PH_BUFFER_SIZE = 10;
const unsigned long PH_SAMPLE_SPACING_MS = 30;
int phBuffer[PH_BUFFER_SIZE];
int phBufferCount = 0;
int phBufferNext = 0;
unsigned long lastPhSampleMs = 0;

// ======================== EC ========================
const float EC_TEMP_COEFFICIENT = 0.02f;
const int EC_SAMPLE_COUNT = 30;

// ======================== หัววัดไม่ได้จุ่มน้ำ (แยกทีละหัว) ========================
// หัวไหนไม่ได้จุ่มน้ำ ค่าของหัวนั้นเป็น 0 (จอ LCD / Serial / เว็บ) หัวอื่นยังแสดงค่าจริง
// EC: ในอากาศอ่านได้เกือบ 0 และหัวที่ต่อดีจะอ่านได้นิ่ง ถ้าแรงดันขึ้นลงมั่ว = ขาลอยหรือสายหลวม
//     ไม่ได้จุ่ม = EC ต่ำกว่า EC_DRY_ENTER_MS หรือแรงดันแกว่งเกิน EC_UNSTABLE_SPREAD_V
// pH: ในอากาศมักอ่านลอยหรือเกินสเกล
//     ไม่ได้จุ่ม = pH นอกช่วง PH_VALID_MIN..PH_VALID_MAX หรือแรงดันแกว่งเกิน PH_UNSTABLE_SPREAD_V
//     (ถ้าหัว pH ในอากาศอ่านได้นิ่งและอยู่ในช่วงพอดี จะแยกไม่ออก)
// อุณหภูมิ: DS18B20 วัดได้ทั้งในน้ำและในอากาศ จึงบอกไม่ได้ว่าจุ่มหรือไม่ แสดงค่าจริงเสมอ
//     (สายหลุด = T:ERR บนจอ และ "—" บนเว็บ)
// เปลี่ยนสถานะเมื่อได้ผลเดิมติดกัน DRY_CONFIRM_READINGS ครั้ง ค่าจะได้ไม่กระพริบ
// ดูค่าจริงได้ที่บรรทัด "PROBE" ใน Serial แล้วปรับเกณฑ์ด้านล่างให้เข้ากับหัววัด
const float EC_DRY_ENTER_MS = 0.05f;
const float EC_DRY_EXIT_MS = 0.10f;
const float EC_UNSTABLE_SPREAD_V = 0.25f;
const float PH_VALID_MIN = 2.0f;
const float PH_VALID_MAX = 12.0f;
const float PH_UNSTABLE_SPREAD_V = 0.15f;
const uint8_t STABLE_WINDOW = 5;        // จำนวนรอบที่ใช้ดูความนิ่ง (ประมาณ 2.5 วินาที)
const uint8_t DRY_CONFIRM_READINGS = 3;

// แรงดันล่าสุดของหัวหนึ่ง ไว้ดูว่านิ่งไหม และตัวนับยืนยันการเปลี่ยนสถานะ
struct ProbeWindow {
  float volts[STABLE_WINDOW];
  uint8_t count;
  uint8_t next;
  bool known;
  uint8_t pending;
};

ProbeWindow ecProbe = {};
ProbeWindow phProbe = {};
bool ecInWater = true;
bool phInWater = true;
float ecSpreadV = 0.0f;
float phSpreadV = 0.0f;
// ค่าที่อ่านได้จริงก่อนถูกตั้งเป็น 0 (Serial และเว็บ)
float ecRawValue = 0.0f;
float phRawValue = 0.0f;

OneWire oneWire(PIN_TEMP);
DallasTemperature tempSensor(&oneWire);

float temperatureC = 25.0f;
float pHValue = 0.0f;
float ecValue = 0.0f;
float pHVoltageAtPin = 0.0f;
float pHModuleVoltage = 0.0f;
float ecVoltage = 0.0f;
bool temperatureValid = false;

unsigned long lastSensorRequestMs = 0;
unsigned long tempRequestStartedMs = 0;
unsigned long lastLcdUpdateMs = 0;
bool tempConversionPending = false;

// ======================== STATE ========================
enum ControlMode {
  MANUAL_MODE,
  AUTO_MODE
};

enum SelectorStatus {
  SELECTOR_MANUAL,
  SELECTOR_AUTO,
  SELECTOR_INVALID
};

enum SystemState {
  MAN_WAIT_TANK1,
  MAN_CONFIRM_TANK1,
  MAN_WAIT_START,
  MAN_PUMPING,
  MAN_COMPLETE_ALARM,
  MAN_COMPLETE,

  AUTO_IDLE,
  AUTO_WAIT_TANK1,
  AUTO_CONFIRM_TANK1,
  AUTO_PUMPING,
  AUTO_COMPLETE_ALARM,
  AUTO_COMPLETE,

  FAULT_LOCK
};

ControlMode currentMode = MANUAL_MODE;
SystemState state = MAN_WAIT_TANK1;

unsigned long stateStartedMs = 0;
unsigned long pumpStartedMs = 0;
unsigned long alarmStartedMs = 0;
unsigned long selectorInvalidStartedMs = 0;

bool alarmOn = false;
bool alarmTimed = false;

// ======================== BASIC I/O ========================
void outputWrite(int pin, bool on) {
  digitalWrite(pin, on ? LOW : HIGH);
}

bool tank1Full() {
  return digitalRead(PIN_FLOAT_TANK1) == LOW;
}

bool tank2Full() {
  return digitalRead(PIN_FLOAT_TANK2) == LOW;
}

bool stopPressed() {
  // STOP เป็น NC: ปกติ LOW, กดหรือสายขาด HIGH
  return digitalRead(PIN_STOP) == HIGH;
}

void pumpSet(bool on) {
  outputWrite(RELAY_PUMP1, on);
  outputWrite(LAMP_YELLOW, on);
  pumpStartedMs = on ? millis() : 0;
}

void alarmSet(bool on) {
  alarmOn = on;
  outputWrite(LAMP_ALARM, on);
  if (!on) alarmTimed = false;
}

void startTimedAlarm() {
  alarmOn = true;
  alarmTimed = true;
  alarmStartedMs = millis();
  outputWrite(LAMP_ALARM, true);
}

void updateAlarm() {
  if (alarmOn && alarmTimed &&
      millis() - alarmStartedMs >= ALARM_TIME_MS) {
    alarmSet(false);
  }
}

void turnOffProcessOutputs() {
  pumpSet(false);
  alarmSet(false);
}

void turnOffAllOutputs() {
  outputWrite(RELAY_PUMP1, false);
  outputWrite(LAMP_WHITE, false);
  outputWrite(LAMP_GREEN, false);
  outputWrite(LAMP_YELLOW, false);
  outputWrite(LAMP_ALARM, false);
  outputWrite(LAMP_RED, false);
  pumpStartedMs = 0;
  alarmOn = false;
  alarmTimed = false;
}

void setState(SystemState nextState) {
  state = nextState;
  stateStartedMs = millis();
  Serial.print("State = ");
  Serial.println((int)state);
}

void enterFault(const char* reason) {
  pumpSet(false);
  alarmTimed = false;
  alarmSet(true);
  outputWrite(LAMP_RED, true);
  setState(FAULT_LOCK);
  Serial.print("FAULT: ");
  Serial.println(reason);
}

// ======================== START BUTTON ========================
bool startPressedEvent() {
  static int lastRaw = HIGH;
  static int stableState = HIGH;
  static unsigned long changedMs = 0;

  int raw = digitalRead(PIN_START);

  if (raw != lastRaw) {
    lastRaw = raw;
    changedMs = millis();
  }

  if (millis() - changedMs >= BUTTON_DEBOUNCE_MS &&
      raw != stableState) {
    stableState = raw;
    if (stableState == LOW) return true;
  }

  return false;
}

// ======================== SELECTOR ========================
SelectorStatus readSelectorRaw() {
  bool manualClosed = digitalRead(PIN_MODE_MANUAL) == LOW;
  bool autoClosed = digitalRead(PIN_MODE_AUTO) == LOW;

  if (manualClosed && !autoClosed) return SELECTOR_MANUAL;
  if (!manualClosed && autoClosed) return SELECTOR_AUTO;
  return SELECTOR_INVALID;
}

SelectorStatus readSelectorDebounced() {
  static bool initialized = false;
  static SelectorStatus lastRaw;
  static SelectorStatus stableStatus;
  static unsigned long changedMs = 0;

  SelectorStatus raw = readSelectorRaw();

  if (!initialized) {
    initialized = true;
    lastRaw = raw;
    stableStatus = raw;
    changedMs = millis();
    return stableStatus;
  }

  if (raw != lastRaw) {
    lastRaw = raw;
    changedMs = millis();
  }

  if (millis() - changedMs >= SELECTOR_DEBOUNCE_MS) {
    stableStatus = raw;
  }

  return stableStatus;
}

void updateModeLamps() {
  outputWrite(LAMP_WHITE, currentMode == MANUAL_MODE);
  outputWrite(LAMP_GREEN, currentMode == AUTO_MODE);
}

void resetForMode(ControlMode selectedMode) {
  currentMode = selectedMode;
  turnOffProcessOutputs();
  outputWrite(LAMP_RED, false);

  if (currentMode == MANUAL_MODE) {
    setState(MAN_WAIT_TANK1);
    Serial.println("MODE: MANUAL");
  } else {
    setState(AUTO_IDLE);
    Serial.println("MODE: AUTO - press START");
  }

  updateModeLamps();
}

// ======================== SENSOR READING ========================
int averageAnalogRead(int pin, int samples) {
  unsigned long total = 0;
  for (int i = 0; i < samples; i++) {
    total += analogRead(pin);
  }
  return (int)(total / samples);
}

// เก็บค่า pH ทีละค่า ห่างกันอย่างน้อย PH_SAMPLE_SPACING_MS (เรียกทุกรอบ loop ผ่าน updateSensors)
void samplePhPin() {
  unsigned long now = millis();
  if (phBufferCount > 0 && now - lastPhSampleMs < PH_SAMPLE_SPACING_MS) return;
  lastPhSampleMs = now;
  phBuffer[phBufferNext] = analogRead(PIN_PH);
  phBufferNext = (phBufferNext + 1) % PH_BUFFER_SIZE;
  if (phBufferCount < PH_BUFFER_SIZE) phBufferCount++;
}

void readPH_NA520_NA521() {
  // ช่วงเปิดเครื่องที่ยังเก็บไม่ครบ 10 ค่า ให้อ่านเติมจนครบ
  while (phBufferCount < PH_BUFFER_SIZE) {
    phBuffer[phBufferNext] = analogRead(PIN_PH);
    phBufferNext = (phBufferNext + 1) % PH_BUFFER_SIZE;
    phBufferCount++;
  }

  // 1. ค่า 10 ครั้งล่าสุด (samplePhPin() เก็บไว้ทีละค่า ห่างกัน 30 ms แทน delay(30))
  int buffer_arr[10];
  for (int i = 0; i < 10; i++) {
    buffer_arr[i] = phBuffer[i];
  }

  // 2. เรียงลำดับข้อมูลจากน้อยไปมาก (Bubble Sort)
  for (int i = 0; i < 9; i++) {
    for (int j = i + 1; j < 10; j++) {
      if (buffer_arr[i] > buffer_arr[j]) {
        int temp = buffer_arr[i];
        buffer_arr[i] = buffer_arr[j];
        buffer_arr[j] = temp;
      }
    }
  }

  // 3. หาค่าเฉลี่ยจาก 6 ค่าตรงกลาง (ตัดค่าที่กระโดดสูงสุด 2 และต่ำสุด 2 ทิ้ง)
  unsigned long avgval = 0;
  for (int i = 2; i < 8; i++) {
    avgval += buffer_arr[i];
  }

  // 4. แปลงค่า Analog เฉลี่ยเป็นแรงดันไฟฟ้า (0 - 3.3V)
  float voltage = ((float)avgval / 6.0) * (3.3 / 4095.0);
  pHVoltageAtPin = voltage;
  pHModuleVoltage = voltage * PH_VOLTAGE_MULTIPLIER;  // 1.0 = ไม่เปลี่ยนค่า

  // 5. คำนวณเป็นค่า pH  (= -5.70 * voltage + 16.40)
  pHValue = PH_SLOPE * pHModuleVoltage + PH_OFFSET;

  // จำกัดช่วงการแสดงผลให้อยู่ในช่วงมาตรฐาน 0.00 - 14.00
  if (pHValue < 0.0f) pHValue = 0.0f;
  if (pHValue > 14.0f) pHValue = 14.0f;
}

void readEC() {
  // อ่านเป็นมิลลิโวลต์ที่ผ่านค่าคาลิเบรตของชิป เหมือนขา pH
  // (ค่าดิบ x 3.3/4095 คลาดเคลื่อน เพราะช่วง 11dB ไม่ได้เต็มสเกลที่ 3.3V และไม่เป็นเส้นตรง)
  unsigned long totalMilliVolts = 0;
  for (int i = 0; i < EC_SAMPLE_COUNT; i++) {
    totalMilliVolts += analogReadMilliVolts(PIN_EC);
  }
  ecVoltage = totalMilliVolts / (float)EC_SAMPLE_COUNT / 1000.0f;

  float compensation =
    1.0f + EC_TEMP_COEFFICIENT * (temperatureC - 25.0f);

  if (compensation < 0.1f) compensation = 1.0f;

  float compensatedVoltage = ecVoltage / compensation;

  float tds = (
    133.42f * pow(compensatedVoltage, 3) -
    255.86f * pow(compensatedVoltage, 2) +
    857.39f * compensatedVoltage
  ) * 0.5f;

  ecValue = (tds * 2.0f) / 1000.0f;
  if (ecValue < 0.0f) ecValue = 0.0f;
}

// เก็บแรงดันล่าสุดลงหน้าต่าง แล้วคืนช่วงกว้าง (สูงสุด - ต่ำสุด)
// ยังเก็บไม่ครบหน้าต่าง = คืนค่าสูงมาก (ถือว่ายังไม่นิ่ง)
float pushProbeVolts(ProbeWindow& probe, float volts) {
  probe.volts[probe.next] = volts;
  probe.next = (probe.next + 1) % STABLE_WINDOW;
  if (probe.count < STABLE_WINDOW) probe.count++;
  if (probe.count < STABLE_WINDOW) return 99.0f;

  float lowest = probe.volts[0];
  float highest = probe.volts[0];
  for (uint8_t i = 1; i < STABLE_WINDOW; i++) {
    if (probe.volts[i] < lowest) lowest = probe.volts[i];
    if (probe.volts[i] > highest) highest = probe.volts[i];
  }
  return highest - lowest;
}

// เปลี่ยนสถานะจุ่มน้ำเมื่อได้ผลเดิมติดกัน DRY_CONFIRM_READINGS ครั้ง
bool confirmProbeInWater(ProbeWindow& probe, bool inWater, bool looksDry, const char* name) {
  if (!probe.known) {
    probe.known = true;
    probe.pending = 0;
    return !looksDry;
  }
  if (looksDry == inWater) {
    if (++probe.pending >= DRY_CONFIRM_READINGS) {
      probe.pending = 0;
      Serial.print(name);
      Serial.println(looksDry ? ": not in water" : ": in water");
      return !looksDry;
    }
  } else {
    probe.pending = 0;
  }
  return inWater;
}

// เรียกหลัง readEC() ทุกรอบ: หัวไหนไม่ได้จุ่มน้ำ ตั้งค่าของหัวนั้นเป็น 0
// ใช้แค่กับ LCD / Serial / เว็บ ส่วนควบคุมปั๊มไม่ได้ใช้ค่าเหล่านี้
void applyDryProbeRule() {
  ecRawValue = ecValue;
  phRawValue = pHValue;

  ecSpreadV = pushProbeVolts(ecProbe, ecVoltage);
  bool ecStable = ecSpreadV <= EC_UNSTABLE_SPREAD_V;
  bool ecLow = ecInWater ? ecRawValue < EC_DRY_ENTER_MS
                         : ecRawValue <= EC_DRY_EXIT_MS;
  ecInWater = confirmProbeInWater(ecProbe, ecInWater, !ecStable || ecLow, "PROBE EC");

  phSpreadV = pushProbeVolts(phProbe, pHVoltageAtPin);
  bool phStable = phSpreadV <= PH_UNSTABLE_SPREAD_V;
  bool phInRange = phRawValue >= PH_VALID_MIN && phRawValue <= PH_VALID_MAX;
  phInWater = confirmProbeInWater(phProbe, phInWater, !phStable || !phInRange, "PROBE pH");

  Serial.print("PROBE EC: ");
  Serial.print(ecInWater ? "in water" : "NOT in water");
  Serial.print(" | raw ");
  Serial.print(ecRawValue, 3);
  Serial.print(" mS/cm, pin ");
  Serial.print(ecVoltage, 3);
  Serial.print(" V, swing ");
  Serial.print(ecSpreadV > 9.0f ? 0.0f : ecSpreadV, 3);
  Serial.print(" V || PROBE pH: ");
  Serial.print(phInWater ? "in water" : "NOT in water");
  Serial.print(" | raw ");
  Serial.print(phRawValue, 2);
  Serial.print(", pin ");
  Serial.print(pHVoltageAtPin, 3);
  Serial.print(" V, swing ");
  Serial.print(phSpreadV > 9.0f ? 0.0f : phSpreadV, 3);
  Serial.println(" V");

  if (!ecInWater) ecValue = 0.0f;
  if (!phInWater) pHValue = 0.0f;
}

void printSensorValues() {
  Serial.println("============================");
  Serial.print("Mode: ");
  Serial.println(currentMode == MANUAL_MODE ? "MANUAL" : "AUTO");
  Serial.print("Temperature: ");
  if (temperatureValid) {
    Serial.print(temperatureC, 1);
    Serial.println(" C");
  } else {
    Serial.println("DISCONNECTED");
  }
  Serial.print("pH pin voltage: ");
  Serial.print(pHVoltageAtPin, 3);
  Serial.println(" V");
  Serial.print("pH: ");
  Serial.println(pHValue, 2);
  Serial.print("EC: ");
  Serial.print(ecValue, 2);
  Serial.println(" mS/cm");
  Serial.println("============================");
}

void updateSensors() {
  samplePhPin();
  unsigned long now = millis();

  if (!tempConversionPending &&
      now - lastSensorRequestMs >= SENSOR_INTERVAL_MS) {
    lastSensorRequestMs = now;
    tempRequestStartedMs = now;
    tempConversionPending = true;
    tempSensor.requestTemperatures();
  }

  if (tempConversionPending &&
      now - tempRequestStartedMs >= TEMP_CONVERSION_MS) {
    float measuredTemp = tempSensor.getTempCByIndex(0);

    temperatureValid =
      measuredTemp != DEVICE_DISCONNECTED_C &&
      measuredTemp >= 0.0f &&
      measuredTemp <= 60.0f;

    temperatureC = temperatureValid ? measuredTemp : 25.0f;

    readPH_NA520_NA521();
    readEC();
    applyDryProbeRule();
    printSensorValues();
    tempConversionPending = false;
  }
}

// ======================== LCD: SENSOR + MODE ONLY ========================
void lcdPrintLine(uint8_t row, const char* text) {
  char padded[17];
  snprintf(padded, sizeof(padded), "%-16.16s", text);
  lcd.setCursor(0, row);
  lcd.print(padded);
}

void updateLCD() {
  if (millis() - lastLcdUpdateMs < LCD_UPDATE_MS) return;
  lastLcdUpdateMs = millis();

  char line1[17];
  char line2[17];
  const char* modeText =
    currentMode == MANUAL_MODE ? "MAN" : "AUTO";

  if (temperatureValid) {
    snprintf(line1, sizeof(line1),
             "%s T:%4.1fC", modeText, temperatureC);
  } else {
    snprintf(line1, sizeof(line1),
             "%s T:ERR", modeText);
  }

  snprintf(line2, sizeof(line2),
           "pH:%4.2f E:%4.2f", pHValue, ecValue);

  lcdPrintLine(0, line1);
  lcdPrintLine(1, line2);
}

// ======================== MANUAL ========================
void runManual(bool startEvent) {
  switch (state) {
    case MAN_WAIT_TANK1:
      if (tank1Full()) setState(MAN_CONFIRM_TANK1);
      break;

    case MAN_CONFIRM_TANK1:
      if (!tank1Full()) {
        setState(MAN_WAIT_TANK1);
      } else if (millis() - stateStartedMs >= FLOAT_CONFIRM_MS) {
        alarmSet(true);
        setState(MAN_WAIT_START);
      }
      break;

    case MAN_WAIT_START:
      if (startEvent) {
        alarmSet(false);
        if (tank2Full()) {
          startTimedAlarm();
          setState(MAN_COMPLETE_ALARM);
        } else {
          pumpSet(true);
          setState(MAN_PUMPING);
        }
      }
      break;

    case MAN_PUMPING:
      if (tank2Full()) {
        pumpSet(false);
        startTimedAlarm();
        setState(MAN_COMPLETE_ALARM);
      } else if (millis() - pumpStartedMs >= MAX_PUMP_TIME_MS) {
        enterFault("Pump exceeded 10-minute limit");
      }
      break;

    case MAN_COMPLETE_ALARM:
      if (!alarmOn) setState(MAN_COMPLETE);
      break;

    case MAN_COMPLETE:
      if (!tank2Full()) setState(MAN_WAIT_TANK1);
      break;

    default:
      break;
  }
}

// ======================== AUTO ========================
void runAuto(bool startEvent) {
  switch (state) {
    case AUTO_IDLE:
      if (startEvent && !tank2Full()) {
        setState(AUTO_WAIT_TANK1);
      }
      break;

    case AUTO_WAIT_TANK1:
      if (tank1Full()) setState(AUTO_CONFIRM_TANK1);
      break;

    case AUTO_CONFIRM_TANK1:
      if (!tank1Full()) {
        setState(AUTO_WAIT_TANK1);
      } else if (millis() - stateStartedMs >= FLOAT_CONFIRM_MS) {
        if (tank2Full()) {
          startTimedAlarm();
          setState(AUTO_COMPLETE_ALARM);
        } else {
          pumpSet(true);
          setState(AUTO_PUMPING);
        }
      }
      break;

    case AUTO_PUMPING:
      if (tank2Full()) {
        pumpSet(false);
        startTimedAlarm();
        setState(AUTO_COMPLETE_ALARM);
      } else if (millis() - pumpStartedMs >= MAX_PUMP_TIME_MS) {
        enterFault("Pump exceeded 10-minute limit");
      }
      break;

    case AUTO_COMPLETE_ALARM:
      if (!alarmOn) setState(AUTO_COMPLETE);
      break;

    case AUTO_COMPLETE:
      if (startEvent && !tank2Full()) {
        setState(AUTO_WAIT_TANK1);
      }
      break;

    default:
      break;
  }
}

// ======================== WEB TELEMETRY ========================
// setup() เรียก connectWebTelemetry() และ loop() เรียก updateWebTelemetry() เหมือนเดิม
// แต่ทั้งสองฟังก์ชันไม่รอเน็ตแล้ว: งาน WiFi/MQTT ย้ายไปอยู่ใน webTelemetryTask

const char* webModeName(uint8_t mode) {
  return mode == AUTO_MODE ? "AUTO" : "MANUAL";
}

const char* webSelectorName(uint8_t selector) {
  if (selector == SELECTOR_MANUAL) return "MANUAL";
  if (selector == SELECTOR_AUTO) return "AUTO";
  return "INVALID";
}

const char* webStateName(uint8_t value) {
  switch (value) {
    case MAN_WAIT_TANK1: return "MAN_WAIT_TANK1";
    case MAN_CONFIRM_TANK1: return "MAN_CONFIRM_TANK1";
    case MAN_WAIT_START: return "MAN_WAIT_START";
    case MAN_PUMPING: return "MAN_PUMPING";
    case MAN_COMPLETE_ALARM: return "MAN_COMPLETE_ALARM";
    case MAN_COMPLETE: return "MAN_COMPLETE";
    case AUTO_IDLE: return "AUTO_IDLE";
    case AUTO_WAIT_TANK1: return "AUTO_WAIT_TANK1";
    case AUTO_CONFIRM_TANK1: return "AUTO_CONFIRM_TANK1";
    case AUTO_PUMPING: return "AUTO_PUMPING";
    case AUTO_COMPLETE_ALARM: return "AUTO_COMPLETE_ALARM";
    case AUTO_COMPLETE: return "AUTO_COMPLETE";
    case FAULT_LOCK: return "FAULT_LOCK";
  }
  return "UNKNOWN";
}

const char* webFaultName(uint8_t faultCode) {
  if (faultCode == WEB_FAULT_PUMP_TIMEOUT) return "\"pump_timeout\"";
  if (faultCode == WEB_FAULT_SELECTOR) return "\"selector_invalid\"";
  return "null";
}

// ใช้ตัดสินว่าสถานะตู้เปลี่ยนหรือยัง (ไม่รวมค่าเซนเซอร์ ซึ่งส่งตามรอบปกติ)
uint32_t webSignature(const WebSnapshot& s) {
  return (uint32_t)s.sensorsReady |
         ((uint32_t)s.mode << 1) |
         ((uint32_t)s.state << 2) |
         ((uint32_t)s.selector << 7) |
         ((uint32_t)s.tank1Full << 9) |
         ((uint32_t)s.tank2Full << 10) |
         ((uint32_t)s.pumpOn << 11) |
         ((uint32_t)s.alarmOn << 12) |
         ((uint32_t)s.stopPressed << 13) |
         ((uint32_t)s.faultCode << 14) |
         ((uint32_t)s.temperatureValid << 16) |
         ((uint32_t)s.phInWater << 17) |
         ((uint32_t)s.ecInWater << 18);
}

size_t buildWebPayload(const WebSnapshot& s, uint32_t bootId, uint32_t seq,
                       char* out, size_t size) {
  char temp[12];
  if (s.temperatureValid) {
    snprintf(temp, sizeof(temp), "%.1f", s.temperatureC);
  } else {
    snprintf(temp, sizeof(temp), "null");
  }

  int written = snprintf(
    out, size,
    "{\"device_id\":\"%s\",\"msg_id\":\"%s-%08lX-%lu\","
    "\"ph_value\":%.2f,\"ec_value\":%.2f,\"temp_c\":%s,\"temp_valid\":%s,"
    "\"probe_in_water\":%s,\"ph_in_water\":%s,\"ec_in_water\":%s,"
    "\"ec_raw\":%.3f,\"ec_voltage\":%.3f,\"ec_swing\":%.3f,"
    "\"ph_raw\":%.2f,\"ph_voltage\":%.3f,\"ph_swing\":%.3f,"
    "\"wls1\":%s,\"wls2\":%s,\"pump1_on\":%s,\"pump_run_s\":%lu,"
    "\"mode\":\"%s\",\"state\":\"%s\",\"selector\":\"%s\","
    "\"alarm_on\":%s,\"stop_pressed\":%s,\"fault\":%s,\"fault_code\":%s,"
    "\"uptime_seconds\":%lu,\"rssi\":%d}",
    DEVICE_ID, DEVICE_ID, (unsigned long)bootId, (unsigned long)seq,
    s.pH, s.ec, temp, s.temperatureValid ? "true" : "false",
    (s.phInWater && s.ecInWater) ? "true" : "false",
    s.phInWater ? "true" : "false",
    s.ecInWater ? "true" : "false",
    s.ecRaw, s.ecVolts, s.ecSwing, s.phRaw, s.phVolts, s.phSwing,
    s.tank1Full ? "true" : "false",
    s.tank2Full ? "true" : "false",
    s.pumpOn ? "true" : "false",
    (unsigned long)s.pumpRunS,
    webModeName(s.mode), webStateName(s.state), webSelectorName(s.selector),
    s.alarmOn ? "true" : "false",
    s.stopPressed ? "true" : "false",
    s.state == FAULT_LOCK ? "true" : "false",
    webFaultName(s.faultCode),
    (unsigned long)(millis() / 1000UL), (int)WiFi.RSSI());

  if (written <= 0 || (size_t)written >= size) return 0;
  return (size_t)written;
}

void webTelemetryTask(void* parameter) {
  (void)parameter;

  static char payload[WEB_PAYLOAD_SIZE];
  const uint32_t bootId = esp_random();
  uint32_t seq = 0;
  uint32_t lastSignature = 0xFFFFFFFFUL;

  // WiFi และ MQTT ลองต่อไปแล้วใน connectWebTelemetry() ตอนเปิดเครื่อง
  unsigned long wifiStartedMs = millis();
  bool mqttTried = true;
  unsigned long mqttTriedMs = millis();

  for (;;) {
    if (WiFi.status() != WL_CONNECTED) {
      if (millis() - wifiStartedMs >= WIFI_RETRY_MS) {
        Serial.println("WEB: WiFi retry");
        WiFi.disconnect();
        WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
        wifiStartedMs = millis();
      }
      vTaskDelay(pdMS_TO_TICKS(250));
      continue;
    }
    wifiStartedMs = millis();

    if (!mqttClient.connected()) {
      if (!mqttTried || millis() - mqttTriedMs >= MQTT_RETRY_MS) {
        mqttTried = true;
        mqttTriedMs = millis();
        if (mqttClient.connect(webClientId, MQTT_USERNAME, MQTT_PASSWORD)) {
          Serial.println("WEB: MQTT connected");
          lastSignature = 0xFFFFFFFFUL;
        } else {
          Serial.print("WEB: MQTT failed, state ");
          Serial.println(mqttClient.state());
        }
      }
      vTaskDelay(pdMS_TO_TICKS(100));
      continue;
    }

    mqttClient.loop();

    WebSnapshot snap;
    portENTER_CRITICAL(&webMux);
    snap = webShared;
    portEXIT_CRITICAL(&webMux);

    unsigned long now = millis();
    uint32_t signature = webSignature(snap);
    bool due = now - lastMqttPublishMs >= MQTT_PUBLISH_INTERVAL_MS;
    bool changed = signature != lastSignature &&
                   now - lastMqttPublishMs >= WEB_MIN_GAP_MS;

    if (snap.sensorsReady && (due || changed)) {
      lastMqttPublishMs = now;
      size_t length = buildWebPayload(snap, bootId, ++seq, payload, sizeof(payload));
      if (length > 0 && mqttClient.publish(webTopic, payload)) {
        lastSignature = signature;
      }
    }

    vTaskDelay(pdMS_TO_TICKS(50));
  }
}

void connectWebTelemetry() {
  if (webTaskHandle != nullptr) return;

  // tenant "public": เว็บส่งข้อมูลเครื่องนี้ให้เฉพาะบัญชีที่จับคู่ DEVICE_ID ไว้
  snprintf(webTopic, sizeof(webTopic), "tenants/public/devices/%s/sensors", DEVICE_ID);
  snprintf(webClientId, sizeof(webClientId), "GREENCROP_CABINET_%08lX",
           (unsigned long)(uint32_t)ESP.getEfuseMac());
  mqttSecureClient.setInsecure();
  mqttSecureClient.setHandshakeTimeout(15);
  mqttClient.setServer(MQTT_SERVER, MQTT_PORT);
  mqttClient.setBufferSize(WEB_PAYLOAD_SIZE + 128);
  mqttClient.setKeepAlive(30);
  mqttClient.setSocketTimeout(5);
  Serial.print("WEB: topic ");
  Serial.println(webTopic);

  // ตอนเปิดเครื่องทำเหมือนโค้ดเดิม: รอ WiFi ไม่เกิน 15 วินาที แล้วต่อ MQTT 1 ครั้ง
  // ก่อนที่ setup() จะอ่านสวิตช์เลือกโหมด สวิตช์และสายจะได้นิ่งก่อนอ่านเหมือนเดิม
  // (ถ้าอ่านเร็วเกินไปตอนเปิดเครื่อง อาจอ่านได้ INVALID แล้วตู้เข้า FAULT)
  // หลังจากนี้ WiFi/MQTT อยู่ใน task แยก ถ้าเน็ตหลุด loop() ไม่ต้องรอ
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long started = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - started < 15000) {
    delay(250);
  }
  if (WiFi.status() == WL_CONNECTED &&
      mqttClient.connect(webClientId, MQTT_USERNAME, MQTT_PASSWORD)) {
    Serial.println("WEB: MQTT connected");
  }

  xTaskCreatePinnedToCore(webTelemetryTask, "webTelemetry", 12288,
                          nullptr, 1, &webTaskHandle, 0);
}

// อ่านค่าอย่างเดียว ใช้เวลาไม่กี่ไมโครวินาที และไม่เปลี่ยนตัวแปรของตู้
void updateWebTelemetry() {
  static bool lastTempPending = false;
  static bool sensorsReady = false;
  static uint8_t lastState = 0xFF;
  static bool lastPumpOn = false;
  static unsigned long lastPumpRunMs = 0;
  static uint8_t faultCode = WEB_FAULT_NONE;

  // ค่าเซนเซอร์ชุดแรกพร้อมเมื่อการแปลงอุณหภูมิรอบแรกเสร็จ
  if (lastTempPending && !tempConversionPending) sensorsReady = true;
  lastTempPending = tempConversionPending;

  bool pumpOn = pumpStartedMs != 0;
  unsigned long pumpRunMs = pumpOn ? millis() - pumpStartedMs : 0;

  // enterFault() ไม่เก็บสาเหตุไว้ จึงดูจากสถานะก่อนเข้า FAULT:
  // ปั๊มเดินเกือบครบ 10 นาที = ปั๊มเกินเวลา, นอกนั้น = สวิตช์เลือกโหมดผิดปกติ
  if (state == FAULT_LOCK && lastState != FAULT_LOCK) {
    faultCode = (lastPumpOn && lastPumpRunMs + 1000UL >= MAX_PUMP_TIME_MS)
      ? WEB_FAULT_PUMP_TIMEOUT
      : WEB_FAULT_SELECTOR;
  }
  lastState = state;
  lastPumpOn = pumpOn;
  lastPumpRunMs = pumpRunMs;

  WebSnapshot next;
  next.sensorsReady = sensorsReady;
  next.temperatureC = temperatureC;
  next.temperatureValid = temperatureValid;
  next.pH = pHValue;
  next.ec = ecValue;
  next.mode = currentMode;
  next.state = state;
  next.selector = readSelectorRaw();
  next.tank1Full = tank1Full();
  next.tank2Full = tank2Full();
  next.pumpOn = pumpOn;
  next.pumpRunS = pumpRunMs / 1000UL;
  next.alarmOn = alarmOn;
  next.stopPressed = stopPressed();
  next.faultCode = state == FAULT_LOCK ? faultCode : WEB_FAULT_NONE;
  next.phInWater = phInWater;
  next.ecInWater = ecInWater;
  next.ecRaw = ecRawValue;
  next.phRaw = phRawValue;
  next.ecVolts = ecVoltage;
  next.phVolts = pHVoltageAtPin;
  next.ecSwing = ecSpreadV > 9.0f ? 0.0f : ecSpreadV;
  next.phSwing = phSpreadV > 9.0f ? 0.0f : phSpreadV;

  portENTER_CRITICAL(&webMux);
  webShared = next;
  portEXIT_CRITICAL(&webMux);
}

// ======================== SETUP ========================
void setup() {
  Serial.begin(115200);

  pinMode(PIN_FLOAT_TANK1, INPUT_PULLUP);
  pinMode(PIN_FLOAT_TANK2, INPUT_PULLUP);
  pinMode(PIN_START, INPUT_PULLUP);
  pinMode(PIN_STOP, INPUT_PULLUP);
  pinMode(PIN_MODE_MANUAL, INPUT_PULLUP);
  pinMode(PIN_MODE_AUTO, INPUT_PULLUP);

  pinMode(PIN_PH, INPUT);
  pinMode(PIN_EC, INPUT);
  analogReadResolution(12);
  analogSetPinAttenuation(PIN_PH, ADC_11db);
  analogSetPinAttenuation(PIN_EC, ADC_11db);

  pinMode(RELAY_PUMP1, OUTPUT);
  pinMode(LAMP_WHITE, OUTPUT);
  pinMode(LAMP_GREEN, OUTPUT);
  pinMode(LAMP_YELLOW, OUTPUT);
  pinMode(LAMP_ALARM, OUTPUT);
  pinMode(LAMP_RED, OUTPUT);

  turnOffAllOutputs();

  // LCD1602 I2C
  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
  lcd.init();
  lcd.backlight();
  lcd.clear();
  lcdPrintLine(0, "GreenCrop");
  lcdPrintLine(1, "Starting...");

  tempSensor.begin();
  tempSensor.setResolution(10);
  tempSensor.setWaitForConversion(false);

  // เริ่มการส่งค่าเซนเซอร์ขึ้นเว็บ โดยไม่ยุ่งกับ LCD หรือระบบควบคุม
  connectWebTelemetry();

  delay(500);

  SelectorStatus selector = readSelectorRaw();
  if (selector == SELECTOR_MANUAL) {
    resetForMode(MANUAL_MODE);
  } else if (selector == SELECTOR_AUTO) {
    resetForMode(AUTO_MODE);
  } else {
    enterFault("Selector invalid at startup");
  }

  lastSensorRequestMs = millis() - SENSOR_INTERVAL_MS;
  lastLcdUpdateMs = 0;
  lcd.clear();

  Serial.println("GreenCrop ESP32 + LCD1602 ready");
}

// ======================== LOOP ========================
void loop() {
  updateSensors();
  updateWebTelemetry();
  updateLCD();
  updateAlarm();

  if (state == FAULT_LOCK) {
    pumpSet(false);
    alarmTimed = false;
    alarmSet(true);
    outputWrite(LAMP_RED, true);
    delay(5);
    return;
  }

  SelectorStatus selector = readSelectorDebounced();

  if (selector == SELECTOR_INVALID) {
    if (selectorInvalidStartedMs == 0) {
      selectorInvalidStartedMs = millis();
    } else if (millis() - selectorInvalidStartedMs >=
               SELECTOR_FAULT_DELAY_MS) {
      enterFault("Selector contacts invalid");
      return;
    }
  } else {
    selectorInvalidStartedMs = 0;

    ControlMode selectedMode =
      selector == SELECTOR_MANUAL ? MANUAL_MODE : AUTO_MODE;

    if (selectedMode != currentMode) {
      resetForMode(selectedMode);
    }
  }

  updateModeLamps();
  bool startEvent = startPressedEvent();

  if (stopPressed()) {
    pumpSet(false);
    alarmSet(false);

    if (currentMode == MANUAL_MODE) {
      if (state == MAN_PUMPING) setState(MAN_WAIT_START);
    } else {
      setState(AUTO_IDLE);
    }

    updateModeLamps();
    delay(5);
    return;
  }

  if (currentMode == MANUAL_MODE) {
    runManual(startEvent);
  } else {
    runAuto(startEvent);
  }

  updateModeLamps();
  delay(5);
}

