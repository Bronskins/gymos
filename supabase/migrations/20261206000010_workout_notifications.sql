-- =============================================================================
-- GymOS · 0010 · Notify members when a workout is assigned to them
-- Honors profile_details.notification_prefs.workouts (default on).
-- =============================================================================
create or replace function private.assigned_workout_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'active' then
    return null;
  end if;
  insert into public.notifications (gym_id, user_id, type, title, body, link)
  select new.gym_id, new.member_id, 'workout_assigned', 'New workout: ' || t.name,
         coalesce(left(new.notes, 280), 'Your trainer assigned you a new workout.'),
         '/g/' || g.slug || '/workouts'
    from public.workout_templates t
    join public.gyms g on g.id = new.gym_id
    left join public.profile_details d on d.user_id = new.member_id
   where t.id = new.template_id
     and new.member_id is distinct from new.assigned_by
     and coalesce((d.notification_prefs ->> 'workouts')::boolean, true);
  return null;
end;
$$;

create trigger assigned_workouts_notify after insert on public.assigned_workouts
  for each row execute function private.assigned_workout_notify();

revoke execute on function private.assigned_workout_notify() from public;
grant execute on function private.assigned_workout_notify() to service_role;
