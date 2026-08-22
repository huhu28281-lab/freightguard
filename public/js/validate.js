import { api, escapeHtml } from './common.js';
import { renderValidationResult } from './result-render.js';

const form = document.querySelector('#validation-form');
const chargeBody = document.querySelector('#charge-body');
const feedback = document.querySelector('#validation-feedback');
const validateButton = document.querySelector('#validate-button');
const resultContainer = document.querySelector('#inline-result');
const ocrButton = document.querySelector('#ocr-button');
const ocrFeedback = document.querySelector('#ocr-feedback');
const ocrPreview = document.querySelector('#ocr-preview');
let lastPayload = null;

function kstDate() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addOptions(id, values) {
  const datalist = document.querySelector(`#${id}`);
  datalist.replaceChildren(...[...new Set(values.filter(Boolean))].sort().map((value) => {
    const option = document.createElement('option');
    option.value = value;
    return option;
  }));
}

function addCharge(charge = {}) {
  const row = document.createElement('tr');
  row.innerHTML = `<td><input required name="charge_name" list="charge-options" value="${escapeHtml(charge.charge_name || '')}" aria-label="Charge"></td><td><input required name="currency" maxlength="3" value="${escapeHtml(charge.currency || 'USD')}" aria-label="Currency"></td><td><input required name="amount" type="number" min="0" step="0.01" value="${charge.amount ?? ''}" aria-label="Amount"></td><td><button type="button" class="button button-danger remove-charge" aria-label="Charge 삭제">삭제</button></td>`;
  chargeBody.append(row);
}

function getPayload() {
  const data = new FormData(form);
  const charges = [...chargeBody.querySelectorAll('tr')].map((row) => ({
    charge_name: row.querySelector('[name="charge_name"]').value,
    currency: row.querySelector('[name="currency"]').value,
    amount: row.querySelector('[name="amount"]').value,
  }));
  return {
    customer: data.get('customer'), bl_no: data.get('bl_no'), pol: data.get('pol'), pod: data.get('pod'),
    container_type: data.get('container_type'), base_date: data.get('base_date'),
    input_total: data.get('input_total'), total_currency: data.get('total_currency'), charges,
  };
}

async function runOcr() {
  const file = form.elements.invoice_pdf.files[0];
  if (!file) {
    ocrFeedback.textContent = '분석할 PDF 파일을 선택해 주세요.';
    ocrFeedback.classList.add('feedback-error');
    return;
  }
  ocrButton.disabled = true;
  ocrFeedback.classList.remove('feedback-error');
  ocrFeedback.textContent = 'PDF에서 운임 정보를 추출하고 있습니다…';
  try {
    const upload = new FormData();
    upload.append('file', file);
    const response = await fetch('/api/ocr', { method: 'POST', body: upload });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'OCR 처리에 실패했습니다.');
    if (data.charges.length > 0) {
      chargeBody.replaceChildren();
      data.charges.forEach(addCharge);
      ocrFeedback.textContent = `${data.charges.length}건의 Charge 초안을 반영했습니다. ${data.notice}`;
    } else {
      ocrFeedback.textContent = `Charge 행을 자동으로 찾지 못했습니다. ${data.notice}`;
    }
    ocrPreview.querySelector('pre').textContent = data.extracted_text || '추출된 텍스트가 없습니다.';
    ocrPreview.classList.remove('is-hidden');
  } catch (error) {
    ocrFeedback.textContent = error.message;
    ocrFeedback.classList.add('feedback-error');
  } finally {
    ocrButton.disabled = false;
  }
}

function renderResult(result) {
  resultContainer.classList.remove('is-hidden');
  renderValidationResult(resultContainer, result, {
    showActions: true,
    onSave: saveValidation,
    onRetry: () => {
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  });
}

async function saveValidation() {
  const button = document.querySelector('#save-validation');
  button.disabled = true;
  try {
    const saved = await api('/api/validations', { method: 'POST', body: JSON.stringify(lastPayload) });
    button.textContent = '저장 완료';
    button.classList.replace('button-primary', 'button-secondary');
    feedback.textContent = `검증 결과를 저장했습니다. 이력 번호: ${saved.id}`;
  } catch (error) {
    feedback.textContent = error.message;
    feedback.classList.add('feedback-error');
    button.disabled = false;
  }
}

async function loadAutocomplete() {
  const { rates } = await api('/api/rates');
  addOptions('customer-options', rates.map((rate) => rate.customer));
  addOptions('pol-options', rates.map((rate) => rate.pol));
  addOptions('pod-options', rates.map((rate) => rate.pod));
  addOptions('container-options', rates.map((rate) => rate.container_type));
  addOptions('charge-options', rates.map((rate) => rate.charge_name));
}

document.querySelector('#add-charge').addEventListener('click', () => addCharge());
ocrButton.addEventListener('click', runOcr);
chargeBody.addEventListener('click', (event) => {
  const button = event.target.closest('.remove-charge');
  if (!button) return;
  if (chargeBody.children.length === 1) return feedback.textContent = '최소 한 건의 Charge가 필요합니다.';
  button.closest('tr').remove();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  feedback.textContent = '';
  feedback.classList.remove('feedback-error');
  validateButton.disabled = true;
  try {
    lastPayload = getPayload();
    const result = await api('/api/validate', { method: 'POST', body: JSON.stringify(lastPayload) });
    renderResult(result);
    resultContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    feedback.textContent = error.message;
    feedback.classList.add('feedback-error');
  } finally {
    validateButton.disabled = false;
  }
});

form.elements.base_date.value = kstDate();
addCharge();
loadAutocomplete().catch((error) => {
  feedback.textContent = `자동완성 값을 불러오지 못했습니다: ${error.message}`;
  feedback.classList.add('feedback-error');
});
