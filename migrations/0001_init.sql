-- FreightGuard 초기 D1 스키마
CREATE TABLE rate_master (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  customer       TEXT    NOT NULL,
  pol            TEXT    NOT NULL,
  pod            TEXT    NOT NULL,
  container_type TEXT    NOT NULL,
  charge_name    TEXT    NOT NULL,
  currency       TEXT    NOT NULL,
  rate           REAL    NOT NULL,
  required       INTEGER NOT NULL DEFAULT 0,
  valid_from     TEXT    NOT NULL,
  valid_to       TEXT,
  created_at     TEXT    NOT NULL,
  updated_at     TEXT    NOT NULL,
  UNIQUE (customer, pol, pod, container_type, charge_name, valid_from)
);

CREATE INDEX idx_rate_lookup
  ON rate_master (customer, pol, pod, container_type, charge_name);

CREATE TABLE shipment_validation (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  customer         TEXT NOT NULL,
  bl_no            TEXT,
  pol              TEXT NOT NULL,
  pod              TEXT NOT NULL,
  container_type   TEXT NOT NULL,
  base_date        TEXT NOT NULL,
  input_total      REAL,
  calculated_total REAL,
  total_currency   TEXT,
  total_status     TEXT,
  overall_status   TEXT NOT NULL,
  created_at       TEXT NOT NULL
);

CREATE TABLE shipment_charge (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  validation_id      INTEGER NOT NULL REFERENCES shipment_validation(id),
  charge_name        TEXT    NOT NULL,
  input_currency     TEXT,
  input_amount       REAL,
  standard_currency  TEXT,
  standard_amount    REAL,
  difference_amount  REAL,
  difference_percent REAL,
  validation_status  TEXT    NOT NULL,
  validation_message TEXT
);

CREATE INDEX idx_charge_validation ON shipment_charge (validation_id);
