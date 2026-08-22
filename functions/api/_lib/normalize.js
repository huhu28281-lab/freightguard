/**
 * 기준 운임의 비교 키를 일관되게 만들기 위한 문자열 정규화 함수입니다.
 * null과 undefined는 빈 문자열로 처리합니다.
 */
export function normalize(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}
