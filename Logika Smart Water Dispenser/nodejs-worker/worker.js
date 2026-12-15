
'use strict';

require('dotenv').config();
const mqtt = require('mqtt');
const mysql = require('mysql2/promise');
const express = require('express');

const DEVICE_ID = '001';

const TOPIC_RAW = `dispenser/${DEVICE_ID}/raw`;
const TOPIC_STATUS = `dispenser/${DEVICE_ID}/status`;
const TOPIC_AVAILABILITY = `dispenser/${DEVICE_ID}/availability`;

const HISTORY_INTERVAL_MS = 60 * 60 * 1000;

// ========================================
// VALIDASI KONFIGURASI
// ========================================

const required = [
  'MQTT_HOST',
  'MQTT_USERNAME',
  'MQTT_PASSWORD',
  'DB_HOST',
  'DB_USER',
  'DB_PASSWORD',
  'DB_NAME'
];

for (const key of required) {
  if (
    process.env[key] === undefined ||
    process.env[key] === ''
  ) {
    console.error(`Konfigurasi ${key} belum diisi pada file .env`);
    process.exit(1);
  }
}

// ========================================
// KONEKSI MYSQL
// ========================================

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 3
});

// ========================================
// WEBSITE API
// ========================================

const app = express();
app.use(express.json({ limit: '2kb' }));
const WEB_PORT = 3000;

// File website
app.use(
  express.static(require('path').join(__dirname, 'public'))
);

// Library Chart.js lokal
app.use(
  '/vendor/chartjs',
  express.static(
    require('path').join(
      __dirname,
      'node_modules',
      'chart.js',
      'dist'
    )
  )
);

// API untuk mengambil kondisi dispenser
app.get('/api/status', async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT
         device_id,
         capacity_liter,
         current_weight_gram,
         current_volume_liter,
         current_percentage,
         current_status,
         connection_status,
         last_seen_at,
         threshold_habis_percent,
         threshold_kritis_percent,
         threshold_rendah_percent
       FROM devices
       WHERE device_id = ?`,
      [DEVICE_ID]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        error: 'Perangkat tidak ditemukan'
      });
    }

    // Mencegah browser menggunakan data lama dari cache
    res.set('Cache-Control', 'no-store');

    res.json(rows[0]);
  } catch (error) {
    console.error('Error API:', error.message);

    res.status(500).json({
      error: 'Gagal membaca data dispenser'
    });
  }
});


// ========================================
// API RIWAYAT PENGUKURAN
// ========================================

app.get('/api/history', async (req, res) => {
  try {

    // Pilihan periode: 24 jam atau 7 hari
    const period = req.query.period === '7d'
      ? '7d'
      : '24h';

    // Menggunakan dua interval yang sudah ditentukan
    const intervalSql = period === '7d'
      ? '7 DAY'
      : '24 HOUR';

    const [rows] = await pool.execute(
      `SELECT
         id,
         recorded_at,
         volume_liter,
         percentage,
         status,
         record_reason
       FROM water_readings
       WHERE device_id = ?
         AND recorded_at >= NOW() - INTERVAL ${intervalSql}
       ORDER BY recorded_at ASC, id ASC`,
      [DEVICE_ID]
    );

    res.set('Cache-Control', 'no-store');

    res.json({
      device_id: DEVICE_ID,
      period: period,
      total: rows.length,
      readings: rows
    });

  } catch (error) {

    console.error('Error API history:', error.message);

    res.status(500).json({
      error: 'Gagal mengambil riwayat pengukuran'
    });

  }
});


app.put('/api/settings', async (req, res) => {
  try {
    const data = req.body;

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return res.status(400).json({
        success: false,
        message: 'Data pengaturan tidak valid.'
      });
    }

    const requiredFields = [
      'capacity_liter',
      'threshold_habis_percent',
      'threshold_kritis_percent',
      'threshold_rendah_percent'
    ];

    if (!requiredFields.every(field =>
      Object.prototype.hasOwnProperty.call(data, field)
    )) {
      return res.status(400).json({
        success: false,
        message: 'Pengaturan belum lengkap.'
      });
    }

    const capacity = Number(data.capacity_liter);
    const habis = Number(data.threshold_habis_percent);
    const kritis = Number(data.threshold_kritis_percent);
    const rendah = Number(data.threshold_rendah_percent);

    // Validasi kapasitas galon
    if (![5, 10].includes(capacity)) {
      return res.status(400).json({
        success: false,
        message: 'Kapasitas galon harus 5 atau 10 liter.'
      });
    }

    // Validasi batas persentase
    if (
      ![habis, kritis, rendah].every(Number.isFinite) ||
      !(habis >= 0 &&
        habis < kritis &&
        kritis < rendah &&
        rendah <= 100)
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Urutan batas harus: HABIS < KRITIS < RENDAH, ' +
          'dengan rentang 0 sampai 100%.'
      });
    }

    // Simpan pengaturan ke database
    const [result] = await pool.execute(
      `UPDATE devices
       SET capacity_liter = ?,
           threshold_habis_percent = ?,
           threshold_kritis_percent = ?,
           threshold_rendah_percent = ?
       WHERE device_id = ?`,
      [capacity, habis, kritis, rendah, '001']
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Dispenser tidak ditemukan.'
      });
    }

    res.set('Cache-Control', 'no-store');

    return res.json({
      success: true,
      message: 'Pengaturan berhasil disimpan.',
      settings: {
        capacity_liter: capacity,
        threshold_habis_percent: habis,
        threshold_kritis_percent: kritis,
        threshold_rendah_percent: rendah
      }
    });

  } catch (error) {
    console.error('Gagal menyimpan pengaturan:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat menyimpan pengaturan.'
    });
  }
});


app.post('/api/tare', async (req, res) => {
  try {
    // Pengguna wajib menyatakan galon sudah kosong.
    if (req.body?.confirm_empty !== true) {
      return res.status(400).json({
        success: false,
        message: 'Konfirmasi bahwa galon sudah kosong diperlukan.'
      });
    }

    // Periksa koneksi Worker ke MQTT Broker.
    if (!client.connected) {
      return res.status(503).json({
        success: false,
        message: 'Node.js Worker tidak terhubung ke MQTT.'
      });
    }

    // Periksa apakah ESP32 masih mengirim data terbaru.
    
    // Periksa status koneksi ESP32 melalui database.
    // Tidak memerlukan data berat terbaru karena
    // ESP32 memang belum mengirim pengukuran sebelum Tare.
    const [rows] = await pool.execute(
      `SELECT connection_status
       FROM devices
       WHERE device_id = ?`,
      ['001']
    );

    const device = rows[0];

    if (!device || device.connection_status !== 'ONLINE') {
      return res.status(409).json({
        success: false,
        message: 'ESP32 belum terhubung ke MQTT.'
      });
    }

    // Kirim perintah TARE ke ESP32 melalui MQTT.
    client.publish(
      'dispenser/001/status',
      'TARE',
      { qos: 1, retain: false },
      (error) => {
        if (error) {
          console.error('Gagal mengirim TARE:', error.message);

          return res.status(500).json({
            success: false,
            message: 'Gagal mengirim perintah TARE.'
          });
        }

        console.log('Perintah TARE telah dikirim ke MQTT Broker.');

        return res.status(202).json({
          success: true,
          message: 'Perintah TARE telah dikirim. Tunggu konfirmasi ESP32.'
        });
      }
    );

  } catch (error) {
    console.error('API TARE error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat memproses TARE.'
    });
  }
});

// Menjalankan web server
app.listen(WEB_PORT, '127.0.0.1', () => {
  console.log(
    `Website API aktif: http://127.0.0.1:${WEB_PORT}`
  );
});

