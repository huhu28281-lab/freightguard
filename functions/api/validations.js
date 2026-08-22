import { apiError, json, nowIso, readJson } from './_lib/db.js';
import { runValidation } from './validate.js';

export async function onRequestGet({ request, env }) {
  const requestedLimit = Number(new URL(request.url).searchParams.get('limit') || 50);
  const limit = Number.isInteger(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 50) : 50;
  const result = await env.DB.prepare(`
    SELECT id, customer, bl_no, pol, pod, container_type, base_date, overall_status, created_at
    FROM shipment_validation ORDER BY created_at DESC LIMIT ?
  `).bind(limit).all();
  return json({ validations: result.results });
}

export async function onRequestPost({ request, env }) {
  try {
    const result = await runValidation(env, await readJson(request));
    const createdAt = nowIso();
    const totalStatus = result.shipment.input_total === null ? null : result.checks.total.status;
    const header = await env.DB.prepare(`
      INSERT INTO shipment_validation (
        customer, bl_no, pol, pod, container_type, base_date, input_total, calculated_total,
        total_currency, total_status, overall_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      result.shipment.customer, result.shipment.bl_no, result.shipment.pol, result.shipment.pod,
      result.shipment.container_type, result.shipment.base_date, result.shipment.input_total,
      result.calculated_total, result.shipment.total_currency, totalStatus, result.overall_status, createdAt,
    ).run();
    const validationId = header.meta.last_row_id;
    const statements = result.charges.map((charge) => env.DB.prepare(`
      INSERT INTO shipment_charge (
        validation_id, charge_name, input_currency, input_amount, standard_currency, standard_amount,
        difference_amount, difference_percent, validation_status, validation_message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      validationId, charge.charge_name, charge.input_currency, charge.input_amount,
      charge.standard_currency, charge.standard_amount, charge.difference_amount,
      charge.difference_percent, charge.validation_status, charge.validation_message,
    ));
    if (statements.length > 0) await env.DB.batch(statements);
    return json({ id: validationId, ...result, created_at: createdAt }, 201);
  } catch (error) {
    return apiError(error.message);
  }
}
