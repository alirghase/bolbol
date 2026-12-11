-- Read-only views for Claude (the tutor) over the synced records. They live in the `coach` schema,
-- which the REST API does not expose, so only the database owner (the Supabase connector) can read
-- them. See docs/core/sync.md → "How Claude reads progress".

create schema if not exists coach;
revoke all on schema coach from public, anon, authenticated;

create or replace view coach.cards as
select r.id, r.data->>'fa' as fa, r.data->>'en' as en, r.data->>'kind' as kind, r.data->>'ladder' as ladder,
       r.data#>>'{source,tool}' as source_tool, (r.data->>'suspended')::boolean as suspended,
       (r.data#>>'{fsrs,state}')::int as fsrs_state, (r.data#>>'{fsrs,stability}')::numeric as stability,
       (r.data#>>'{fsrs,difficulty}')::numeric as difficulty, (r.data#>>'{fsrs,reps}')::int as reps,
       (r.data#>>'{fsrs,lapses}')::int as lapses,
       to_timestamp((r.data#>>'{fsrs,due}')::bigint / 1000.0) as due,
       to_timestamp((r.data->>'createdAt')::bigint / 1000.0) as created
from public.records r where r.tbl = 'cards' and not r.deleted;

create or replace view coach.reviews as
select r.id, r.data->>'cardId' as card_id, (r.data->>'rating')::int as rating, r.data->>'tool' as tool,
       to_timestamp((r.data->>'at')::bigint / 1000.0) as at
from public.records r where r.tbl = 'reviews' and not r.deleted;

create or replace view coach.errors as
select r.id, to_timestamp((r.data->>'at')::bigint / 1000.0) as at, r.data->>'type' as type, r.data->>'channel' as channel,
       r.data->>'wrong' as wrong, r.data->>'right' as "right", r.data->>'explanation' as explanation,
       (r.data->>'severity')::int as severity, r.data#>>'{source,tool}' as tool,
       (r.data->>'correctUsesSince')::int as correct_uses_since, r.data ? 'retiredAt' as retired
from public.records r where r.tbl = 'errors' and not r.deleted;

create or replace view coach.sessions as
select r.id, r.data->>'tool' as tool, r.data->>'status' as status, r.data->>'topic' as topic, r.data->>'mode' as mode,
       to_timestamp((r.data->>'startedAt')::bigint / 1000.0) as started, (r.data->>'durationSec')::numeric as duration_sec,
       (r.data->>'wordCount')::int as word_count, r.data->>'input' as input, r.data->'metrics' as metrics, r.data->'analysis' as analysis
from public.records r where r.tbl = 'sessions' and not r.deleted;

create or replace view coach.metrics as
select r.id, r.data->>'name' as name, (r.data->>'value')::numeric as value, r.data->>'tool' as tool,
       to_timestamp((r.data->>'at')::bigint / 1000.0) as at, r.data->'tags' as tags
from public.records r where r.tbl = 'metrics' and not r.deleted;

create or replace view coach.habits as
select r.id as date, r.data->'done' as done, (select count(*) from jsonb_object_keys(coalesce(r.data->'done', '{}'::jsonb))) as blocks_done
from public.records r where r.tbl = 'habits' and not r.deleted;

-- Persian 1000 phrase deck (the phrases/ screen): one record per phrase, [box, dueDay, lapses, fsrs].
create or replace view coach.phrases as
select r.id, (r.data->>0)::int as box, (r.data->>2)::int as lapses, (r.data#>>'{3,t}')::int as fsrs_state,
       (r.data#>>'{3,s}')::numeric as stability, (r.data#>>'{3,g}')::int as last_grade,
       to_timestamp((r.data#>>'{3,due}')::bigint / 1000.0) as due, to_timestamp((r.data#>>'{3,last}')::bigint / 1000.0) as last_review,
       r.id like 'c-%' as core
from public.records r where r.tbl = 'p1000' and not r.deleted;

create or replace view coach.api_cost as
select date_trunc('day', to_timestamp((r.data->>'at')::bigint / 1000.0)) as day, r.data->>'tool' as tool,
       count(*) as calls, sum((r.data->>'costUsd')::numeric) as usd
from public.records r where r.tbl = 'apiLog' and not r.deleted group by 1, 2;

-- One row to start every coaching session with.
create or replace view coach.summary as
select
  (select max(updated_at) from public.records) as last_synced,
  (select count(*) from coach.cards where not suspended) as cards,
  (select jsonb_object_agg(ladder, n) from (select ladder, count(*) n from coach.cards group by ladder) x) as cards_by_ladder,
  (select count(*) from coach.cards where due <= now() and not suspended) as cards_due_now,
  (select count(*) from coach.reviews where at > now() - interval '7 days') as reviews_7d,
  (select count(*) from coach.phrases) as phrases_started,
  (select count(*) from coach.phrases where stability >= 21) as phrases_mature,
  (select count(*) from coach.phrases where core) as core_started,
  (select count(*) from coach.errors where not retired) as open_errors,
  (select jsonb_object_agg(type, n) from (select type, count(*) n from coach.errors where not retired group by type order by n desc limit 8) x) as top_error_types,
  (select count(*) from coach.sessions where started > now() - interval '7 days') as sessions_7d,
  (select jsonb_object_agg(tool, n) from (select tool, count(*) n from coach.sessions where started > now() - interval '7 days' group by tool) x) as sessions_7d_by_tool,
  (select count(*) from coach.habits where date::date > current_date - 7 and blocks_done > 0) as active_days_7d,
  (select sum(usd) from coach.api_cost where day > now() - interval '30 days') as api_usd_30d;