// ========================================
// LOGIKA STATUS AIR
// ========================================

function getStatus(percent, habis, kritis, rendah) {
  if (percent <= habis) return 'HABIS';
  if (percent <= kritis) return 'KRITIS';
  if (percent <= rendah) return 'RENDAH';

  return 'NORMAL';
}

// ========================================
// KONEKSI MQTT
// ========================================

const client = mqtt.connect({
  host: process.env.MQTT_HOST,
  port: Number(process.env.MQTT_PORT || 8883),
  protocol: 'mqtts',
  username: process.env.MQTT_USERNAME,
  password: process.env.MQTT_PASSWORD,
  clientId: `nodejs-worker-001-${process.pid}`,
  clean: true,
  reconnectPeriod: 5000,
  connectTimeout: 10000,
  rejectUnauthorized: true
});

console.log('Smart Water Dispenser — Worker MQTT + MySQL');

client.on('connect', () => {
  console.log('MQTT ONLINE');

  client.subscribe(
    [TOPIC_RAW, TOPIC_AVAILABILITY],
    { qos: 1 },
    (error) => {
      if (error) {
        console.error('Gagal subscribe:', error.message);
      } else {
        console.log('Subscribe RAW dan AVAILABILITY berhasil');
      }
    }
  );
});

// ========================================
// MEMPROSES PESAN MQTT
// ========================================

