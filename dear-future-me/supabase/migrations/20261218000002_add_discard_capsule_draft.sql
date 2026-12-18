begin;

create or replace function public.discard_capsule_draft(p_capsule_id uuid)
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
    raise exception 'Only a draft capsule can be discarded.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from storage.objects as o
    where o.bucket_id = 'capsule-photos'
      and split_part(o.name, '/', 1) = auth.uid()::text
      and split_part(o.name, '/', 2) = p_capsule_id::text
  ) then
    raise exception 'Draft still has uploaded files. Remove them before discarding.' using errcode = '22023';
  end if;

  delete from public.capsules
  where id = p_capsule_id;
end;
$$;

revoke all on function public.discard_capsule_draft(uuid) from public, anon;
grant execute on function public.discard_capsule_draft(uuid) to authenticated;

commit;
