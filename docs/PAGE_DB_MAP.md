# Clinic-CRM — Page → DB Table Map
Updated: 2026-06-15 (rev 8 — Wave 17)
Format: PAGE PATH | PERMISSION REQUIRED | READ TABLES | WRITE TABLES

## Auth
app/(auth)/login/page.tsx                          | —                                 | —                                              | user_login_logs, users(last_login_at)
app/(auth)/select-portal/page.tsx                  | —                                 | user_permissions                               | —

## Backend — Core
app/(backend)/backend/approvals/page.tsx           | backend_approvals                 | transactions, transaction_payments, transaction_items, transaction_branches, transaction_consult, transaction_item_staff, branches, members, users, user_permissions | transactions(status,invoice_no,receipt_no), service_balance, deposit_wallets, deposit_transactions
app/(backend)/backend/branches/page.tsx            | backend_branches                  | branches, users                                | branches
app/(backend)/backend/users/page.tsx               | backend_users                     | users, user_permissions                        | user_permissions

## Backend — Sales Staff
app/(backend)/backend/sales-staff/usermanagement/page.tsx | backend_sales_staff        | branches, users [API→users,user_permissions,user_change_logs] | [API→users,user_permissions,user_change_logs]
app/(backend)/backend/sales-staff/userrole/page.tsx       | backend_sales_staff        | roles, dashboards, role_dashboards, users      | roles, role_dashboards, users(role_id)

## Backend — SKU
app/(backend)/backend/skus/[kind]/page.tsx               | backend_sku_{service|product|amount} | skus, sku_categories, sku_groups, sku_types, service_tasks, service_task_groups, sku_service_tasks | sku_service_tasks
app/(backend)/backend/skus/[kind]/new/page.tsx            | backend_sku_{service|product|amount} | sku_categories, sku_groups, sku_types, sku_units | skus
app/(backend)/backend/skus/[kind]/categories/page.tsx     | backend_sku_{service|product|amount} | sku_categories                                  | sku_categories
app/(backend)/backend/skus/[kind]/groups/page.tsx         | backend_sku_{service|product|amount} | sku_groups, sku_categories                      | sku_groups
app/(backend)/backend/skus/[kind]/types/page.tsx          | backend_sku_{service|product|amount} | sku_types, sku_categories, sku_groups           | sku_types
app/(backend)/backend/skus/[kind]/units/page.tsx          | backend_sku_{service|product|amount} | sku_units                                       | sku_units
app/(backend)/backend/skus/service/task-groups/page.tsx   | backend_sku_service                  | service_task_groups                             | service_task_groups
app/(backend)/backend/skus/service/tasks/page.tsx         | backend_sku_service                  | service_tasks, service_task_groups              | service_tasks

## Backend — Bundle
app/(backend)/backend/bundle/page.tsx                     | backend_bundle         | bundles, bundle_categories, bundle_groups, bundle_types, bundle_items, skus | bundle_items, bundles
app/(backend)/backend/bundle/new/page.tsx                 | backend_bundle         | bundle_categories, bundle_groups, bundle_types, skus | bundles, bundle_items
app/(backend)/backend/bundle/categories/page.tsx          | backend_bundle         | bundle_categories                               | bundle_categories
app/(backend)/backend/bundle/groups/page.tsx              | backend_bundle         | bundle_groups, bundle_categories                | bundle_groups
app/(backend)/backend/bundle/types/page.tsx               | backend_bundle         | bundle_types, bundle_categories, bundle_groups  | bundle_types

## Backend — Settings
app/(backend)/backend/settings/clinic-staff/therapist/page.tsx                   | backend_pos_settings | clinic_staff                                                   | clinic_staff
app/(backend)/backend/settings/clinic-staff/doctor/doctormanagement/page.tsx     | backend_pos_settings | clinic_staff, doctor_groups                                    | clinic_staff
app/(backend)/backend/settings/clinic-staff/doctor/doctorgroup/page.tsx          | backend_pos_settings | doctor_groups, doctor_group_category_rates, sku_categories     | doctor_groups, doctor_group_category_rates
app/(backend)/backend/settings/clinic-staff/agency/page.tsx                      | backend_pos_settings | agencies                                                       | agencies
app/(backend)/backend/settings/complimentary-types/page.tsx    | backend_pos_settings | complimentary_types                           | complimentary_types
app/(backend)/backend/settings/payment-channels/page.tsx       | backend_pos_settings | payment_channels                              | payment_channels

