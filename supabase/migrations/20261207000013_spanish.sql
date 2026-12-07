-- =============================================================================
-- GymOS · 0013 · Spanish content
-- The product UI is Spanish. This translates database-generated text:
--   * system notifications (a BEFORE trigger rewrites the English text the RPCs emit,
--     so the five functions that insert notifications stay untouched),
--   * the global exercise library and the subscription plan catalogue.
-- Error messages raised by SQL functions are translated in the app (src/lib/db-messages.ts).
-- =============================================================================

create or replace function private.notification_to_spanish()
returns trigger language plpgsql set search_path = '' as $$
declare
  m text[];
begin
  if new.type = 'challenge_completed' then
    if new.title = 'Challenge completed' then new.title := 'Desafío completado'; end if;
    if new.title = 'Group challenge completed' then new.title := 'Desafío grupal completado'; end if;
    m := regexp_match(new.body, '^You completed "(.*)"\.$');
    if m is not null then new.body := 'Completaste "' || m[1] || '".'; end if;
    m := regexp_match(new.body, '^Your gym completed "(.*)"\.$');
    if m is not null then new.body := 'Tu gimnasio completó "' || m[1] || '".'; end if;

  elsif new.type = 'welcome' then
    m := regexp_match(new.title, '^Welcome to (.*)$');
    if m is not null then new.title := 'Te damos la bienvenida a ' || m[1]; end if;
    if new.body = 'Your membership is active. Let''s get to work.' then
      new.body := 'Tu membresía está activa. ¡A entrenar!';
    end if;

  elsif new.type in ('redemption_approved', 'redemption_rejected', 'redemption_fulfilled') then
    new.title := case new.title
      when 'Reward approved'  then 'Premio aprobado'
      when 'Reward rejected'  then 'Premio rechazado'
      when 'Reward fulfilled' then 'Premio entregado'
      else new.title end;
    new.body := case new.body
      when 'Your redemption was declined and your points were refunded.' then 'Tu canje fue rechazado y te devolvimos los puntos.'
      when 'Your reward has been delivered. Enjoy!' then 'Tu premio fue entregado. ¡Disfrutalo!'
      when 'Your reward is approved. Pick it up at reception.' then 'Tu premio fue aprobado. Retiralo en recepción.'
      else new.body end;

  elsif new.type = 'workout_assigned' then
    m := regexp_match(new.title, '^New workout: (.*)$');
    if m is not null then new.title := 'Nueva rutina: ' || m[1]; end if;
    if new.body = 'Your trainer assigned you a new workout.' then
      new.body := 'Tu entrenador te asignó una rutina nueva.';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function private.notification_to_spanish() from public;

create trigger notifications_spanish
  before insert or update of title, body on public.notifications
  for each row execute function private.notification_to_spanish();

-- Translate notifications created before this migration.
update public.notifications set title = title
 where type in ('challenge_completed', 'welcome', 'redemption_approved', 'redemption_rejected',
                'redemption_fulfilled', 'workout_assigned');

-- ---------------------------------------------------------------------------
-- Subscription plans (names stay: they are brand names)
-- ---------------------------------------------------------------------------
update public.subscription_plans set
  description = case code
    when 'starter'    then 'Para estudios boutique que están empezando.'
    when 'pro'        then 'Para gimnasios en crecimiento que organizan desafíos.'
    when 'premium'    then 'Para gimnasios consolidados con comunidades grandes.'
    when 'enterprise' then 'Para operadores con varias sedes. Precio a medida.'
    else description end,
  features = case code
    when 'starter'    then array['App para socios', 'Asistencia con QR', 'Creador de rutinas']
    when 'pro'        then array['Todo lo de Starter', 'Desafíos y premios', 'Estadísticas']
    when 'premium'    then array['Todo lo de Pro', 'Marca personalizada', 'Soporte prioritario']
    when 'enterprise' then array['Todo lo de Premium', 'Gerente de cuenta dedicado', 'Integraciones a medida']
    else features end
 where code in ('starter', 'pro', 'premium', 'enterprise')
   and description in ('For boutique studios getting started.', 'For growing gyms that run challenges.',
                       'For established gyms with large communities.', 'Multi-location operators. Custom pricing.');

