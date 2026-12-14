import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Layers, PieChart as PieIcon } from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PaymentProof, SmmOrder } from '../../types/smm';
import {
  computeAnalyticsBreakdown,
  type CategoryBreakdownRow,
  type DailyAnalyticsWithDeposits,
  type OrderStatusBreakdownRow,
} from '../../utils/autoPurchase';
import { formatCurrency, resolveCurrencySymbol } from '../../utils/smm';

interface AdminAnalyticsChartProps {
  orders: SmmOrder[];
  paymentProofs?: PaymentProof[];
  currency: string;
  currencySymbol?: string;
}

type RangeOption = 7 | 14 | 30 | 90;

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: DailyAnalyticsWithDeposits }>;
  currency: string;
  currencySymbol?: string;
}

function CustomAnalyticsTooltip({ active, payload, currency, currencySymbol }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div
      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs"
      style={{ boxShadow: 'var(--shadow-lg)' }}
    >
      <div className="mb-1.5 flex items-center justify-between gap-4 border-b border-[var(--border)] pb-1">
        <span className="font-semibold text-[var(--text)]">{point.label}</span>
        <span className="font-mono text-[11px] text-[var(--text-muted)]">{point.dateKey}</span>
      </div>
      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
            <span className="h-2 w-2 rounded-xs bg-[var(--primary)]" />
            Revenue
          </span>
          <span className="font-semibold text-[var(--text)]">
            {formatCurrency(point.revenue, 2, currency, currencySymbol)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
            <span className="h-2 w-2 rounded-xs bg-[var(--success)]" />
            Net Profit
          </span>
          <span
            className="font-semibold"
            style={{ color: point.profit >= 0 ? 'var(--success-text)' : 'var(--danger-text)' }}
          >
            {formatCurrency(point.profit, 2, currency, currencySymbol)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
            <span className="h-2 w-2 rounded-xs bg-[var(--warning)]" />
            Deposits ({point.depositsCount})
          </span>
          <span className="font-semibold text-[var(--text)]">
            {formatCurrency(point.depositsAmount, 2, currency, currencySymbol)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
            <span className="h-2 w-2 rounded-xs bg-[var(--secondary)]" />
            Orders
          </span>
          <span className="font-semibold text-[var(--text)]">{point.ordersCount}</span>
        </div>
      </div>
    </div>
  );
}

function StatusTooltip({
  active,
  payload,
  currency,
  currencySymbol,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: OrderStatusBreakdownRow }>;
  currency: string;
  currencySymbol?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div
      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono tabular-nums"
      style={{ boxShadow: 'var(--shadow-lg)' }}
    >
      <div className="font-semibold text-[var(--text)] mb-1">{row.status}</div>
      <div className="text-[var(--text-muted)]">
        Orders: <strong className="text-[var(--text)]">{row.count}</strong>
      </div>
      <div className="text-[var(--text-muted)]">
        Revenue: <strong className="text-[var(--text)]">{formatCurrency(row.revenue, 2, currency, currencySymbol)}</strong>
      </div>
    </div>
  );
}

function CategoryTooltip({
  active,
  payload,
  currency,
  currencySymbol,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: CategoryBreakdownRow }>;
  currency: string;
  currencySymbol?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div
      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-mono tabular-nums"
      style={{ boxShadow: 'var(--shadow-lg)' }}
    >
      <div className="font-semibold text-[var(--text)] mb-1">{row.category}</div>
      <div className="text-[var(--text-muted)]">
        Revenue: <strong className="text-[var(--text)]">{formatCurrency(row.revenue, 2, currency, currencySymbol)}</strong>
      </div>
      <div className="text-[var(--text-muted)]">
        Orders: <strong className="text-[var(--text)]">{row.ordersCount}</strong>
      </div>
    </div>
  );
}

function statusBarColor(status: string): string {
  if (status === 'Completed') return 'var(--success)';
  if (status === 'Processing' || status === 'In Progress') return 'var(--primary)';
  if (status === 'Pending') return 'var(--secondary)';
  if (status === 'Partial' || status === 'Review / Queue') return 'var(--warning)';
  return 'var(--danger)';
}

