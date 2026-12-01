import {
  buildReceiptNumberFromBookingRef,
  calculateCashTenderSettlement,
  calculateShiftExpectedCashDecimal,
  computeShiftVarianceAndStatus,
  sanitizeCsvCell,
} from './pos-math.utils';

describe('Phase 11 POS Domain Math & CSV Sanitization', () => {
  it('computes exact cash tender settlement and change without floating-point drift', () => {
    const exact = calculateCashTenderSettlement('28.00', '28.00');
    expect(exact).toEqual({
      amountDue: '28.00',
      amountTendered: '28.00',
      changeGiven: '0.00',
      isSufficient: true,
    });

    const overpaid = calculateCashTenderSettlement('19.95', '20.00');
    expect(overpaid).toEqual({
      amountDue: '19.95',
      amountTendered: '20.00',
      changeGiven: '0.05',
      isSufficient: true,
    });

    const underpaid = calculateCashTenderSettlement('22.50', '20.00');
    expect(underpaid).toEqual({
      amountDue: '22.50',
      amountTendered: '20.00',
      changeGiven: '0.00',
      isSufficient: false,
    });
  });

  it('computes shift expected drawer cash including paid-in, safe-drop, and cash refunds', () => {
    const expected = calculateShiftExpectedCashDecimal({
      openingCashBalance: '100.00',
      cashSalesTotal: '245.65',
      cashRefundsTotal: '15.20',
      cashAdjustmentsTotal: '-50.00',
    });
    expect(expected).toBe('280.45');

    const withPaidIn = calculateShiftExpectedCashDecimal({
      openingCashBalance: '100.00',
      cashSalesTotal: '50.00',
      cashRefundsTotal: '0.00',
      cashAdjustmentsTotal: '25.50',
    });
    expect(withPaidIn).toBe('175.50');
  });

  it('classifies balanced, over, and short reconciliations accurately', () => {
    expect(computeShiftVarianceAndStatus({ expectedCash: '280.45', actualCash: '280.45' })).toEqual(
      {
        difference: '0.00',
        status: 'BALANCED',
        requiresApproval: false,
      },
    );

    expect(computeShiftVarianceAndStatus({ expectedCash: '280.45', actualCash: '285.00' })).toEqual(
      {
        difference: '4.55',
        status: 'OVER',
        requiresApproval: true,
      },
    );

    expect(computeShiftVarianceAndStatus({ expectedCash: '280.45', actualCash: '275.00' })).toEqual(
      {
        difference: '-5.45',
        status: 'SHORT',
        requiresApproval: true,
      },
    );
  });

  it('derives deterministic POS receipt numbers and neutralizes CSV spreadsheet formulas', () => {
    expect(buildReceiptNumberFromBookingRef('SCX-7H2K9M-4P8Q')).toBe('RCP-7H2K9M-4P8Q');
    expect(sanitizeCsvCell('=1+1')).toBe("'=1+1");
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvCell('Standard, "VIP"')).toBe('"Standard, ""VIP"""');
    expect(sanitizeCsvCell('Regular Sale')).toBe('Regular Sale');
  });
});
