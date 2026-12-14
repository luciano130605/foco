import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { auth, repo } from '@/lib/data';
import { estimateKcal } from '@/lib/domain/calories';
import { dayTitle, toISODate, weekdayOf } from '@/lib/domain/dates';
import { int, kg, minutesLabel, repsLabel, volumeLabel, weightLabel } from '@/lib/domain/format';
import { dayFor, estimatedMinutes, totalSets } from '@/lib/domain/routine';
import { progressionAdvice } from '@/lib/domain/progression';
import {
  bestSet,
  exerciseTimeline,
  finishedSessions,
  lastPerformance,
  personalBests,
  sessionMinutes,
  streakWeeks,
  volume,
  weekStatus,
} from '@/lib/domain/stats';
import {
  EQUIPMENT_LABEL,
  MUSCLE_LABEL,
  WEEKDAY_SHORT,
  type Equipment,
  type Exercise,
  type MuscleGroup,
} from '@/lib/domain/types';
import { go, latestWeight, useAppData, useExerciseSync, useSyncState } from '@/lib/state/hooks';
import { useInstall } from '@/lib/state/install';
import { Icon } from '@/components/ui/Icon';
import { ExerciseThumb } from '@/components/ui/ExerciseThumb';
import { Bars, BottomSheet, ConfirmSheet, Loading } from '@/components/ui/primitives';
import { ImportLinkSheet, ShareSheet } from '@/components/screens/Share';
import { fitSize } from '@/components/ui/fit';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { listConnections } from '@/lib/data/connections';
import { ASSISTANT_LABEL, assistantStatuses, type Connection } from '@/lib/domain/connections';

const exerciseOf = (exercises: Exercise[], id: string) => exercises.find((e) => e.id === id);
const nameOf = (exercises: Exercise[], id: string) => exerciseOf(exercises, id)?.name ?? id;
const isBody = (exercises: Exercise[], id: string) =>
  exercises.find((e) => e.id === id)?.equipment === 'cuerpo';

/** Parte la palabra larga en dos renglones, como en el diseño: EMPU / JE. */
function split(word: string): [string, string] {
  if (word.length <= 5) return [word, ''];
  const cut = Math.ceil(word.length / 2);
  return [word.slice(0, cut), word.slice(cut)];
}

