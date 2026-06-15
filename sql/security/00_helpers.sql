-- ============================================================================
-- Security migration 00 — permission helper functions
-- Mirrors lib/permissions.ts logic at the DB layer so RLS can reference it.
--   app_is_super() : true when the user has ZERO permission rows (super admin)
--   app_has(feat)  : super admin OR an explicit granted row for `feat`
--   app_branch()   : the caller's users.default_branch_id
-- SECURITY DEFINER so the function reads user_permissions/users bypassing RLS
-- (prevents recursion when these helpers are used inside RLS policies).
-- ============================================================================

create or replace function public.app_is_super()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  -- Null-safe: anon (auth.uid() is null) is never super admin.
  select auth.uid() is not null
     and not exists (
       select 1 from public.user_permissions where user_id = auth.uid()
     );
$$;

create or replace function public.app_has(p_feature text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.app_is_super()
    or exists (
      select 1 from public.user_permissions
      where user_id = auth.uid()
        and feature = p_feature
        and granted = true
    );
$$;

create or replace function public.app_branch()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select default_branch_id from public.users where id = auth.uid();
$$;

-- Helpers must be callable by logged-in users only (never anon).
-- (Supabase default privileges auto-grant anon EXECUTE on new functions, so
--  revoke from anon explicitly — revoking from PUBLIC alone is not enough.)
revoke execute on function public.app_is_super()      from public, anon;
revoke execute on function public.app_has(text)        from public, anon;
revoke execute on function public.app_branch()         from public, anon;
grant  execute on function public.app_is_super()      to authenticated, service_role;
grant  execute on function public.app_has(text)        to authenticated, service_role;
grant  execute on function public.app_branch()         to authenticated, service_role;

-- ROLLBACK:
--   drop function if exists public.app_has(text);
--   drop function if exists public.app_is_super();
--   drop function if exists public.app_branch();
