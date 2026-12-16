-- ToeMoggle online ranked: run once in Supabase > SQL Editor > New query > Run.
-- Only scores and a foot outline are stored. Photos never leave the player's phone.

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text not null check (char_length(handle) between 2 and 18),
  elo int not null default 1000,
  wins int not null default 0,
  losses int not null default 0,
  draws int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select using (true);

create table if not exists public.queue (
  user_id uuid primary key references public.profiles on delete cascade,
  elo int not null,
  joined_at timestamptz not null default now()
);
alter table public.queue enable row level security;

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  p1 uuid not null references public.profiles on delete cascade,
  p2 uuid not null references public.profiles on delete cascade,
  p1_elo int, p2_elo int,
  p1_scores jsonb, p2_scores jsonb,
  p1_overall numeric, p2_overall numeric,
  p1_shape text, p2_shape text,
  p1_geo jsonb, p2_geo jsonb,
  status text not null default 'active',
  winner uuid,
  p1_delta int, p2_delta int,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table public.matches enable row level security;
drop policy if exists "players read their matches" on public.matches;
create policy "players read their matches" on public.matches for select using (auth.uid() in (p1, p2));

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null default auth.uid() references public.profiles on delete cascade,
  reported uuid not null references public.profiles on delete cascade,
  match_id uuid,
  reason text not null,
  details text,
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
drop policy if exists "file reports" on public.reports;
create policy "file reports" on public.reports for insert with check (reporter = auth.uid());

create table if not exists public.blocks (
  blocker uuid not null default auth.uid() references public.profiles on delete cascade,
  blocked uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);
alter table public.blocks enable row level security;
drop policy if exists "own blocks" on public.blocks;
create policy "own blocks" on public.blocks for all using (blocker = auth.uid()) with check (blocker = auth.uid());

-- create or rename your player
create or replace function public.ensure_profile(p_handle text) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare h text; r public.profiles;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  h := left(regexp_replace(coalesce(p_handle, ''), '[^A-Za-z0-9_.-]', '', 'g'), 18);
  if char_length(h) < 2 then
    select handle into h from profiles where id = auth.uid();
    h := coalesce(h, 'Player' || (floor(random() * 9000) + 1000)::int);
  end if;
  insert into profiles (id, handle) values (auth.uid(), h)
  on conflict (id) do update set handle = excluded.handle
  returning * into r;
  return r;
end $$;

-- join the queue or get paired; returns a match id once paired
create or replace function public.find_match() returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); my_elo int; opp record; mid uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  select elo into my_elo from profiles where id = me;
  if my_elo is null then raise exception 'no profile'; end if;
  select id into mid from matches
    where status = 'active' and (p1 = me or p2 = me) and created_at > now() - interval '4 minutes'
    order by created_at desc limit 1;
  if mid is not null then delete from queue where user_id = me; return mid; end if;
  delete from queue where joined_at < now() - interval '90 seconds' and user_id <> me;
  select q.* into opp from queue q
    where q.user_id <> me
      and not exists (select 1 from blocks b where (b.blocker = me and b.blocked = q.user_id) or (b.blocker = q.user_id and b.blocked = me))
      and abs(q.elo - my_elo) <= 150 + extract(epoch from now() - q.joined_at)::int * 10
    order by abs(q.elo - my_elo), q.joined_at
    limit 1 for update skip locked;
  if found then
    delete from queue where user_id in (opp.user_id, me);
    insert into matches (p1, p2, p1_elo, p2_elo) values (opp.user_id, me, opp.elo, my_elo) returning id into mid;
    return mid;
  end if;
  insert into queue (user_id, elo, joined_at) values (me, my_elo, now())
    on conflict (user_id) do update set elo = excluded.elo, joined_at = case when queue.joined_at < now() - interval '60 seconds' then now() else queue.joined_at end;
  return null;
end $$;

create or replace function public.leave_queue() returns void
language sql security definer set search_path = public as $$
  delete from queue where user_id = auth.uid();
$$;

