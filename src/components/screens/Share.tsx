import { useEffect, useMemo, useState } from 'react';
import { api, repo } from '@/lib/data';
import { ApiError, OfflineError } from '@/lib/data/api';
import {
  createShare,
  deleteShare,
  getShare,
  listShares,
  rememberPendingImport,
  saveImported,
} from '@/lib/data/shares';
import { repsLabel } from '@/lib/domain/format';
import {
  applyImport,
  buildShare,
  replacedDays,
  shareIdFrom,
  shareUrl,
  type ImportMode,
  type SharedRoutine,
  type ShareSummary,
} from '@/lib/domain/share';
import {
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  type Exercise,
  type Routine,
  type Weekday,
} from '@/lib/domain/types';
import { go, useQueryParam } from '@/lib/state/hooks';
import { ExerciseThumb } from '@/components/ui/ExerciseThumb';
import { BottomSheet, Loading } from '@/components/ui/primitives';

const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const satisfies readonly Weekday[];

const networkError = (e: unknown, fallback: string) =>
  e instanceof OfflineError
    ? 'No hay conexión. Para esto necesitás internet.'
    : e instanceof ApiError && e.status === 404
      ? e.message
      : fallback;

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });

/* ===================== COMPARTIR (desde Mi rutina) ===================== */

