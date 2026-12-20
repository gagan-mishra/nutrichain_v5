const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-key';
process.env.NODE_ENV = 'test';

jest.mock('../src/lib/db', () => ({
  pool: { execute: jest.fn() },
}));

const { pool } = require('../src/lib/db');
const app = require('../src/app');

describe('sales report firm scope', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('one monthly query covers all FYs without widening the authenticated firm scope', async () => {
    pool.execute.mockResolvedValueOnce([[
      { fy_id: 8, period: '2024-12', total_qty: '250.125', qty_through_day: '180.000' },
      { fy_id: 3, period: '2025-12', total_qty: '214.000', qty_through_day: '214.000' },
    ]]);
    const token = jwt.sign({ id: 1, firmId: 2 }, process.env.JWT_SECRET);
    const response = await request(app)
      .get('/reports/sales?years=all&product_id=9&as_of=2025-12-20')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Fy-Id', '3');
    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      { fy_id: 8, period: '2024-12', total_qty: 250.125, qty_through_day: 180 },
      { fy_id: 3, period: '2025-12', total_qty: 214, qty_through_day: 214 },
    ]);
    expect(pool.execute).toHaveBeenCalledTimes(1);
    const [sql, params] = pool.execute.mock.calls[0];
    expect(sql).toContain('c.firm_id = ? AND c.deleted_at IS NULL AND c.product_id = ? AND c.order_date <= ?');
    expect(sql).toContain('GROUP BY c.fiscal_year_id, period');
    expect(params).toEqual(['2025-12-20', 2, 9, '2025-12-20']);
  });

  test('all FYs and all firms still restricts the query to accessible firms', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ c: 2 }]])
      .mockResolvedValueOnce([[{ id: 6 }, { id: 9 }]])
      .mockResolvedValueOnce([[]]);
    const token = jwt.sign({ id: 1, firmId: 6 }, process.env.JWT_SECRET);
    const response = await request(app)
      .get('/reports/sales?years=all&scope=all_firms&as_of=2026-08-15')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Fy-Id', '2');
    expect(response.status).toBe(200);
    expect(pool.execute).toHaveBeenLastCalledWith(
      expect.stringContaining('c.firm_id IN (?,?)'), ['2026-08-15', 6, 9, '2026-08-15'],
    );
  });

  test('limits the selected firm and FY to sales through the inclusive cutoff', async () => {
    pool.execute.mockResolvedValueOnce([[]]);
    const token = jwt.sign({ id: 1, firmId: 8 }, process.env.JWT_SECRET);
    const response = await request(app)
      .get('/reports/sales?group=month&product_id=4&as_of=2025-06-15')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Fy-Id', '32');

    expect(response.status).toBe(200);
    expect(pool.execute).toHaveBeenCalledWith(
      expect.stringContaining('c.firm_id = ? AND c.deleted_at IS NULL AND c.fiscal_year_id = ? AND c.product_id = ? AND c.order_date <= ?'),
      [8, 32, 4, '2025-06-15'],
    );
  });

  test.each(['/reports/sales', '/reports/sales/firm-totals'])(
    'uses the same cutoff and accessible firms for %s', async path => {
      pool.execute
        .mockResolvedValueOnce([[{ c: 2 }]])
        .mockResolvedValueOnce([[{ id: 2, name: 'A' }, { id: 7, name: 'B' }]])
        .mockResolvedValueOnce([[]]);
      const token = jwt.sign({ id: 1, firmId: 2 }, process.env.JWT_SECRET);
      const response = await request(app)
        .get(path + '?scope=all_firms&product_id=9&as_of=2024-02-29')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Fy-Id', '13');

      expect(response.status).toBe(200);
      expect(pool.execute).toHaveBeenLastCalledWith(
        expect.stringContaining('c.order_date <= ?'), [2, 7, 13, 9, '2024-02-29'],
      );
    },
  );

  test('rejects an invalid sales cutoff without querying the database', async () => {
    const token = jwt.sign({ id: 1, firmId: 1 }, process.env.JWT_SECRET);
    const response = await request(app)
      .get('/reports/sales?as_of=2025-02-29')
      .set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(400);
    expect(pool.execute).not.toHaveBeenCalled();
  });

  test('aggregates each contract once across all accessible firms', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ c: 0 }]])
      .mockResolvedValueOnce([[
        { id: 1, name: 'Firm One' },
        { id: 2, name: 'Firm Two' },
      ]])
      .mockResolvedValueOnce([[
        { period: '2026-07', trades: 4, firms: 2, total_qty: 375, avg_price: 41250 },
      ]]);

    const token = jwt.sign({ id: 1, username: 'admin', firmId: 1 }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const response = await request(app)
      .get('/reports/sales?group=month&scope=all_firms&product_id=9')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Fy-Id', '3');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([{
      period: '2026-07',
      trades: 4,
      firms: 2,
      total_qty: 375,
      avg_price: 41250,
    }]);
    expect(pool.execute).toHaveBeenLastCalledWith(
      expect.stringContaining('c.firm_id IN (?,?)'),
      [1, 2, 3, 9],
    );
    expect(pool.execute.mock.calls[2][0]).toContain('COUNT(*) AS trades');
  });

  test('returns a visible quantity total for every accessible firm', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ c: 0 }]])
      .mockResolvedValueOnce([[
        { id: 1, name: 'Firm One' },
        { id: 2, name: 'Firm Two' },
        { id: 3, name: 'Firm Three' },
      ]])
      .mockResolvedValueOnce([[
        { firm_id: 1, trades: 3, total_qty: 250 },
        { firm_id: 2, trades: 2, total_qty: 125 },
      ]]);

    const token = jwt.sign({ id: 1, username: 'admin', firmId: 1 }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const response = await request(app)
      .get('/reports/sales/firm-totals?product_id=9')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Fy-Id', '3');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      { firm_id: 1, firm_name: 'Firm One', trades: 3, total_qty: 250 },
      { firm_id: 2, firm_name: 'Firm Two', trades: 2, total_qty: 125 },
      { firm_id: 3, firm_name: 'Firm Three', trades: 0, total_qty: 0 },
    ]);
    expect(pool.execute).toHaveBeenLastCalledWith(
      expect.stringContaining('GROUP BY c.firm_id'),
      [1, 2, 3, 3, 9],
    );
  });
});
