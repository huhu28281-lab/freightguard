import { api, escapeHtml, formatKst, formatMoney, statusBadge } from './common.js';

const rateForm = document.querySelector('#rate-form');
const rateSubmit = document.querySelector('#rate-submit');
const cancelEdit = document.querySelector('#cancel-edit');
const feedback = document.querySelector('#form-feedback');
const ratesBody = document.querySelector('#rates-body');
const historyBody = document.querySelector('#history-body');
const contractOcrButton = document.querySelector('#contract-ocr-button');
const contractOcrFeedback = document.querySelector('#contract-ocr-feedback');
const contractOcrPreview = document.querySelector('#contract-ocr-preview');
let editingId = null;
let currentRates = [];

function setFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.classList.toggle('feedback-error', isError);
}

function formData() {
  const data = Object.fromEntries(new FormData(rateForm));
  return { ...data, required: rateForm.elements.required.checked };
}

async function runContractOcr() {
  const file = document.querySelector('input[name="contract_pdf"]').files[0];
  if (!file) {
    contractOcrFeedback.textContent = '분석할 계약서 PDF를 선택해 주세요.';
    contractOcrFeedback.classList.add('feedback-error');
    return;
  }

  contractOcrButton.disabled = true;
  contractOcrFeedback.classList.remove('feedback-error');
  contractOcrFeedback.textContent = '계약서에서 운임 정보를 추출하고 있습니다…';
  try {
    const upload = new FormData();
    upload.append('file', file);
    const response = await fetch('/api/ocr', { method: 'POST', body: upload });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '계약서 OCR 처리에 실패했습니다.');

    const [rate] = data.charges;
    if (rate) {
      rateForm.elements.charge_name.value = rate.charge_name;
      rateForm.elements.currency.value = rate.currency;
      rateForm.elements.rate.value = rate.amount;
      contractOcrFeedback.textContent = `첫 번째 운임 항목(${rate.charge_name})을 등록 양식에 반영했습니다. ${data.notice}`;
      window.scrollTo({ top: rateForm.getBoundingClientRect().top + window.scrollY - 20, behavior: 'smooth' });
    } else {
      contractOcrFeedback.textContent = `자동으로 인식한 운임 행이 없습니다. OCR 원문을 확인해 직접 입력해 주세요. ${data.notice}`;
    }
    contractOcrPreview.querySelector('pre').textContent = data.extracted_text || '추출된 텍스트가 없습니다.';
    contractOcrPreview.classList.remove('is-hidden');
  } catch (error) {
    contractOcrFeedback.textContent = error.message;
    contractOcrFeedback.classList.add('feedback-error');
  } finally {
    contractOcrButton.disabled = false;
  }
}

function resetForm() {
  editingId = null;
  rateForm.reset();
  rateForm.elements.currency.value = 'USD';
  rateSubmit.textContent = '기준 운임 등록';
  document.querySelector('#rate-form-title').textContent = '기준 운임 등록';
  cancelEdit.classList.add('is-hidden');
  setFeedback('');
}

