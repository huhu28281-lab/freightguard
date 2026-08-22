import { apiError, isDate, json, nowIso, readJson, toMoney } from './_lib/db.js';
import { normalize } from './_lib/normalize.js';

function parseRate(body) {
  const rate = toMoney(body.rate);
  const record = {
    customer: normalize(body.customer),
    pol: normalize(body.pol),
    pod: normalize(body.pod),
    container_type: normalize(body.container_type),
    charge_name: normalize(body.charge_name),
    currency: normalize(body.currency),
    rate,
    required: body.required ? 1 : 0,
    valid_from: body.valid_from,
    valid_to: body.valid_to || null,
  };

  if (Object.values(record).slice(0, 6).some((value) => !value)) {
    throw new Error('Customer, POL, POD, Container, Charge, Currency는 필수입니다.');
  }
  if (rate === null) throw new Error('Rate는 유효한 숫자여야 합니다.');
  if (!isDate(record.valid_from) || (record.valid_to && !isDate(record.valid_to))) {
    throw new Error('유효기간은 YYYY-MM-DD 형식이어야 합니다.');
  }
  if (record.valid_to && record.valid_to < record.valid_from) {
    throw new Error('Valid To는 Valid From보다 빠를 수 없습니다.');
  }
  return record;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const filters = ['customer', 'pol', 'pod']
    .map((name) => [name, url.searchParams.get(name)])
    .filter(([, value]) => value);
  const where = filters.map(([name]) => `${name} = ?`).join(' AND ');
  const values = filters.map(([, value]) => normalize(value));
  const query = `SELECT * FROM rate_master${where ? ` WHERE ${where}` : ''} ORDER BY customer, pol, pod, container_type, charge_name, valid_from DESC`;
  const result = await env.DB.prepare(query).bind(...values).all();
  return json({ rates: result.results });
}

export async function onRequestPost({ request, env }) {
  try {
    const rate = parseRate(await readJson(request));
    const timestamp = nowIso();
    const result = await env.DB.prepare(`
      INSERT INTO rate_master (
        customer, pol, pod, container_type, charge_name, currency, rate, required,
        valid_from, valid_to, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      rate.customer, rate.pol, rate.pod, rate.container_type, rate.charge_name,
      rate.currency, rate.rate, rate.required, rate.valid_from, rate.valid_to,
      timestamp, timestamp,
    ).run();
    return json({ id: result.meta.last_row_id, ...rate, created_at: timestamp, updated_at: timestamp }, 201);
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) {
      return apiError('동일 조건과 시작일의 기준 운임이 이미 등록되어 있습니다.', 409);
    }
    return apiError(error.message);
  }
}
