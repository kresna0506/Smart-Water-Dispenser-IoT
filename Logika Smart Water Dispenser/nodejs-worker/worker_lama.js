
'use strict';

require('dotenv').config();
const mqtt = require('mqtt');

// ========================================
// KONFIGURASI MQTT
// ========================================

const TOPIC_RAW = 'dispenser/001/raw';
const TOPIC_STATUS = 'dispenser/001/status';

const {
  MQTT_HOST,
  MQTT_USERNAME,
  MQTT_PASSWORD
} = process.env;

const MQTT_PORT = Number(process.env.MQTT_PORT || 8883);

// ========================================
// KONFIGURASI GALON DAN STATUS
// ========================================

const CAPACITY_L = Number(process.env.GALON_CAPACITY_L || 5);

const BATAS = {
  HABIS: 4,
  KRITIS: 10,
  RENDAH: 20
};

// ========================================
// VALIDASI KONFIGURASI
// ========================================

if (!MQTT_HOST || !MQTT_USERNAME || !MQTT_PASSWORD) {
  console.error('Konfigurasi MQTT belum lengkap!');
  process.exit(1);
}

if (!Number.isInteger(MQTT_PORT) || MQTT_PORT < 1 || MQTT_PORT > 65535) {
  console.error('Port MQTT tidak valid!');
  process.exit(1);
}

if (![5, 10].includes(CAPACITY_L)) {
  console.error('Kapasitas galon harus 5 atau 10 liter!');
  process.exit(1);
}

// ========================================
// FUNGSI PERHITUNGAN
// ========================================

function hitungPersentase(beratGram) {
  const beratAir = Math.max(0, beratGram);
  const kapasitasGram = CAPACITY_L * 1000;

  const persentase = (beratAir / kapasitasGram) * 100;

  return Math.min(100, persentase);
}

function tentukanStatus(persentase) {
  if (persentase <= BATAS.HABIS) {
    return 'HABIS';
  }

  if (persentase <= BATAS.KRITIS) {
    return 'KRITIS';
  }

  if (persentase <= BATAS.RENDAH) {
    return 'RENDAH';
  }

  return 'NORMAL';
}

// ========================================
// KONEKSI MQTT
// ========================================

console.log('================================');
console.log('SMART WATER DISPENSER');
console.log('NODE.JS WORKER');
console.log('================================');
console.log(`Kapasitas galon: ${CAPACITY_L} liter`);
console.log('Menghubungkan ke EMQX Cloud...');

const client = mqtt.connect({
  host: MQTT_HOST,
  port: MQTT_PORT,
  protocol: 'mqtts',
  username: MQTT_USERNAME,
  password: MQTT_PASSWORD,
  clientId: `nodejs-worker-001-${process.pid}`,
  clean: true,
  reconnectPeriod: 5000,
  connectTimeout: 10000,
  rejectUnauthorized: true
});

// ========================================
// KONEKSI BERHASIL
// ========================================

client.on('connect', () => {
  console.log('MQTT ONLINE');

  client.subscribe(TOPIC_RAW, { qos: 0 }, (error) => {
    if (error) {
      console.error('Gagal subscribe:', error.message);
      return;
    }

    console.log(`Subscribe berhasil: ${TOPIC_RAW}`);
    console.log('Menunggu data ESP32...');
  });
});

// ========================================
// MENERIMA DAN MEMPROSES BERAT
// ========================================

client.on('message', (topic, payload) => {
  if (topic !== TOPIC_RAW) return;

  let data;

  try {
    data = JSON.parse(payload.toString('utf8'));
  } catch {
    console.warn('JSON tidak valid!');
    return;
  }

  if (
    data?.device_id !== '001' ||
    data.raw_valid !== true ||
    typeof data.weight_gram !== 'number' ||
    !Number.isFinite(data.weight_gram)
  ) {
    console.warn('Data sensor tidak valid!');
    return;
  }

  const beratGram = Math.max(0, data.weight_gram);
  const volumeLiter = beratGram / 1000;
  const persentase = hitungPersentase(beratGram);
  const status = tentukanStatus(persentase);

  const waktu = new Date().toLocaleTimeString('id-ID');

  console.log('--------------------------------');
  console.log(`Waktu      : ${waktu}`);
  console.log(`Berat Air  : ${beratGram.toFixed(2)} gram`);
  console.log(`Volume     : ${volumeLiter.toFixed(3)} liter`);
  console.log(`Persentase : ${persentase.toFixed(2)}%`);
  console.log(`Status     : ${status}`);

  // Mengirim keputusan status ke ESP32
  client.publish(
    TOPIC_STATUS,
    status,
    { qos: 1, retain: false },
    (error) => {
      if (error) {
        console.error('Gagal mengirim status:', error.message);
      } else {
        console.log(`Status ${status} berhasil dikirim ke ESP32`);
      }
    }
  );
});

// ========================================
// PENANGANAN KONEKSI
// ========================================

client.on('reconnect', () => {
  console.log('Menghubungkan ulang MQTT...');
});

client.on('offline', () => {
  console.warn('MQTT OFFLINE');
});

client.on('error', (error) => {
  console.error('Kesalahan MQTT:', error.message);
});
