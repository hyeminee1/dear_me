begin;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) <= 80),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create table public.capsules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  kind text not null check (kind in ('letter', 'goal', 'memory', 'birthday')),
  theme text not null default 'linen'
    check (theme in ('linen', 'blush', 'lavender', 'dusk')),
  opens_at timestamptz not null,
  status text not null default 'draft'
    check (status in ('draft', 'locked', 'opened')),
  created_at timestamptz not null default pg_catalog.now(),
  sealed_at timestamptz,
  opened_at timestamptz,
  constraint capsules_status_timestamps_check check (
    (status = 'draft' and sealed_at is null and opened_at is null)
    or (status = 'locked' and sealed_at is not null and opened_at is null)
    or (status = 'opened' and sealed_at is not null and opened_at is not null)
  ),
  unique (id, owner_id)
);

create table public.capsule_contents (
  capsule_id uuid primary key references public.capsules (id) on delete cascade,
  letter_body text not null
    check (char_length(btrim(letter_body)) between 1 and 20000),
  mood text check (mood is null or char_length(mood) <= 80),
  created_at timestamptz not null default pg_catalog.now()
);

create table public.capsule_questions (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null references public.capsules (id) on delete cascade,
  sort_order smallint not null check (sort_order between 1 and 5),
  question_text text not null
    check (char_length(btrim(question_text)) between 1 and 500),
  unique (capsule_id, sort_order)
);

create table public.capsule_goals (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null references public.capsules (id) on delete cascade,
  sort_order smallint not null check (sort_order between 1 and 20),
  goal_text text not null
    check (char_length(btrim(goal_text)) between 1 and 500),
  is_completed boolean not null default false,
  unique (capsule_id, sort_order)
);

create table public.capsule_photos (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null references public.capsules (id) on delete cascade,
  object_path text not null unique,
  content_type text not null
    check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size bigint not null check (byte_size between 1 and 5242880),
  created_at timestamptz not null default pg_catalog.now()
);

create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email_on_open boolean not null default false,
  delivery_email text check (
    delivery_email is null
    or (char_length(delivery_email) between 3 and 254 and delivery_email like '%@%')
  ),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create table public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null,
  user_id uuid not null,
  delivery_type text not null default 'opening_reminder'
    check (delivery_type = 'opening_reminder'),
  scheduled_for timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default pg_catalog.now(),
  foreign key (capsule_id, user_id)
    references public.capsules (id, owner_id) on delete cascade,
  unique (capsule_id, delivery_type)
);

create index capsules_owner_created_idx
  on public.capsules (owner_id, created_at desc);
create index capsules_owner_status_opens_idx
  on public.capsules (owner_id, status, opens_at);
create index capsule_questions_capsule_order_idx
  on public.capsule_questions (capsule_id, sort_order);
create index capsule_goals_capsule_order_idx
  on public.capsule_goals (capsule_id, sort_order);
create index capsule_photos_capsule_idx
  on public.capsule_photos (capsule_id);
create index notification_deliveries_pending_idx
  on public.notification_deliveries (scheduled_for)
  where status = 'pending';

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger notification_preferences_set_updated_at
before update on public.notification_preferences
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

insert into public.profiles (id, display_name)
select u.id, nullif(u.raw_user_meta_data ->> 'display_name', '')
from auth.users as u
on conflict (id) do nothing;

create or replace function public.enforce_capsule_photo_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
  v_status text;
  v_photo_count integer;
begin
  select c.owner_id, c.status
  into v_owner_id, v_status
  from public.capsules as c
  where c.id = new.capsule_id
  for update;

  if not found or v_owner_id is distinct from auth.uid() then
    raise exception 'Capsule not found.' using errcode = '42501';
  end if;

  if v_status <> 'draft' then
    raise exception 'Photos can only be added to a draft capsule.' using errcode = '22023';
  end if;

  if pg_catalog.char_length(new.object_path) > 512
    or pg_catalog.split_part(new.object_path, '/', 1) <> v_owner_id::text
    or pg_catalog.split_part(new.object_path, '/', 2) <> new.capsule_id::text
    or pg_catalog.split_part(new.object_path, '/', 3) = ''
    or pg_catalog.split_part(new.object_path, '/', 4) <> '' then
    raise exception 'Photo path must follow user-id/capsule-id/file-name.' using errcode = '22023';
  end if;

  select pg_catalog.count(*)
  into v_photo_count
  from public.capsule_photos as p
  where p.capsule_id = new.capsule_id;

  if v_photo_count >= 5 then
    raise exception 'A capsule can contain at most five photos.' using errcode = '22023';
  end if;

  return new;