/* ===================== HOY ===================== */
export function TodayScreen() {
  const { data } = useAppData();
  const today = useMemo(() => new Date(), []);
  if (!data) return <Loading />;

  const { routine, sessions, exercises, profile, bodyweight } = data;
  const todayISO = toISODate(today);
  const day = dayFor(routine, weekdayOf(today));
  const active = sessions.find((s) => s.finishedAt === null);
  const doneToday = finishedSessions(sessions)
    .filter((s) => s.date === todayISO)
    .at(-1);
  const todayKcal = doneToday ? estimateKcal(doneToday, bodyweight) : null;
  const weekNumber =
    Math.floor((today.getTime() - Date.parse(profile.createdAt)) / (7 * 86_400_000)) + 1;
  const nextDay = routine.days.find((d) => d.weekday > weekdayOf(today)) ?? routine.days[0];

  const header = (
    <div className="flex justify-between px-[22px] pt-6 font-bold">
      <span>{dayTitle(today)}</span>
      <span>Semana {weekNumber}</span>
    </div>
  );

  // Si está rehaciendo el de hoy, se muestra el entreno en curso.
  if (doneToday && !active) {
    return (
      <div className="flex min-h-[calc(100dvh-7rem)] flex-col">
        {header}
        <div className="px-[22px] pt-11">
          <p className="eyebrow">Hecho por hoy</p>
          <h1 className="display mt-2.5 text-[96px]">
            Bien
            <br />
            ahí.
          </h1>
          <p className="mt-5 text-[17px] leading-snug">
            {doneToday.dayName} · {minutesLabel(sessionMinutes(doneToday))} ·{' '}
            {volumeLabel(volume(doneToday.sets))} movidos
            {todayKcal !== null && ` · ≈ ${int(todayKcal)} kcal`}
          </p>
          {nextDay && (
            <p className="mt-2 text-[17px]">
              Próximo: <b>{nextDay.name}</b> el {WEEKDAY_SHORT[nextDay.weekday]?.toLowerCase()}.
            </p>
          )}
        </div>
        <div className="mt-auto flex flex-col gap-3 px-[22px] pb-6">
          <a href={`/entreno?rehacer=${doneToday.id}`} className="btn-outline">
            Rehacer {doneToday.dayName}
          </a>
          <a href="/rutina" className="btn bg-tinta text-senal">
            Ver mi semana →
          </a>
        </div>
      </div>
    );
  }

  if (!day && !active) {
    return (
      <div className="flex min-h-[calc(100dvh-7rem)] flex-col">
        {header}
        <div className="px-[22px] pt-11">
          <p className="eyebrow">Hoy</p>
          <h1 className="display mt-2.5 text-[88px]">
            Descan
            <br />
            sás.
          </h1>
          {nextDay && (
            <p className="mt-5 text-[17px] leading-snug">
              Próximo entreno: <b>{nextDay.name}</b> ({nextDay.focus.toLowerCase()}) el{' '}
              {WEEKDAY_SHORT[nextDay.weekday]?.toLowerCase()}.
            </p>
          )}
        </div>
        {nextDay && (
          <div className="mt-auto px-[22px] pb-6">
            <a href={`/entreno?dia=${nextDay.weekday}`} className="btn-outline">
              Entrenar igual: {nextDay.name}
            </a>
          </div>
        )}
      </div>
    );
  }

  const shown = day ?? routine.days[0]!;
  const bodyKg = latestWeight(bodyweight);
  const upOf = (p: (typeof shown.exercises)[number]) => {
    const ex = exerciseOf(exercises, p.exerciseId);
    const advice = ex ? progressionAdvice(ex, p, sessions, bodyKg, today) : null;
    return advice?.status === 'subir' ? advice : null;
  };
  const ups = shown.exercises.filter((p) => upOf(p)).length;
  const [a, b] = split(active?.dayName ?? shown.name);
  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col">
      {header}
      <div className="px-[22px] pt-11">
        <p className="eyebrow">{active ? 'Entreno en curso' : 'Hoy toca'}</p>
        <h1 className="display mt-2.5" style={{ fontSize: fitSize(`${a} ${b}.`, 96) }}>
          {a}
          {b && <br />}
          {b}.
        </h1>
        <p className="mt-5 text-[17px] leading-snug">
          {shown.focus}.
          <br />
          {shown.exercises.length} ejercicios · {totalSets(shown)} series · ~
          {estimatedMinutes(shown)} min
        </p>
      </div>
      <ul className="mt-7 px-[22px]">
        {ups > 0 && (
          <li className="pb-2 text-sm font-bold">
            Hoy te toca subir el peso en {ups === 1 ? '1 ejercicio' : `${ups} ejercicios`}.
          </li>
        )}
        {shown.exercises.slice(0, 3).map((e) => {
          const last = bestSet(lastPerformance(e.exerciseId, sessions));
          const up = upOf(e);
          return (
            <li key={e.exerciseId} className="row-line gap-3 py-2 text-[15px]">
              <span className="flex min-w-0 items-center gap-3">
                <ExerciseThumb exercise={exerciseOf(exercises, e.exerciseId)} size={40} />
                <span className="min-w-0 truncate">{nameOf(exercises, e.exerciseId)}</span>
              </span>
              <span className="shrink-0">
                {e.sets} × {repsLabel(e.reps)}
                {up ? (
                  <b className="ml-1.5">↑ {kg(up.to)}</b>
                ) : (
                  last && ` · ${weightLabel(last.weightKg, isBody(exercises, e.exerciseId))}`
                )}
              </span>
            </li>
          );
        })}
        {shown.exercises.length > 3 && (
          <li className="pt-1 text-sm font-semibold opacity-70">
            + {shown.exercises.length - 3} más
          </li>
        )}
      </ul>
      <div className="mt-auto px-[22px] pt-6 pb-6">
        <a href="/entreno" className="btn bg-tinta text-senal">
          {active ? 'Seguir entreno →' : 'Arrancar →'}
        </a>
      </div>
    </div>
  );
}

