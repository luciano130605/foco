import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { repo } from '@/lib/data';
import { toISODate, weekdayOf } from '@/lib/domain/dates';
import { clock, int, kg, minutesLabel, repsLabel, volumeLabel, weightLabel } from '@/lib/domain/format';
import { estimateKcal } from '@/lib/domain/calories';
import { redoSession, withoutReplaced } from '@/lib/domain/redo';
import { dayFor } from '@/lib/domain/routine';
import {
  bestSet,
  lastPerformance,
  newRecords,
  sessionMinutes,
  setsOf,
  volume,
  WEIGHT_STEP,
  type ExerciseRecord,
} from '@/lib/domain/stats';
import { progressionAdvice, startingWeight, type Advice } from '@/lib/domain/progression';
import type { Exercise, PlannedExercise, WorkoutSession } from '@/lib/domain/types';
import { COLORS, go, latestWeight, useAppData, usePageColor } from '@/lib/state/hooks';
import { Icon } from '@/components/ui/Icon';
import { ExercisePhoto, ExerciseThumb } from '@/components/ui/ExerciseThumb';
import { BottomSheet, CloseButton, ConfirmSheet, Dots, Loading } from '@/components/ui/primitives';
import { fitSize } from '@/components/ui/fit';
import { ProgressionNote } from '@/components/ui/ProgressionNote';

type Phase = 'plan' | 'set' | 'rest' | 'next' | 'done';
interface Cursor {
  ex: number;
  set: number;
}

const PHASE_COLOR: Record<Phase, string> = {
  plan: COLORS.senal,
  set: COLORS.fuego,
  rest: COLORS.tinta,
  next: COLORS.senal,
  done: COLORS.fuego,
};

/** Dónde quedó un entreno a medias. */
function resumeCursor(s: WorkoutSession): Cursor | null {
  for (let ex = 0; ex < s.plan.length; ex++) {
    const done = setsOf(s.plan[ex]!.exerciseId, s).length;
    if (done < s.plan[ex]!.sets) return { ex, set: done };
  }
  return null;
}

/** Mantiene la pantalla prendida durante el entreno (si el navegador lo permite). */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    navigator.wakeLock
      .request('screen')
      .then((l) => (lock = l))
      .catch(() => undefined);
    return () => void lock?.release();
  }, [active]);
}