end;
$$;

create trigger capsule_photos_enforce_limit
before insert on public.capsule_photos
for each row execute function public.enforce_capsule_photo_limit();

create or replace function public.reserve_capsule_photo(
  p_capsule_id uuid,
  p_object_path text,
  p_content_type text,
  p_byte_size bigint
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_photo_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  insert into public.capsule_photos (capsule_id, object_path, content_type, byte_size)
  values (p_capsule_id, p_object_path, p_content_type, p_byte_size)
  returning id into v_photo_id;

  return v_photo_id;
end;
$$;

create or replace function public.cancel_capsule_photo_reservation(p_photo_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  delete from public.capsule_photos as p
  using public.capsules as c
  where p.id = p_photo_id
    and c.id = p.capsule_id
    and c.owner_id = auth.uid()
    and c.status = 'draft'
    and not exists (
      select 1
      from storage.objects as o
      where o.bucket_id = 'capsule-photos'
        and o.name = p.object_path
    );

  if not found then
    raise exception 'Photo reservation cannot be removed.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.can_upload_capsule_photo(p_object_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.capsule_photos as p
      join public.capsules as c on c.id = p.capsule_id
      where p.object_path = p_object_path
        and c.owner_id = auth.uid()
        and c.status = 'draft'
    );
$$;

create or replace function public.create_capsule_draft(
  p_title text,
  p_kind text,
  p_opens_at timestamptz,
  p_theme text default 'linen'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_capsule_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_opens_at <= pg_catalog.statement_timestamp() then
    raise exception 'The opening time must be in the future.' using errcode = '22023';
  end if;

  insert into public.capsules (owner_id, title, kind, opens_at, theme)
  values (auth.uid(), p_title, p_kind, p_opens_at, p_theme)
  returning id into v_capsule_id;

  return v_capsule_id;
end;
$$;

create or replace function public.seal_capsule(
  p_capsule_id uuid,
  p_letter_body text,
  p_mood text,
  p_questions jsonb,
  p_goals jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_capsule public.capsules%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_questions is null or pg_catalog.jsonb_typeof(p_questions) <> 'array' then
    raise exception 'Questions must be an array.' using errcode = '22023';
  end if;

  if p_goals is null or pg_catalog.jsonb_typeof(p_goals) <> 'array' then
    raise exception 'Goals must be an array.' using errcode = '22023';
  end if;

  if pg_catalog.jsonb_array_length(p_questions) > 5 then
    raise exception 'A capsule can contain at most five questions.' using errcode = '22023';
  end if;

  if pg_catalog.jsonb_array_length(p_goals) > 20 then
    raise exception 'A capsule can contain at most twenty goals.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_questions) as q(item)
    where pg_catalog.jsonb_typeof(q.item) <> 'string'
      or pg_catalog.char_length(pg_catalog.btrim(q.item #>> '{}')) not between 1 and 500
  ) then
    raise exception 'Each question must contain between 1 and 500 characters.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_goals) as g(item)
    where pg_catalog.jsonb_typeof(g.item) <> 'string'
      or pg_catalog.char_length(pg_catalog.btrim(g.item #>> '{}')) not between 1 and 500
  ) then
    raise exception 'Each goal must contain between 1 and 500 characters.' using errcode = '22023';
  end if;

  select c.*
  into v_capsule
  from public.capsules as c
  where c.id = p_capsule_id
    and c.owner_id = auth.uid()
  for update;

  if not found then
    raise exception 'Capsule not found.' using errcode = '42501';
  end if;

  if v_capsule.status <> 'draft' then
    raise exception 'Only a draft capsule can be sealed.' using errcode = '22023';
  end if;

  if v_capsule.opens_at <= pg_catalog.statement_timestamp() then
    raise exception 'The opening time must still be in the future.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.capsule_photos as p
    left join storage.objects as o
      on o.bucket_id = 'capsule-photos'
      and o.name = p.object_path
    where p.capsule_id = p_capsule_id
      and o.id is null
  ) then
    raise exception 'Every reserved photo must finish uploading before the capsule is sealed.' using errcode = '22023';
  end if;

  insert into public.capsule_contents (capsule_id, letter_body, mood)
  values (p_capsule_id, p_letter_body, nullif(pg_catalog.btrim(p_mood), ''));

  insert into public.capsule_questions (capsule_id, sort_order, question_text)
  select
    p_capsule_id,
    q.ordinality::smallint,
    pg_catalog.btrim(q.item #>> '{}')
  from pg_catalog.jsonb_array_elements(p_questions) with ordinality as q(item, ordinality);

  insert into public.capsule_goals (capsule_id, sort_order, goal_text)
  select
    p_capsule_id,
    g.ordinality::smallint,
    pg_catalog.btrim(g.item #>> '{}')
  from pg_catalog.jsonb_array_elements(p_goals) with ordinality as g(item, ordinality);

  update public.capsules
  set status = 'locked',
      sealed_at = pg_catalog.statement_timestamp()
  where id = p_capsule_id;
end;
$$;

create or replace function public.open_capsule(p_capsule_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_capsule public.capsules%rowtype;
  v_content public.capsule_contents%rowtype;
  v_questions jsonb;
  v_goals jsonb;
  v_photos jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select c.*
  into v_capsule
  from public.capsules as c
  where c.id = p_capsule_id
    and c.owner_id = auth.uid()
  for update;

  if not found then
    raise exception 'Capsule not found.' using errcode = '42501';
  end if;

  if v_capsule.status = 'draft' then
    raise exception 'A draft capsule cannot be opened.' using errcode = '22023';
  end if;

  if v_capsule.opens_at > pg_catalog.statement_timestamp() then
    raise exception 'Capsule is not ready to open.' using errcode = 'P0001';
  end if;

  if v_capsule.status = 'locked' then
    update public.capsules
    set status = 'opened',
        opened_at = pg_catalog.statement_timestamp()
    where id = p_capsule_id;
  end if;

  select cc.*
  into v_content
  from public.capsule_contents as cc
  where cc.capsule_id = p_capsule_id;

  if not found then
    raise exception 'Capsule content is unavailable.' using errcode = 'P0001';
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', q.id,
        'question', q.question_text,
        'sort_order', q.sort_order
      )
      order by q.sort_order
    ),
    '[]'::jsonb
  )
  into v_questions
  from public.capsule_questions as q
  where q.capsule_id = p_capsule_id;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', g.id,
        'goal', g.goal_text,
        'sort_order', g.sort_order,
        'is_completed', g.is_completed
      )
      order by g.sort_order
    ),
    '[]'::jsonb
  )
  into v_goals
  from public.capsule_goals as g
  where g.capsule_id = p_capsule_id;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', p.id,
        'object_path', p.object_path,
        'content_type', p.content_type,
        'byte_size', p.byte_size
      )
      order by p.created_at
    ),
    '[]'::jsonb
  )
  into v_photos
  from public.capsule_photos as p
  where p.capsule_id = p_capsule_id;

  return pg_catalog.jsonb_build_object(
    'capsule', pg_catalog.jsonb_build_object(
      'id', v_capsule.id,
      'title', v_capsule.title,
      'kind', v_capsule.kind,
      'theme', v_capsule.theme,
      'opens_at', v_capsule.opens_at,
      'opened_at', coalesce(v_capsule.opened_at, pg_catalog.statement_timestamp()),
      'status', 'opened'
    ),
    'letter_body', v_content.letter_body,
    'mood', v_content.mood,
    'questions', v_questions,
    'goals', v_goals,
    'photos', v_photos
  );
