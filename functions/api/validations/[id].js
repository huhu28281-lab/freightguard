import { apiError, json } from '../_lib/db.js';

function makeCheck(status, message = null, extra = {}) {
  return { status, message, ...extra };
}

export async function onRequestGet({ env, params }) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id < 1) return apiError('검증 이력 ID가 올바르지 않습니다.');
  const validation = await env.DB.prepare('SELECT * FROM shipment_validation WHERE id = ?').bind(id).first();
  if (!validation) return apiError('검증 이력을 찾을 수 없습니다.', 404);
  const chargeResult = await env.DB.prepare(`
    SELECT charge_name, input_currency, input_amount, standard_currency, standard_amount,
           difference_amount, difference_percent, validation_status, validation_message
    FROM shipment_charge WHERE validation_id = ? ORDER BY id
  `).bind(id).all();
  const charges = chargeResult.results;
  const messages = charges.map((charge) => charge.validation_message).filter(Boolean);
  const chargeCounts = new Map();
  for (const charge of charges.filter((charge) => charge.input_amount !== null)) {
    chargeCounts.set(charge.charge_name, (chargeCounts.get(charge.charge_name) || 0) + 1);
  }
  const duplicateEntries = [...chargeCounts.entries()].filter(([, count]) => count >= 2);
  const duplicateMessage = duplicateEntries.length
    ? duplicateEntries.map(([name, count]) => `${name}이 ${count}회 입력되었습니다. 중복 여부를 확인하십시오.`).join(' ')
    : null;
  if (duplicateMessage) messages.push(duplicateMessage);
  const requiredMessages = charges.filter((charge) => charge.input_amount === null && charge.validation_status === 'ERROR')
    .map((charge) => charge.validation_message).filter(Boolean);
  const currencyMessages = charges.filter((charge) => charge.validation_message?.includes('입력 통화'))
    .map((charge) => charge.validation_message);
  let totalMessage = null;
  if (validation.total_status === 'ERROR') {
    const difference = Math.abs(Number(validation.calculated_total) - Number(validation.input_total));
    const formatter = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    totalMessage = `Total 금액이 ${validation.total_currency} ${formatter.format(difference)} 차이납니다. (계산 ${formatter.format(validation.calculated_total)} / 입력 ${formatter.format(validation.input_total)})`;
    messages.push(totalMessage);
  }
  const checks = {
    currency: makeCheck(currencyMessages.length ? 'ERROR' : 'OK', currencyMessages.join(' ') || null),
    duplicate: makeCheck(duplicateMessage ? 'WARN' : 'OK', duplicateMessage),
    required_charge: makeCheck(requiredMessages.length ? 'ERROR' : 'OK', requiredMessages.join(' ') || null),
    total: validation.total_status === null
      ? makeCheck(null, null)
      : makeCheck(validation.total_status, totalMessage, {
        calculated_total: validation.calculated_total,
        input_total: validation.input_total,
      }),
  };
  return json({
    id: validation.id,
    overall_status: validation.overall_status,
    shipment: {
      customer: validation.customer, bl_no: validation.bl_no, pol: validation.pol, pod: validation.pod,
      container_type: validation.container_type, base_date: validation.base_date,
      input_total: validation.input_total, total_currency: validation.total_currency,
    },
    charges,
    checks,
    summary_messages: [...new Set(messages)],
    calculated_total: validation.calculated_total,
    created_at: validation.created_at,
  });
}
