export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
  });
}

export function apiError(message, status = 400) {
  return json({ error: message }, status);
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new Error('JSON 요청 본문이 올바르지 않습니다.');
  }
}

export function nowIso() {
  return new Date().toISOString();
}

export function isDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function toMoney(value) {
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return null;
  return Math.round((numberValue + Number.EPSILON) * 100) / 100;
}

export function changed(result) {
  return Number(result.meta?.changes || 0) > 0;
}
