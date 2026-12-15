#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <HX711.h>
#include <LiquidCrystal_I2C.h>
#include <Preferences.h>
#include <time.h>
#include "secrets.h"

// Firmware integrasi awal: Node.js Worker mengendalikan status melalui MQTT.
// Buzzer harus jenis yang kompatibel dengan output GPIO ESP32.
// LCD backpack 5V harus memiliki level I2C yang aman untuk ESP32 (3.3V).
constexpr uint8_t PIN_DT = 32, PIN_SCK = 33;
constexpr uint8_t PIN_LED = 18, PIN_BUZZER = 25;
constexpr uint8_t PIN_SDA = 21, PIN_SCL = 22;
constexpr float CAL_FACTOR = 94.2222f; // hasil kalibrasi sementara, perlu diverifikasi
constexpr unsigned long SENSOR_MS = 1000, PUBLISH_MS = 10000;
constexpr unsigned long BEEP_ON_MS = 400, BEEP_GAP_MS = 250;
constexpr unsigned int BEEP_FREQ = 3000;
constexpr const char *HOST = "h6fa2af0.ala.asia-southeast1.emqxsl.com";
constexpr uint16_t PORT = 8883;
constexpr const char *DEVICE_ID = "001";
constexpr const char *TOPIC_RAW = "dispenser/001/raw";
constexpr const char *TOPIC_STATUS = "dispenser/001/status";
constexpr const char *TOPIC_AVAILABILITY = "dispenser/001/availability";

HX711 scale;
Preferences preferences;
bool preferencesReady = false;
LiquidCrystal_I2C lcd(0x27, 16, 2);
WiFiClientSecure secureClient;
PubSubClient mqtt(secureClient);

// MENUNGGU berarti koneksi MQTT aktif, tetapi keputusan Worker belum diterima.
// Kondisi MQTT terputus ditangani terpisah di updateLCD().
enum Status { NORMAL, RENDAH, KRITIS, HABIS, ISI_ULANG, MENUNGGU };
Status status = MENUNGGU;
bool tareOK = false, sensorOK = false;
float beratGram = 0;
unsigned long lastSensor = 0, lastPublish = 0, lastLCD = 0;
unsigned long lastWiFiTry = 0, lastMQTTTry = 0, seq = 0;
unsigned long nextAlarm = 0, beepStart = 0;
int beepSent = 0;
bool beepOn = false, alarmActive = false;

const char* statusName(Status s) {
  switch (s) {
    case NORMAL: return "NORMAL";
    case RENDAH: return "RENDAH";
    case KRITIS: return "KRITIS";
    case HABIS: return "HABIS";
    case ISI_ULANG: return "ISI ULANG";
    default: return "MENUNGGU";
  }
}

void lcdRow(uint8_t row, String msg) {
  if (msg.length() > 16) msg = msg.substring(0, 16);
  lcd.setCursor(0, row);
  lcd.print(msg);
  for (size_t i = msg.length(); i < 16; ++i) lcd.print(' ');
}

void buzzerStop() {
  noTone(PIN_BUZZER);
  beepOn = false;
  alarmActive = false;
  beepSent = 0;
}

void changeStatus(Status newStatus) {
  if (newStatus == status) return;
  buzzerStop();
  status = newStatus;
  nextAlarm = millis();
  Serial.printf("Status dari Worker: %s\n", statusName(status));
}

bool doTare() {
  Serial.println("TARE: Pastikan galon KOSONG + pompa TERPASANG, tidak bergerak.");
  if (!scale.wait_ready_timeout(1500)) {
    Serial.println("TARE GAGAL: HX711 tidak siap");
    sensorOK = false;
    return false;
  }
  long before = scale.read_average(5);
  Serial.printf("RAW sebelum tare: %ld\n", before);
  // RAW 0 adalah gejala yang sebelumnya muncul; tolak agar tidak menganggapnya valid.
  if (before == 0) {
    Serial.println("TARE DITOLAK: RAW 0. Periksa kabel/sensor.");
    return false;
  }
  scale.tare(15);
  long offset = scale.get_offset();
  if (offset == 0) {
    Serial.println("TARE DITOLAK: offset 0. Periksa sensor.");
    return false;
  }
  tareOK = true;
  sensorOK = true;
  beratGram = 0;
  Serial.printf("TARE BERHASIL. Offset: %ld\n", offset);

  // Simpan offset hanya ketika pengguna benar-benar melakukan TARE.
  // Jangan menulis NVS pada setiap pembacaan (10 detik).
  if (preferencesReady) {
    size_t bytes = preferences.putLong("tare_offset", offset);
    if (bytes == 4) {
      Serial.printf("NVS: OFFSET TARE TERSIMPAN (%ld)\n", offset);
    } else {
      Serial.println("PERINGATAN: TARE berhasil, tetapi gagal menyimpan NVS.");
    }
  } else {
    Serial.println("PERINGATAN: NVS tidak siap; TARE berlaku hingga restart saja.");
  }
  return true;
}

