import { apiError, changed, json, nowIso, readJson, toMoney, isDate } from '../_lib/db.js';
import { normalize } from '../_lib/normalize.js';

function validId(params) {
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function parseRate(body) {
  const rate = toMoney(body.rate);
  const record = {
    customer: normalize(body.customer), pol: normalize(body.pol), pod: normalize(body.pod),
    container_type: normalize(body.container_type), charge_name: normalize(body.charge_name),
    currency: normalize(body.currency), rate, required: body.required ? 1 : 0,
    valid_from: body.valid_from, valid_to: body.valid_to || null,
  };
  if (Object.values(record).slice(0, 6).some((value) => !value)) throw new Error('필수 기준 운임 항목이 비어 있습니다.');
  if (rate === null) throw new Error('Rate는 유효한 숫자여야 합니다.');
  if (!isDate(record.valid_from) || (record.valid_to && !isDate(record.valid_to))) throw new Error('유효기간은 YYYY-MM-DD 형식이어야 합니다.');
  if (record.valid_to && record.valid_to < record.valid_from) throw new Error('Valid To는 Valid From보다 빠를 수 없습니다.');
  return record;
}

export async function onRequestPut({ request, env, params }) {
  const id = validId(params);
  if (!id) return apiError('기준 운임 ID가 올바르지 않습니다.');
  try {
    const rate = parseRate(await readJson(request));
    const updatedAt = nowIso();
    const result = await env.DB.prepare(`
      UPDATE rate_master SET
        customer = ?, pol = ?, pod = ?, container_type = ?, charge_name = ?, currency = ?,
        rate = ?, required = ?, valid_from = ?, valid_to = ?, updated_at = ?
      WHERE id = ?
    `).bind(
      rate.customer, rate.pol, rate.pod, rate.container_type, rate.charge_name, rate.currency,
      rate.rate, rate.required, rate.valid_from, rate.valid_to, updatedAt, id,
    ).run();
    if (!changed(result)) return apiError('기준 운임을 찾을 수 없습니다.', 404);
    return json({ id, ...rate, updated_at: updatedAt });
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) return apiError('동일 조건과 시작일의 기준 운임이 이미 등록되어 있습니다.', 409);
    return apiError(error.message);
  }
}

export async function onRequestDelete({ env, params }) {
  const id = validId(params);
  if (!id) return apiError('기준 운임 ID가 올바르지 않습니다.');
  const result = await env.DB.prepare('DELETE FROM rate_master WHERE id = ?').bind(id).run();
  if (!changed(result)) return apiError('기준 운임을 찾을 수 없습니다.', 404);
  return new Response(null, { status: 204 });
}
