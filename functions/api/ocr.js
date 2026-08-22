import { apiError, json } from './_lib/db.js';

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const CURRENCIES = 'USD|KRW|CNY|EUR|JPY|GBP|CAD|AUD|SGD|HKD';

function extractCharges(text) {
  const pattern = new RegExp(`^(.{2,80}?)\\s+(${CURRENCIES})\\s+([+-]?\\d{1,3}(?:,\\d{3})*(?:\\.\\d{1,2})?)\\b`, 'i');
  const ignored = /\b(total|subtotal|grand|vat|tax|balance|invoice|amount due)\b/i;
  const suggestions = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.trim().match(pattern);
    if (!match || ignored.test(match[1])) continue;
    const chargeName = match[1].replace(/[|:]/g, ' ').replace(/\s+/g, ' ').trim();
    const amount = Number(match[3].replace(/,/g, ''));
    if (!chargeName || !Number.isFinite(amount)) continue;
    suggestions.push({ charge_name: chargeName.toUpperCase(), currency: match[2].toUpperCase(), amount });
  }
  return suggestions.slice(0, 30);
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.AI?.toMarkdown) return apiError('Workers AI OCR 바인딩을 사용할 수 없습니다.', 503);
    const formData = await request.formData();
    const file = formData.get('file');
    if (!file || typeof file !== 'object' || typeof file.arrayBuffer !== 'function') {
      return apiError('PDF 파일을 선택해 주세요.');
    }
    if (!file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf')) {
      return apiError('PDF 파일만 업로드할 수 있습니다.');
    }
    if (file.size === 0 || file.size > MAX_PDF_BYTES) return apiError('PDF 파일은 15MB 이하만 업로드할 수 있습니다.');

    const result = await env.AI.toMarkdown({
      name: file.name,
      blob: new Blob([await file.arrayBuffer()], { type: 'application/pdf' }),
    }, {
      conversionOptions: { output: { format: 'text' }, pdf: { metadata: false } },
    });
    if (result.format === 'error') return apiError(`OCR 처리에 실패했습니다: ${result.error}`, 422);
    const text = result.data || '';
    return json({
      filename: file.name,
      charges: extractCharges(text),
      extracted_text: text.slice(0, 20000),
      notice: 'OCR 결과는 초안입니다. Charge, 통화, 금액을 반드시 확인한 뒤 운임 검증을 실행하세요.',
    });
  } catch (error) {
    return apiError(error.message || 'OCR 처리 중 오류가 발생했습니다.', 500);
  }
}
