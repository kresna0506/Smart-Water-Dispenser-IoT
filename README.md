# Smart Water Dispenser — Sistem Pemantauan & Kontrol Dispenser Air Berbasis IoT

Proyek akhir mata kuliah Internet of Things (IoT) yang merancang dan membangun sistem **Smart Water Dispenser** berbasis arsitektur IoT 4 lapis (*Smart Things*, *Network Layer*, *Gateway/Middleware*, dan *Application Layer*). Sistem ini menghubungkan sensor dan aktuator perangkat keras dengan layanan *backend* **Node.js** melalui protokol **MQTT** serta basis data **MySQL** untuk pencatatan riwayat dan pemantauan secara *real-time*.

## Arsitektur & Komponen Sistem

* **Perangkat Keras & Sensor (*Smart Things Layer*):** Mikrokontroler dan modul sensor untuk mendeteksi ketersediaan/ketinggian air, suhu, serta mengendalikan aktuator katup atau pompa dispenser.
* **Middleware & MQTT Worker (`Logika Smart Water Dispenser/nodejs-worker/`):** Layanan *worker* berbasis **Node.js** yang berlangganan (*subscribe*) dan mengirim (*publish*) topik data telemetri dari broker **MQTT**, memproses logika otomasi, serta meneruskannya ke basis data.
* **Basis Data Relasional (`Database/smart_water_dispenser.sql`):** Skema basis data **MySQL** untuk menyimpan log pembacaan sensor, status perangkat, dan riwayat penggunaan dispenser.
* **Antarmuka Pemantauan (*Application Layer*):** Tampilan pemantauan status dispenser dan kontrol perangkat bagi pengguna.

## Teknologi yang Digunakan
* **Protokol Komunikasi IoT:** MQTT
* **Backend / Worker:** Node.js (`mqtt`, `dotenv`)
* **Database:** MySQL (`smart_water_dispenser.sql`)
* **Hardware / Firmware:** Mikrokontroler & Sensor IoT

## Dokumentasi & Pratinjau Sistem
*(Unggah gambar diagram arsitektur 4-layer, skema rangkaian, atau tangkapan layar aplikasi ke folder `docs/` di repositori, lalu tampilkan di sini menggunakan format `![Arsitektur Sistem](docs/nama-gambar.png)`)*

## Cara Menjalankan di Lokal
1. Clone repositori ini:
   ```bash
   git clone [https://github.com/kresna0506/Smart-Water-Dispenser-IoT.git](https://github.com/kresna0506/Smart-Water-Dispenser-IoT.git)
