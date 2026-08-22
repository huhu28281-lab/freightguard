import { apiError, json, readJson, toMoney, isDate } from './_lib/db.js';
import { normalize } from './_lib/normalize.js';
import { validateFreight } from './_lib/validator.js';

export function parseValidationRequest(body) {
  const shipment = {
    customer: normalize(body.customer), bl_no: body.bl_no?.trim() || null,
    pol: normalize(body.pol), pod: normalize(body.pod), container_type: normalize(body.container_type),
    base_date: body.base_date, input_total: body.input_total === '' || body.input_total === undefined ? null : toMoney(body.input_total),
    total_currency: body.total_currency ? normalize(body.total_currency) : null,
  };
  if (!shipment.customer || !shipment.pol || !shipment.pod || !shipment.container_type || !isDate(shipment.base_date)) {
    throw new Error('Customer, POL, POD, Container Type, 기준일자는 필수입니다.');
  }
  if (body.input_total !== '' && body.input_total !== undefined && shipment.input_total === null) throw new Error('입력 Total은 유효한 숫자여야 합니다.');
  if (shipment.input_total !== null && !shipment.total_currency) throw new Error('입력 Total이 있으면 통화도 입력해야 합니다.');
  const charges = Array.isArray(body.charges) ? body.charges.map((charge) => ({
    charge_name: normalize(charge.charge_name), currency: normalize(charge.currency), amount: toMoney(charge.amount),
  })) : [];
  if (charges.length === 0) throw new Error('최소 한 건의 Charge를 입력해야 합니다.');
  if (charges.some((charge) => !charge.charge_name || !charge.currency || charge.amount === null)) {
    throw new Error('모든 Charge의 이름, 통화, 금액을 입력해야 합니다.');
  }
  return { shipment, charges };
}

export async function runValidation(env, body) {
  const { shipment, charges } = parseValidationRequest(body);
  const rateRows = await env.DB.prepare(`
    SELECT * FROM rate_master
    WHERE customer = ? AND pol = ? AND pod = ? AND container_type = ?
  `).bind(shipment.customer, shipment.pol, shipment.pod, shipment.container_type).all();
  return validateFreight({ shipment, charges, rateRows: rateRows.results });
}

export async function onRequestPost({ request, env }) {
  try {
    return json(await runValidation(env, await readJson(request)));
  } catch (error) {
    return apiError(error.message);
  }
}