export function WorkoutScreen() {
  const { data } = useAppData();
  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [phase, setPhase] = useState<Phase>('plan');
  const [cursor, setCursor] = useState<Cursor>({ ex: 0, set: 0 });
  const [draft, setDraft] = useState({ weight: 0, reps: 8 });
  const [restEnd, setRestEnd] = useState(0);
  const [records, setRecords] = useState<ExerciseRecord[]>([]);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const started = useRef(false);

  usePageColor(PHASE_COLOR[phase]);
  useWakeLock(phase !== 'plan' && phase !== 'done');

  // Arranque: retomar un entreno a medias o preparar el de hoy (antes de pintar).
  useLayoutEffect(() => {
    if (!data || started.current) return;
    started.current = true;
    const active = data.sessions.find((s) => s.finishedAt === null);
    if (active) {
      setSession(active);
      const c = resumeCursor(active);
      if (!c) return void setPhase('next');
      setCursor(c);
      setPhase(c.set === 0 && c.ex > 0 ? 'next' : 'set');
      return;
    }
    const today = new Date();
    // Se lee acá (no con un hook) para que ya esté al arrancar, aunque los datos estén en memoria.
    const params = new URLSearchParams(location.search);
    const redoId = params.get('rehacer');
    const old = redoId
      ? data.sessions.find((s) => s.id === redoId && s.finishedAt !== null)
      : undefined;
    if (old) return void setSession(redoSession(old, data.routine, today, crypto.randomUUID()));
    const diaParam = params.get('dia');
    const wanted = diaParam !== null ? Number(diaParam) : weekdayOf(today);
    const day = dayFor(data.routine, wanted as 0) ?? data.routine.days[0];
    if (!day) return go('/rutina');
    setSession({
      id: crypto.randomUUID(),
      date: toISODate(today),
      dayName: day.name,
      focus: day.focus,
      plan: day.exercises.map((e) => ({ ...e })),
      sets: [],
      startedAt: today.toISOString(),
      finishedAt: null,
    });
  }, [data]);

  const exercise = useCallback(
    (id: string): Exercise | undefined => data?.exercises.find((e) => e.id === id),
    [data],
  );

  /** Si ya toca subir el peso de un ejercicio del plan (sin contar el entreno de ahora). */
  const adviceFor = useCallback(
    (p: PlannedExercise): Advice | null => {
      const ex = data?.exercises.find((e) => e.id === p.exerciseId);
      if (!data || !session || !ex) return null;
      return progressionAdvice(
        ex,
        p,
        withoutReplaced(data.sessions, session).filter((s) => s.id !== session.id),
        latestWeight(data.bodyweight),
        new Date(),
      );
    },
    [data, session?.id],
  );

  // Valores sugeridos para la serie actual (antes de pintar, para que no salte el número).
  // Las reps no se suben solas; el peso, solo cuando te toca (ver progression.ts).
  useLayoutEffect(() => {
    if (!data || !session || phase !== 'set') return;
    const planned = session.plan[cursor.ex];
    if (!planned) return;
    const already = setsOf(planned.exerciseId, session);
    const body = exercise(planned.exerciseId)?.equipment === 'cuerpo';
    if (already.length) {
      const prev = already.at(-1)!;
      setDraft({ weight: prev.weightKg, reps: planned.reps ?? prev.reps });
      return;
    }
    const last = lastPerformance(
      planned.exerciseId,
      withoutReplaced(data.sessions, session),
      session.id,
    );
    setDraft({
      weight: startingWeight(bestSet(last)?.weightKg ?? null, adviceFor(planned)) ?? (body ? 0 : 20),
      reps: planned.reps ?? bestSet(last)?.reps ?? 10,
    });
    // Solo al cambiar de serie: no pisar lo que el usuario está ajustando.
  }, [phase, cursor.ex, cursor.set, session?.id]);

  if (!data || !session) return <Loading />;
  // Rehaciendo un entreno: el anterior no cuenta para sugerir pesos ni récords.
  const history = withoutReplaced(data.sessions, session);
  const redoing = Boolean(session.replaces);

  const save = async (s: WorkoutSession) => {
    setSession(s);
    await repo.saveSession(s);
  };

  async function start() {
    await save({ ...session!, startedAt: new Date().toISOString() });
    setCursor({ ex: 0, set: 0 });
    setPhase('set');
  }

  async function finish(s: WorkoutSession) {
    if (s.sets.length === 0) {
      await repo.deleteSession(s.id);
      return go('/hoy');
    }
    const closed = { ...s, finishedAt: new Date().toISOString() };
    await save(closed);
    // Recién ahora que el nuevo quedó guardado se borra el que rehiciste.
    if (closed.replaces) await repo.deleteSession(closed.replaces);
    setRecords(newRecords(closed, history));
    setPhase('done');
  }

  /** Rehaciendo: tira este entreno y deja el anterior como estaba. */
  async function discard() {
    await repo.deleteSession(session!.id);
    go('/hoy');
  }

  async function logSet() {
    const planned = session!.plan[cursor.ex]!;
    const updated: WorkoutSession = {
      ...session!,
      sets: [
        ...session!.sets,
        {
          exerciseId: planned.exerciseId,
          weightKg: draft.weight,
          reps: draft.reps,
          doneAt: new Date().toISOString(),
        },
      ],
    };
    const next: Cursor =
      cursor.set + 1 < planned.sets
        ? { ex: cursor.ex, set: cursor.set + 1 }
        : { ex: cursor.ex + 1, set: 0 };
    if (next.ex >= updated.plan.length) return finish(updated);
    await save(updated);
    setCursor(next);
    setRestEnd(Date.now() + data!.settings.defaultRestSec * 1000);
    setPhase('rest');
  }

  async function skipExercise() {
    const next = { ex: cursor.ex + 1, set: 0 };
    if (next.ex >= session!.plan.length) return finish(session!);
    setCursor(next);
  }

  async function swapExercise(id: string) {
    const plan = session!.plan.map((p, i) => (i === cursor.ex ? { ...p, exerciseId: id } : p));
    await save({ ...session!, plan });
    setSwapOpen(false);
  }

  const planned = session.plan[cursor.ex];
  const current = planned ? exercise(planned.exerciseId) : undefined;
  const body = current?.equipment === 'cuerpo';
  const header = (
    <div className="flex items-center justify-between px-[22px] pt-5">
      <CloseButton label="Terminar entreno" onClick={() => setConfirmEnd(true)} />
      <Dots
        total={session.plan.length}
        current={cursor.ex}
        label={`Ejercicio ${cursor.ex + 1} de ${session.plan.length}`}
      />
      <span className="w-11 text-right font-bold">
        {cursor.ex + 1}/{session.plan.length}
      </span>
    </div>
  );
  const confirmSheet = (
    <ConfirmSheet
      open={confirmEnd}
      title="¿Terminar?"
      body={
        redoing
          ? session.sets.length
            ? `Lo que hiciste ahora reemplaza al ${session.dayName} de antes.`
            : 'No cargaste ninguna serie, así que queda el entreno de antes.'
          : session.sets.length
            ? 'Se guarda lo que hiciste hasta ahora.'
            : 'No cargaste ninguna serie, así que no se guarda nada.'
      }
      confirm={redoing && session.sets.length ? 'Terminar y reemplazar' : 'Terminar entreno'}
      {...(redoing && session.sets.length
        ? { secondary: { label: 'Descartar y dejar el de antes', onClick: () => void discard() } }
        : {})}
      onCancel={() => setConfirmEnd(false)}
      onConfirm={() => {
        setConfirmEnd(false);
        void finish(session);
      }}
    />
  );

  /* ---------- 1. El plan ---------- */
  if (phase === 'plan') {
    const ups = session.plan.filter((p) => adviceFor(p)?.status === 'subir').length;
    return (
      <div key="plan" className="enter text-tinta flex min-h-dvh flex-col px-[22px] pt-5 pb-9">
        <a href="/hoy" className="flex items-center gap-2 font-bold">
          <Icon name="atras" /> Volver
        </a>
        <p className="eyebrow mt-6">
          {redoing ? 'Rehacer' : 'El plan'} · {session.dayName}
        </p>
        <h1 className="display mt-2 mb-5 text-[54px] normal-case">
          {session.plan.length} ejercicios
        </h1>
        <ol className="flex flex-col">
          {session.plan.map((p, i) => {
            const last = bestSet(lastPerformance(p.exerciseId, history));
            const e = exercise(p.exerciseId);
            const advice = adviceFor(p);
            const up = advice?.status === 'subir' ? advice : null;
            return (
              <li key={p.exerciseId + i} className="row-line gap-3 py-2 text-[15px]">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="w-5 shrink-0 opacity-55">{String(i + 1).padStart(2, '0')}</span>
                  <ExerciseThumb exercise={e} size={40} />
                  <span className="min-w-0">{e?.name}</span>
                </span>
                <span className="shrink-0">
                  {p.sets} × {repsLabel(p.reps)}
                  {up ? (
                    <b className="bg-tinta text-senal ml-1.5 rounded-full px-2 py-0.5 text-[13px]">
                      ↑ {kg(up.to)} kg
                    </b>
                  ) : (
                    last && ` · ${weightLabel(last.weightKg, e?.equipment === 'cuerpo')} kg`
                  )}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="mt-4 text-sm opacity-75">
          {ups > 0
            ? `Hoy te toca subir en ${ups === 1 ? '1 ejercicio' : `${ups} ejercicios`} (↑). El resto, con el peso de tu última vez.`
            : 'Los pesos son los de tu última vez.'}{' '}
          Los ajustás en cada serie.
          {redoing && ' Cuando lo termines, reemplaza al que ya hiciste hoy.'}
        </p>
        <button className="btn bg-tinta text-senal mt-auto" onClick={start}>
          Arrancar
        </button>
      </div>
    );
  }

  /* ---------- 6. Terminaste ---------- */
  if (phase === 'done') {
    const top = records[0];
    const kcal = estimateKcal(session, data.bodyweight);
    return (
      <div key="done" className="enter text-tinta flex min-h-dvh flex-col px-[22px] pt-7 pb-9">
        <p className="eyebrow mt-6">Terminaste</p>
        <h1 className="display mt-2.5 text-[96px]">
          Bien
          <br />
          ahí.
        </h1>
        <dl className="mt-7 grid grid-cols-2 gap-x-4 gap-y-4.5">
          {[
            ['Tiempo', minutesLabel(sessionMinutes(session))],
            ['Series', String(session.sets.length)],
            ['Volumen', volumeLabel(volume(session.sets))],
            ['Récords', String(records.length)],
          ].map(([k, v]) => (
            <div key={k} className="border-t-[3px] border-current pt-2">
              <dt className="text-[13px] font-bold uppercase">{k}</dt>
              <dd className="display mt-1.5 text-[34px] normal-case">{v}</dd>
            </div>
          ))}
          <div className="col-span-2 border-t-[3px] border-current pt-2">
            <dt className="text-[13px] font-bold uppercase">Calorías</dt>
            {kcal !== null ? (
              <>
                <dd className="display mt-1.5 text-[34px] normal-case">≈ {int(kcal)} kcal</dd>
                <dd className="mt-1 text-[13px] opacity-75">
                  Aproximado, con tu peso y el tiempo que entrenaste.
                </dd>
              </>
            ) : (
              <dd className="mt-1.5 text-[15px] font-semibold">
                <a href="/peso" className="underline">
                  Registrá tu peso
                </a>{' '}
                para ver una estimación.
              </dd>
            )}
          </div>
        </dl>
        {top && (
          <div className="bg-tinta text-fuego mt-6 rounded-full px-5 py-4">
            <p className="eyebrow">Récord nuevo</p>
            <p className="mt-1 text-lg font-bold">
              {exercise(top.exerciseId)?.name} {kg(top.current.weightKg)} × {top.current.reps}
              {top.previous &&
                top.current.weightKg > top.previous.weightKg &&
                ` · +${kg(top.current.weightKg - top.previous.weightKg)} kg`}
            </p>
          </div>
        )}
        <a href="/hoy" className="btn bg-tinta text-fuego mt-auto">
          Listo
        </a>
      </div>
    );
  }

  if (!planned || !current) return <Loading />;

  /* ---------- 5. Siguiente ejercicio ---------- */
  if (phase === 'next') {
    const last = lastPerformance(planned.exerciseId, history, session.id);
    const alternatives = data.exercises.filter(
      (e) => e.muscle === current.muscle && e.id !== current.id,
    );
    return (
      <div key={`next-${cursor.ex}`} className="enter text-tinta flex min-h-dvh flex-col pb-9">
        {header}
        <div className="px-[22px] pt-10">
          <p className="eyebrow">
            Ejercicio {cursor.ex + 1} de {session.plan.length}
          </p>
          <h1 className="display mt-3.5" style={{ fontSize: fitSize(current.name, 64) }}>
            {current.name}
          </h1>
          <p className="mt-5 text-lg leading-snug">
            {planned.sets} series de {repsLabel(planned.reps)}
            {last.length > 0 && ` · la última vez ${weightLabel(bestSet(last)!.weightKg, body)} kg`}
          </p>
          <ProgressionNote advice={adviceFor(planned)} planned={planned} className="mt-4" />
          <ExercisePhoto exercise={current} className="mt-5 max-h-[34dvh]" />
        </div>
        <div className="mt-auto flex flex-col gap-3 px-[22px] pt-8">
          <div className="flex gap-2.5">
            <button
              className="btn-outline h-[54px] flex-1 text-[15px]"
              onClick={() => setSwapOpen(true)}
            >
              Cambiar ejercicio
            </button>
            <button className="btn-outline h-[54px] flex-1 text-[15px]" onClick={skipExercise}>
              Saltar
            </button>
          </div>
          <button className="btn bg-tinta text-senal" onClick={() => setPhase('set')}>
            Empezar serie 1
          </button>
        </div>
        <BottomSheet open={swapOpen} onClose={() => setSwapOpen(false)} title="Cambiar ejercicio">
          <p className="eyebrow">Cambiar por</p>
          <ul className="mt-3 overflow-y-auto">
            {alternatives.map((e) => (
              <li key={e.id}>
                <button
                  className="row-line w-full gap-3 py-2 text-left"
                  onClick={() => void swapExercise(e.id)}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <ExerciseThumb exercise={e} />
                    <span className="min-w-0">{e.name}</span>
                  </span>
                  <Icon name="flecha" className="shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        </BottomSheet>
        {confirmSheet}
      </div>
    );
  }

  /* ---------- 4. Descanso ---------- */
  if (phase === 'rest') {
    return (
      <RestView
        header={header}
        restEnd={restEnd}
        setRestEnd={setRestEnd}
        vibrate={data.settings.reminders.restEnd}
        nextExercise={current}
        nextTitle={
          cursor.set === 0
            ? current.name
            : `${weightLabel(draft.weight, body)} × ${repsLabel(planned.reps)}`
        }
        nextSub={
          cursor.set === 0
            ? 'Siguiente ejercicio'
            : `${current.name} · serie ${cursor.set + 1} de ${planned.sets}`
        }
        onReady={() => setPhase(cursor.set === 0 ? 'next' : 'set')}
      >
        {confirmSheet}
      </RestView>
    );
  }

  /* ---------- 3. Cargar serie ---------- */
  const lastTime = lastPerformance(planned.exerciseId, history, session.id);
  const prevSet = lastTime[cursor.set] ?? lastTime.at(-1);
  const advice = adviceFor(planned);
  const weightText = body ? weightLabel(draft.weight, true) : kg(draft.weight);
  const size = weightText.length <= 2 ? 150 : weightText.length === 3 ? 124 : 100;
  return (
    <div
      key={`set-${cursor.ex}-${cursor.set}`}
      className="enter text-tinta flex min-h-dvh flex-col pb-9"
    >
      {header}
      <div className="flex items-center gap-3.5 px-[22px] pt-7">
        <ExerciseThumb exercise={current} size={52} />
        <div className="min-w-0">
          <p className="eyebrow">
            {current.name} · serie {cursor.set + 1} de {planned.sets}
          </p>
          <p className="mt-1.5 text-[15px]">
            {prevSet
              ? `La última vez: ${weightLabel(prevSet.weightKg, body)} × ${prevSet.reps}`
              : 'Primera vez: arrancá cómodo.'}
          </p>
          {advice?.status === 'subir' && (
            <p className="mt-1 text-[15px] font-bold">
              Te toca subir: {kg(advice.from)} → {kg(advice.to)} kg
            </p>
          )}
        </div>
      </div>
      <div className="mt-6 text-center">
        <p className="display normal-case" style={{ fontSize: size }} aria-live="polite">
          {weightText}
        </p>
        <p className="mt-2 text-[17px] font-bold">{body ? 'KILOS EXTRA' : 'KILOS'}</p>
      </div>
      <div className="mt-5 flex justify-center gap-4">
        <button
          className="round-btn"
          aria-label="Bajar peso"
          onClick={() => setDraft((d) => ({ ...d, weight: Math.max(0, d.weight - WEIGHT_STEP) }))}
        >
          <Icon name="menos" size={28} strokeWidth={3} />
        </button>
        <button
          className="round-btn"
          aria-label="Subir peso"
          onClick={() => setDraft((d) => ({ ...d, weight: d.weight + WEIGHT_STEP }))}
        >
          <Icon name="mas" size={28} strokeWidth={3} />
        </button>
      </div>
      <div className="mx-[22px] mt-8 flex items-center justify-between border-y-[3px] border-current py-3">
        <span className="text-[17px] font-bold">
          REPS{planned.reps === null ? ' (al fallo)' : ''}
        </span>
        <div className="flex items-center gap-5">
          <button
            className="flex size-11 items-center justify-center"
            aria-label="Menos repeticiones"
            onClick={() => setDraft((d) => ({ ...d, reps: Math.max(1, d.reps - 1) }))}
          >
            <Icon name="menos" size={26} strokeWidth={3} />
          </button>
          <span className="display w-14 text-center text-[52px]" aria-live="polite">
            {draft.reps}
          </span>
          <button
            className="flex size-11 items-center justify-center"
            aria-label="Más repeticiones"
            onClick={() => setDraft((d) => ({ ...d, reps: d.reps + 1 }))}
          >
            <Icon name="mas" size={26} strokeWidth={3} />
          </button>
        </div>
      </div>
      <button className="btn bg-tinta text-fuego mx-[22px] mt-auto w-auto" onClick={logSet}>
        Hecho <Icon name="check" className="ml-2" />
      </button>
      {confirmSheet}
    </div>
  );
}

function RestView({
  header,
  restEnd,
  setRestEnd,
  vibrate,
  nextExercise,
  nextTitle,
  nextSub,
  onReady,
  children,
}: {
  header: React.ReactNode;
  restEnd: number;
  setRestEnd: (fn: (v: number) => number) => void;
  vibrate: boolean;
  nextExercise: Exercise;
  nextTitle: string;
  nextSub: string;
  onReady: () => void;
  children: React.ReactNode;
}) {
  const [now, setNow] = useState(Date.now());
  const total = useMemo(() => Math.max(1, restEnd - Date.now()), [restEnd]);
  const buzzed = useRef(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, (restEnd - now) / 1000);
  useEffect(() => {
    if (left === 0 && !buzzed.current) {
      buzzed.current = true;
      if (vibrate && 'vibrate' in navigator) navigator.vibrate([200, 100, 200]);
    }
    if (left > 0) buzzed.current = false;
  }, [left, vibrate]);
  const pct = Math.min(100, Math.max(0, 100 - ((restEnd - now) / total) * 100));

  return (
    <div className="enter text-tiza flex min-h-dvh flex-col pb-9">
      {header}
      <div className="px-[22px] pt-14 text-center">
        <p className="eyebrow text-senal">{left === 0 ? '¡Dale!' : 'Descansá'}</p>
        <p className="display mt-5 text-[124px]" role="timer" aria-live="off">
          {clock(left)}
        </p>
        <div className="bg-gris mx-2.5 mt-6 h-2.5 rounded-full">
          <div
            className="bg-senal h-2.5 rounded-full transition-[width]"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <div className="mt-6 flex justify-center gap-3">
        <button
          className="border-gris h-[50px] rounded-full border-2 px-6 font-bold"
          onClick={() => setRestEnd((v) => v - 15_000)}
        >
          −15
        </button>
        <button
          className="border-gris h-[50px] rounded-full border-2 px-6 font-bold"
          onClick={() => setRestEnd((v) => v + 15_000)}
        >
          +15
        </button>
      </div>
      <div className="bg-fuego text-tinta mx-[22px] mt-auto flex items-center gap-4 rounded-3xl px-5 py-4">
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Lo que sigue</p>
          <p className="display mt-2 text-[40px] leading-none normal-case">{nextTitle}</p>
          <p className="mt-1.5 font-semibold">{nextSub}</p>
        </div>
        <ExerciseThumb exercise={nextExercise} size={64} className="rounded-2xl" />
      </div>
      <button className="btn bg-tiza text-tinta mx-[22px] mt-4 w-auto" onClick={onReady}>
        Ya estoy listo
      </button>
      {children}
    </div>
  );
}
