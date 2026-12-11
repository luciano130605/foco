import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

interface Props {
  /** El ejercicio (o nada, si todavía no está en la lista). */
  exercise?: { name: string; imageUrl?: string | undefined } | undefined;
  /** Lado en px. */
  size?: number;
  className?: string;
}

/**
 * Foto chica del ejercicio, la misma que en Ejercicios.
 * Aparece con un fundido cuando termina de cargar; si no hay foto (o no hay internet
 * y no estaba guardada) muestra la inicial del ejercicio.
 */
export function ExerciseThumb({ exercise, size = 44, className = '' }: Props) {
  const url = exercise?.imageUrl;
  const [state, setState] = useState<'cargando' | 'lista' | 'error'>('cargando');
  const img = useRef<HTMLImageElement>(null);

  useEffect(() => {
    // Si la foto ya estaba en la caché del navegador, puede terminar antes de que React escuche.
    const el = img.current;
    setState(el?.complete && el.naturalWidth > 0 ? 'lista' : 'cargando');
  }, [url]);

  const showImage = url && state !== 'error';
  return (
    <span
      aria-hidden="true"
      className={`bg-tiza text-tinta relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl ${className}`}
      style={{ width: size, height: size }}
    >
      {showImage ? (
        <img
          ref={img}
          src={url}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onLoad={() => setState('lista')}
          onError={() => setState('error')}
          className={`size-full object-contain transition-opacity duration-300 ${state === 'lista' ? 'opacity-100' : 'opacity-0'}`}
        />
      ) : (
        <span className="font-display opacity-35" style={{ fontSize: Math.round(size * 0.42) }}>
          {exercise?.name.slice(0, 1).toUpperCase() ?? ''}
        </span>
      )}
    </span>
  );
}

/** Foto grande del ejercicio (pantallas de detalle y de entreno). */
export function ExercisePhoto({
  exercise,
  className = '',
}: {
  exercise: { name: string; imageUrl?: string | undefined };
  className?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = img.current;
    setLoaded(!!el?.complete && el.naturalWidth > 0);
    setFailed(false);
  }, [exercise.imageUrl]);
  if (!exercise.imageUrl || failed) return null;
  return (
    <div className={`bg-tiza aspect-[4/3] w-full overflow-hidden rounded-3xl ${className}`}>
      <img
        ref={img}
        src={exercise.imageUrl}
        alt={`Cómo se hace: ${exercise.name}`}
        width={400}
        height={300}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`size-full object-contain transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}

type WithPhoto = { name: string; imageUrl?: string | undefined };

/**
 * Foto chica que se puede tocar para verla grande (buscadores de agregar y reemplazar).
 * Si el ejercicio no tiene foto queda como una miniatura común, sin botón.
 */
export function ThumbButton<T extends WithPhoto>({
  exercise,
  onOpen,
  size = 44,
}: {
  exercise: T;
  onOpen: (e: T) => void;
  size?: number;
}) {
  if (!exercise.imageUrl) return <ExerciseThumb exercise={exercise} size={size} />;
  return (
    <button
      type="button"
      aria-label={`Ver foto de ${exercise.name}`}
      onClick={() => onOpen(exercise)}
      className="shrink-0 rounded-xl transition-transform active:scale-95"
    >
      <ExerciseThumb exercise={exercise} size={size} />
    </button>
  );
}

/** Foto en grande arriba de todo. Se cierra tocando afuera, con la X o con Escape. */
export function PhotoViewer({
  exercise,
  onClose,
}: {
  exercise: WithPhoto | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Se guarda la última foto para que no desaparezca mientras se cierra.
  const [shown, setShown] = useState<WithPhoto | null>(exercise);
  useEffect(() => {
    if (exercise) setShown(exercise);
    const d = ref.current;
    if (!d) return;
    if (exercise && !d.open) d.showModal();
    if (!exercise && d.open) d.close();
  }, [exercise]);
  return (
    <dialog
      ref={ref}
      aria-label={shown ? `Foto de ${shown.name}` : 'Foto'}
      // stopPropagation: que cerrar la foto no cierre también la hoja del buscador.
      onClose={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onCancel={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      className="photo-viewer m-auto w-[min(92vw,430px)] bg-transparent p-0"
    >
      {shown && (
        <div className="bg-tiza text-tinta rounded-[28px] p-3">
          <div className="flex items-center justify-between gap-3 px-2 pb-2">
            <p className="min-w-0 text-base font-bold">{shown.name}</p>
            <button
              type="button"
              aria-label="Cerrar foto"
              onClick={onClose}
              className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-current"
            >
              <Icon name="cerrar" size={16} strokeWidth={2.6} />
            </button>
          </div>
          <ExercisePhoto exercise={shown} />
        </div>
      )}
    </dialog>
  );
}
