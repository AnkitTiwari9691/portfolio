-- Run once in the Supabase SQL Editor. Replace the email below with the
-- single account that is allowed to edit this portfolio.
create table if not exists public.portfolio_content (
  id text primary key check (id = 'main'),
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.portfolio_content (id, content)
values ('main', '{}'::jsonb)
on conflict (id) do nothing;

alter table public.portfolio_content enable row level security;
revoke all on public.portfolio_content from anon, authenticated;
grant select on public.portfolio_content to anon, authenticated;
grant update on public.portfolio_content to authenticated;

drop policy if exists "Public can read portfolio content" on public.portfolio_content;
create policy "Public can read portfolio content"
  on public.portfolio_content for select
  using (true);

drop policy if exists "Only the portfolio admin can update content" on public.portfolio_content;
create policy "Only the portfolio admin can update content"
  on public.portfolio_content for update to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ankitboss9691@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ankitboss9691@gmail.com');
