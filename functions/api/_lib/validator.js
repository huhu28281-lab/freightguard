import { normalize } from './normalize.js';

// 허용 오차는 이 객체만 수정하면 전체 검증 기준에 반영됩니다.
export const THRESHOLDS = {
  up: 5.0,
  down: 5.0,
  upHigh: 10.0,
  downHigh: 10.0,
};

const STATUS = { OK: 'OK', WARN: 'WARN', ERROR: 'ERROR' };

function roundMoney(value) {
  if (value === null || value === undefined || value === '') return null;
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return null;
  return Math.round((numberValue + Number.EPSILON) * 100) / 100;
}

function formatMoney(value) {
  return roundMoney(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function isEffective(rateRow, baseDate) {
  const validTo = rateRow.valid_to || '9999-12-31';
  return rateRow.valid_from <= baseDate && baseDate <= validTo;
}

function sameRoute(rateRow, shipment) {
  return normalize(rateRow.customer) === shipment.customer
    && normalize(rateRow.pol) === shipment.pol
    && normalize(rateRow.pod) === shipment.pod
    && normalize(rateRow.container_type) === shipment.container_type;
}

function chooseRate(rateRows, shipment, chargeName) {
  return rateRows
    .filter((rateRow) => sameRoute(rateRow, shipment)
      && normalize(rateRow.charge_name) === chargeName
      && isEffective(rateRow, shipment.base_date))
    .sort((left, right) => right.valid_from.localeCompare(left.valid_from))[0] || null;
}

function latestRate(rateRows, shipment, chargeName) {
  return rateRows
    .filter((rateRow) => sameRoute(rateRow, shipment)
      && normalize(rateRow.charge_name) === chargeName)
    .sort((left, right) => right.valid_from.localeCompare(left.valid_from))[0] || null;
}

function makeCheck(status = STATUS.OK, message = null, extra = {}) {
  return { status, message, ...extra };
}

function overallStatus(statuses) {
  if (statuses.includes(STATUS.ERROR)) return STATUS.ERROR;
  if (statuses.includes(STATUS.WARN)) return STATUS.WARN;
  return STATUS.OK;
}

/**
 * D1 접근 없이 운임 검증만 수행하는 순수 함수입니다.
 * rateRows는 해당 고객·Route를 포함할 수 있는 기준 운임 행 배열입니다.
 */
export function validateFreight({ shipment, charges, rateRows }) {
  const normalizedShipment = {
    customer: normalize(shipment.customer),
    bl_no: shipment.bl_no?.trim() || null,
    pol: normalize(shipment.pol),
    pod: normalize(shipment.pod),
    container_type: normalize(shipment.container_type),
    base_date: shipment.base_date,
    input_total: roundMoney(shipment.input_total),
    total_currency: shipment.total_currency ? normalize(shipment.total_currency) : null,
  };

  const normalizedCharges = (charges || []).map((charge) => ({
    charge_name: normalize(charge.charge_name),
    currency: normalize(charge.currency),
    amount: roundMoney(charge.amount),
  }));
  const normalizedRates = (rateRows || []).map((rateRow) => ({
    ...rateRow,
    customer: normalize(rateRow.customer),
    pol: normalize(rateRow.pol),
    pod: normalize(rateRow.pod),
    container_type: normalize(rateRow.container_type),
    charge_name: normalize(rateRow.charge_name),
    currency: normalize(rateRow.currency),
    rate: roundMoney(rateRow.rate),
  }));

  const routeRows = normalizedRates.filter((rateRow) => sameRoute(rateRow, normalizedShipment));
  const routeRegistered = routeRows.length > 0;
  const messages = [];
  const additionalStatuses = [];
  const checks = {
    currency: makeCheck(),
    duplicate: makeCheck(),
    required_charge: makeCheck(),
    total: makeCheck(),
  };

  if (!routeRegistered) {
    messages.push(`기준 운임 미등록 Route: ${normalizedShipment.customer} / ${normalizedShipment.pol} → ${normalizedShipment.pod} / ${normalizedShipment.container_type}에 대한 기준 운임이 등록되어 있지 않습니다.`);
  }

  const chargeCounts = new Map();
  for (const charge of normalizedCharges) {
    chargeCounts.set(charge.charge_name, (chargeCounts.get(charge.charge_name) || 0) + 1);
  }
  const duplicateNames = [...chargeCounts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([name]) => name);
  if (duplicateNames.length > 0) {
    const duplicateMessages = duplicateNames.map((name) => `${name}이 ${chargeCounts.get(name)}회 입력되었습니다. 중복 여부를 확인하십시오.`);
    checks.duplicate = makeCheck(STATUS.WARN, duplicateMessages.join(' '));
    messages.push(...duplicateMessages);
  }

  const resultCharges = normalizedCharges.map((charge) => {
    if (!routeRegistered) {
      return {
        charge_name: charge.charge_name,
        input_currency: charge.currency,
        input_amount: charge.amount,
        standard_currency: null,
        standard_amount: null,
        difference_amount: null,
        difference_percent: null,
        validation_status: STATUS.WARN,
        validation_message: '기준 운임 미등록 Route로 인해 Charge 비교를 수행하지 않았습니다.',
      };
    }

    const rate = chooseRate(normalizedRates, normalizedShipment, charge.charge_name);
    if (!rate) {
      const previousRate = latestRate(normalizedRates, normalizedShipment, charge.charge_name);
      const message = previousRate
        ? `${normalizedShipment.base_date} 시점에 유효한 ${charge.charge_name} 기준 운임이 없습니다. (가장 최근 기준 운임: ${previousRate.valid_from} ~ ${previousRate.valid_to || '무기한'})`
        : `${charge.charge_name}는 기준 운임에 등록되어 있지 않습니다. 금액을 확인하십시오.`;
      messages.push(message);
      return {
        charge_name: charge.charge_name,
        input_currency: charge.currency,
        input_amount: charge.amount,
        standard_currency: null,
        standard_amount: null,
        difference_amount: null,
        difference_percent: null,
        validation_status: STATUS.WARN,
        validation_message: message,
      };
    }

    if (rate.currency !== charge.currency) {
      const message = `${charge.charge_name}의 기준 통화(${rate.currency})와 입력 통화(${charge.currency})가 다릅니다.`;
      messages.push(message);
      return {
        charge_name: charge.charge_name,
        input_currency: charge.currency,
        input_amount: charge.amount,
        standard_currency: rate.currency,
        standard_amount: rate.rate,
        difference_amount: null,
        difference_percent: null,
        validation_status: STATUS.ERROR,
        validation_message: message,
      };
    }

    const differenceAmount = roundMoney(charge.amount - rate.rate);
    if (rate.rate === 0) {
      const message = `${charge.charge_name}의 기준 금액이 0이어서 차이율을 계산할 수 없습니다.`;
      messages.push(message);
      return {
        charge_name: charge.charge_name,
        input_currency: charge.currency,
        input_amount: charge.amount,
        standard_currency: rate.currency,
        standard_amount: rate.rate,
        difference_amount: differenceAmount,
        difference_percent: null,
        validation_status: STATUS.WARN,
        validation_message: message,
      };
    }

    const differencePercent = roundMoney(((charge.amount - rate.rate) / rate.rate) * 100);
    const absoluteDifference = Math.abs(differencePercent);
    if (absoluteDifference < THRESHOLDS.up) {
      return {
        charge_name: charge.charge_name,
        input_currency: charge.currency,
        input_amount: charge.amount,
        standard_currency: rate.currency,
        standard_amount: rate.rate,
        difference_amount: differenceAmount,
        difference_percent: differencePercent,
        validation_status: STATUS.OK,
        validation_message: null,
      };
    }

    const direction = differencePercent > 0 ? '높습니다' : '낮습니다';
    const highDifference = absoluteDifference >= THRESHOLDS.upHigh;
    const message = `${charge.charge_name}이 기준 운임보다 ${Math.abs(differencePercent).toFixed(1)}% ${direction}${highDifference ? '. 차이가 큽니다.' : '.'}`;
    messages.push(message);
    return {
      charge_name: charge.charge_name,
      input_currency: charge.currency,
      input_amount: charge.amount,
      standard_currency: rate.currency,
      standard_amount: rate.rate,
      difference_amount: differenceAmount,
      difference_percent: differencePercent,
      validation_status: STATUS.WARN,
      validation_message: message,
    };
  });

  if (routeRegistered) {
    const requiredRates = routeRows.filter((rateRow) => Number(rateRow.required) === 1
      && isEffective(rateRow, normalizedShipment.base_date));
    const inputNames = new Set(normalizedCharges.map((charge) => charge.charge_name));
    const missingRates = requiredRates.filter((rateRow) => !inputNames.has(rateRow.charge_name));

    for (const rate of missingRates) {
      const message = `필수 비용인 ${rate.charge_name}이 입력되지 않았습니다.`;
      messages.push(message);
      resultCharges.push({
        charge_name: rate.charge_name,
        input_currency: null,
        input_amount: null,
        standard_currency: rate.currency,
        standard_amount: rate.rate,
        difference_amount: null,
        difference_percent: null,
        validation_status: STATUS.ERROR,
        validation_message: message,
      });
    }
    if (missingRates.length > 0) {
      checks.required_charge = makeCheck(STATUS.ERROR, missingRates.map((rate) => `필수 비용인 ${rate.charge_name}이 입력되지 않았습니다.`).join(' '));
    }
  }

  const currencyErrors = resultCharges.filter((charge) => charge.validation_message?.includes('입력 통화')).map((charge) => charge.validation_message);
  if (currencyErrors.length > 0) checks.currency = makeCheck(STATUS.ERROR, currencyErrors.join(' '));

  let calculatedTotal = null;
  if (normalizedShipment.input_total !== null && normalizedShipment.total_currency) {
    const includedCharges = normalizedCharges.filter((charge) => charge.currency === normalizedShipment.total_currency);
    calculatedTotal = roundMoney(includedCharges.reduce((sum, charge) => sum + charge.amount, 0));
    const excludedCharges = normalizedCharges.filter((charge) => charge.currency !== normalizedShipment.total_currency);
    if (excludedCharges.length > 0) {
      const grouped = new Map();
      for (const charge of excludedCharges) grouped.set(charge.currency, (grouped.get(charge.currency) || 0) + 1);
      for (const [currency, count] of grouped) {
        messages.push(`${currency} Charge ${count}건은 Total 검증 대상에서 제외되었습니다.`);
      }
      additionalStatuses.push(STATUS.WARN);
    }

    if (calculatedTotal === normalizedShipment.input_total) {
      checks.total = makeCheck(STATUS.OK, null, {
        calculated_total: calculatedTotal,
        input_total: normalizedShipment.input_total,
      });
    } else {
      const difference = roundMoney(calculatedTotal - normalizedShipment.input_total);
      const message = `Total 금액이 ${normalizedShipment.total_currency} ${formatMoney(Math.abs(difference))} 차이납니다. (계산 ${formatMoney(calculatedTotal)} / 입력 ${formatMoney(normalizedShipment.input_total)})`;
      checks.total = makeCheck(STATUS.ERROR, message, {
        calculated_total: calculatedTotal,
        input_total: normalizedShipment.input_total,
      });
      messages.push(message);
    }
  }

  const statuses = [
    ...resultCharges.map((charge) => charge.validation_status),
    ...Object.values(checks).map((check) => check.status),
    ...additionalStatuses,
    routeRegistered ? STATUS.OK : STATUS.WARN,
  ];

  return {
    overall_status: overallStatus(statuses),
    shipment: normalizedShipment,
    charges: resultCharges,
    checks,
    summary_messages: [...new Set(messages)],
    calculated_total: calculatedTotal,
  };
}
