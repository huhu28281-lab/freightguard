import { api } from './common.js';

async function loadOverview() {
  const rateCount = document.querySelector('#home-rate-count');
  const validationCount = document.querySelector('#home-validation-count');
  try {
    const [rates, validations] = await Promise.all([
      api('/api/rates'),
      api('/api/validations'),
    ]);
    rateCount.textContent = rates.rates.length.toLocaleString('ko-KR');
    validationCount.textContent = validations.validations.length.toLocaleString('ko-KR');
  } catch {
    rateCount.textContent = '—';
    validationCount.textContent = '—';
  }
}

loadOverview();
