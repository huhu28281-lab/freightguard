import { api } from './common.js';
import { renderValidationResult } from './result-render.js';

const container = document.querySelector('#result-content');
const id = new URLSearchParams(window.location.search).get('id');

function showMessage(title, message) {
  container.innerHTML = `<div class="page-heading"><div><p class="eyebrow">FREIGHT AUDIT RESULT</p><h1>${title}</h1><p>${message}</p></div></div><a class="button button-primary" href="./rates.html">기준 운임 관리로 이동</a>`;
}

if (!id || !/^\d+$/.test(id)) {
  showMessage('검증 이력을 선택하세요', '기준 운임 관리 화면의 최근 검증 이력에서 한 건을 선택하면 상세 결과를 볼 수 있습니다.');
} else {
  api(`/api/validations/${id}`)
    .then((result) => renderValidationResult(container, result))
    .catch((error) => showMessage('검증 결과를 불러오지 못했습니다', error.message));
}
