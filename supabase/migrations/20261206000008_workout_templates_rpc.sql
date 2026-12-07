-- =============================================================================
-- GymOS · 0008 · Atomic workout template save
-- SECURITY INVOKER: runs with the caller's privileges, so RLS and triggers still apply.
-- Saves the template and replaces its exercise list in a single transaction.
-- =============================================================================
create or replace function public.save_workout_template(p_gym uuid, p_template uuid, p_data jsonb, p_exercises jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := p_template;
begin
  if jsonb_typeof(p_exercises) <> 'array' or jsonb_array_length(p_exercises) = 0 then
    raise exception 'Add at least one exercise' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_exercises) > 60 then
    raise exception 'A workout can have at most 60 exercises' using errcode = 'P0001';
  end if;

  if v_id is null then
    insert into public.workout_templates (gym_id, name, description, level, goal, estimated_minutes, created_by)
    values (p_gym, p_data ->> 'name', nullif(p_data ->> 'description', ''), coalesce(p_data ->> 'level', 'intermediate'),
            nullif(p_data ->> 'goal', ''), nullif(p_data ->> 'estimated_minutes', '')::integer, auth.uid())
    returning id into v_id;
  else
    update public.workout_templates
       set name = p_data ->> 'name',
           description = nullif(p_data ->> 'description', ''),
           level = coalesce(p_data ->> 'level', level),
           goal = nullif(p_data ->> 'goal', ''),
           estimated_minutes = nullif(p_data ->> 'estimated_minutes', '')::integer
     where id = v_id and gym_id = p_gym;
    if not found then
      raise exception 'Workout not found, or you are not allowed to edit it' using errcode = '42501';
    end if;
    delete from public.workout_template_exercises where template_id = v_id;
  end if;

  insert into public.workout_template_exercises
    (gym_id, template_id, exercise_id, position, sets, reps_min, reps_max, rest_seconds, target_weight_kg, duration_seconds, notes)
  select p_gym, v_id, (e ->> 'exercise_id')::uuid, (t.ord - 1)::integer,
         coalesce(nullif(e ->> 'sets', '')::integer, 3),
         nullif(e ->> 'reps_min', '')::integer, nullif(e ->> 'reps_max', '')::integer,
         nullif(e ->> 'rest_seconds', '')::integer, nullif(e ->> 'target_weight_kg', '')::numeric,
         nullif(e ->> 'duration_seconds', '')::integer, nullif(e ->> 'notes', '')
    from jsonb_array_elements(p_exercises) with ordinality as t(e, ord);

  return v_id;
end;
$$;

revoke execute on function public.save_workout_template(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_workout_template(uuid, uuid, jsonb, jsonb) to authenticated, service_role;
