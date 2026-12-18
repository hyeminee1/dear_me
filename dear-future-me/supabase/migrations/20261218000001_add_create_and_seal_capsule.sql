begin;

create or replace function public.create_and_seal_capsule(
  p_title text,
  p_kind text,
  p_opens_at timestamptz,
  p_theme text,
  p_letter_body text,
  p_mood text,
  p_questions jsonb,
  p_goals jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_capsule_id uuid;
begin
  v_capsule_id := public.create_capsule_draft(
    p_title,
    p_kind,
    p_opens_at,
    p_theme
  );

  perform public.seal_capsule(
    v_capsule_id,
    p_letter_body,
    p_mood,
    p_questions,
    p_goals
  );

  return v_capsule_id;
end;
$$;

revoke all on function public.create_and_seal_capsule(
  text, text, timestamptz, text, text, text, jsonb, jsonb
) from public, anon;

grant execute on function public.create_and_seal_capsule(
  text, text, timestamptz, text, text, text, jsonb, jsonb
) to authenticated;

commit;