export function AdminAnalyticsChart({
  orders,
  paymentProofs = [],
  currency,
  currencySymbol,
}: AdminAnalyticsChartProps) {
  const [rangeDays, setRangeDays] = useState<RangeOption>(14);

  const report = useMemo(
    () => computeAnalyticsBreakdown(orders, paymentProofs, rangeDays),
    [orders, paymentProofs, rangeDays]
  );

  const symbol = resolveCurrencySymbol(currency, currencySymbol);
  const hasAnyData = orders.length > 0 || paymentProofs.length > 0;

  return (
    <div className="space-y-6">
      <section
        aria-label="Revenue, deposits, and order volume analytics"
        className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] overflow-hidden"
        style={{ boxShadow: 'var(--shadow)' }}
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--primary)] shrink-0" />
              <h2 className="text-base font-semibold text-[var(--text)]">Revenue, Deposits &amp; Order Volume</h2>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Daily gross revenue, net profit, verified deposits, and order throughput across the last {rangeDays} UTC days
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="hidden xl:flex items-center gap-4 text-xs font-mono tabular-nums border-r border-[var(--border)] pr-4">
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {rangeDays}D Revenue
                </span>
                <span className="font-bold text-[var(--text)]">
                  {formatCurrency(report.windowTotals.revenue, 2, currency, currencySymbol)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {rangeDays}D Profit
                </span>
                <span
                  className="font-bold"
                  style={{
                    color: report.windowTotals.profit >= 0 ? 'var(--success-text)' : 'var(--danger-text)',
                  }}
                >
                  {formatCurrency(report.windowTotals.profit, 2, currency, currencySymbol)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Deposits ({report.windowTotals.depositsCount})
                </span>
                <span className="font-bold text-[var(--text)]">
                  {formatCurrency(report.windowTotals.depositsAmount, 2, currency, currencySymbol)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Orders
                </span>
                <span className="font-bold text-[var(--text)]">{report.windowTotals.ordersCount}</span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Avg Order
                </span>
                <span className="font-bold text-[var(--text)]">
                  {formatCurrency(report.windowTotals.avgOrderValue, 2, currency, currencySymbol)}
                </span>
              </div>
            </div>

            <div
              role="group"
              aria-label="Analytics date range"
              className="inline-flex items-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] p-0.5 text-xs shrink-0"
            >
              {([7, 14, 30, 90] as RangeOption[]).map((days) => {
                const active = rangeDays === days;
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setRangeDays(days)}
                    aria-pressed={active}
                    className={`px-2.5 py-1 font-mono font-semibold rounded-[calc(var(--radius)-4px)] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {days}D
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-5">
          {!hasAnyData ? (
            <div className="h-[260px] flex flex-col items-center justify-center text-center px-4 border border-dashed border-[var(--border)] rounded-[var(--radius)] bg-[var(--bg)]">
              <BarChart3 className="w-7 h-7 text-[var(--text-muted)] mb-2" />
              <p className="text-sm font-semibold text-[var(--text)]">No order or deposit activity recorded yet</p>
              <p className="text-xs text-[var(--text-muted)] max-w-md mt-1">
                Daily revenue, net profit curves, verified deposits, and order volume bars populate automatically as activity arrives.
              </p>
              <Link
                to="/admin/order-queue"
                className="mt-3 inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--card-hover)] text-[var(--text)]"
              >
                Inspect Order Queue
              </Link>
            </div>
          ) : (
            <>
              <div className="w-full min-w-0 h-[290px]">
                <ResponsiveContainer width="100%" height={290}>
                  <ComposedChart data={report.daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="adminRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="adminProfitGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--success)" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="var(--success)" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: 'var(--border)' }}
                      minTickGap={rangeDays >= 90 ? 28 : 18}
                    />
                    <YAxis
                      yAxisId="money"
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={58}
                      tickFormatter={(v: number) => `${symbol}${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                    />
                    <YAxis
                      yAxisId="orders"
                      orientation="right"
                      allowDecimals={false}
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={36}
                    />
                    <Tooltip
                      content={<CustomAnalyticsTooltip currency={currency} currencySymbol={currencySymbol} />}
                      cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
                    />
                    <Bar
                      yAxisId="orders"
                      dataKey="ordersCount"
                      name="Order Volume"
                      fill="var(--secondary)"
                      fillOpacity={0.25}
                      radius={[4, 4, 0, 0]}
                      barSize={rangeDays >= 90 ? 5 : rangeDays === 30 ? 10 : rangeDays === 14 ? 18 : 26}
                    />
                    <Area
                      yAxisId="money"
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue"
                      stroke="var(--primary)"
                      strokeWidth={2.2}
                      fill="url(#adminRevenueGrad)"
                      activeDot={{ r: 4, strokeWidth: 0, fill: 'var(--primary)' }}
                    />
                    <Area
                      yAxisId="money"
                      type="monotone"
                      dataKey="profit"
                      name="Net Profit"
                      stroke="var(--success)"
                      strokeWidth={2}
                      fill="url(#adminProfitGrad)"
                      activeDot={{ r: 4, strokeWidth: 0, fill: 'var(--success)' }}
                    />
                    <Line
                      yAxisId="money"
                      type="monotone"
                      dataKey="depositsAmount"
                      name="Approved Deposits"
                      stroke="var(--warning)"
                      strokeWidth={1.8}
                      strokeDasharray="4 3"
                      dot={false}
                      activeDot={{ r: 3.5, strokeWidth: 0, fill: 'var(--warning)' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
                <div className="flex flex-wrap items-center gap-5">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[var(--primary)]" />
                    Revenue ({currency})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[var(--success)]" />
                    Net Profit ({currency})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[var(--warning)]" />
                    Deposits ({currency})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[var(--secondary)] opacity-50" />
                    Order Volume (right axis)
                  </span>
                </div>
                <span className="font-mono text-[11px] tabular-nums">
                  Canceled/refunded orders automatically excluded from net revenue
                </span>
              </div>
            </>
          )}
        </div>
      </section>

      {orders.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section
            aria-label="Order volume by fulfillment status"
            className="lg:col-span-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] overflow-hidden"
            style={{ boxShadow: 'var(--shadow)' }}
          >
            <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text)]">Orders by Fulfillment Status</h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Last {rangeDays} days order distribution across delivery stages
                </p>
              </div>
              <PieIcon className="w-4 h-4 text-[var(--primary)] shrink-0" />
            </div>
            <div className="p-4">
              {report.statusBreakdown.length === 0 ? (
                <div className="h-[210px] flex items-center justify-center text-xs text-[var(--text-muted)]">
                  No orders in the selected {rangeDays}D window.
                </div>
              ) : (
                <div className="w-full min-w-0 h-[210px]">
                  <ResponsiveContainer width="100%" height={210}>
                    <BarChart
                      data={report.statusBreakdown}
                      margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="status"
                        tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                        tickLine={false}
                        axisLine={{ stroke: 'var(--border)' }}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        width={36}
                      />
                      <Tooltip
                        content={<StatusTooltip currency={currency} currencySymbol={currencySymbol} />}
                        cursor={{ fill: 'var(--accent-soft)', opacity: 0.35 }}
                      />
                      <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={38}>
                        {report.statusBreakdown.map((entry) => (
                          <Cell key={entry.status} fill={statusBarColor(entry.status)} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>

          <section
            aria-label="Top categories by revenue"
            className="lg:col-span-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] overflow-hidden"
            style={{ boxShadow: 'var(--shadow)' }}
          >
            <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text)]">Revenue by Platform Category</h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Top categories generating net revenue over the last {rangeDays} days
                </p>
              </div>
              <Layers className="w-4 h-4 text-[var(--primary)] shrink-0" />
            </div>
            <div className="p-4">
              {report.categoryBreakdown.length === 0 ? (
                <div className="h-[210px] flex items-center justify-center text-xs text-[var(--text-muted)]">
                  No category revenue in the selected {rangeDays}D window.
                </div>
              ) : (
                <div className="w-full min-w-0 h-[210px]">
                  <ResponsiveContainer width="100%" height={210}>
                    <BarChart
                      layout="vertical"
                      data={report.categoryBreakdown}
                      margin={{ top: 4, right: 18, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                        tickLine={false}
                        axisLine={{ stroke: 'var(--border)' }}
                        tickFormatter={(v: number) => `${symbol}${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                      />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={92}
                        tick={{ fill: 'var(--text)', fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        content={<CategoryTooltip currency={currency} currencySymbol={currencySymbol} />}
                        cursor={{ fill: 'var(--accent-soft)', opacity: 0.35 }}
                      />
                      <Bar dataKey="revenue" fill="var(--primary)" radius={[0, 5, 5, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
