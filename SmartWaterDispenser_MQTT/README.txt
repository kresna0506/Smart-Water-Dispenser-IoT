SMART WATER DISPENSER — ESP32 MQTT TLS TEST

1. Arduino IDE: buka SmartWaterDispenser_MQTT.ino
2. Pastikan secrets.h berada di folder yang sama.
3. Isi WIFI_SSID, WIFI_PASSWORD, MQTT_PASSWORD dalam secrets.h.
4. Unduh PEM CA untuk Serverless dari EMQX Cloud -> Deployment Overview / Connection Guide.
   Tempel sertifikat PEM utuh (BEGIN ... END) dalam MQTT_CA_CERT pada secrets.h.
5. Pastikan library: PubSubClient, HX711 by bogde, LiquidCrystal_I2C.
6. ESP32 Dev Module, upload, Serial Monitor 115200.
7. Tare hanya saat galon kosong dan pompa telah terpasang: kirim t.
8. ESP32 menerbitkan data berat setiap 10 detik pada dispenser/001/raw.
9. MQTTX subscribe dispenser/001/raw dan dispenser/001/availability.
10. Tes status via MQTTX publish teks RENDAH/KRITIS/HABIS/NORMAL/ISI_ULANG
    pada dispenser/001/status; retain OFF, QoS 1 direkomendasikan.
11. Node.js Worker nanti mengirim status ke dispenser/001/status.

PERHATIAN:
- Jangan unggah secrets.h ke GitHub.
- Kalibrasi 94.2222 masih sementara, verifikasi dengan volume air terukur.
- RAW=0 akan dianggap error; pembacaan RAW yang konstan tidak-nol tetap perlu dicek.
- Tare tidak disimpan setelah ESP32 reset.
- Mode isi ulang saat ini hanya mematikan alarm; workflow penuh akan diurus Worker.
- Jangan pakai setInsecure() atau mematikan pemeriksaan sertifikat TLS.
- Periksa batas arus buzzer; LCD 5V tidak boleh membuat GPIO I2C ESP32 menerima 5V.
