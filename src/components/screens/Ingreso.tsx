import { useEffect, useState, type SubmitEvent } from 'react';
import { AuthError, auth, repo } from '@/lib/data';
import { syncExercises } from '@/lib/data/sync';
const MIN_PASSWORD = 8;
import { toISODate } from '@/lib/domain/dates';
import { kg } from '@/lib/domain/format';
import { buildRoutine, DAY_OPTIONS, TEMPLATES } from '@/lib/domain/routine';
import type { Profile } from '@/lib/domain/types';
import { go, latestWeight, useQueryParam } from '@/lib/state/hooks';
import { afterLoginPath } from '@/lib/data/shares';
import { BackButton, Dots, Stepper } from '@/components/ui/primitives';

function ErrorText({ message }: { message: string | null }) {
  return (
    <p role="alert" className="min-h-5 text-sm font-bold">
      {message}
    </p>
  );
}

const errorMessage = (e: unknown) =>
  e instanceof AuthError ? e.message : 'Algo salió mal. Probá de nuevo.';

/* ---------- Iniciar sesión ---------- */
export function LoginForm() {
  const expired = useQueryParam('vencida') !== null;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await auth.login(email, password);
      // Si venía de un link de rutina compartida, vuelve a él.
      go(afterLoginPath('/hoy'));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex min-h-dvh flex-col px-[22px] pt-5 pb-9" noValidate>
      <BackButton fallback="/bienvenida" />
      <p className="eyebrow text-senal mt-7">Iniciar sesión</p>
      <h1 className="display mt-3 text-[68px]">
        Hola de
        <br />
        nuevo.
      </h1>
      <div className="mt-10 flex flex-col gap-6">
        <label>
          <span className="field-label">Email</span>
          <input
            className="field-input"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          <span className="field-label">Contraseña</span>
          <span className="flex items-center border-b-[3px] border-current">
            <input
              className="field-input border-0"
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="px-1 text-[13px] font-bold opacity-75"
              onClick={() => setShow(!show)}
              aria-pressed={show}
            >
              {show ? 'OCULTAR' : 'VER'}
            </button>
          </span>
        </label>
        <ErrorText message={error} />
      </div>
      {expired && !error && (
        <p className="text-sm font-semibold opacity-85">
          Tu sesión venció. Entrá de nuevo: lo que cargaste quedó guardado en el celu y se sube
          solo.
        </p>
      )}
      <div className="mt-auto flex flex-col gap-3 pt-8">
        <button className="btn bg-senal text-tinta" disabled={busy || !email || !password}>
          {busy ? 'Entrando…' : 'Entrar →'}
        </button>
        <a href="/registro" className="btn-outline">
          Crear cuenta
        </a>
      </div>
    </form>
  );
}

/* ---------- Crear cuenta ---------- */
export function RegisterForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const longEnough = password.length >= MIN_PASSWORD;

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim()) return setError('Poné tu nombre.');
    setBusy(true);
    setError(null);
    try {
      await auth.register(name.trim(), email, password);
      const profile = await repo.getProfile();
      // Si ya tenía datos en el celu (versión sin cuenta), se subieron y sigue de largo.
      go(profile?.heightCm ? afterLoginPath('/hoy') : '/onboarding/datos');
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex min-h-dvh flex-col px-[22px] pt-5 pb-9" noValidate>
      <div className="flex items-center justify-between">
        <BackButton fallback="/bienvenida" />
        <Dots total={3} current={0} />
        <span className="w-11" />
      </div>
      <p className="eyebrow mt-6">Crear cuenta</p>
      <h1 className="display mt-3 text-[64px]">
        Arran
        <br />
        quemos.
      </h1>
      <div className="mt-9 flex flex-col gap-6">
        <label>
          <span className="field-label">Tu nombre</span>
          <input
            className="field-input"
            autoComplete="given-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          <span className="field-label">Email</span>
          <input
            className="field-input"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          <span className="field-label">Contraseña</span>
          <input
            className="field-input"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <span className="mt-2 block text-[13px] font-semibold">
            Mínimo {MIN_PASSWORD} caracteres {longEnough ? '✓' : ''}
          </span>
        </label>
        <ErrorText message={error} />
      </div>
      <button className="btn bg-tinta text-fuego mt-auto" disabled={busy || !longEnough}>
        {busy ? 'Creando…' : 'Seguir →'}
      </button>
    </form>
  );
}