export function ShareSheet({
  open,
  onClose,
  routine,
  exercises,
  firstName,
}: {
  open: boolean;
  onClose: () => void;
  routine: Routine;
  exercises: Exercise[];
  firstName: string;
}) {
  const trainingDays = useMemo(
    () => [...routine.days].sort((a, b) => a.weekday - b.weekday),
    [routine],
  );
  const [title, setTitle] = useState(`Rutina de ${firstName}`);
  const [picked, setPicked] = useState<Weekday[]>(trainingDays.map((d) => d.weekday));
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [mine, setMine] = useState<ShareSummary[] | null>(null);

  // Cada vez que se abre: todos los días elegidos y la lista de links al día.
  useEffect(() => {
    if (!open) return;
    setPicked(trainingDays.map((d) => d.weekday));
    setLink(null);
    setError(null);
    setCopied(false);
    listShares().then(setMine, () => setMine(null));
  }, [open, trainingDays]);

  const all = picked.length === trainingDays.length;
  const toggle = (w: Weekday) =>
    setPicked((p) => (p.includes(w) ? p.filter((x) => x !== w) : [...p, w]));

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const s = await createShare(buildShare(routine, exercises, picked, title));
      setLink(shareUrl(location.origin, s.id));
      setMine((m) => [
        { id: s.id, title: s.title, createdAt: s.createdAt, days: s.days.length },
        ...(m ?? []),
      ]);
    } catch (e) {
      setError(networkError(e, 'No se pudo crear el link. Probá de nuevo.'));
    }
    setBusy(false);
  }

  async function send() {
    if (!link) return;
    try {
      await navigator.share({ title: title.trim() || 'Rutina', text: `${title.trim()} en Foco`, url: link });
    } catch {
      // Cerró el menú de compartir: no pasa nada.
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError('No se pudo copiar. Mantené apretado el link para copiarlo.');
    }
  }

  async function remove(id: string) {
    try {
      await deleteShare(id);
      setMine((m) => m?.filter((x) => x.id !== id) ?? null);
      if (link?.endsWith(id)) setLink(null);
    } catch (e) {
      setError(networkError(e, 'No se pudo borrar el link.'));
    }
  }

  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  return (
    <BottomSheet open={open} onClose={onClose} title="Compartir rutina" className="bg-senal text-tinta">
      <div className="overflow-y-auto">
        <p className="eyebrow">Compartir rutina</p>
        {!link ? (
          <>
            <p className="display mt-3 text-[44px]">Pasala.</p>
            <p className="mt-2 text-[15px] font-medium">
              Se comparte una copia de los días que elijas, con las fotos. No va tu email ni tus
              entrenos.
            </p>
            <label className="mt-5 block">
              <span className="field-label">Título</span>
              <input
                className="field-input"
                value={title}
                maxLength={60}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <p className="field-label mt-5">Qué días</p>
            <div className="mt-2 flex flex-wrap gap-2 text-[13px] font-bold">
              <button
                type="button"
                aria-pressed={all}
                onClick={() => setPicked(all ? [] : trainingDays.map((d) => d.weekday))}
                className={`rounded-full px-3 py-2 uppercase ${all ? 'bg-tinta text-senal' : 'border-tinta border-2'}`}
              >
                Toda la semana
              </button>
              {trainingDays.map((d) => {
                const on = picked.includes(d.weekday);
                return (
                  <button
                    key={d.weekday}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(d.weekday)}
                    className={`rounded-full px-3 py-2 uppercase ${on ? 'bg-tinta text-senal' : 'border-tinta border-2'}`}
                  >
                    {WEEKDAY_SHORT[d.weekday]} · {d.name}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="btn bg-tinta text-senal mt-6"
              disabled={busy || picked.length === 0 || !title.trim()}
              onClick={create}
            >
              {busy ? 'Creando…' : 'Crear link'}
            </button>
          </>
        ) : (
          <>
            <p className="display mt-3 text-[44px]">Listo.</p>
            <p className="mt-2 text-[15px] font-medium">
              Quien lo abra ve la rutina y la puede sumar a su Foco.
            </p>
            <p className="mt-4 rounded-2xl border-2 border-current px-4 py-3 font-semibold break-all select-all">
              {link}
            </p>
            <div className="mt-5 flex flex-col gap-3">
              {canShare && (
                <button type="button" className="btn bg-tinta text-senal" onClick={send}>
                  Compartir
                </button>
              )}
              <button
                type="button"
                className={canShare ? 'btn-outline' : 'btn bg-tinta text-senal'}
                onClick={copy}
              >
                {copied ? 'Copiado ✓' : 'Copiar link'}
              </button>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="mt-4 font-bold">
            {error}
          </p>
        )}
        {mine && mine.length > 0 && (
          <div className="mt-8">
            <p className="field-label">Links que compartiste</p>
            <ul className="mt-2">
              {mine.map((s) => (
                <li key={s.id} className="row-line py-2.5">
                  <span>
                    <span className="block text-[15px] font-bold">{s.title}</span>
                    <span className="text-[13px] opacity-70">
                      {s.days} {s.days === 1 ? 'día' : 'días'} · {dateLabel(s.createdAt)}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="shrink-0 text-sm font-bold underline"
                    onClick={() => void remove(s.id)}
                  >
                    Dejar de compartir
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

/* ===================== IMPORTAR (pegar un link) ===================== */

export function ImportLinkSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;

  function open_(value = text) {
    const id = shareIdFrom(value);
    if (!id) return setError('Ese no parece un link de Foco.');
    onClose();
    go(`/r?c=${id}`);
  }

  async function paste() {
    try {
      const t = await navigator.clipboard.readText();
      setText(t);
      setError(null);
      if (shareIdFrom(t)) open_(t);
    } catch {
      setError('No se pudo leer lo copiado. Pegalo a mano.');
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="Importar rutina" className="bg-senal text-tinta">
      <p className="eyebrow">Importar rutina</p>
      <p className="display mt-3 text-[44px]">Pegá el link.</p>
      <p className="mt-2 text-[15px] font-medium">
        El link que te pasaron desde Foco. Antes de sumarla la vas a poder ver.
      </p>
      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          open_();
        }}
      >
        <label className="block">
          <span className="field-label">Link</span>
          <input
            className="field-input"
            inputMode="url"
            autoComplete="off"
            placeholder="foco.lucianodelapena.com/r?c=…"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
          />
        </label>
        {error && (
          <p role="alert" className="mt-3 font-bold">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-3">
          <button type="submit" className="btn bg-tinta text-senal" disabled={!text.trim()}>
            Ver rutina
          </button>
          {canPaste && (
            <button type="button" className="btn-outline" onClick={paste}>
              Pegar lo copiado
            </button>
          )}
        </div>
      </form>
    </BottomSheet>
  );
}

/* ===================== LINK ABIERTO (/r?c=…) ===================== */

export function SharedRoutineScreen() {
  const id = useQueryParam('c');
  const [share, setShare] = useState<SharedRoutine | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    // useQueryParam arranca en null hasta leer la URL.
    if (id === null) {
      const t = setTimeout(() => setError('Falta el código del link.'), 300);
      return () => clearTimeout(t);
    }
    setError(null);
    getShare(id).then(setShare, (e) =>
      setError(networkError(e, 'No se pudo abrir el link. Probá de nuevo.')),
    );
    return undefined;
  }, [id]);

  if (error)
    return (
      <div className="flex min-h-dvh flex-col px-[22px] pt-6 pb-9">
        <a href="/" className="font-bold">FOCO</a>
        <p className="display mt-24 text-[56px]">Uy.</p>
        <p className="mt-3 text-lg font-semibold">{error}</p>
        <a href="/" className="btn bg-tinta text-senal mt-auto">
          Ir a Foco
        </a>
      </div>
    );
  if (!share) return <Loading />;

  const byId = new Map(share.exercises.map((e) => [e.id, e]));
  const names = [...new Set(share.days.map((d) => d.name))].join(' · ');

  return (
    <div className="px-[22px] pt-6 pb-36">
      <a href="/" className="font-bold">FOCO</a>
      <p className="eyebrow mt-8">Rutina compartida</p>
      <h1 className="display mt-3 text-[52px] break-words">{share.title}</h1>
      <p className="mt-3 text-[15px] font-semibold">
        {share.days.length} {share.days.length === 1 ? 'día' : 'días'} · {names}
      </p>

      {share.days.map((d) => (
        <section key={d.weekday} className="mt-8">
          <div className="flex items-baseline justify-between border-t-[3px] border-current pt-3">
            <h2 className="display text-[32px]">{d.name}</h2>
            <span className="text-[13px] font-bold uppercase">{WEEKDAY_LONG[d.weekday]}</span>
          </div>
          {d.focus && <p className="mt-1 text-sm font-medium opacity-75">{d.focus}</p>}
          <ul className="mt-2">
            {d.exercises.map((x, i) => {
              const e = byId.get(x.exerciseId);
              return (
                <li key={`${x.exerciseId}-${i}`} className="flex items-center gap-3 py-2">
                  <ExerciseThumb exercise={e} size={48} />
                  <span className="min-w-0 flex-1 text-[15px] leading-tight font-bold">
                    {e?.name ?? x.exerciseId}
                  </span>
                  <span className="shrink-0 text-[15px] font-bold tabular-nums">
                    {x.sets} × {repsLabel(x.reps)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <div className="bg-senal fixed inset-x-0 bottom-0 mx-auto w-full max-w-[430px] px-[22px] pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <button type="button" className="btn bg-tinta text-senal" onClick={() => setImporting(true)}>
          Sumar a mi Foco
        </button>
      </div>

      <ImportSheet share={share} open={importing} onClose={() => setImporting(false)} />
    </div>
  );
}

function ImportSheet({
  share,
  open,
  onClose,
}: {
  share: SharedRoutine;
  open: boolean;
  onClose: () => void;
}) {
  const single = share.days.length === 1;
  const [logged, setLogged] = useState<boolean | null>(null);
  const [mine, setMine] = useState<Routine | null>(null);
  const [mode, setMode] = useState<ImportMode>('sumar');
  const [moveTo, setMoveTo] = useState<Weekday>(share.days[0]?.weekday ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const user = api.currentUser();
    setLogged(!!user);
    if (user) void repo.getRoutine().then(setMine);
  }, [open]);

  const target = single ? moveTo : undefined;
  const lost = replacedDays(mine, share.days, mode, target);

  async function doImport() {
    setBusy(true);
    setError(null);
    try {
      await saveImported(share, applyImport(mine, share.days, mode, target));
      onClose();
      go('/rutina');
    } catch {
      setError('No se pudo guardar. Probá de nuevo.');
      setBusy(false);
    }
  }

  const option = (value: ImportMode, title: string, body: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={mode === value}
      onClick={() => setMode(value)}
      className={`w-full rounded-3xl px-4 py-3.5 text-left ${mode === value ? 'bg-tinta text-senal' : 'border-tinta border-2'}`}
    >
      <span className="block text-base font-bold">{title}</span>
      <span className="mt-0.5 block text-[13px] font-medium opacity-80">{body}</span>
    </button>
  );

  return (
    <BottomSheet open={open} onClose={onClose} title="Sumar rutina" className="bg-tiza text-tinta">
      <div className="overflow-y-auto">
        <p className="eyebrow">Sumar a mi Foco</p>
        {logged === false ? (
          <>
            <p className="display mt-3 text-[40px]">Entrá a Foco.</p>
            <p className="mt-2 text-[15px] font-medium">
              Para sumar esta rutina necesitás una cuenta. Después de entrar volvés acá.
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <a
                href="/registro"
                className="btn bg-tinta text-senal"
                onClick={() => rememberPendingImport(share.id)}
              >
                Crear cuenta
              </a>
              <a href="/ingresar" className="btn-outline" onClick={() => rememberPendingImport(share.id)}>
                Ya tengo cuenta
              </a>
            </div>
          </>
        ) : (
          <>
            <div role="radiogroup" aria-label="Cómo sumarla" className="mt-4 flex flex-col gap-2.5">
              {option(
                'sumar',
                single ? 'Sumar este día' : 'Sumar a mi semana',
                'Tus otros días quedan como están.',
              )}
              {option('reemplazar', 'Reemplazar mi semana', 'Tu rutina pasa a ser esta.')}
            </div>
            {single && mode === 'sumar' && (
              <>
                <p className="field-label mt-5">Qué día</p>
                <div className="mt-2 flex flex-wrap gap-2 text-[13px] font-bold">
                  {ALL_WEEKDAYS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={moveTo === w}
                      onClick={() => setMoveTo(w)}
                      className={`rounded-full px-3 py-2 ${moveTo === w ? 'bg-tinta text-senal' : 'border-tinta border-2'}`}
                    >
                      {WEEKDAY_SHORT[w]}
                    </button>
                  ))}
                </div>
              </>
            )}
            <p className="mt-5 text-[15px] font-semibold">
              {lost.length === 0
                ? 'No se pisa ningún día tuyo.'
                : `Se reemplaza: ${lost.map((d) => `${WEEKDAY_LONG[d.weekday]} (${d.name})`).join(', ')}.`}
            </p>
            {error && (
              <p role="alert" className="mt-3 font-bold">
                {error}
              </p>
            )}
            <button
              type="button"
              className="btn bg-fuego text-tinta mt-6"
              disabled={busy || logged === null}
              onClick={doImport}
            >
              {busy ? 'Guardando…' : 'Sumar rutina'}
            </button>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