-- settle a match and move ELO (internal)
create or replace function public._settle(p_match uuid, p_forfeit uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; sa numeric; ea numeric; d int; ra int; rb int;
begin
  select * into m from matches where id = p_match for update;
  if m.status <> 'active' then return; end if;
  select elo into ra from profiles where id = m.p1;
  select elo into rb from profiles where id = m.p2;
  if p_forfeit is not null then sa := case when p_forfeit = m.p2 then 1 else 0 end;
  elsif m.p1_overall > m.p2_overall then sa := 1;
  elsif m.p1_overall < m.p2_overall then sa := 0;
  else sa := 0.5; end if;
  ea := 1 / (1 + power(10, (rb - ra)::numeric / 400));
  d := round(32 * (sa - ea));
  update profiles set elo = greatest(0, elo + d), wins = wins + (sa = 1)::int, losses = losses + (sa = 0)::int, draws = draws + (sa = 0.5)::int where id = m.p1;
  update profiles set elo = greatest(0, elo - d), wins = wins + (sa = 0)::int, losses = losses + (sa = 1)::int, draws = draws + (sa = 0.5)::int where id = m.p2;
  update matches set status = 'done', winner = case when sa = 1 then m.p1 when sa = 0 then m.p2 end,
    p1_delta = d, p2_delta = -d, finished_at = now() where id = p_match;
end $$;

-- submit your category scores (overall is computed here, equal weights)
create or replace function public.submit_scan(p_match uuid, p_scores jsonb, p_shape text, p_geo jsonb) returns public.matches
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m matches; k text; tot numeric := 0; clean jsonb := '{}'::jsonb; v numeric; ov numeric;
begin
  select * into m from matches where id = p_match for update;
  if m.id is null or me not in (m.p1, m.p2) then raise exception 'not your match'; end if;
  if m.status <> 'active' then return m; end if;
  foreach k in array array['toeAlignment','symmetry','arch','toeRatio','heel','texture','smoothness','nails','structure','shape'] loop
    v := least(100, greatest(0, round(coalesce((p_scores ->> k)::numeric, 0))));
    clean := clean || jsonb_build_object(k, v);
    tot := tot + v;
  end loop;
  ov := round(tot / 10, 1);
  if octet_length(coalesce(p_geo::text, '')) > 20000 then p_geo := null; end if;
  if me = m.p1 then
    update matches set p1_scores = clean, p1_overall = ov, p1_shape = left(p_shape, 20), p1_geo = p_geo where id = p_match and p1_scores is null;
  else
    update matches set p2_scores = clean, p2_overall = ov, p2_shape = left(p_shape, 20), p2_geo = p_geo where id = p_match and p2_scores is null;
  end if;
  select * into m from matches where id = p_match;
  if m.p1_overall is not null and m.p2_overall is not null then perform _settle(p_match, null); end if;
  select * into m from matches where id = p_match;
  return m;
end $$;

-- opponent never scanned: win by forfeit after 3 minutes
create or replace function public.claim_timeout(p_match uuid) returns public.matches
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m matches;
begin
  select * into m from matches where id = p_match;
  if m.id is null or me not in (m.p1, m.p2) then raise exception 'not your match'; end if;
  if m.status = 'active' and m.created_at < now() - interval '3 minutes' then
    if me = m.p1 and m.p1_scores is not null and m.p2_scores is null then perform _settle(p_match, m.p2);
    elsif me = m.p2 and m.p2_scores is not null and m.p1_scores is null then perform _settle(p_match, m.p1);
    elsif m.p1_scores is null and m.p2_scores is null then update matches set status = 'abandoned', finished_at = now() where id = p_match;
    end if;
  end if;
  select * into m from matches where id = p_match;
  return m;
end $$;

revoke execute on function public._settle(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.ensure_profile(text), public.find_match(), public.leave_queue(), public.submit_scan(uuid, jsonb, text, jsonb), public.claim_timeout(uuid) from public, anon;
grant execute on function public.ensure_profile(text), public.find_match(), public.leave_queue(), public.submit_scan(uuid, jsonb, text, jsonb), public.claim_timeout(uuid) to authenticated;

-- table access for signed-in players (row-level security above still limits what each player sees)
grant usage on schema public to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant select on public.matches to authenticated;
grant insert on public.reports to authenticated;
grant select, insert, update, delete on public.blocks to authenticated;