end;
$$;

alter table public.profiles enable row level security;
alter table public.capsules enable row level security;
alter table public.capsule_contents enable row level security;
alter table public.capsule_questions enable row level security;
alter table public.capsule_goals enable row level security;
alter table public.capsule_photos enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_deliveries enable row level security;

create policy profiles_select_own
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_update_own
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy capsules_select_own
  on public.capsules for select to authenticated
  using (owner_id = (select auth.uid()));

create policy capsule_questions_select_after_open
  on public.capsule_questions for select to authenticated
  using (
    exists (
      select 1
      from public.capsules as c
      where c.id = capsule_questions.capsule_id
        and c.owner_id = (select auth.uid())
        and c.status = 'opened'
    )
  );

create policy capsule_goals_select_after_open
  on public.capsule_goals for select to authenticated
  using (
    exists (
      select 1
      from public.capsules as c
      where c.id = capsule_goals.capsule_id
        and c.owner_id = (select auth.uid())
        and c.status = 'opened'
    )
  );

create policy capsule_goals_update_after_open
  on public.capsule_goals for update to authenticated
  using (
    exists (
      select 1
      from public.capsules as c
      where c.id = capsule_goals.capsule_id
        and c.owner_id = (select auth.uid())
        and c.status = 'opened'
    )
  )
  with check (
    exists (
      select 1
      from public.capsules as c
      where c.id = capsule_goals.capsule_id
        and c.owner_id = (select auth.uid())
        and c.status = 'opened'
    )
  );