/* ---------- Tus datos (onboarding y edición) ---------- */
export function BodyForm() {
  const editing = useQueryParam('editar') !== null;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [weight, setWeight] = useState(70);
  const [height, setHeight] = useState(175);
  const [age, setAge] = useState(25);

  useEffect(() => {
    void (async () => {
      if (!(await auth.currentUser())) return go('/bienvenida');
      const [p, w] = await Promise.all([repo.getProfile(), repo.listBodyWeight()]);
      if (!p) return go('/registro');
      setProfile(p);
      if (p.heightCm) setHeight(p.heightCm);
      if (p.age) setAge(p.age);
      setWeight(latestWeight(w) ?? 70);
    })();
  }, []);

  async function save() {
    if (!profile) return;
    await repo.saveProfile({ ...profile, heightCm: height, age });
    await repo.saveBodyWeight({ date: toISODate(new Date()), kg: weight });
    go(editing ? '/cuenta' : '/onboarding/semana');
  }

  return (
    <div className="flex min-h-dvh flex-col px-[22px] pt-5 pb-9">
      <div className="flex items-center justify-between">
        <BackButton fallback={editing ? '/cuenta' : '/registro'} />
        {!editing && <Dots total={3} current={1} />}
        <span className="w-11 text-right font-bold">{editing ? '' : '2/3'}</span>
      </div>
      <p className="eyebrow mt-6">Tu cuerpo</p>
      <h1 className="display mt-3 text-[64px]">
        Tus
        <br />
        datos.
      </h1>
      <p className="mt-3.5 text-[15px] font-medium">Para calcular tu progreso. Solo los ves vos.</p>
      <div className="mt-6">
        <Stepper
          label="Peso"
          value={weight}
          display={kg(weight)}
          unit="kg"
          step={0.5}
          min={30}
          max={250}
          onChange={setWeight}
        />
        <Stepper
          label="Altura"
          value={height}
          unit="cm"
          step={1}
          min={120}
          max={230}
          onChange={setHeight}
        />
        <Stepper
          label="Edad"
          value={age}
          unit="años"
          step={1}
          min={12}
          max={99}
          onChange={setAge}
        />
      </div>
      <button className="btn bg-tinta text-senal mt-auto" disabled={!profile} onClick={save}>
        {editing ? 'Guardar' : 'Seguir →'}
      </button>
    </div>
  );
}

/* ---------- ¿Cuántos días? ---------- */
export function DaysForm() {
  const changing = useQueryParam('cambiar') !== null;
  const [days, setDays] = useState(5);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void (async () => {
      if (!(await auth.currentUser())) return go('/bienvenida');
      // Mientras elige los días, empezamos a bajar los ejercicios.
      void syncExercises(repo);
      const r = await repo.getRoutine();
      if (r) setDays(Math.min(6, Math.max(3, r.days.length)));
      setReady(true);
    })();
  }, []);

  const names = [...new Set(buildRoutine(days).days.map((d) => d.name))];

  async function save() {
    await repo.saveRoutine(buildRoutine(days));
    go(changing ? '/rutina' : afterLoginPath('/hoy'));
  }

  return (
    <div className="flex min-h-dvh flex-col px-[22px] pt-5 pb-9">
      <div className="flex items-center justify-between">
        <BackButton fallback={changing ? '/rutina' : '/onboarding/datos'} />
        {!changing && <Dots total={3} current={2} />}
        <span className="w-11 text-right font-bold">{changing ? '' : '3/3'}</span>
      </div>
      <p className="eyebrow text-senal mt-6">Tu semana</p>
      <h1 className="display mt-3 text-[52px]">
        ¿Cuántos
        <br />
        días?
      </h1>
      <div className="mt-8 grid grid-cols-4 gap-2.5" role="radiogroup" aria-label="Días por semana">
        {DAY_OPTIONS.map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={d === days}
            onClick={() => setDays(d)}
            className={`flex h-[92px] flex-col items-center justify-center rounded-3xl ${d === days ? 'bg-senal text-tinta' : 'border-tiza border-[3px]'}`}
          >
            <span className="display text-[44px]">{d}</span>
            <span className="mt-1 text-xs font-bold">DÍAS</span>
          </button>
        ))}
      </div>
      <div className="bg-fuego text-tinta mt-6 rounded-3xl px-5 py-4">
        <p className="eyebrow">Te armamos esto</p>
        <p className="display mt-2 text-[30px] leading-none">{names.join(' · ')}</p>
        <p className="mt-2 text-sm font-semibold">
          {TEMPLATES.empuje.exercises.length} ejercicios por día · lo podés cambiar cuando quieras
        </p>
      </div>
      {changing && (
        <p className="mt-4 text-sm opacity-80">
          Ojo: esto reemplaza los cambios que hiciste en tu rutina.
        </p>
      )}
      <button className="btn bg-senal text-tinta mt-auto" disabled={!ready} onClick={save}>
        {changing ? 'Cambiar rutina' : 'Empezar a entrenar'}
      </button>
    </div>
  );
}
