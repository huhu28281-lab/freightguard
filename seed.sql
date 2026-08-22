-- 최초 동작 확인을 위한 샘플 기준 운임입니다.
-- 실제 계약 운임은 기준 운임 관리 화면에서 등록·수정할 수 있습니다.
INSERT INTO rate_master (
  customer, pol, pod, container_type, charge_name,
  currency, rate, required, valid_from, valid_to, created_at, updated_at
) VALUES
  ('A사', 'INCHEON', 'WEIHAI', '40HC', 'OCEAN FREIGHT', 'USD', 410.00, 1, '2026-01-01', NULL, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('A사', 'INCHEON', 'WEIHAI', '40HC', 'TRUCKING', 'USD', 3728.00, 1, '2026-01-01', NULL, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('A사', 'INCHEON', 'WEIHAI', '40HC', 'HANDLING', 'USD', 35.00, 1, '2026-01-01', NULL, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('A사', 'INCHEON', 'WEIHAI', '40HC', 'PSM', 'USD', 518.00, 1, '2026-01-01', NULL, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
