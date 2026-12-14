import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { repo } from '@/lib/data';
import { relativeDay, toISODate } from '@/lib/domain/dates';
import { kg, repsLabel, weightLabel } from '@/lib/domain/format';
import { replacementsFor, searchExercises } from '@/lib/domain/replace';
import { progressionAdvice } from '@/lib/domain/progression';
import { exerciseTimeline, finishedSessions, personalBests, setsOf } from '@/lib/domain/stats';
import {
  EQUIPMENT_LABEL,
  MUSCLE_LABEL,
  WEEKDAY_LONG,
  type Exercise,
  type MuscleGroup,
  type PlannedExercise,
  type RoutineDay,
  type Settings,
  type Weekday,
} from '@/lib/domain/types';
import { go, latestWeight, useAppData, useQueryParam } from '@/lib/state/hooks';
import { Icon } from '@/components/ui/Icon';
import {
  ExercisePhoto,
  ExerciseThumb,
  PhotoViewer,
  ThumbButton,
} from '@/components/ui/ExerciseThumb';
import { BackButton, Bars, BottomSheet, Loading, Switch } from '@/components/ui/primitives';
import { fitSize } from '@/components/ui/fit';
import { ProgressionNote } from '@/components/ui/ProgressionNote';

/* ===================== DETALLE DE EJERCICIO ===================== */
export function ExerciseDetail() {
  const { data } = useAppData();
  const id = useQueryParam('id');
  if (!data || id === null) return <Loading />;
  const ex = data.exercises.find((e) => e.id === id);
  if (!ex) {
    return (
      <div className="px-[22px] pt-5">
        <BackButton fallback="/ejercicios" />
        <p className="display mt-10 text-5xl">No existe.</p>
      </div>
    );
  }
  const body = ex.equipment === 'cuerpo';
  const best = personalBests(data.sessions).get(ex.id);
  const timeline = exerciseTimeline(ex.id, data.sessions).slice(-10);
  const history = finishedSessions(data.sessions)
    .filter((s) => setsOf(ex.id, s).length)
    .reverse()
    .slice(0, 6);
  const today = new Date();
  // El aviso de subir peso usa las series y reps de tu rutina (si el ejercicio está en ella).
  const planned = data.routine.days.flatMap((d) => d.exercises).find((p) => p.exerciseId === ex.id);
  const advice = planned
    ? progressionAdvice(ex, planned, data.sessions, latestWeight(data.bodyweight), today)
    : null;

  return (
    <div className="px-[22px] pt-5 pb-10">
      <BackButton fallback="/ejercicios" />
      <p className="eyebrow text-senal mt-3.5">
        {MUSCLE_LABEL[ex.muscle]} · {EQUIPMENT_LABEL[ex.equipment]}
      </p>
      <h1 className="display mt-2.5" style={{ fontSize: fitSize(ex.name + '.', 60) }}>
        {ex.name}.
      </h1>
      <ExercisePhoto exercise={ex} className="mt-5" />
      <div className="bg-senal text-tinta mt-6 flex items-end justify-between rounded-3xl px-[18px] py-4">
        <div>
          <p className="eyebrow">Tu récord</p>
          <p className="display mt-1.5 text-[52px] normal-case">
            {best ? `${weightLabel(best.weightKg, body)} kg` : '—'}
          </p>
        </div>
        {best && (
          <p className="text-right text-sm font-bold">
            × {best.reps} reps
            <br />
            {relativeDay(best.doneAt.slice(0, 10), today)}
          </p>
        )}
      </div>
      {planned && (
        <ProgressionNote advice={advice} planned={planned} tone="tiza" className="mt-4" />
      )}
      {timeline.length > 1 && (
        <div className="mt-6">
          <Bars
            values={timeline.map((t) => t.best.weightKg)}
            height={110}
            color="bg-senal"
            dim="opacity-30"
            label={`Evolución: ${timeline.map((t) => kg(t.best.weightKg)).join(', ')} kg`}
          />
        </div>
      )}
      {ex.description && (
        <>
          <h2 className="eyebrow mt-6 mb-1.5">Cómo se hace</h2>
          <p className="text-[15px] leading-relaxed whitespace-pre-line opacity-90">
            {ex.description}
          </p>
        </>
      )}
      <h2 className="eyebrow mt-6 mb-1.5">Historial</h2>
      {history.length === 0 ? (
        <p className="py-4 font-medium opacity-80">
          Todavía no lo hiciste. Cuando lo cargues en un entreno, aparece acá.
        </p>
      ) : (
        <ul>
          {history.map((s) => (
            <li
              key={s.id}
              className="flex justify-between gap-4 border-t border-current py-2.5 text-sm"
            >
              <b>{relativeDay(s.date, today)}</b>
              <span className="text-right opacity-80">
                {setsOf(ex.id, s)
                  .map((x) => `${weightLabel(x.weightKg, body)} × ${x.reps}`)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!ex.custom && (
        <p className="mt-6 text-xs opacity-60">
          Fuente:{' '}
          <a href="https://wger.de" className="underline" target="_blank" rel="noreferrer">
            wger.de
          </a>{' '}
          (CC BY-SA 4.0)
        </p>
      )}
    </div>
  );
}

/* ===================== EDITAR UN DÍA ===================== */
export function DayEditor() {
  const { data } = useAppData();
  const dParam = useQueryParam('d');
  const weekday = Number(dParam ?? -1) as Weekday;
  const [day, setDay] = useState<RoutineDay | null>(null);
  const [isRest, setIsRest] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  // Índice del ejercicio a reemplazar; se guarda aparte para que la hoja no se vacíe mientras se cierra.
  const [replaceIdx, setReplaceIdx] = useState(0);
  const [replacing, setReplacing] = useState(false);

  // useLayoutEffect: se arma el día antes de pintar, así no aparece el "…" un instante.
  useLayoutEffect(() => {
    if (!data || dParam === null) return;
    const found = data.routine.days.find((d) => d.weekday === weekday);
    setIsRest(!found);
    setDay(found ? structuredClone(found) : { weekday, name: 'Nuevo', focus: '', exercises: [] });
  }, [data, dParam, weekday]);

  if (!data || !day) return <Loading />;
  const find = (id: string) => data.exercises.find((e) => e.id === id);
  const name = (id: string) => find(id)?.name ?? id;

  const update = (exercises: PlannedExercise[]) => setDay({ ...day, exercises });
  const move = (i: number, dir: -1 | 1) => {
    const list = [...day.exercises];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    update(list);
    setOpen(j);
  };
  const patch = (i: number, p: Partial<PlannedExercise>) =>
    update(day.exercises.map((e, k) => (k === i ? { ...e, ...p } : e)));

  async function save(remove = false) {
    const others = data!.routine.days.filter((d) => d.weekday !== weekday);
    const muscles = [
      ...new Set(
        day!.exercises.map((e) => data!.exercises.find((x) => x.id === e.exerciseId)?.muscle),
      ),
    ]
      .filter((m): m is MuscleGroup => !!m)
      .map((m) => MUSCLE_LABEL[m].toLowerCase());
    const focus = muscles.length
      ? muscles.join(', ').replace(/^./, (c) => c.toUpperCase())
      : day!.focus;
    const days = remove
      ? others
      : [...others, { ...day!, focus }].sort((a, b) => a.weekday - b.weekday);
    await repo.saveRoutine({ days });
    go('/rutina');
  }

  if (isRest) {
    return (
      <div className="text-tinta flex min-h-dvh flex-col px-[22px] pt-5 pb-9">
        <BackButton fallback="/rutina" />
        <p className="eyebrow mt-3.5">{WEEKDAY_LONG[weekday]}</p>
        <h1 className="display mt-2.5 text-[64px]">Descanso.</h1>
        <p className="mt-4 text-[17px]">Este día no tenés entreno. ¿Querés sumar uno?</p>
        <button className="btn bg-tinta text-senal mt-auto" onClick={() => setIsRest(false)}>
          Convertir en día de entreno
        </button>
      </div>
    );
  }

  return (
    <div className="text-tinta flex min-h-dvh flex-col px-[22px] pt-5 pb-9">
      <div className="flex items-center justify-between">
        <BackButton fallback="/rutina" />
        <button
          className="text-sm font-bold"
          onClick={() => void save()}
          disabled={!day.name.trim()}
        >
          Listo
        </button>
      </div>
      <p className="eyebrow mt-3.5">Editar · {WEEKDAY_LONG[weekday]}</p>
      <label className="mt-2.5 block">
        <span className="sr-only">Nombre del día</span>
        <input
          value={day.name}
          onChange={(e) => setDay({ ...day, name: e.target.value })}
          className="display w-full bg-transparent outline-none"
          style={{ fontSize: fitSize(day.name, 56) }}
        />
      </label>
      <ul className="mt-3">
        {day.exercises.map((e, i) => {
          const expanded = open === i;
          return (
            <li
              key={e.exerciseId + i}
              className={`border-t-2 border-current ${expanded ? 'bg-tinta text-senal rounded-2xl px-3.5' : ''}`}
            >
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : i)}
                className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-[15px] font-semibold"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <ExerciseThumb exercise={find(e.exerciseId)} size={44} />
                  <span className="min-w-0">{name(e.exerciseId)}</span>
                </span>
                <span className="shrink-0 font-bold">
                  {e.sets} × {repsLabel(e.reps)}
                </span>
              </button>
              {expanded && (
                <div className="flex flex-wrap items-center gap-2 pb-3.5 text-sm font-bold">
                  <MiniStepper
                    label="Series"
                    value={e.sets}
                    onChange={(v) => patch(i, { sets: Math.max(1, v) })}
                  />
                  <MiniStepper
                    label="Reps"
                    value={e.reps ?? 0}
                    display={repsLabel(e.reps)}
                    onChange={(v) => patch(i, { reps: v < 1 ? null : v })}
                  />
                  <div className="ml-auto flex gap-1">
                    <button
                      aria-label="Subir"
                      className="flex size-10 items-center justify-center rounded-full border-2 border-current"
                      onClick={() => move(i, -1)}
                    >
                      <Icon name="arriba" size={18} />
                    </button>
                    <button
                      aria-label="Bajar"
                      className="flex size-10 items-center justify-center rounded-full border-2 border-current"
                      onClick={() => move(i, 1)}
                    >
                      <Icon name="abajo" size={18} />
                    </button>
                    <button
                      aria-label={`Sacar ${name(e.exerciseId)}`}
                      className="bg-fuego text-tinta flex size-10 items-center justify-center rounded-full"
                      onClick={() => {
                        update(day.exercises.filter((_, k) => k !== i));
                        setOpen(null);
                      }}
                    >
                      <Icon name="cerrar" size={16} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full border-2 border-current"
                    onClick={() => {
                      setReplaceIdx(i);
                      setReplacing(true);
                    }}
                  >
                    <Icon name="cambiar" size={18} />
                    Reemplazar por otro ejercicio
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <button
        className="mt-4 flex h-14 items-center justify-center rounded-full border-[3px] border-dashed border-current font-bold"
        onClick={() => setAdding(true)}
      >
        + Agregar ejercicio
      </button>
      <button className="mt-auto pt-8 text-sm font-bold underline" onClick={() => void save(true)}>
        Hacer de este día un descanso
      </button>
      <ReplaceExerciseSheet
        open={replacing}
        onClose={() => setReplacing(false)}
        planned={day.exercises[replaceIdx]}
        exercises={data.exercises}
        exclude={day.exercises.map((e) => e.exerciseId)}
        onPick={(exerciseId) => {
          // Conserva series y repeticiones: solo cambia el ejercicio.
          patch(replaceIdx, { exerciseId });
          setReplacing(false);
        }}
      />
      <AddExerciseSheet
        open={adding}
        onClose={() => setAdding(false)}
        dayName={day.name}
        exclude={day.exercises.map((e) => e.exerciseId)}
        exercises={data.exercises}
        onAdd={(ids) => {
          update([
            ...day.exercises,
            ...ids.map((exerciseId) => ({ exerciseId, sets: 3, reps: 10 })),
          ]);
          setAdding(false);
        }}
      />
    </div>
  );
}

function MiniStepper({
  label,
  value,
  display,
  onChange,
}: {
  label: string;
  value: number;
  display?: string;
  onChange: (v: number) => void;
}) {
  return (
    <span className="flex items-center gap-1 rounded-full border-2 border-current px-1">
      <button
        aria-label={`Menos ${label.toLowerCase()}`}
        className="size-9"
        onClick={() => onChange(value - 1)}
      >
        −
      </button>
      <span className="min-w-16 text-center">
        {display ?? value} <span className="opacity-60">{label.toLowerCase()}</span>
      </span>
      <button
        aria-label={`Más ${label.toLowerCase()}`}
        className="size-9"
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </span>
  );
}

/* ===================== REEMPLAZAR EJERCICIO ===================== */
const MUSCLES = Object.keys(MUSCLE_LABEL) as MuscleGroup[];

/** Filtro por músculo de los buscadores de ejercicios (agregar y reemplazar). */
function MuscleChips({
  value,
  onChange,
}: {
  value: MuscleGroup | null;
  onChange: (m: MuscleGroup | null) => void;
}) {
  return (
    <div className="-mx-[22px] mt-3 flex shrink-0 gap-2 overflow-x-auto px-[22px] pb-1 text-[13px] font-bold">
      {[null, ...MUSCLES].map((m) => (
        <button
          key={m ?? 'todos'}
          type="button"
          aria-pressed={value === m}
          onClick={() => onChange(m)}
          className={`shrink-0 rounded-full px-3 py-2 uppercase ${value === m ? 'bg-tinta text-fuego' : 'border-2 border-current'}`}
        >
          {m ? MUSCLE_LABEL[m] : 'Todos'}
        </button>
      ))}
    </div>
  );
}

function ReplaceExerciseSheet({
  open,
  onClose,
  planned,
  exercises,
  exclude,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  planned: PlannedExercise | undefined;
  exercises: Exercise[];
  exclude: string[];
  onPick: (id: string) => void;
}) {
  const found = planned && exercises.find((e) => e.id === planned.exerciseId);
  const current: Exercise | undefined =
    found ??
    (planned && {
      id: planned.exerciseId,
      name: planned.exerciseId,
      muscle: 'core',
      equipment: 'cuerpo',
      custom: true,
    });
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [zoom, setZoom] = useState<Exercise | null>(null);
  useEffect(() => {
    if (!open) return;
    setZoom(null);
    setQuery('');
    setMuscle(found ? found.muscle : null);
  }, [open, found]);
  const q = useDeferredValue(query);
  const list = useMemo(
    () => (current ? replacementsFor(current, exercises, { exclude, query: q, muscle }) : []),
    [current, exercises, exclude, q, muscle],
  );

  return (
    <BottomSheet open={open} onClose={onClose} title="Reemplazar ejercicio">
      <p className="eyebrow">Reemplazar</p>
      {current && planned && (
        <div className="mt-3 flex items-center gap-3">
          <ExerciseThumb exercise={found} size={44} />
          <span className="min-w-0">
            <span className="block text-base font-bold">{current.name}</span>
            <span className="text-[13px] font-medium">
              Mantiene {planned.sets} × {repsLabel(planned.reps)}
            </span>
          </span>
        </div>
      )}
      <label className="bg-tiza mt-4 flex h-[52px] shrink-0 items-center gap-2.5 rounded-full px-4">
        <Icon name="buscar" size={18} />
        <span className="sr-only">Buscar por nombre o músculo</span>
        <input
          type="search"
          placeholder="Nombre o músculo"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            // Al buscar se mira todo el catálogo; el mismo músculo sigue primero.
            if (e.target.value.trim()) setMuscle(null);
          }}
          className="w-full bg-transparent font-semibold outline-none"
        />
      </label>
      <MuscleChips value={muscle} onChange={setMuscle} />
      <ul className="mt-2 min-h-0 flex-1 overflow-y-auto">
        {list.slice(0, 60).map((e) => (
          <li key={e.id} className="flex items-center gap-3 border-t-2 border-current py-2">
            <ThumbButton exercise={e} onOpen={setZoom} />
            <button
              type="button"
              aria-label={`Reemplazar por ${e.name}`}
              onClick={() => onPick(e.id)}
              className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left font-semibold transition-opacity active:opacity-70"
            >
              <span className="min-w-0">
                <span className="block text-base font-bold">{e.name}</span>
                <span className="text-[13px] font-medium">
                  {MUSCLE_LABEL[e.muscle]} · {EQUIPMENT_LABEL[e.equipment]}
                </span>
              </span>
              <Icon name="cambiar" size={20} className="shrink-0" />
            </button>
          </li>
        ))}
        {list.length === 0 && (
          <li className="py-3 text-sm font-semibold">
            No hay otros ejercicios así. Probá con otro músculo o buscá por nombre.
          </li>
        )}
        {list.length > 60 && (
          <li className="py-3 text-sm font-semibold">
            Hay {list.length - 60} más: buscá por nombre.
          </li>
        )}
      </ul>
      <PhotoViewer exercise={zoom} onClose={() => setZoom(null)} />
    </BottomSheet>
  );
}

/* ===================== AGREGAR EJERCICIO ===================== */
function AddExerciseSheet({
  open,
  onClose,
  dayName,
  exclude,
  exercises,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  dayName: string;
  exclude: string[];
  exercises: Exercise[];
  onAdd: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [zoom, setZoom] = useState<Exercise | null>(null);
  useEffect(() => {
    if (!open) return;
    setZoom(null);
    setPicked([]);
    setQuery('');
    setMuscle(null);
  }, [open]);
  const q = useDeferredValue(query);
  const list = useMemo(
    () => searchExercises(exercises, { exclude, query: q, muscle }),
    [exercises, exclude, q, muscle],
  );
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <BottomSheet open={open} onClose={onClose} title="Agregar ejercicio">
      <p className="eyebrow">Agregar a {dayName}</p>
      <label className="bg-tiza mt-4 flex h-[52px] shrink-0 items-center gap-2.5 rounded-full px-4">
        <Icon name="buscar" size={18} />
        <span className="sr-only">Buscar por nombre o músculo</span>
        <input
          type="search"
          placeholder="Nombre o músculo"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full bg-transparent font-semibold outline-none"
        />
      </label>
      <MuscleChips value={muscle} onChange={setMuscle} />
      <ul className="mt-2 min-h-0 flex-1 overflow-y-auto">
        {list.slice(0, 60).map((e) => {
          const on = picked.includes(e.id);
          return (
            <li key={e.id} className="flex items-center gap-3 border-t-2 border-current py-2">
              <ThumbButton exercise={e} onOpen={setZoom} />
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(e.id)}
                className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left font-semibold transition-opacity active:opacity-70"
              >
                <span className="min-w-0">
                  <span className="block text-base font-bold">{e.name}</span>
                  <span className="text-[13px] font-medium">
                    {MUSCLE_LABEL[e.muscle]} · {EQUIPMENT_LABEL[e.equipment]}
                  </span>
                </span>
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-current ${on ? 'bg-tinta text-fuego' : ''}`}
                >
                  <Icon name={on ? 'check' : 'mas'} size={18} />
                </span>
              </button>
            </li>
          );
        })}
        {list.length > 60 && (
          <li className="py-3 text-sm font-semibold">
            Hay {list.length - 60} más: buscá por nombre o elegí un músculo.
          </li>
        )}
        {list.length === 0 && (
          <li className="py-3 text-sm font-semibold">
            No hay ejercicios así. Probá con otro músculo o buscá por nombre.
          </li>
        )}
      </ul>
      <button
        className="btn bg-tinta text-fuego mt-4 shrink-0"
        disabled={!picked.length}
        onClick={() => onAdd(picked)}
      >
        Agregar {picked.length || ''} {picked.length === 1 ? 'ejercicio' : 'ejercicios'}
      </button>
      <PhotoViewer exercise={zoom} onClose={() => setZoom(null)} />
    </BottomSheet>
  );
}

/* ===================== PESO CORPORAL ===================== */
export function BodyWeightScreen() {
  const { data } = useAppData();
  const [value, setValue] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const entries = useMemo(
    () => [...(data?.bodyweight ?? [])].sort((a, b) => a.date.localeCompare(b.date)),
    [data],
  );
  useLayoutEffect(() => {
    if (data && value === null) setValue(latestWeight(data.bodyweight) ?? 70);
  }, [data, value]);
  if (!data || value === null) return <Loading />;

  const first = entries[0];
  const step = (d: number) => {
    setSaved(false);
    setValue((v) => Math.round(((v ?? 0) + d) * 10) / 10);
  };

  async function save() {
    await repo.saveBodyWeight({ date: toISODate(new Date()), kg: value! });
    setSaved(true);
  }

  const last8 = [...entries.slice(-7).map((e) => e.kg), value];
  return (
    <div className="text-tinta flex min-h-dvh flex-col px-[22px] pt-5 pb-9">
      <BackButton fallback="/cuenta" />
      <p className="eyebrow mt-3.5">Peso corporal · hoy</p>
      <div className="mt-8 text-center">
        <p className="display text-[136px] normal-case" aria-live="polite">
          {kg(value)}
        </p>
        <p className="mt-2 font-bold">
          KILOS
          {first &&
            first.kg !== value &&
            ` · ${value > first.kg ? '+' : '−'}${kg(Math.abs(value - first.kg))} desde que empezaste`}
        </p>
      </div>
      <div className="mt-6 flex justify-center gap-4">
        <button className="round-btn" aria-label="Bajar 100 gramos" onClick={() => step(-0.1)}>
          <Icon name="menos" size={28} strokeWidth={3} />
        </button>
        <button className="round-btn" aria-label="Subir 100 gramos" onClick={() => step(0.1)}>
          <Icon name="mas" size={28} strokeWidth={3} />
        </button>
      </div>
      {last8.length > 1 && (
        <div className="mt-9">
          <Bars
            values={last8}
            height={120}
            dim="opacity-45"
            label={`Últimos pesos: ${last8.map(kg).join(', ')} kg`}
          />
        </div>
      )}
      <button className="btn bg-tinta text-senal mt-auto" onClick={save}>
        {saved ? 'Guardado ✓' : 'Guardar'}
      </button>
    </div>
  );
}

/* ===================== RECORDATORIOS ===================== */
export function RemindersScreen() {
  const { data } = useAppData();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [permission, setPermission] = useState<NotificationPermission | 'no'>('default');
  useLayoutEffect(() => {
    if (data) setSettings(data.settings);
    setPermission('Notification' in window ? Notification.permission : 'no');
  }, [data]);
  if (!settings) return <Loading />;

  const r = settings.reminders;
  async function set(patch: Partial<Settings['reminders']>) {
    if ((patch.train || patch.records) && permission === 'default') {
      setPermission(await Notification.requestPermission());
    }
    const next = { ...settings!, reminders: { ...settings!.reminders, ...patch } };
    setSettings(next);
    await repo.saveSettings(next);
  }

  return (
    <div className="px-[22px] pt-5 pb-10">
      <BackButton fallback="/cuenta" />
      <p className="eyebrow text-senal mt-3.5">Cuenta · avisos</p>
      <h1 className="display mt-2.5 text-[56px]">
        Recorda
        <br />
        torios.
      </h1>
      <div className="mt-6">
        <Switch
          label="Avisarme para entrenar"
          description={`Días de entreno · ${r.time}`}
          checked={r.train}
          onChange={(v) => void set({ train: v })}
        />
        <Switch
          label="Fin del descanso"
          description="Vibra cuando termina el descanso"
          checked={r.restEnd}
          onChange={(v) => void set({ restEnd: v })}
        />
        <Switch
          label="Resumen del domingo"
          description="Cómo te fue en la semana"
          checked={r.weeklySummary}
          onChange={(v) => void set({ weeklySummary: v })}
        />
        <Switch
          label="Récords nuevos"
          description="Festejar cuando superás una marca"
          checked={r.records}
          onChange={(v) => void set({ records: v })}
        />
      </div>
      <label className="border-senal mt-4 block rounded-3xl border-[3px] px-[18px] py-4">
        <span className="eyebrow text-senal">Hora del aviso</span>
        <input
          type="time"
          value={r.time}
          onChange={(e) => void set({ time: e.target.value })}
          className="display mt-2 block w-full bg-transparent text-5xl [color-scheme:dark]"
        />
      </label>
      <p className="mt-4 text-sm opacity-70">
        {permission === 'denied'
          ? 'Las notificaciones están bloqueadas en este navegador. Activalas desde los ajustes del celu.'
          : 'El aviso de fin de descanso ya funciona. Los avisos programados llegan cuando la app tenga servidor.'}
      </p>
    </div>
  );
}
