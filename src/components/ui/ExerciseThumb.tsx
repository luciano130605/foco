import { useEffect, useRef, useState } from 'react';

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
