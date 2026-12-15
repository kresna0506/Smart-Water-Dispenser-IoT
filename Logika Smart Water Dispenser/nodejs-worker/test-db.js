
'use strict';

require('dotenv').config();

const mysql = require('mysql2/promise');

async function testDatabase() {
  let connection;

  try {
    console.log('================================');
    console.log('PENGUJIAN DATABASE MYSQL');
    console.log('SMART WATER DISPENSER');
    console.log('================================');

    console.log('Menghubungkan ke MySQL...');

    connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      connectTimeout: 10000
    });

    console.log('Koneksi MySQL BERHASIL!');
    console.log('');

    // Membaca konfigurasi dispenser
    const [rows] = await connection.execute(
      `SELECT
         device_id,
         capacity_liter,
         threshold_rendah_percent,
         threshold_kritis_percent,
         threshold_habis_percent
       FROM devices
       WHERE device_id = ?`,
      ['001']
    );

    if (rows.length === 0) {
      console.log('Perangkat 001 belum ditemukan di database.');
      return;
    }

    const device = rows[0];

    console.log('DATA DISPENSER');
    console.log('-------------------------------');
    console.log(`Device ID       : ${device.device_id}`);
    console.log(`Kapasitas Galon : ${device.capacity_liter} liter`);
    console.log(`Batas RENDAH   : ${device.threshold_rendah_percent}%`);
    console.log(`Batas KRITIS   : ${device.threshold_kritis_percent}%`);
    console.log(`Batas HABIS    : ${device.threshold_habis_percent}%`);

    console.log('');
    console.log('Pengujian database SELESAI.');
  } catch (error) {
    console.error('Koneksi atau query MySQL GAGAL!');
    console.error('Pesan error:', error.message);
    process.exitCode = 1;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

testDatabase();
