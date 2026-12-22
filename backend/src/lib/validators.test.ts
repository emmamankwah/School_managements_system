import { PaymentMethod } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { parsePagination } from './http';
import { createPaymentSchema, updateSettingsSchema } from './validators';

describe('validators & pagination', () => {
  it('caps pageSize at 100 and normalizes invalid query params', () => {
    const params = new URLSearchParams({ page: '0', pageSize: '500', search: ' Ama ' });
    expect(parsePagination(params)).toEqual({
      page: 1,
      pageSize: 100,
      skip: 0,
      search: 'Ama',
      className: undefined,
      term: undefined,
      status: undefined,
    });
  });

  it('validates payment payloads with integer pesewas', () => {
    expect(() =>
      createPaymentSchema.parse({
        studentId: 'stu-1',
        method: PaymentMethod.MOBILE_MONEY,
        amountPesewas: 50000,
      }),
    ).not.toThrow();

    expect(() =>
      createPaymentSchema.parse({
        studentId: 'stu-1',
        method: PaymentMethod.MOBILE_MONEY,
        amountPesewas: 0,
      }),
    ).toThrow();
  });

  it('validates settings hex brand color and rowsPerPageDefault', () => {
    expect(() =>
      updateSettingsSchema.parse({ brandColor: '#3177df', rowsPerPageDefault: 25 }),
    ).not.toThrow();

    expect(() =>
      updateSettingsSchema.parse({ brandColor: 'blue' }),
    ).toThrow();

    expect(() =>
      updateSettingsSchema.parse({ rowsPerPageDefault: 30 }),
    ).toThrow();
  });
});
