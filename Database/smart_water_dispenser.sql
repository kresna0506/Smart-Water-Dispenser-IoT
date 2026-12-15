-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Waktu pembuatan: 22 Nov 2026 pada 14.54
-- Versi server: 10.4.32-MariaDB
-- Versi PHP: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `smart_water_dispenser`
--

-- --------------------------------------------------------

--
-- Struktur dari tabel `devices`
--

CREATE TABLE `devices` (
  `device_id` varchar(10) NOT NULL,
  `capacity_liter` tinyint(3) UNSIGNED NOT NULL DEFAULT 5,
  `threshold_habis_percent` decimal(5,2) NOT NULL DEFAULT 4.00,
  `threshold_kritis_percent` decimal(5,2) NOT NULL DEFAULT 10.00,
  `threshold_rendah_percent` decimal(5,2) NOT NULL DEFAULT 20.00,
  `current_weight_gram` decimal(10,2) DEFAULT NULL,
  `current_volume_liter` decimal(8,3) DEFAULT NULL,
  `current_percentage` decimal(5,2) DEFAULT NULL,
  `current_status` enum('NORMAL','RENDAH','KRITIS','HABIS','ISI_ULANG') DEFAULT NULL,
  `connection_status` enum('ONLINE','OFFLINE') NOT NULL DEFAULT 'OFFLINE',
  `last_seen_at` datetime DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data untuk tabel `devices`
--

INSERT INTO `devices` (`device_id`, `capacity_liter`, `threshold_habis_percent`, `threshold_kritis_percent`, `threshold_rendah_percent`, `current_weight_gram`, `current_volume_liter`, `current_percentage`, `current_status`, `connection_status`, `last_seen_at`, `updated_at`) VALUES
('001', 5, 4.00, 10.00, 25.00, 910.33, 0.910, 18.21, 'RENDAH', 'OFFLINE', '2026-11-20 23:57:46', '2026-11-20 16:58:34');

-- --------------------------------------------------------

--
-- Struktur dari tabel `water_readings`
--

CREATE TABLE `water_readings` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `device_id` varchar(10) NOT NULL,
  `weight_gram` decimal(10,2) NOT NULL,
  `volume_liter` decimal(8,3) NOT NULL,
  `percentage` decimal(5,2) NOT NULL,
  `status` enum('NORMAL','RENDAH','KRITIS','HABIS','ISI_ULANG') NOT NULL,
  `record_reason` enum('HOURLY','STATUS_CHANGE') NOT NULL,
  `recorded_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data untuk tabel `water_readings`
--

INSERT INTO `water_readings` (`id`, `device_id`, `weight_gram`, `volume_liter`, `percentage`, `status`, `record_reason`, `recorded_at`) VALUES
(1, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 00:34:15'),
(2, '001', 937.63, 0.938, 18.75, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 00:37:45'),
(3, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 00:39:56'),
(4, '001', 886.39, 0.886, 17.73, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 00:59:09'),
(5, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 00:59:40'),
(6, '001', 879.17, 0.879, 17.58, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 01:15:03'),
(7, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 01:15:53'),
(8, '001', 954.09, 0.954, 19.08, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 01:33:36'),
(9, '001', 1255.87, 1.256, 25.12, 'NORMAL', 'STATUS_CHANGE', '2026-11-20 01:34:47'),
(10, '001', 1191.15, 1.191, 23.82, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 01:35:47'),
(11, '001', 1189.20, 1.189, 23.78, 'NORMAL', 'STATUS_CHANGE', '2026-11-20 01:36:27'),
(12, '001', 848.34, 0.848, 16.97, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 01:36:47'),
(13, '001', 337.04, 0.337, 6.74, 'KRITIS', 'STATUS_CHANGE', '2026-11-20 01:39:28'),
(14, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 01:39:38'),
(15, '001', 309.17, 0.309, 6.18, 'KRITIS', 'STATUS_CHANGE', '2026-11-20 01:41:28'),
(16, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 01:41:38'),
(17, '001', 310.51, 0.311, 6.21, 'KRITIS', 'STATUS_CHANGE', '2026-11-20 01:42:18'),
(18, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 01:45:59'),
(19, '001', 403.00, 0.403, 8.06, 'KRITIS', 'STATUS_CHANGE', '2026-11-20 01:58:02'),
(20, '001', 575.48, 0.575, 11.51, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 01:58:12'),
(21, '001', 413.15, 0.413, 8.26, 'KRITIS', 'STATUS_CHANGE', '2026-11-20 01:59:42'),
(22, '001', 138.25, 0.138, 2.77, 'HABIS', 'STATUS_CHANGE', '2026-11-20 02:02:23'),
(23, '001', 309.84, 0.310, 6.20, 'KRITIS', 'STATUS_CHANGE', '2026-11-20 02:02:43'),
(24, '001', 532.40, 0.532, 10.65, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 02:02:53'),
(25, '001', 1087.39, 1.087, 21.75, 'NORMAL', 'STATUS_CHANGE', '2026-11-20 02:05:53'),
(26, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 02:08:43'),
(27, '001', 998.18, 0.998, 9.98, 'KRITIS', 'STATUS_CHANGE', '2026-11-20 02:10:16'),
(28, '001', 1153.50, 1.154, 11.54, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 02:10:26'),
(29, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 03:02:38'),
(30, '001', 1179.28, 1.179, 23.59, 'NORMAL', 'STATUS_CHANGE', '2026-11-20 03:22:11'),
(31, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 03:22:31'),
(32, '001', 316.32, 0.316, 6.33, 'KRITIS', 'STATUS_CHANGE', '2026-11-20 03:26:13'),
(33, '001', 1033.27, 1.033, 20.67, 'NORMAL', 'STATUS_CHANGE', '2026-11-20 03:26:23'),
(34, '001', 995.57, 0.996, 19.91, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 03:28:14'),
(35, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 03:30:14'),
(36, '001', 739.07, 0.739, 14.78, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 03:30:54'),
(37, '001', 439.28, 0.439, 8.79, 'KRITIS', 'STATUS_CHANGE', '2026-11-20 03:31:14'),
(38, '001', 127.89, 0.128, 2.56, 'HABIS', 'STATUS_CHANGE', '2026-11-20 03:31:34'),
(39, '001', 484.91, 0.485, 9.70, 'KRITIS', 'STATUS_CHANGE', '2026-11-20 03:41:56'),
(40, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 03:42:07'),
(41, '001', 534.96, 0.535, 10.70, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 03:42:37'),
(42, '001', 0.00, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 03:42:57'),
(43, '001', 811.45, 0.811, 16.23, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 03:43:17'),
(44, '001', 0.11, 0.000, 0.00, 'HABIS', 'STATUS_CHANGE', '2026-11-20 03:43:27'),
(45, '001', 7.35, 0.007, 0.15, 'HABIS', 'HOURLY', '2026-11-20 23:48:35'),
(46, '001', 919.84, 0.920, 18.40, 'RENDAH', 'STATUS_CHANGE', '2026-11-20 23:51:55');

--
-- Indexes for dumped tables
--

--
-- Indeks untuk tabel `devices`
--
ALTER TABLE `devices`
  ADD PRIMARY KEY (`device_id`);

--
-- Indeks untuk tabel `water_readings`
--
ALTER TABLE `water_readings`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_device_time` (`device_id`,`recorded_at`);

--
-- AUTO_INCREMENT untuk tabel yang dibuang
--

--
-- AUTO_INCREMENT untuk tabel `water_readings`
--
ALTER TABLE `water_readings`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=47;

--
-- Ketidakleluasaan untuk tabel pelimpahan (Dumped Tables)
--

--
-- Ketidakleluasaan untuk tabel `water_readings`
--
ALTER TABLE `water_readings`
  ADD CONSTRAINT `fk_water_readings_device` FOREIGN KEY (`device_id`) REFERENCES `devices` (`device_id`) ON UPDATE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
