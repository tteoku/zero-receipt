-- The $0 Receipt — Supabase setup
-- Paste this whole file in Supabase > SQL Editor > New query, then click Run.
-- Safe to run more than once.

create extension if not exists pgcrypto;

-- 1. Receipts table -----------------------------------------------------------
create table if not exists public.receipts (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  name          text check (char_length(name) <= 60),
  receipt_date  date,
  activities    jsonb not null default '[]'::jsonb
                check (jsonb_typeof(activities) = 'array'
                       and jsonb_array_length(activities) between 1 and 20),
  total_minutes int check (total_minutes between 0 and 10000),
  memory        text check (char_length(memory) <= 200),
  photo_url     text check (photo_url is null
                            or photo_url like '%/storage/v1/object/public/receipt-photos/%'),
  is_public     boolean not null default false,
  consent       boolean not null default false,
  hidden        boolean not null default false,  -- the team sets this to true to hide a receipt
  survey        jsonb not null default '{}'::jsonb check (jsonb_typeof(survey) = 'object'),
  constraint public_needs_consent check (not is_public or consent),
  constraint private_is_anonymous check (is_public or (name is null and memory is null and photo_url is null))
);

alter table public.receipts enable row level security;

drop policy if exists "Anyone can add a receipt" on public.receipts;
create policy "Anyone can add a receipt"
  on public.receipts for insert to anon, authenticated
  with check (true);

drop policy if exists "Anyone can read public receipts" on public.receipts;
create policy "Anyone can read public receipts"
  on public.receipts for select to anon, authenticated
  using (is_public and not hidden);

-- Visitors can never edit or delete. The team does that from the dashboard.
revoke update, delete on public.receipts from anon, authenticated;

-- 2. Photo storage ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipt-photos', 'receipt-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can upload a receipt photo" on storage.objects;
create policy "Anyone can upload a receipt photo"
  on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'receipt-photos');

-- 3. Gallery stats (aggregates only, never private content) -------------------
create or replace function public.receipt_stats()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'total',      (select count(*) from receipts where not hidden),
    'public',     (select count(*) from receipts where is_public and not hidden),
    'minutes',    (select coalesce(sum(total_minutes), 0) from receipts where not hidden),
    'with_photo', (select count(*) from receipts where photo_url is not null and not hidden),
    'top_moments', (
      select coalesce(json_agg(t), '[]'::json) from (
        select a->>'id' as id, count(*) as n
        from receipts r, jsonb_array_elements(r.activities) a
        where not r.hidden
          and a->>'id' in ('walk', 'cook', 'repair', 'pass', 'unplug', 'kind', 'custom')
        group by 1
        order by n desc
        limit 7
      ) t
    ),
    'survey', (
      select coalesce(json_object_agg(k, v), '{}'::json) from (
        select k, json_object_agg(val, n) as v from (
          select e.key as k, e.value #>> '{}' as val, count(*) as n
          from receipts r, jsonb_each(r.survey) e
          where not r.hidden
            and e.key in ('planned', 'replaced', 'shopped', 'again')
          group by 1, 2
        ) s
        group by k
      ) x
    )
  );
$$;

revoke all on function public.receipt_stats() from public;
grant execute on function public.receipt_stats() to anon, authenticated;