async function processMessage(topic, payload) {

  // Memproses informasi koneksi ESP32
  if (topic === TOPIC_AVAILABILITY) {
    const availability = payload
      .toString('utf8')
      .trim()
      .toUpperCase();

    if (
      availability !== 'ONLINE' &&
      availability !== 'OFFLINE'
    ) {
      return;
    }

    await pool.execute(
      `UPDATE devices
       SET connection_status = ?
       WHERE device_id = ?`,
      [availability, DEVICE_ID]
    );

    console.log(`ESP32 ${availability}`);
    return;
  }

  if (topic !== TOPIC_RAW) return;

  let data;

  try {
    data = JSON.parse(payload.toString('utf8'));
  } catch {
    console.warn('Payload RAW bukan JSON valid');
    return;
  }

  // Memvalidasi data ESP32
  if (
    data?.device_id !== DEVICE_ID ||
    data.raw_valid !== true ||
    typeof data.weight_gram !== 'number' ||
    !Number.isFinite(data.weight_gram)
  ) {
    console.warn('Data sensor tidak valid, dilewati');
    return;
  }

  // ========================================
  // MEMBACA PENGATURAN DATABASE
  // ========================================

  const [rows] = await pool.execute(
    `SELECT
       capacity_liter,
       threshold_habis_percent,
       threshold_kritis_percent,
       threshold_rendah_percent,
       current_status
     FROM devices
     WHERE device_id = ?`,
    [DEVICE_ID]
  );

  if (rows.length === 0) {
    console.error('Perangkat 001 belum ada di tabel devices');
    return;
  }

  const device = rows[0];

  const capacity = Number(device.capacity_liter);
  const habis = Number(device.threshold_habis_percent);
  const kritis = Number(device.threshold_kritis_percent);
  const rendah = Number(device.threshold_rendah_percent);

  // Memvalidasi pengaturan status
  if (
    ![5, 10].includes(capacity) ||
    !(
      0 <= habis &&
      habis < kritis &&
      kritis < rendah &&
      rendah <= 100
    )
  ) {
    console.error(
      'Pengaturan galon/ambang persentase pada database tidak valid'
    );
    return;
  }

  // ========================================
  // MENGHITUNG AIR DAN STATUS
  // ========================================

  const weight = Math.max(0, data.weight_gram);

  const volume = weight / 1000;

  const percent = Math.min(
    100,
    (weight / (capacity * 1000)) * 100
  );

  const status = getStatus(
    percent,
    habis,
    kritis,
    rendah
  );

  const statusChanged = device.current_status !== status;

  // ========================================
  // MEMPERBARUI KONDISI TERBARU
  // ========================================

  await pool.execute(
    `UPDATE devices
     SET
       current_weight_gram = ?,
       current_volume_liter = ?,
       current_percentage = ?,
       current_status = ?,
       connection_status = 'ONLINE',
       last_seen_at = NOW()
     WHERE device_id = ?`,
    [
      weight,
      volume,
      percent,
      status,
      DEVICE_ID
    ]
  );

  // ========================================
  // MENYIMPAN RIWAYAT PENGUKURAN
  // ========================================

  const [latest] = await pool.execute(
    `SELECT recorded_at
     FROM water_readings
     WHERE device_id = ?
     ORDER BY id DESC
     LIMIT 1`,
    [DEVICE_ID]
  );

  const lastTime = latest.length
    ? new Date(latest[0].recorded_at).getTime()
    : 0;

  const historyDue =
    !latest.length ||
    (Date.now() - lastTime >= HISTORY_INTERVAL_MS);

  const reason = statusChanged
    ? 'STATUS_CHANGE'
    : (historyDue ? 'HOURLY' : null);

  if (reason) {
    await pool.execute(
      `INSERT INTO water_readings
       (
         device_id,
         weight_gram,
         volume_liter,
         percentage,
         status,
         record_reason
       )
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        DEVICE_ID,
        weight,
        volume,
        percent,
        status,
        reason
      ]
    );
  }

  // ========================================
  // MENGIRIM STATUS KE ESP32
  // ========================================

  client.publish(
    TOPIC_STATUS,
    status,
    {
      qos: 1,
      retain: false
    },
    (error) => {
      if (error) {
        console.error(
          'Gagal publish status:',
          error.message
        );
      }
    }
  );

  const time = new Date().toLocaleTimeString('id-ID');

  console.log(
    `[${time}] ${weight.toFixed(2)} g | ` +
    `${percent.toFixed(2)}% | ` +
    `${status} | ` +
    `histori: ${reason || '-'} | ` +
    `seq: ${data.seq ?? '-'}`
  );
}

// Memproses pesan secara berurutan
let queue = Promise.resolve();

client.on('message', (topic, payload) => {
  queue = queue
    .then(() => processMessage(topic, payload))
    .catch((error) => {
      console.error(
        'Gagal memproses MQTT/MySQL:',
        error.message
      );
    });
});

// ========================================
// PENANGANAN KONEKSI
// ========================================

client.on('reconnect', () => {
  console.log('Menyambungkan MQTT kembali...');
});

client.on('offline', () => {
  console.warn('Koneksi MQTT Worker OFFLINE');
});

client.on('error', (error) => {
  console.error('Error MQTT:', error.message);
});
