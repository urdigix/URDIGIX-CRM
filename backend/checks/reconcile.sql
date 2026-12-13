-- One read-only snapshot. All-time totals mirror /dashboard/stats without query dates.
-- Returns only aggregate values. No payment reasons, record IDs or personal details.
WITH receipts AS (
  SELECT invoice_id, sum(amount) AS paid
  FROM payments WHERE status='COMPLETED' AND invoice_id IS NOT NULL
  GROUP BY invoice_id
), live AS (
  SELECT i.*, coalesce(r.paid,0) AS collected
  FROM invoices i LEFT JOIN receipts r ON i.id=r.invoice_id
  WHERE i.deleted_at IS NULL
)
SELECT
  (SELECT count(*)::int FROM clients WHERE deleted_at IS NULL) AS clients,
  (SELECT count(*)::int FROM projects WHERE deleted_at IS NULL AND status='IN_PROGRESS') AS active_projects,
  count(*)::int AS invoices,
  coalesce(sum(total_amount-paid_amount) FILTER (WHERE currency='INR' AND status IN ('SENT','VIEWED','PARTIALLY_PAID','OVERDUE')),0) AS outstanding_inr,
  (SELECT coalesce(sum(amount),0) FROM payments WHERE currency='INR' AND status='COMPLETED') AS receipts_inr,
  (count(*) FILTER (WHERE paid_amount<>collected))::int AS amount_mismatches,
  (count(*) FILTER (WHERE paid_amount>total_amount OR paid_amount<0 OR (status='PAID' AND paid_amount<>total_amount)))::int AS invalid_balances,
  (SELECT count(*)::int FROM payments p LEFT JOIN invoices i ON i.id=p.invoice_id
   WHERE p.status='COMPLETED' AND p.invoice_id IS NOT NULL AND
    (i.id IS NULL OR i.deleted_at IS NOT NULL OR i.client_id<>p.client_id OR i.currency<>p.currency)) AS invalid_links,
  (SELECT count(*)::int FROM payments WHERE status='COMPLETED' AND invoice_id IS NULL) AS unallocated_receipts
FROM live;