/* ===================== RUTINA ===================== */
export function RoutineScreen() {
  const { data } = useAppData();
  const [sheet, setSheet] = useState<'compartir' | 'importar' | null>(null);
  if (!data) return <Loading />;
  const { routine, sessions, exercises, profile } = data;
  const status = weekStatus(routine, sessions, new Date());

  return (
    <div className="px-[22px] pt-6">
      <div className="flex items-center justify-between">
        <h1 className="eyebrow text-senal">Mi rutina</h1>
        <div className="flex items-center gap-4 text-sm font-bold">
          <button
            type="button"
            className="underline disabled:opacity-40"
            disabled={routine.days.length === 0}
            onClick={() => setSheet('compartir')}
          >
            Compartir
          </button>
          <button type="button" className="underline" onClick={() => setSheet('importar')}>
            Importar
          </button>
          <a href="/onboarding/semana?cambiar" className="underline">
            Cambiar
          </a>
        </div>
      </div>
      <p className="display mt-4 text-[58px]">{routine.days.length} días.</p>
      <p className="mt-2.5 mb-4 text-[15px] opacity-80">
        {[...new Set(routine.days.map((d) => d.name))].join(' · ')}
      </p>
      <ul>
        {WEEKDAY_SHORT.map((label, i) => {
          const d = routine.days.find((x) => x.weekday === i);
          const s = status[i]!;
          return (
            <li key={label}>
              <a
                href={`/rutina/dia?d=${i}`}
                className={`row-line py-2.5 ${s === 'hoy' ? 'text-senal' : ''} ${d ? '' : 'opacity-40'}`}
              >
                <span className="flex items-baseline gap-4">
                  <b className="w-10 text-[13px]">{label}</b>
                  <span className="display text-[28px]">{d?.name ?? 'Descanso'}</span>
                </span>
                <span className="text-[13px] font-bold">
                  {s === 'hecho' ? '✓' : s === 'hoy' ? 'HOY →' : s === 'perdido' ? '—' : ''}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm opacity-70">Tocá un día para editarlo.</p>
      <ShareSheet
        open={sheet === 'compartir'}
        onClose={() => setSheet(null)}
        routine={routine}
        exercises={exercises}
        firstName={profile.name.trim().split(/\s+/)[0] ?? ''}
      />
      <ImportLinkSheet open={sheet === 'importar'} onClose={() => setSheet(null)} />
    </div>
  );
}

/* ===================== PROGRESO ===================== */
const RANGES = [
  { label: '1 mes', days: 30 },
  { label: '3 meses', days: 90 },
  { label: '1 año', days: 365 },
] as const;

export function ProgressScreen() {
  const { data } = useAppData();
  const [range, setRange] = useState(1);
  const [picked, setPicked] = useState<string | null>(null);
  if (!data) return <Loading />;

  const { sessions, exercises, bodyweight } = data;
  const done = finishedSessions(sessions);
  const from = toISODate(new Date(Date.now() - RANGES[range]!.days * 86_400_000));
  const inRange = done.filter((s) => s.date >= from);
  const trained = [...new Set(done.flatMap((s) => s.sets.map((x) => x.exerciseId)))];
  const exerciseId = picked ?? (trained.includes('press-banca') ? 'press-banca' : trained[0]);
  const timeline = exerciseId
    ? exerciseTimeline(exerciseId, inRange.length ? inRange : done).slice(-10)
    : [];
  const first = timeline[0]?.best.weightKg ?? 0;
  const last = timeline.at(-1)?.best.weightKg ?? 0;
  const delta = last - first;
  const weight = latestWeight(bodyweight);

  return (
    <div className="px-[22px] pt-6">
      <div className="flex items-center justify-between">
        <h1 className="eyebrow">Progreso</h1>
        <label className="sr-only" htmlFor="rango">
          Período
        </label>
        <select
          id="rango"
          value={range}
          onChange={(e) => setRange(Number(e.target.value))}
          className="rounded-full border-2 border-current bg-transparent px-3 py-1.5 text-[13px] font-bold uppercase"
        >
          {RANGES.map((r, i) => (
            <option key={r.label} value={i}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      {timeline.length === 0 ? (
        <div className="py-16">
          <p className="display text-[64px]">
            Todavía
            <br />
            nada.
          </p>
          <p className="mt-4 text-[17px] font-medium">
            Cuando termines tu primer entreno, acá vas a ver cómo subís.
          </p>
        </div>
      ) : (
        <>
          <label className="mt-6 block">
            <span className="sr-only">Ejercicio</span>
            <select
              value={exerciseId}
              onChange={(e) => setPicked(e.target.value)}
              className="w-full bg-transparent font-bold"
            >
              {trained.map((id) => (
                <option key={id} value={id}>
                  {nameOf(exercises, id)}
                </option>
              ))}
            </select>
          </label>
          <p className="display mt-2 text-[96px]">
            {timeline.length > 1 ? `${delta >= 0 ? '+' : '−'}${kg(Math.abs(delta))}` : kg(last)} kg
          </p>
          <p className="mt-2.5 text-[15px] font-semibold">
            {timeline.length > 1
              ? `de ${kg(first)} a ${kg(last)} kg en ${timeline.length} entrenos`
              : 'tu mejor serie hasta ahora'}
          </p>
          {timeline.length > 1 ? (
            <div className="mt-5">
              <Bars
                values={timeline.map((t) => t.best.weightKg)}
                label={`Mejor peso por entreno: ${timeline.map((t) => kg(t.best.weightKg)).join(', ')} kg`}
              />
            </div>
          ) : (
            <p className="mt-5 font-semibold">
              Con un entreno más de este ejercicio ya ves la curva.
            </p>
          )}
        </>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-3.5">
        {[
          ['Entrenos', String(inRange.length)],
          ['Racha', `${streakWeeks(sessions, new Date())} sem`],
          ['Volumen', volumeLabel(inRange.reduce((t, s) => t + volume(s.sets), 0))],
          ['Peso', weight ? kg(weight) : '—'],
        ].map(([k, v]) => (
          <div key={k} className="border-t-[3px] border-current pt-2">
            <dt className="field-label">{k}</dt>
            <dd className="display mt-1.5 text-3xl">{v}</dd>
          </div>
        ))}
      </dl>
      <a href="/peso" className="mt-6 block text-sm font-bold underline">
        Registrar peso corporal
      </a>
    </div>
  );
}

/* ===================== EJERCICIOS ===================== */
const MUSCLES = Object.keys(MUSCLE_LABEL) as MuscleGroup[];
const EQUIPMENT = Object.keys(EQUIPMENT_LABEL) as Equipment[];

const PAGE = 60;

export function ExercisesScreen() {
  const { data, reload } = useAppData();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [creating, setCreating] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const sync = useExerciseSync(() => void reload());
  // La búsqueda filtra ~1000 ejercicios: se deja que el teclado responda primero.
  const q = useDeferredValue(query.trim().toLowerCase());
  const bests = useMemo(() => personalBests(data?.sessions ?? []), [data?.sessions]);
  const list = useMemo(
    () =>
      (data?.exercises ?? []).filter(
        (e) => (!muscle || e.muscle === muscle) && (!q || e.name.toLowerCase().includes(q)),
      ),
    [data?.exercises, muscle, q],
  );
  if (!data) return <Loading />;

  const syncLabel = sync.progress
    ? `Bajando ejercicios… ${sync.progress.total ? `${sync.progress.done} de ${sync.progress.total}` : ''}`
    : (sync.error ??
      (sync.syncedAt
        ? `Lista actualizada el ${new Date(sync.syncedAt).toLocaleDateString('es-AR')}`
        : 'Todavía no se bajó la lista completa'));

  return (
    <div className="px-[22px] pt-6">
      <div className="flex items-center justify-between">
        <h1 className="eyebrow">Ejercicios</h1>
        <button
          type="button"
          aria-label="Crear ejercicio"
          onClick={() => setCreating(true)}
          className="bg-tinta text-senal flex size-11 items-center justify-center rounded-full"
        >
          <Icon name="mas" strokeWidth={3} />
        </button>
      </div>
      <p className="display mt-3.5 text-[58px]">
        {data.exercises.length} en
        <br />
        total.
      </p>
      <label className="mt-4 flex h-[52px] items-center gap-2.5 rounded-full border-[3px] border-current px-4">
        <Icon name="buscar" size={18} />
        <span className="sr-only">Buscar ejercicio</span>
        <input
          type="search"
          placeholder="Buscar"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShown(PAGE);
          }}
          className="w-full bg-transparent font-semibold outline-none placeholder:text-current placeholder:opacity-60"
        />
      </label>
      <div
        className="mt-2.5 flex items-center justify-between gap-3 text-[13px] font-semibold"
        aria-live="polite"
      >
        <span className="opacity-75">{syncLabel}</span>
        <button
          type="button"
          onClick={() => void sync.refresh()}
          disabled={!!sync.progress}
          className="shrink-0 underline disabled:opacity-40"
        >
          Actualizar
        </button>
      </div>
      <div className="-mx-[22px] mt-3.5 flex gap-2 overflow-x-auto px-[22px] pb-1 text-[13px] font-bold">
        {[null, ...MUSCLES].map((m) => (
          <button
            key={m ?? 'todos'}
            type="button"
            aria-pressed={muscle === m}
            onClick={() => {
              setMuscle(m);
              setShown(PAGE);
            }}
            className={`shrink-0 rounded-full px-3 py-2 uppercase ${muscle === m ? 'bg-tinta text-senal' : 'border-tinta border-2'}`}
          >
            {m ? MUSCLE_LABEL[m] : 'Todos'}
          </button>
        ))}
      </div>
      <ul className="mt-2">
        {list.slice(0, shown).map((e) => {
          const best = bests.get(e.id);
          return (
            <li key={e.id}>
              <a
                href={`/ejercicio?id=${encodeURIComponent(e.id)}`}
                className="row-line gap-3 py-2 text-[15px]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <ExerciseThumb exercise={e} />
                  <span className="min-w-0">
                    <span className="block truncate">{e.name}</span>
                    <span className="block text-xs font-medium opacity-70">
                      {MUSCLE_LABEL[e.muscle]} · {EQUIPMENT_LABEL[e.equipment]}
                    </span>
                  </span>
                </span>
                <span className="font-display shrink-0">
                  {best ? weightLabel(best.weightKg, e.equipment === 'cuerpo') : '—'}
                </span>
              </a>
            </li>
          );
        })}
        {list.length === 0 && (
          <li className="py-6 font-semibold">No hay ejercicios con ese nombre.</li>
        )}
      </ul>
      {list.length > shown && (
        <button
          type="button"
          className="btn-outline mt-4 h-14"
          onClick={() => setShown((n) => n + PAGE)}
        >
          Mostrar más ({list.length - shown})
        </button>
      )}
      <p className="mt-5 text-xs opacity-70">
        Ejercicios e imágenes de{' '}
        <a href="https://wger.de" className="underline" target="_blank" rel="noreferrer">
          wger.de
        </a>{' '}
        (licencia CC BY-SA 4.0).
      </p>
      <CreateExerciseSheet
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={async () => {
          setCreating(false);
          await reload();
        }}
      />
    </div>
  );
}

function CreateExerciseSheet({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup>('pecho');
  const [equipment, setEquipment] = useState<Equipment>('barra');

  async function save() {
    await repo.saveExercise({
      id: `mio-${crypto.randomUUID()}`,
      name: name.trim(),
      muscle,
      equipment,
      custom: true,
    });
    setName('');
    onCreated();
  }

  const chips = <T extends string>(
    all: T[],
    value: T,
    set: (v: T) => void,
    label: (v: T) => string,
  ) => (
    <div className="mt-2 flex flex-wrap gap-2 text-[13px] font-bold">
      {all.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => set(v)}
          className={`rounded-full px-3 py-2 uppercase ${v === value ? 'bg-tinta text-fuego' : 'border-tinta border-2'}`}
        >
          {label(v)}
        </button>
      ))}
    </div>
  );

  return (
    <BottomSheet open={open} onClose={onClose} title="Nuevo ejercicio">
      <p className="eyebrow">Nuevo ejercicio</p>
      <label className="mt-4 block">
        <span className="field-label">Nombre</span>
        <input className="field-input" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <p className="field-label mt-5">Músculo</p>
      {chips(MUSCLES, muscle, setMuscle, (m) => MUSCLE_LABEL[m])}
      <p className="field-label mt-5">Equipo</p>
      {chips(EQUIPMENT, equipment, setEquipment, (e) => EQUIPMENT_LABEL[e])}
      <button className="btn bg-tinta text-fuego mt-7" disabled={!name.trim()} onClick={save}>
        Crear ejercicio
      </button>
    </BottomSheet>
  );
}

/* ===================== CUENTA ===================== */
const REST_OPTIONS = [60, 90, 120, 150, 180];

/** Claude y ChatGPT: si están conectados a la cuenta por el conector de Foco. */
function AssistantsCard() {
  const [list, setList] = useState<Connection[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    listConnections()
      .then((l) => alive && setList(l))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const statuses = list ? assistantStatuses(list, new Date()) : null;
  return (
    <section className="mt-7" aria-labelledby="asistentes">
      <h2 id="asistentes" className="eyebrow opacity-70">
        Asistentes conectados
      </h2>
      <ul className="mt-2">
        {(['claude', 'chatgpt'] as const).map((a, i) => {
          const st = statuses?.[i];
          return (
            <li key={a} className="row-line py-3 text-[15px]">
              <span className="flex items-center gap-3">
                <span className="bg-gris flex size-9 items-center justify-center rounded-full">
                  <BrandIcon assistant={a} size={20} />
                </span>
                <span className="font-semibold">{ASSISTANT_LABEL[a]}</span>
              </span>
              <span className="flex items-center gap-2 text-sm font-medium">
                {st && (
                  <span
                    aria-hidden="true"
                    className={`size-2.5 rounded-full ${st.connected ? 'bg-senal' : 'bg-tiza/30'}`}
                  />
                )}
                <span className={st?.connected ? '' : 'opacity-70'}>
                  {st ? st.detail : failed ? 'Sin conexión' : 'Revisando…'}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AccountScreen() {
  const { data, reload } = useAppData();
  const [confirm, setConfirm] = useState<'salir' | 'borrar' | null>(null);
  const [iosHelp, setIosHelp] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { state: installState, install } = useInstall();
  const sync = useSyncState();
  const alertOffline = () => setNotice('Para borrar la cuenta necesitás internet.');
  if (!data) return <Loading />;

  const { profile, sessions, settings, bodyweight } = data;
  const records = personalBests(sessions).size;
  const weight = latestWeight(bodyweight);

  async function cycleRest() {
    const i = REST_OPTIONS.indexOf(settings.defaultRestSec);
    await repo.saveSettings({
      ...settings,
      defaultRestSec: REST_OPTIONS[(i + 1) % REST_OPTIONS.length]!,
    });
    await reload();
  }

  function exportCsv() {
    const rows = [['fecha', 'dia', 'ejercicio', 'kg', 'reps']];
    for (const s of finishedSessions(sessions))
      for (const x of s.sets)
        rows.push([
          s.date,
          s.dayName,
          nameOf(data!.exercises, x.exerciseId),
          String(x.weightKg),
          String(x.reps),
        ]);
    const csv = rows.map((r) => r.map((c) => `"${c.replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), {
      href: url,
      download: `foco-${toISODate(new Date())}.csv`,
    });
    a.click();
    URL.revokeObjectURL(url);
  }

  const rest = `${Math.floor(settings.defaultRestSec / 60)}:${String(settings.defaultRestSec % 60).padStart(2, '0')}`;
  const menu: { label: string; value: string; href?: string; onClick?: () => void }[] = [
    {
      label: 'Datos personales',
      value: `${weight ? kg(weight) + ' kg · ' : ''}${profile.heightCm} cm`,
      href: '/onboarding/datos?editar',
    },
    { label: 'Peso corporal', value: weight ? `${kg(weight)} kg` : 'Registrar', href: '/peso' },
    { label: 'Descanso por defecto', value: rest, onClick: cycleRest },
    {
      label: 'Recordatorios',
      value: settings.reminders.train ? `L a V · ${settings.reminders.time}` : 'Apagados',
      href: '/cuenta/recordatorios',
    },
    { label: 'Exportar mis datos', value: '.csv', onClick: exportCsv },
  ];
  if (installState === 'disponible')
    menu.unshift({ label: 'Instalar la app', value: 'En tu celu', onClick: () => void install() });
  if (installState === 'ios')
    menu.unshift({ label: 'Instalar la app', value: 'Cómo', onClick: () => setIosHelp(true) });

  return (
    <div className="px-[22px] pt-6">
      <h1 className="eyebrow text-senal">Cuenta</h1>
      <div className="mt-5 flex items-center gap-4">
        <span className="display bg-senal text-tinta flex size-[76px] items-center justify-center rounded-full text-[40px]">
          {profile.name.slice(0, 1)}
        </span>
        <div>
          <p className="display text-[34px]">{profile.name}</p>
          <p className="mt-1.5 text-sm opacity-75">{profile.email}</p>
        </div>
      </div>
      <dl className="text-tinta mt-6 grid grid-cols-3 gap-2.5">
        {[
          [int(finishedSessions(sessions).length), 'Entrenos', 'bg-senal'],
          [String(streakWeeks(sessions, new Date())), 'Sem. racha', 'bg-fuego'],
          [String(records), 'Récords', 'bg-tiza'],
        ].map(([v, k, bg]) => (
          <div key={k} className={`rounded-[20px] p-3 ${bg}`}>
            <dd className="display text-[26px]">{v}</dd>
            <dt className="mt-1 text-[11px] font-bold uppercase">{k}</dt>
          </div>
        ))}
      </dl>
      <p className="mt-5 flex items-center gap-2 text-sm font-semibold" aria-live="polite">
        <span
          className={`size-2.5 rounded-full ${sync.state === 'al-dia' && sync.pending === 0 ? 'bg-senal' : 'bg-fuego'}`}
        />
        {sync.state === 'sin-conexion'
          ? `Sin conexión · ${sync.pending} ${sync.pending === 1 ? 'cambio' : 'cambios'} para subir`
          : sync.pending > 0
            ? `Subiendo ${sync.pending} ${sync.pending === 1 ? 'cambio' : 'cambios'}…`
            : 'Todo guardado en tu cuenta'}
        {sync.state === 'sin-conexion' && (
          <button type="button" className="ml-auto underline" onClick={sync.retry}>
            Reintentar
          </button>
        )}
      </p>
      {notice && (
        <p role="alert" className="text-fuego mt-3 text-sm font-bold">
          {notice}
        </p>
      )}
      <AssistantsCard />
      <ul className="mt-6">
        {menu.map((m) => (
          <li key={m.label}>
            {m.href ? (
              <a href={m.href} className="row-line py-3.5 text-[15px]">
                <span>{m.label}</span>
                <span className="font-medium opacity-70">{m.value} ›</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={m.onClick}
                className="row-line w-full py-3.5 text-[15px]"
              >
                <span>{m.label}</span>
                <span className="font-medium opacity-70">{m.value} ›</span>
              </button>
            )}
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => setConfirm('salir')}
            className="row-line text-fuego w-full py-3.5 text-[15px]"
          >
            Cerrar sesión
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={() => setConfirm('borrar')}
            className="row-line w-full py-3.5 text-[15px] opacity-60"
          >
            Borrar mi cuenta
          </button>
        </li>
      </ul>
      <BottomSheet
        open={iosHelp}
        onClose={() => setIosHelp(false)}
        title="Instalar en iPhone"
        className="bg-senal text-tinta"
      >
        <p className="display text-[40px]">Instalala.</p>
        <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 text-base font-semibold">
          <li>Abrí Foco en Safari.</li>
          <li>Tocá el botón Compartir (el cuadrado con la flecha).</li>
          <li>Elegí «Agregar a inicio».</li>
        </ol>
        <button
          type="button"
          className="btn bg-tinta text-senal mt-6"
          onClick={() => setIosHelp(false)}
        >
          Entendido
        </button>
      </BottomSheet>
      <ConfirmSheet
        open={confirm === 'salir'}
        title="¿Cerrar sesión?"
        body="Tus entrenos quedan guardados en tu cuenta. Para volver, entrás con tu email y contraseña."
        confirm="Cerrar sesión"
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          await auth.logout();
          go('/bienvenida');
        }}
      />
      <ConfirmSheet
        open={confirm === 'borrar'}
        title="¿Borrar cuenta?"
        body="Se borran tu cuenta, rutina, entrenos y pesos, en el servidor y en este celu. No se puede deshacer."
        confirm="Sí, borrar mi cuenta"
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          try {
            await repo.clearAll();
          } catch {
            setConfirm(null);
            return alertOffline();
          }
          await auth.logout();
          go('/bienvenida');
        }}
      />
    </div>
  );
}