create policy capsule_photos_select_after_open
  on public.capsule_photos for select to authenticated
  using (
    exists (
      select 1
      from public.capsules as c
      where c.id = capsule_photos.capsule_id
        and c.owner_id = (select auth.uid())
        and c.status = 'opened'
    )
  );

create policy notification_preferences_select_own
  on public.notification_preferences for select to authenticated
  using (user_id = (select auth.uid()));

create policy notification_preferences_insert_own
  on public.notification_preferences for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy notification_preferences_update_own
  on public.notification_preferences for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.capsules from anon, authenticated;
revoke all on table public.capsule_contents from anon, authenticated;
revoke all on table public.capsule_questions from anon, authenticated;
revoke all on table public.capsule_goals from anon, authenticated;
revoke all on table public.capsule_photos from anon, authenticated;
revoke all on table public.notification_preferences from anon, authenticated;
revoke all on table public.notification_deliveries from anon, authenticated;

grant select on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;
grant select on table public.capsules to authenticated;
grant select on table public.capsule_questions to authenticated;
grant select on table public.capsule_goals to authenticated;
grant update (is_completed) on table public.capsule_goals to authenticated;
grant select on table public.capsule_photos to authenticated;
grant select, insert, update on table public.notification_preferences to authenticated;

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.enforce_capsule_photo_limit() from public, anon, authenticated;
revoke all on function public.reserve_capsule_photo(uuid, text, text, bigint) from public, anon;
revoke all on function public.cancel_capsule_photo_reservation(uuid) from public, anon;
revoke all on function public.can_upload_capsule_photo(text) from public, anon;
revoke all on function public.create_capsule_draft(text, text, timestamptz, text) from public, anon;
revoke all on function public.seal_capsule(uuid, text, text, jsonb, jsonb) from public, anon;
revoke all on function public.open_capsule(uuid) from public, anon;

grant execute on function public.create_capsule_draft(text, text, timestamptz, text) to authenticated;
grant execute on function public.reserve_capsule_photo(uuid, text, text, bigint) to authenticated;
grant execute on function public.cancel_capsule_photo_reservation(uuid) to authenticated;
grant execute on function public.can_upload_capsule_photo(text) to authenticated;
grant execute on function public.seal_capsule(uuid, text, text, jsonb, jsonb) to authenticated;
grant execute on function public.open_capsule(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'capsule-photos',
  'capsule-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy capsule_photos_upload_while_draft
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'capsule-photos'
    and public.can_upload_capsule_photo(name)
  );

create policy capsule_photos_read_after_open
  on storage.objects for select to authenticated
  using (
    bucket_id = 'capsule-photos'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and exists (
      select 1
      from public.capsules as c
      where c.id::text = split_part(storage.objects.name, '/', 2)
        and c.owner_id = (select auth.uid())
        and c.status = 'opened'
    )
  );

create policy capsule_photos_delete_while_draft
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'capsule-photos'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and exists (
      select 1
      from public.capsules as c
      where c.id::text = split_part(storage.objects.name, '/', 2)
        and c.owner_id = (select auth.uid())
        and c.status = 'draft'
    )
  );

commit;
