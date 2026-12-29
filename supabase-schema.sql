create table if not exists public.couple_spaces (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique check (invite_code ~ '^[0-9A-F]{12}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.couple_members (
  couple_id uuid not null references public.couple_spaces(id) on delete cascade,
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  slot smallint not null check (slot in (1, 2)),
  created_at timestamptz not null default now(),
  unique (couple_id, slot)
);

create table if not exists public.couple_questions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couple_spaces(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 1 and 200),
  created_at timestamptz not null default now()
);

create table if not exists public.couple_question_answers (
  question_id uuid primary key references public.couple_questions(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  answer text not null check (char_length(answer) between 1 and 300)
);

alter table public.couple_spaces enable row level security;
alter table public.couple_members enable row level security;
alter table public.couple_questions enable row level security;
alter table public.couple_question_answers enable row level security;

create schema if not exists app_private;
revoke all on schema app_private from public, anon;
grant usage on schema app_private to authenticated;

create or replace function app_private.is_couple_member(target_couple_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.couple_members m
    where m.couple_id = target_couple_id and m.user_id = auth.uid()
  );
$$;

revoke all on function app_private.is_couple_member(uuid) from public, anon;
grant execute on function app_private.is_couple_member(uuid) to authenticated;

revoke all on public.couple_spaces, public.couple_members, public.couple_questions, public.couple_question_answers from anon, authenticated;
grant select on public.couple_spaces, public.couple_members, public.couple_questions to authenticated;
grant update (display_name) on public.couple_members to authenticated;
grant insert (couple_id, author_id, prompt), delete on public.couple_questions to authenticated;
grant select, insert, update, delete on public.couple_question_answers to authenticated;

drop policy if exists "Members can read their couple space" on public.couple_spaces;
create policy "Members can read their couple space"
  on public.couple_spaces for select to authenticated
  using (app_private.is_couple_member(id));

drop policy if exists "Couple members can read each other" on public.couple_members;
create policy "Couple members can read each other"
  on public.couple_members for select to authenticated
  using (app_private.is_couple_member(couple_id));

drop policy if exists "Members can update their own name" on public.couple_members;
create policy "Members can update their own name"
  on public.couple_members for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Couple members can read trivia prompts" on public.couple_questions;
create policy "Couple members can read trivia prompts"
  on public.couple_questions for select to authenticated
  using (app_private.is_couple_member(couple_id));

drop policy if exists "Members can add their own trivia prompts" on public.couple_questions;
create policy "Members can add their own trivia prompts"
  on public.couple_questions for insert to authenticated
  with check (
    author_id = auth.uid()
    and app_private.is_couple_member(couple_id)
  );

drop policy if exists "Members can remove their own trivia prompts" on public.couple_questions;
create policy "Members can remove their own trivia prompts"
  on public.couple_questions for delete to authenticated
  using (author_id = auth.uid());

drop policy if exists "Only question authors can read their answers" on public.couple_question_answers;
create policy "Only question authors can read their answers"
  on public.couple_question_answers for select to authenticated
  using (author_id = auth.uid());

drop policy if exists "Authors can save their own answers" on public.couple_question_answers;
create policy "Authors can save their own answers"
  on public.couple_question_answers for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.couple_questions q
      where q.id = question_id and q.author_id = auth.uid()
    )
  );

drop policy if exists "Authors can update their own answers" on public.couple_question_answers;
create policy "Authors can update their own answers"
  on public.couple_question_answers for update to authenticated
  using (author_id = auth.uid())
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.couple_questions q
      where q.id = question_id and q.author_id = auth.uid()
    )
  );

drop policy if exists "Authors can remove their own answers" on public.couple_question_answers;
create policy "Authors can remove their own answers"
  on public.couple_question_answers for delete to authenticated
  using (author_id = auth.uid());

create or replace function public.create_couple_space(p_display_name text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  new_space public.couple_spaces%rowtype;
begin
  if current_user_id is null then
    raise exception 'Sign in before creating a couple space';
  end if;
  if char_length(trim(p_display_name)) not between 1 and 24 then
    raise exception 'Name must be between 1 and 24 characters';
  end if;
  if exists (select 1 from public.couple_members m where m.user_id = current_user_id) then
    raise exception 'This browser is already connected to a couple space';
  end if;

  loop
    insert into public.couple_spaces (invite_code)
    values (upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)))
    on conflict (invite_code) do nothing
    returning * into new_space;
    exit when found;
  end loop;

  insert into public.couple_members (couple_id, user_id, display_name, slot)
  values (new_space.id, current_user_id, trim(p_display_name), 1);

  return jsonb_build_object('couple_id', new_space.id, 'invite_code', new_space.invite_code);
end;
$$;

create or replace function public.join_couple_space(p_invite_code text, p_display_name text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  target_space public.couple_spaces%rowtype;
  next_slot smallint;
begin
  if current_user_id is null then
    raise exception 'Sign in before joining a couple space';
  end if;
  if char_length(trim(p_display_name)) not between 1 and 24 then
    raise exception 'Name must be between 1 and 24 characters';
  end if;
  if exists (select 1 from public.couple_members m where m.user_id = current_user_id) then
    raise exception 'This browser is already connected to a couple space';
  end if;

  select * into target_space
  from public.couple_spaces
  where invite_code = upper(trim(p_invite_code))
  for update;
  if not found then
    raise exception 'Invite code not found';
  end if;

  select coalesce(max(slot), 0) + 1 into next_slot
  from public.couple_members
  where couple_id = target_space.id;
  if next_slot > 2 then
    raise exception 'This couple space already has two members';
  end if;

  insert into public.couple_members (couple_id, user_id, display_name, slot)
  values (target_space.id, current_user_id, trim(p_display_name), next_slot);

  return jsonb_build_object('couple_id', target_space.id, 'invite_code', target_space.invite_code);
end;
$$;

revoke all on function public.create_couple_space(text) from public, anon;
revoke all on function public.join_couple_space(text, text) from public, anon;
grant execute on function public.create_couple_space(text) to authenticated;
grant execute on function public.join_couple_space(text, text) to authenticated;
