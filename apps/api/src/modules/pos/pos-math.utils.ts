import {
  addMinorUnits,
  formatMinorUnitsToDecimal,
  parseDecimalToMinorUnits,
  subtractMinorUnits,
} from '@scenovix/shared';

export interface CashPaymentSettlementResult {
  amountDue: string;
  amountTendered: string;
  changeGiven: string;
  isSufficient: boolean;
}

export function calculateCashTenderSettlement(
  totalAmountDue: string,
  amountTendered: string,
): CashPaymentSettlementResult {
  const dueMinor = parseDecimalToMinorUnits(totalAmountDue);
  const tenderedMinor = parseDecimalToMinorUnits(amountTendered);
  if (tenderedMinor < dueMinor) {
    return {
      amountDue: formatMinorUnitsToDecimal(dueMinor),
      amountTendered: formatMinorUnitsToDecimal(tenderedMinor),
      changeGiven: '0.00',
      isSufficient: false,
    };
  }
  const changeMinor = subtractMinorUnits(tenderedMinor, dueMinor);
  return {
    amountDue: formatMinorUnitsToDecimal(dueMinor),
    amountTendered: formatMinorUnitsToDecimal(tenderedMinor),
    changeGiven: formatMinorUnitsToDecimal(changeMinor),
    isSufficient: true,
  };
}

export function calculateShiftExpectedCashDecimal(params: {
  openingCashBalance: string;
  cashSalesTotal: string;
  cashRefundsTotal: string;
  cashAdjustmentsTotal: string;
}): string {
  const opening = parseDecimalToMinorUnits(params.openingCashBalance);
  const cashSales = parseDecimalToMinorUnits(params.cashSalesTotal);
  const cashRefunds = parseDecimalToMinorUnits(params.cashRefundsTotal);
  const adjustments = parseDecimalToMinorUnits(params.cashAdjustmentsTotal);

  const expected = addMinorUnits(
    subtractMinorUnits(addMinorUnits(opening, cashSales), cashRefunds),
    adjustments,
  );
  return formatMinorUnitsToDecimal(expected);
}

export function computeShiftVarianceAndStatus(params: {
  expectedCash: string;
  actualCash: string;
}): {
  difference: string;
  status: 'BALANCED' | 'OVER' | 'SHORT';
  requiresApproval: boolean;
} {
  const expectedMinor = parseDecimalToMinorUnits(params.expectedCash);
  const actualMinor = parseDecimalToMinorUnits(params.actualCash);
  const diffMinor = subtractMinorUnits(actualMinor, expectedMinor);
  const status = diffMinor === 0n ? 'BALANCED' : diffMinor > 0n ? 'OVER' : 'SHORT';

  return {
    difference: formatMinorUnitsToDecimal(diffMinor),
    status,
    requiresApproval: diffMinor !== 0n,
  };
}

export function buildReceiptNumberFromBookingRef(bookingReference: string): string {
  return `RCP-${bookingReference.replace(/^SCX-/, '')}`;
}

export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}
