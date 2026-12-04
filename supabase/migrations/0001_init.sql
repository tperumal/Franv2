-- FRAN v2: shared lists for two.
-- Run once in the Supabase SQL editor (or with `supabase db push`).

-- ---------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text not null default '',
  created_at   timestamptz not null default now()
);

create table public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Our home',
  invite_code text not null unique
              default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index household_members_user_idx on public.household_members(user_id);

create table public.lists (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name         text not null check (length(trim(name)) > 0),
  color        text not null default 'green',
  shared       boolean not null default true,
  position     double precision not null default 0,
  created_by   uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);
create index lists_household_idx on public.lists(household_id);

create table public.list_items (
  id         uuid primary key default gen_random_uuid(),
  list_id    uuid not null references public.lists(id) on delete cascade,
  text       text not null check (length(trim(text)) > 0),
  done       boolean not null default false,
  done_at    timestamptz,
  position   double precision not null default 0,
  added_by   uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index list_items_list_idx on public.list_items(list_id);

-- ---------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------

-- A profile for every new sign-up, named from the sign-up form.
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', ''));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_list_item()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.done and not old.done then new.done_at := now(); end if;
  if not new.done then new.done_at := null; end if;
  return new;
end $$;

create trigger list_items_touch
  before update on public.list_items
  for each row execute function public.touch_list_item();

-- ---------------------------------------------------------------
-- Access helpers (security definer so policies don't recurse)
-- ---------------------------------------------------------------

create function public.is_member(hid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from household_members where household_id = hid and user_id = auth.uid()
  );
$$;

create function public.can_see_list(lid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from lists l
    where l.id = lid and is_member(l.household_id)
      and (l.shared or l.created_by = auth.uid())
  );
$$;

-- Start a household for the caller, with three starter lists.
create function public.create_household(household_name text default 'Our home')
returns public.households language plpgsql security definer set search_path = public as $$
declare h households;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from household_members where user_id = auth.uid()) then
    raise exception 'You are already in a household';
  end if;
  insert into households (name, created_by) values (household_name, auth.uid()) returning * into h;
  insert into household_members (household_id, user_id) values (h.id, auth.uid());
  insert into lists (household_id, name, color, position, created_by) values
    (h.id, 'Groceries', 'green', 1, auth.uid()),
    (h.id, 'To-do', 'orange', 2, auth.uid()),
    (h.id, 'Home', 'blue', 3, auth.uid());
  return h;
end $$;

-- Join a household with its 6-character invite code.
create function public.join_household(code text)
returns public.households language plpgsql security definer set search_path = public as $$
declare h households;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from household_members where user_id = auth.uid()) then
    raise exception 'You are already in a household';
  end if;
  select * into h from households where invite_code = upper(trim(code));
  if h.id is null then raise exception 'No household has that code'; end if;
  insert into household_members (household_id, user_id) values (h.id, auth.uid());
  return h;
end $$;

-- ---------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------

alter table public.profiles          enable row level security;
alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.lists             enable row level security;
alter table public.list_items        enable row level security;

-- Profiles: yourself, and the people in your household.
create policy profiles_select on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from household_members m where m.user_id = profiles.id and is_member(m.household_id)
  )
);
create policy profiles_update on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- Households and memberships: read-only for members; changes go through the functions above.
create policy households_select on public.households for select using (is_member(id));
create policy households_update on public.households for update
  using (is_member(id)) with check (is_member(id));
create policy members_select on public.household_members for select using (is_member(household_id));
create policy members_leave on public.household_members for delete using (user_id = auth.uid());

-- Lists: everyone in the household sees shared lists; private lists only their creator.
create policy lists_select on public.lists for select
  using (is_member(household_id) and (shared or created_by = auth.uid()));
create policy lists_insert on public.lists for insert
  with check (is_member(household_id) and created_by = auth.uid());
create policy lists_update on public.lists for update
  using (is_member(household_id) and (shared or created_by = auth.uid()))
  with check (is_member(household_id) and (shared or created_by = auth.uid()));
create policy lists_delete on public.lists for delete
  using (is_member(household_id) and (shared or created_by = auth.uid()));

-- Items follow their list.
create policy items_select on public.list_items for select using (can_see_list(list_id));
create policy items_insert on public.list_items for insert with check (can_see_list(list_id));
create policy items_update on public.list_items for update
  using (can_see_list(list_id)) with check (can_see_list(list_id));
create policy items_delete on public.list_items for delete using (can_see_list(list_id));

grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text) to authenticated;

-- ---------------------------------------------------------------
-- Live sync
-- ---------------------------------------------------------------

alter table public.list_items replica identity full;
alter table public.lists replica identity full;
alter publication supabase_realtime add table public.lists, public.list_items;
