-- Esquema inicial. Compatible con MySQL 8 y MariaDB 10.6+ (Hostinger).
-- Todas las fechas en UTC. Collation utf8mb4_unicode_ci porque MariaDB no tiene utf8mb4_0900_ai_ci.

CREATE TABLE configuracion (
  id TINYINT UNSIGNED NOT NULL DEFAULT 1 PRIMARY KEY,
  duracion_min SMALLINT UNSIGNED NOT NULL DEFAULT 50,
  pausa_min SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  anticipacion_min_h SMALLINT UNSIGNED NOT NULL DEFAULT 24,
  ventana_dias SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  precio_virtual INT UNSIGNED NOT NULL DEFAULT 50000,
  precio_presencial INT UNSIGNED NOT NULL DEFAULT 50000,
  plazo_pago_h SMALLINT UNSIGNED NOT NULL DEFAULT 12,
  transf_alias VARCHAR(60) NOT NULL DEFAULT '',
  transf_cvu VARCHAR(22) NOT NULL DEFAULT '',
  transf_titular VARCHAR(120) NOT NULL DEFAULT '',
  direccion VARCHAR(200) NOT NULL DEFAULT '',
  link_videollamada VARCHAR(300) NOT NULL DEFAULT '',
  whatsapp VARCHAR(20) NOT NULL DEFAULT '',
  actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT configuracion_una_fila CHECK (id = 1),
  CONSTRAINT configuracion_duracion CHECK (duracion_min BETWEEN 10 AND 240)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO configuracion (id) VALUES (1);

-- Semana tipo, en hora argentina. dia_semana: 1 = lunes … 7 = domingo.
CREATE TABLE franjas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  dia_semana TINYINT UNSIGNED NOT NULL,
  desde TIME NOT NULL,
  hasta TIME NOT NULL,
  acepta_presencial BOOLEAN NOT NULL DEFAULT TRUE,
  acepta_virtual BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT franjas_dia CHECK (dia_semana BETWEEN 1 AND 7),
  CONSTRAINT franjas_orden CHECK (desde < hasta),
  CONSTRAINT franjas_modalidad CHECK (acepta_presencial OR acepta_virtual),
  KEY franjas_dia_semana (dia_semana)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Vacaciones, feriados o una tarde libre. Intervalo [inicio, fin) en UTC.
CREATE TABLE bloqueos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inicio DATETIME NOT NULL,
  fin DATETIME NOT NULL,
  motivo VARCHAR(200) NULL,
  CONSTRAINT bloqueos_orden CHECK (inicio < fin),
  KEY bloqueos_rango (inicio, fin)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE turnos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  codigo CHAR(7) NOT NULL,
  modalidad ENUM('PRESENCIAL', 'VIRTUAL') NOT NULL,
  inicio DATETIME NOT NULL,
  fin DATETIME NOT NULL,
  estado ENUM('PENDIENTE_PAGO', 'CONFIRMADO', 'VENCIDO', 'CANCELADO', 'REALIZADO', 'AUSENTE') NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  telefono VARCHAR(20) NOT NULL,
  email VARCHAR(160) NOT NULL DEFAULT '',
  monto INT UNSIGNED NULL,
  vence_en DATETIME NULL,
  origen ENUM('WEB', 'PANEL') NOT NULL,
  ip_hash CHAR(64) NULL,
  privacidad_aceptada_en DATETIME NULL,
  visto_en DATETIME NULL,
  pago_recibido_en DATETIME NULL,
  cancelado_en DATETIME NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Segunda barrera contra superposiciones: vale el inicio solo si el turno está activo.
  -- Un pendiente con el plazo vencido sigue acá hasta pasar a VENCIDO: la reserva lo vence dentro de su transacción.
  slot_activo DATETIME AS (IF(estado IN ('PENDIENTE_PAGO', 'CONFIRMADO'), inicio, NULL)) STORED,
  UNIQUE KEY turnos_codigo (codigo),
  UNIQUE KEY turnos_slot_activo (slot_activo),
  KEY turnos_inicio (inicio),
  KEY turnos_estado_vence (estado, vence_en),
  KEY turnos_telefono (telefono, creado_en),
  KEY turnos_ip (ip_hash, creado_en),
  CONSTRAINT turnos_orden CHECK (inicio < fin)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Una sola fila: toda creación o movimiento de turnos hace SELECT … FOR UPDATE sobre ella (ver Turnos.php).
CREATE TABLE agenda_lock (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY
) ENGINE=InnoDB;

INSERT INTO agenda_lock (id) VALUES (1);

CREATE TABLE login_intentos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ip_hash CHAR(64) NOT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY login_intentos_ip (ip_hash, creado_en),
  KEY login_intentos_fecha (creado_en)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