void onMqtt(char* topic, byte* payload, unsigned int len) {
  if (strcmp(topic, TOPIC_STATUS) != 0 || len > 48) return;
  char msg[49];
  memcpy(msg, payload, len);
  msg[len] = '\0';
  String command(msg);
  command.trim(); command.toUpperCase();
  // Protokol awal: Worker mengirim teks status, bukan JSON.
  if (command == "NORMAL") changeStatus(NORMAL);
  else if (command == "RENDAH") changeStatus(RENDAH);
  else if (command == "KRITIS") changeStatus(KRITIS);
  else if (command == "HABIS") changeStatus(HABIS);
  else if (command == "ISI_ULANG") changeStatus(ISI_ULANG);
  else if (command == "TARE") {
    Serial.println("Perintah tare MQTT diterima. Pastikan wadah kosong!");
    doTare();
  }
  else Serial.printf("Perintah MQTT tak dikenal: %s\n", msg);
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  if (millis() - lastWiFiTry < 10000 && lastWiFiTry != 0) return;
  lastWiFiTry = millis();
  Serial.println("Menghubungkan Wi-Fi...");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

bool timeReady() {
  time_t now = time(nullptr);
  return now > 1700000000; // untuk validasi masa berlaku sertifikat TLS
}

void connectMQTT() {
  if (mqtt.connected() || WiFi.status() != WL_CONNECTED || !timeReady()) return;
  if (millis() - lastMQTTTry < 6000 && lastMQTTTry != 0) return;
  lastMQTTTry = millis();
  Serial.print("Koneksi MQTT TLS... ");
  if (mqtt.connect("esp32-dispenser-001", MQTT_USERNAME, MQTT_PASSWORD,
                   TOPIC_AVAILABILITY, 1, true, "OFFLINE")) {
    // Saat tersambung kembali, jangan tampilkan status lama sebagai status terkini.
    // Menunggu Worker mengirim status baru lewat TOPIC_STATUS.
    buzzerStop();
    status = MENUNGGU;
    mqtt.subscribe(TOPIC_STATUS, 1);
    mqtt.publish(TOPIC_AVAILABILITY, "ONLINE", true);
    Serial.println("TERHUBUNG");
    // Tidak otomatis menyalakan alarm/menentukan status; tunggu Worker.
  } else {
    Serial.printf("GAGAL, state=%d\n", mqtt.state());
  }
}

void readSensor() {
  if (millis() - lastSensor < SENSOR_MS) return;
  lastSensor = millis();
  if (!scale.wait_ready_timeout(300)) {
    sensorOK = false;
    Serial.println("HX711 tidak siap");
    return;
  }
  long raw = scale.read_average(3);
  if (raw == 0) {
    sensorOK = false;
    Serial.println("ERROR RAW=0: periksa HX711/load cell");
    return;
  }
  sensorOK = true;
  if (!tareOK) {
    Serial.printf("RAW=%ld | BELUM TARE (kirim t)\n", raw);
    return;
  }
  float measured = scale.get_units(3);
  // Tampilkan nilai negatif kecil pada serial untuk diagnosis, batasi hanya volume.
  beratGram = measured;
  Serial.printf("RAW=%ld | Berat=%.2f g | Volume=%.3f L | MQTT=%s\n",
                raw, measured, max(0.0f, measured) / 1000.0f,
                mqtt.connected() ? "ONLINE" : "OFFLINE");
}

void publishWeight() {
  if (millis() - lastPublish < PUBLISH_MS) return;
  lastPublish = millis();
  if (!mqtt.connected() || !tareOK || !sensorOK) return;
  char payload[180];
  snprintf(payload, sizeof(payload),
           "{\"device_id\":\"%s\",\"weight_gram\":%.2f,\"raw_valid\":true,\"seq\":%lu}",
           DEVICE_ID, beratGram, ++seq);
  bool sent = mqtt.publish(TOPIC_RAW, payload, false);
  Serial.printf("Publish %s: %s\n", sent ? "OK" : "GAGAL", payload);
}

int alarmCount() {
  if (status == RENDAH) return 1;
  if (status == KRITIS) return 2;
  if (status == HABIS) return 3;
  return 0;
}
unsigned long alarmInterval() {
  if (status == RENDAH) return 600000UL;
  if (status == KRITIS) return 300000UL;
  if (status == HABIS) return 120000UL;
  return 0;
}

void updateAlarm() {
  // Tanpa broker, matikan alarm air: status koneksi terindikasi lewat LED.
  if (!mqtt.connected() || alarmCount() == 0) {
    if (alarmActive || beepOn) buzzerStop();
    return;
  }
  unsigned long now = millis();
  if (!alarmActive) {
    if ((int32_t)(now - nextAlarm) < 0) return;
    alarmActive = true;
    beepSent = 0;
    beepOn = true;
    beepStart = now;
    nextAlarm = now + alarmInterval();
    tone(PIN_BUZZER, BEEP_FREQ);
    return;
  }
  if (beepOn && now - beepStart >= BEEP_ON_MS) {
    noTone(PIN_BUZZER);
    beepOn = false;
    beepSent++;
    beepStart = now;
    if (beepSent >= alarmCount()) alarmActive = false;
  } else if (!beepOn && now - beepStart >= BEEP_GAP_MS) {
    tone(PIN_BUZZER, BEEP_FREQ);
    beepOn = true;
    beepStart = now;
  }
}

void updateLED() {
  unsigned long now = millis();
  bool on = false;
  if (!mqtt.connected()) {
    // OFFLINE: tiga kedipan cepat setiap 5 detik
    unsigned long phase = now % 5000;
    on = (phase < 900 && phase % 300 < 150);
  } else if (status == RENDAH) on = now % 2000 < 1000;
  else if (status == KRITIS) on = now % 400 < 200;
  else if (status == HABIS) on = true;
  digitalWrite(PIN_LED, on ? HIGH : LOW);
}

void updateLCD() {
  if (millis() - lastLCD < 500) return;
  lastLCD = millis();
  if (!sensorOK) { lcdRow(0, "ERROR HX711"); lcdRow(1, "CEK RAW/KABEL"); return; }
  if (!tareOK) { lcdRow(0, "GALON KOSONG"); lcdRow(1, "KIRIM t (TARE)"); return; }
  lcdRow(0, "AIR: " + String(max(0.0f, beratGram) / 1000.0f, 3) + " L");
  lcdRow(1, mqtt.connected() ? String("STS: ") + statusName(status) : "MQTT OFFLINE");
}

void handleSerial() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == 't') doTare();
    else if (c == '?') Serial.println("Perintah: t = tare kosong; ? = bantuan");
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_LED, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_LED, LOW);
  digitalWrite(PIN_BUZZER, LOW);
  Wire.begin(PIN_SDA, PIN_SCL);
  lcd.init(); lcd.backlight();
  lcdRow(0, "SMART DISPENSER");
  lcdRow(1, "STARTING...");
  scale.begin(PIN_DT, PIN_SCK);
  scale.set_scale(CAL_FACTOR);
  scale.set_offset(0);

  // NVS menyimpan offset sehingga tidak hilang setelah listrik/USB terputus.
  preferencesReady = preferences.begin("waterdisp", false);
  if (!preferencesReady) {
    Serial.println("NVS GAGAL DIBUKA. TARE ulang akan diperlukan setelah restart.");
  } else if (preferences.isKey("tare_offset")) {
    long savedOffset = preferences.getLong("tare_offset", 0);
    if (savedOffset != 0) {
      scale.set_offset(savedOffset);
      tareOK = true;
      Serial.printf("NVS: OFFSET TARE DIPULIHKAN (%ld)\n", savedOffset);
    } else {
      Serial.println("NVS: Offset tersimpan tidak valid; perlu TARE ulang.");
    }
  } else {
    Serial.println("NVS: Belum ada offset; TARE galon kosong satu kali.");
  }

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  secureClient.setCACert(MQTT_CA_CERT);
  mqtt.setServer(HOST, PORT);
  mqtt.setCallback(onMqtt);
  mqtt.setBufferSize(512);
  mqtt.setKeepAlive(30);
  if (tareOK) {
    Serial.println("TARE DIPULIHKAN: pengukuran akan aktif setelah HX711 siap.");
  } else {
    Serial.println("Mulai. Letakkan galon kosong + pompa, lalu TARE via dashboard/t.");
  }
  connectWiFi();
  configTime(0, 0, "pool.ntp.org", "time.google.com");
}

void loop() {
  connectWiFi();
  if (WiFi.status() == WL_CONNECTED && !timeReady()) {
    static unsigned long lastTimeTry = 0;
    if (millis() - lastTimeTry > 10000 || lastTimeTry == 0) {
      configTime(0, 0, "pool.ntp.org", "time.google.com");
      lastTimeTry = millis();
    }
  }
  connectMQTT();
  if (mqtt.connected()) mqtt.loop();
  handleSerial();
  readSensor();
  publishWeight();
  updateLED();
  updateAlarm();
  updateLCD();
}