## Backend — Reports
app/(backend)/backend/reports/backoffice/agent/page.tsx             | backend_report_backoffice        | transactions, transaction_items, transaction_item_staff, transaction_payments, agencies | —
app/(backend)/backend/reports/backoffice/branch-sale/page.tsx       | backend_report_backoffice        | transactions, transaction_items, transaction_branches | —
app/(backend)/backend/reports/backoffice/complimentary/page.tsx     | backend_report_backoffice        | transactions, transaction_payments, transaction_items, transaction_item_staff, members | —
app/(backend)/backend/reports/backoffice/convert-history/page.tsx   | backend_report_backoffice        | transactions, transaction_items, transaction_payments, members | —
app/(backend)/backend/reports/backoffice/daily-payment/page.tsx     | backend_report_backoffice        | transactions, transaction_payments            | —
app/(backend)/backend/reports/backoffice/doctor-consult/page.tsx    | backend_report_backoffice        | transactions, transaction_items, transaction_consult, skus, sku_categories, clinic_staff, doctor_groups, doctor_group_category_rates | —
app/(backend)/backend/reports/backoffice/doctor-consult-df/page.tsx | backend_report_backoffice        | transactions, job_orders, job_order_item_tasks, job_order_items, service_balance, skus, clinic_staff, doctor_groups, doctor_group_category_rates, sku_categories | —
app/(backend)/backend/reports/backoffice/doctor-df/page.tsx         | backend_report_backoffice        | transactions, job_orders, job_order_items, job_order_item_tasks, service_balance, skus, sku_categories, clinic_staff, doctor_groups, doctor_group_category_rates | —
app/(backend)/backend/reports/backoffice/receipt-void-history/page.tsx | backend_report_backoffice     | transactions, users                           | —
app/(backend)/backend/reports/backoffice/sale-counselor/page.tsx    | backend_report_backoffice        | transactions, transaction_items, transaction_item_staff, transaction_payments, agencies | —
app/(backend)/backend/reports/special/customers/page.tsx            | backend_report_special_customers | members                                       | —
app/(backend)/backend/reports/special/servicebalance/page.tsx       | backend_report_special_customers | service_balance, members, skus, bundles       | —
app/(backend)/backend/reports/customize/page.tsx                    | backend_reports                  | (dynamic — user-defined)                      | —

## Frontend
app/(frontend)/frontend/pos/page.tsx                | frontend_pos           | skus, sku_categories, sku_groups, sku_types, branches, clinic_staff, payment_channels, complimentary_types, agencies, users, user_permissions, members | transactions, transaction_items, transaction_item_staff, transaction_branches, transaction_consult, transaction_payments
app/(frontend)/frontend/job-orders/page.tsx         | frontend_job_order     | branches, users, clinic_staff, members, service_balance, bundles [API] | [API→job_orders, job_order_items, job_order_therapists, service_balance]
app/(frontend)/frontend/opd/page.tsx                | frontend_opd           | members, transactions, opd_visits, opd_visit_transactions, users | opd_visits, opd_visit_transactions
app/(frontend)/frontend/customers/page.tsx          | frontend_customers     | members, users                                 | members, customer_edit_logs
app/(frontend)/frontend/members/new/page.tsx        | frontend_create_member | members, users, dropdown_configs               | members

## API Routes
app/api/approvals/confirm/route.ts      | backend_approvals  | transactions, transaction_payments, transaction_items, users, bundle_items, deposit_wallets | transactions(status+invoice+receipt), service_balance, deposit_wallets, deposit_transactions
app/api/job-orders/route.ts             | frontend_job_order | job_orders, job_order_items, service_balance, branches | job_orders, job_order_items, service_balance(qty_locked)
app/api/job-orders/[id]/route.ts        | frontend_job_order | job_orders, job_order_items, job_order_item_tasks, service_balance | job_orders, job_order_item_tasks, service_balance
app/api/admin/users/route.ts            | backend_sales_staff | users, user_permissions                       | users, user_permissions, user_change_logs [Supabase Auth]
app/api/wallet/balance/route.ts         | (server-only)      | deposit_wallets                                | —
app/api/auth/log-login/route.ts         | —                  | —                                              | user_login_logs, users
app/api/auth/login-attempt/route.ts     | —                  | login_attempts                                 | login_attempts
app/api/auth/change-password/route.ts   | —                  | —                                              | [Supabase Auth only]

## DB Schema Quick-ref (key columns)
transactions        : id, transaction_no(CCBKKYYYYMM…), contract_no(CC/CP prefix), invoice_no, receipt_no, branch_id, member_id, subtotal, discount, total, payment_method, status(pending_approval|confirmed|cancelled), seller_id, created_by
transaction_items   : id, transaction_id, sku_id, service_id, sku_name, display_name, sku_kind, unit, unit_price, qty, subtotal, item_discount, net_amount, payment_cash, payment_deposit, bundle_code, category_name, group_name, type_name
transaction_payments: id, transaction_id, payment_channel_id, channel_name, channel_type(cash|credit|transfer|wallet), sub_type, amount, is_complimentary
transaction_item_staff: id, transaction_item_id, role, staff_id, agency_id, staff_name, share_pct, amount_thb, share_amount
transaction_branches: id, transaction_id, branch_id, branch_name, branch_code, share_pct, amount_thb
skus                : id, internal_id, service_id, sku_kind(service|product|amount), category_id, group_id, type_id, name, display_name, unit, price_type, price, price_max, received_value, is_active, is_visible
payment_channels    : id, name, type(cash|credit|transfer|wallet), sub_type, sort_order, is_active
deposit_wallets     : id, member_id, balance
service_balance     : id, member_id, sku_id, qty_available, qty_locked, unit_value
doctor_groups       : id, name, mode(fix_rate|by_category), consult_pct, consult_unit(pct|baht), df_pct, df_unit(pct|baht)
doctor_group_category_rates : id, doctor_group_id, category_id, consult_value, consult_unit, df_value, df_unit
login_attempts      : id, username, ip, success, created_at