function startEdit(rate) {
  editingId = rate.id;
  for (const [key, value] of Object.entries(rate)) {
    if (rateForm.elements[key] && key !== 'required') rateForm.elements[key].value = value ?? '';
  }
  rateForm.elements.required.checked = Boolean(rate.required);
  rateSubmit.textContent = '기준 운임 저장';
  document.querySelector('#rate-form-title').textContent = `기준 운임 수정 #${rate.id}`;
  cancelEdit.classList.remove('is-hidden');
  setFeedback('수정할 값을 변경한 뒤 저장하세요.');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderRates(rates) {
  currentRates = rates;
  ratesBody.replaceChildren();
  document.querySelector('#rates-empty').classList.toggle('is-hidden', rates.length > 0);
  for (const rate of rates) {
    const row = document.createElement('tr');
    row.innerHTML = `<td>${escapeHtml(rate.customer)}</td><td>${escapeHtml(rate.pol)}</td><td>${escapeHtml(rate.pod)}</td><td>${escapeHtml(rate.container_type)}</td><td>${escapeHtml(rate.charge_name)}</td><td>${escapeHtml(rate.currency)}</td><td class="number">${formatMoney(rate.rate)}</td><td>${rate.required ? '필수' : '선택'}</td><td>${rate.valid_from}</td><td>${rate.valid_to || '무기한'}</td><td class="table-actions"><button class="button button-text" data-action="edit" data-id="${rate.id}">수정</button><button class="button button-danger" data-action="delete" data-id="${rate.id}">삭제</button></td>`;
    ratesBody.append(row);
  }
}

function renderHistory(validations) {
  historyBody.replaceChildren();
  document.querySelector('#history-empty').classList.toggle('is-hidden', validations.length > 0);
  for (const validation of validations) {
    const row = document.createElement('tr');
    row.className = 'clickable-row';
    row.tabIndex = 0;
    row.dataset.href = `./result.html?id=${validation.id}`;
    row.innerHTML = `<td>${formatKst(validation.created_at)}</td><td>${escapeHtml(validation.customer)}</td><td>${escapeHtml(validation.bl_no || '–')}</td><td>${escapeHtml(validation.pol)} → ${escapeHtml(validation.pod)}</td><td>${escapeHtml(validation.container_type)}</td><td></td>`;
    row.lastElementChild.append(statusBadge(validation.overall_status));
    historyBody.append(row);
  }
}

async function loadRates() {
  const filters = new FormData(document.querySelector('#rate-filters'));
  const query = new URLSearchParams([...filters].filter(([, value]) => value.trim()));
  const data = await api(`/api/rates${query.size ? `?${query}` : ''}`);
  renderRates(data.rates);
}

async function loadHistory() {
  const data = await api('/api/validations');
  renderHistory(data.validations);
}

rateForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  rateSubmit.disabled = true;
  try {
    const isEditing = Boolean(editingId);
    const method = isEditing ? 'PUT' : 'POST';
    const path = isEditing ? `/api/rates/${editingId}` : '/api/rates';
    await api(path, { method, body: JSON.stringify(formData()) });
    resetForm();
    setFeedback(isEditing ? '기준 운임을 수정했습니다.' : '기준 운임을 등록했습니다.');
    await loadRates();
  } catch (error) {
    setFeedback(error.message, true);
  } finally {
    rateSubmit.disabled = false;
  }
});

cancelEdit.addEventListener('click', resetForm);
contractOcrButton.addEventListener('click', runContractOcr);

document.querySelector('#rate-filters').addEventListener('submit', async (event) => {
  event.preventDefault();
  try { await loadRates(); } catch (error) { setFeedback(error.message, true); }
});

document.querySelector('#clear-filters').addEventListener('click', async () => {
  document.querySelector('#rate-filters').reset();
  try { await loadRates(); } catch (error) { setFeedback(error.message, true); }
});

ratesBody.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const rate = currentRates.find((item) => item.id === Number(button.dataset.id));
  if (!rate) return;
  if (button.dataset.action === 'edit') return startEdit(rate);
  if (!confirm(`${rate.customer} / ${rate.charge_name} 기준 운임을 삭제할까요?`)) return;
  try {
    await api(`/api/rates/${rate.id}`, { method: 'DELETE' });
    if (editingId === rate.id) resetForm();
    setFeedback('기준 운임을 삭제했습니다.');
    await loadRates();
  } catch (error) {
    setFeedback(error.message, true);
  }
});

historyBody.addEventListener('click', (event) => {
  const row = event.target.closest('tr[data-href]');
  if (row) window.location.href = row.dataset.href;
});
historyBody.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target.matches('tr[data-href]')) window.location.href = event.target.dataset.href;
});

Promise.all([loadRates(), loadHistory()]).catch((error) => setFeedback(error.message, true));
