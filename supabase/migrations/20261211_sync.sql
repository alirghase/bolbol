-- Bolbol sync (docs/core/sync.md, D-38). One table of records, one per synced row on the learner's
-- devices. Clients read their own rows (RLS) and write only through push_records(), which keeps the
-- newest change per record (last write wins on the device's change time `mt`).

create sequence if not exists public.records_seq;

create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tbl text not null,
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  mt bigint not null,
  seq bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, tbl, id)
);
create index if not exists records_user_seq on public.records (user_id, seq);

alter table public.records enable row level security;
create policy "read own records" on public.records for select to authenticated
  using (user_id = (select auth.uid()));
-- No insert/update/delete policies: writes go through push_records().

-- Accounts allowed to store data. The public build shows the same sign-in, so anyone can make an
-- account, but only accounts listed here can write. Added by hand (SQL) for the learner.
create table if not exists public.sync_owners (user_id uuid primary key references auth.users (id) on delete cascade);
alter table public.sync_owners enable row level security;

create or replace function public.push_records(rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  n integer;
begin
  if uid is null or not exists (select 1 from public.sync_owners o where o.user_id = uid) then
    raise exception 'This account is not set up for sync yet.' using errcode = '42501';
  end if;
  insert into public.records as r (user_id, tbl, id, data, deleted, mt, seq)
  select uid, x->>'tbl', x->>'id', x->'data', coalesce((x->>'deleted')::boolean, false), (x->>'mt')::bigint,
         nextval('public.records_seq')
  from jsonb_array_elements(rows) as x
  on conflict (user_id, tbl, id) do update
    set data = excluded.data, deleted = excluded.deleted, mt = excluded.mt, seq = excluded.seq, updated_at = now()
    where excluded.mt >= r.mt;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.push_records(jsonb) from public, anon;
grant execute on function public.push_records(jsonb) to authenticated;
