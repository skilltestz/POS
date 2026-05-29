-- Bundle Category / Group / Type tables + extend bundles
-- Run this in Supabase SQL Editor

create table if not exists bundle_categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  code       text not null unique,
  is_active  boolean not null default true,
  created_at timestamptz default now()
);

create table if not exists bundle_groups (
  id          uuid primary key default gen_random_uuid(),
  category_id uuid references bundle_categories(id),
  name        text not null,
  code        text not null unique,
  is_active   boolean not null default true,
  created_at  timestamptz default now()
);

create table if not exists bundle_types (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid references bundle_groups(id),
  name       text not null,
  code       text not null unique,
  is_active  boolean not null default true,
  created_at timestamptz default now()
);

alter table bundles
  add column if not exists category_id uuid references bundle_categories(id),
  add column if not exists group_id    uuid references bundle_groups(id),
  add column if not exists type_id     uuid references bundle_types(id),
  add column if not exists remark      text,
  add column if not exists valid_from  date,
  add column if not exists valid_until date;
