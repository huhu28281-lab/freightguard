import { escapeHtml, formatMoney, statusBadge, statusLabel } from './common.js';

function renderChecks(checks, totalCurrency) {
  const labels = { currency: '통화 일치', duplicate: '중복 Charge', required_charge: '필수 Charge', total: 'Total 검증' };
  return Object.entries(labels).map(([key, label]) => {
    const check = checks[key] || { status: null, message: null };
    let detail = check.message || (check.status === null ? '검증 생략' : statusLabel(check.status));
    if (key === 'total' && check.status && check.calculated_total !== undefined) {
      detail = `${statusLabel(check.status)} (계산 ${formatMoney(check.calculated_total, totalCurrency)} / 입력 ${formatMoney(check.input_total, totalCurrency)})`;
    }
    return `<div class="check-row"><strong>${label}</strong><span class="status-text status-text-${String(check.status).toLowerCase()}">${escapeHtml(detail)}</span></div>`;
  }).join('');
}

function differenceMoney(value) {
  if (value === null || value === undefined) return '–';
  return `${value >= 0 ? '+' : ''}${formatMoney(value)}`;
}

function differencePercent(value) {
  if (value === null || value === undefined) return '–';
  return `${value >= 0 ? '+' : ''}${Number(value).toFixed(1)}%`;
}

/** 인라인 검증 결과와 저장 이력 상세 화면이 공통으로 사용하는 렌더러입니다. */
export function renderValidationResult(container, result, options = {}) {
  const { showActions = false, onSave, onRetry } = options;
  const shipment = result.shipment;
  container.innerHTML = `<div class="result-heading"><div><p class="eyebrow">FREIGHT AUDIT RESULT</p><h1>검증 결과</h1><p>${escapeHtml(shipment.customer)} / ${escapeHtml(shipment.pol)} → ${escapeHtml(shipment.pod)} / ${escapeHtml(shipment.container_type)}</p><p class="result-meta">BL No. ${escapeHtml(shipment.bl_no || '–')} · 기준일자 ${shipment.base_date}</p></div><div id="overall-status"></div></div><section class="panel result-panel"><div class="table-wrap"><table><thead><tr><th>Charge</th><th>기준</th><th>입력</th><th class="number">차이</th><th class="number">차이%</th><th>결과</th></tr></thead><tbody>${result.charges.map((charge) => `<tr><td>${escapeHtml(charge.charge_name)}</td><td>${formatMoney(charge.standard_amount, charge.standard_currency)}</td><td>${formatMoney(charge.input_amount, charge.input_currency)}</td><td class="number">${differenceMoney(charge.difference_amount)}</td><td class="number">${differencePercent(charge.difference_percent)}</td><td><span class="status-text status-text-${String(charge.validation_status).toLowerCase()}">${escapeHtml(charge.validation_message || statusLabel(charge.validation_status))}</span></td></tr>`).join('')}</tbody></table></div><div class="checks"><h2>추가 검사</h2>${renderChecks(result.checks, shipment.total_currency)}</div><div class="summary"><h2>최종 안내</h2><p>고객에게 운임을 전달하기 전에 다음을 확인하십시오.</p>${result.summary_messages.length ? `<ul>${result.summary_messages.map((message) => `<li>${escapeHtml(message)}</li>`).join('')}</ul>` : '<p class="status-text status-text-ok">✅ 모든 검증 항목이 정상입니다.</p>'}</div>${showActions ? '<div class="result-actions"><button type="button" id="save-validation" class="button button-primary">검증 결과 저장</button><button type="button" id="retry-validation" class="button button-secondary">다시 검증하기</button></div>' : ''}</section>`;
  container.querySelector('#overall-status').append(statusBadge(result.overall_status));
  if (showActions) {
    container.querySelector('#save-validation').addEventListener('click', () => onSave?.());
    container.querySelector('#retry-validation').addEventListener('click', () => onRetry?.());
  }
}