-- ---------------------------------------------------------------------------
-- Global exercise library (gym_id IS NULL). Matched by the original English name.
-- ---------------------------------------------------------------------------
create temporary table exercise_es (en text primary key, name text, muscle_group text, equipment text, description text, instructions text);
insert into exercise_es values
  ('Barbell Back Squat', 'Sentadilla trasera con barra', 'Piernas', 'Barra', 'Ejercicio básico de tren inferior para cuádriceps, glúteos y core.', 'Barra sobre la parte alta de la espalda, pies al ancho de hombros. Apretá el core, llevá la cadera atrás y abajo hasta que los muslos queden al menos paralelos y subí empujando con el medio del pie.'),
  ('Front Squat', 'Sentadilla frontal', 'Piernas', 'Barra', 'Sentadilla con predominio de cuádriceps y torso erguido.', 'Barra apoyada adelante, codos altos. Bajá con el pecho arriba, mantené los codos elevados y subí bien derecho.'),
  ('Goblet Squat', 'Sentadilla goblet', 'Piernas', 'Mancuerna', 'Sentadilla ideal para principiantes sosteniendo un peso en el pecho.', 'Sostené una mancuerna vertical contra el pecho. Bajá entre las rodillas manteniendo el torso erguido.'),
  ('Conventional Deadlift', 'Peso muerto convencional', 'Cadena posterior', 'Barra', 'Tirón de cuerpo completo para isquiotibiales, glúteos y espalda.', 'Barra sobre el medio del pie. Bisagra de cadera, agarre por fuera de las rodillas, apretá el core y empujá el piso con la barra pegada al cuerpo. Bloqueá cadera y rodillas a la vez.'),
  ('Romanian Deadlift', 'Peso muerto rumano', 'Isquiotibiales', 'Barra', 'Bisagra de cadera con énfasis en isquiotibiales y glúteos.', 'Rodillas apenas flexionadas, llevá la cadera atrás con la columna neutra hasta sentir un buen estiramiento en los isquiotibiales y volvé empujando la cadera adelante.'),
  ('Hip Thrust', 'Hip thrust', 'Glúteos', 'Barra', 'Extensión de cadera enfocada en glúteos.', 'Parte alta de la espalda en un banco, barra sobre la cadera. Subí la cadera hasta la extensión completa, apretá los glúteos y bajá controlado.'),
  ('Walking Lunge', 'Estocadas caminando', 'Piernas', 'Mancuerna', 'Fuerza unilateral de piernas y equilibrio.', 'Da un paso adelante y bajá hasta que ambas rodillas queden a unos 90 grados; empujá con el talón de adelante hacia el siguiente paso.'),
  ('Leg Press', 'Prensa de piernas', 'Piernas', 'Máquina', 'Trabajo de cuádriceps y glúteos en máquina.', 'Pies al ancho de hombros en la plataforma. Bajá hasta que las rodillas lleguen a unos 90 grados sin despegar la zona lumbar y empujá de nuevo.'),
  ('Leg Curl', 'Curl femoral', 'Isquiotibiales', 'Máquina', 'Aislamiento de isquiotibiales.', 'Alineá las rodillas con el eje de la máquina. Llevá el rodillo hacia los glúteos, pausá y volvé despacio.'),
  ('Standing Calf Raise', 'Elevación de talones de pie', 'Pantorrillas', 'Máquina', 'Fuerza de pantorrillas y estabilidad de tobillo.', 'Metatarsos en el borde. Bajá los talones para estirar bien, subí en puntas de pie y pausá arriba.'),
  ('Barbell Bench Press', 'Press de banca con barra', 'Pecho', 'Barra', 'Empuje horizontal principal para pecho, hombros y tríceps.', 'Ojos debajo de la barra, escápulas retraídas. Bajá a la mitad del pecho y empujá hacia arriba y levemente atrás.'),
  ('Incline Dumbbell Press', 'Press inclinado con mancuernas', 'Pecho', 'Mancuerna', 'Press enfocado en la parte superior del pecho.', 'Banco a 30-45 grados. Empujá las mancuernas sobre el pecho y bajá con los codos a unos 45 grados del torso.'),
  ('Push-Up', 'Flexiones de brazos', 'Pecho', 'Peso corporal', 'Empuje horizontal con peso corporal.', 'Manos apenas más abiertas que los hombros, cuerpo en línea recta. Bajá el pecho hasta casi tocar el piso y empujá.'),
  ('Overhead Press', 'Press militar', 'Hombros', 'Barra', 'Empuje vertical de pie para hombros y core.', 'Barra a la altura de las clavículas, glúteos apretados. Empujá por encima de la cabeza, llevando la cabeza atrás y después adelante, y bloqueá sobre el medio del pie.'),
  ('Lateral Raise', 'Elevaciones laterales', 'Hombros', 'Mancuerna', 'Aislamiento del deltoides lateral.', 'Codos levemente flexionados. Elevá las mancuernas hasta la altura de los hombros guiando con los codos y bajá despacio.'),
  ('Pull-Up', 'Dominadas', 'Espalda', 'Peso corporal', 'Tirón vertical para dorsales y espalda alta.', 'Colgate con los brazos extendidos. Llevá el pecho hacia la barra tirando los codos hacia abajo y bajá hasta la extensión completa.'),
  ('Lat Pulldown', 'Jalón al pecho', 'Espalda', 'Polea', 'Tirón vertical en máquina, adaptable a todos los niveles.', 'Agarre apenas más abierto que los hombros. Llevá la barra a la parte alta del pecho, apretá los dorsales y volvé controlado.'),
  ('Barbell Row', 'Remo con barra', 'Espalda', 'Barra', 'Tirón horizontal para espalda alta y media.', 'Inclinate a unos 45 grados con el core firme. Llevá la barra a las costillas bajas, pausá y bajá controlado.'),
  ('Seated Cable Row', 'Remo sentado en polea', 'Espalda', 'Polea', 'Tirón horizontal con tensión constante.', 'Sentate derecho, llevá el agarre al abdomen juntando las escápulas y extendé los brazos por completo.'),
  ('Face Pull', 'Face pull', 'Hombros', 'Polea', 'Salud del deltoides posterior y el manguito rotador.', 'Cuerda a la altura de la cara. Tirá hacia la frente con los codos altos y rotá hacia afuera al final.'),
  ('Barbell Curl', 'Curl de bíceps con barra', 'Brazos', 'Barra', 'Trabajo de bíceps.', 'Codos fijos a los costados. Subí la barra sin balancearte y bajá despacio.'),
  ('Triceps Pushdown', 'Extensión de tríceps en polea', 'Brazos', 'Polea', 'Aislamiento de tríceps.', 'Codos a los costados. Extendé los brazos por completo, pausá y volvé hasta que los antebrazos queden apenas por encima de la horizontal.'),
  ('Dip', 'Fondos en paralelas', 'Pecho', 'Peso corporal', 'Empuje con peso corporal para pecho y tríceps.', 'Apoyate en las paralelas. Bajá hasta que los hombros queden apenas por debajo de los codos y empujá de nuevo.'),
  ('Plank', 'Plancha', 'Core', 'Peso corporal', 'Estabilidad isométrica del core.', 'Antebrazos debajo de los hombros, cuerpo en línea recta. Apretá abdominales y glúteos y sostené.'),
  ('Hanging Leg Raise', 'Elevación de piernas colgado', 'Core', 'Peso corporal', 'Trabajo avanzado de abdomen bajo y flexores de cadera.', 'Colgate de una barra. Subí las piernas a la altura de la cadera o más sin balancearte y bajá despacio.'),
  ('Cable Woodchop', 'Leñador en polea', 'Core', 'Polea', 'Fuerza rotacional del core.', 'Tirá del cable en diagonal cruzando el cuerpo y rotando el torso; controlá la vuelta.'),
  ('Dead Bug', 'Dead bug', 'Core', 'Peso corporal', 'Control del core contra la extensión.', 'Boca arriba, brazos arriba y rodillas a 90 grados. Extendé brazo y pierna opuestos manteniendo la zona lumbar pegada al piso.'),
  ('Kettlebell Swing', 'Swing con kettlebell', 'Cadena posterior', 'Kettlebell', 'Bisagra de cadera explosiva para potencia y acondicionamiento.', 'Llevá la pesa hacia atrás entre las piernas, extendé la cadera con fuerza para que suba hasta el pecho y dejala caer de nuevo en la bisagra.'),
  ('Box Jump', 'Salto al cajón', 'Piernas', 'Cajón', 'Potencia de tren inferior.', 'Balanceá los brazos, saltá al cajón cayendo suave en media sentadilla y bajá caminando.'),
  ('Burpee', 'Burpee', 'Cuerpo completo', 'Peso corporal', 'Acondicionamiento de cuerpo completo.', 'Agachate, llevá los pies atrás a plancha, pecho al piso, volvé los pies adelante y saltá con los brazos arriba.'),
  ('Treadmill Run', 'Carrera en cinta', 'Cardio', 'Cinta', 'Carrera continua o por intervalos.', 'Corré al ritmo o intervalos indicados. Mantené la postura erguida y una zancada relajada.'),
  ('Rowing Machine', 'Remo ergómetro', 'Cuerpo completo', 'Remo', 'Cardio de cuerpo completo y bajo impacto.', 'Empujá con las piernas, inclinate levemente atrás y llevá el agarre a las costillas. En la vuelta, invertí el orden.'),
  ('Stationary Bike', 'Bicicleta fija', 'Cardio', 'Bicicleta', 'Cardio de bajo impacto.', 'Ajustá el asiento para que la rodilla quede apenas flexionada abajo. Mantené la cadencia indicada.'),
  ('Jump Rope', 'Saltar la soga', 'Cardio', 'Soga', 'Coordinación y acondicionamiento.', 'Saltitos cortos sobre los metatarsos, girando la soga con las muñecas.'),
  ('Hip Flexor Stretch', 'Estiramiento de flexores de cadera', 'Cadera', 'Peso corporal', 'Libera los flexores de cadera tensos.', 'Con una rodilla en el piso, meté la pelvis y llevá el peso adelante hasta sentir el estiramiento en el frente de la cadera. Sostené.'),
  ('World''s Greatest Stretch', 'El mejor estiramiento del mundo', 'Cuerpo completo', 'Peso corporal', 'Ejercicio dinámico de movilidad de cuerpo completo.', 'Desde una estocada, llevá el codo de adentro hacia el empeine, rotá y estirá el brazo al techo; después cambiá de lado.');

update public.exercises e set
  name = s.name, muscle_group = s.muscle_group, equipment = s.equipment,
  description = s.description, instructions = s.instructions
  from exercise_es s
 where e.gym_id is null and e.name = s.en;

drop table exercise_es;
