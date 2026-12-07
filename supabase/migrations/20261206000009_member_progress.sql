-- =============================================================================
-- GymOS · 0009 · Member progress summary
-- SECURITY DEFINER like my_gym_stats: always scoped to auth.uid() in a gym the caller belongs to.
-- Everything is computed from real attendance and logged sets; nothing is estimated.
-- =============================================================================
create or replace function public.my_progress(p_gym uuid, p_weeks integer default 12)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_tz    text;
  v_today date;
  v_from  date;
begin
  if not private.is_gym_member(p_gym) then
    raise exception 'Not a member of this gym' using errcode = '42501';
  end if;
  p_weeks := least(greatest(coalesce(p_weeks, 12), 1), 52);
  select timezone into v_tz from public.gyms where id = p_gym;
  v_today := private.gym_today(p_gym);
  v_from := date_trunc('week', v_today)::date - (p_weeks - 1) * 7;

  return jsonb_build_object(
    'weeks', (
      select jsonb_agg(jsonb_build_object(
               'week', w::date,
               'visits', (select count(*) from public.attendance_records a
                           where a.gym_id = p_gym and a.member_id = v_uid and a.local_date >= w::date and a.local_date < w::date + 7),
               'workouts', (select count(*) from public.workout_sessions s
                             where s.gym_id = p_gym and s.member_id = v_uid and s.status = 'completed'
                               and (s.completed_at at time zone v_tz)::date >= w::date
                               and (s.completed_at at time zone v_tz)::date < w::date + 7))
             order by w)
        from generate_series(v_from, date_trunc('week', v_today)::date, interval '7 days') w
    ),
    -- Personal records: heaviest set per exercise (ties → more reps, then earliest).
    -- Bodyweight / timed exercises fall back to most reps, then longest duration.
    'records', coalesce((
      select jsonb_agg(r order by r ->> 'achieved_at' desc)
        from (
          select jsonb_build_object(
                   'exercise_id', x.exercise_id, 'exercise_name', x.name,
                   'weight_kg', x.weight_kg, 'reps', x.reps, 'duration_seconds', x.duration_seconds,
                   'achieved_at', x.completed_at) as r
            from (
              select distinct on (ss.exercise_id)
                     ss.exercise_id, e.name, ss.weight_kg, ss.reps, ss.duration_seconds, s.completed_at
                from public.workout_session_sets ss
                join public.workout_sessions s on s.id = ss.session_id and s.gym_id = ss.gym_id
                join public.exercises e on e.id = ss.exercise_id
               where s.gym_id = p_gym and s.member_id = v_uid and s.status = 'completed'
               order by ss.exercise_id,
                        ss.weight_kg desc nulls last, ss.reps desc nulls last, ss.duration_seconds desc nulls last,
                        s.completed_at asc
            ) x
           order by x.completed_at desc
           limit 12
        ) recs
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.my_progress(uuid, integer) from public, anon;
grant execute on function public.my_progress(uuid, integer) to authenticated, service_role;
