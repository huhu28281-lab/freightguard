export async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.');
  return data;
}

export function formatMoney(value, currency = '') {
  if (value === null || value === undefined || value === '') return '–';
  const amount = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  return currency ? `${currency} ${amount}` : amount;
}

export function formatKst(isoString) {
  if (!isoString) return '–';
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(isoString));
}

export function statusLabel(status) {
  return ({ OK: '✅ 정상', WARN: '⚠ 확인 필요', ERROR: '❌ 오류' })[status] || '–';
}

export function statusBadge(status) {
  const badge = document.createElement('span');
  badge.className = `status status-${String(status).toLowerCase()}`;
  badge.textContent = statusLabel(status);
  return badge;
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
  })[character]);
}
