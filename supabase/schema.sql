-- Run once in your Supabase project's SQL Editor.
create table if not exists public.paani_push_subscriptions (
  endpoint text primary key,
  subscription jsonb not null,
  prefs jsonb not null default '{}'::jsonb,
  last_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.paani_push_subscriptions enable row level security;
-- No public/anon policies are intentionally created. Only the server-side service-role key accesses this table.
create index if not exists paani_push_subscriptions_enabled_idx
  on public.paani_push_subscriptions ((prefs->>'enabled'));
