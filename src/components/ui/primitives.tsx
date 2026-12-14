import { useEffect, useId, useRef, type ReactNode } from 'react';
import { navigate } from 'astro:transitions/client';
import { Icon } from './Icon';

/** Botón circular de volver. Si no hay historial, va a `fallback`. */
export function BackButton({ fallback = '/hoy' }: { fallback?: string }) {
  return (
    <button
      type="button"
      aria-label="Volver"
      className="-ml-2.5 flex size-11 items-center justify-center rounded-full"
      onClick={() => (history.length > 1 ? history.back() : void navigate(fallback))}
    >
      <Icon name="atras" />
    </button>
  );
}

export function CloseButton({
  onClick,
  label = 'Cerrar',
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-full border-2 border-current"
    >
      <Icon name="cerrar" size={18} strokeWidth={2.6} />
    </button>
  );
}

/** Puntitos de progreso. */
export function Dots({
  total,
  current,
  label,
}: {
  total: number;
  current: number;
  label?: string;
}) {
  return (
    <div
      className="flex gap-1.5"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={current + 1}
      aria-label={label ?? `Paso ${current + 1} de ${total}`}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className="h-[7px] rounded-full bg-current transition-all"
          style={{ width: i === current ? 22 : 7, opacity: i <= current ? 1 : 0.25 }}
        />
      ))}
    </div>
  );
}

/** Número grande con − y +. */
export function Stepper({
  label,
  value,
  display,
  unit,
  onChange,
  step,
  min = 0,
  max = 999,
}: {
  label: string;
  value: number;
  display?: string;
  unit?: string;
  onChange: (v: number) => void;
  step: number;
  min?: number;
  max?: number;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100));
  return (
    <div className="flex items-center justify-between border-t-[3px] border-current pt-3.5 pb-1">
      <div>
        <p className="field-label">{label}</p>
        <p className="display mt-1.5 text-[56px] normal-case" aria-live="polite">
          {display ?? value}
          {unit && <span className="font-sans text-lg font-bold"> {unit}</span>}
        </p>
      </div>
      <div className="flex gap-2.5">
        <button
          type="button"
          aria-label={`Bajar ${label.toLowerCase()}`}
          className="flex size-[52px] items-center justify-center rounded-full border-[3px] border-current active:scale-95"
          onClick={() => onChange(clamp(value - step))}
        >
          <Icon name="menos" />
        </button>
        <button
          type="button"
          aria-label={`Subir ${label.toLowerCase()}`}
          className="flex size-[52px] items-center justify-center rounded-full border-[3px] border-current active:scale-95"
          onClick={() => onChange(clamp(value + step))}
        >
          <Icon name="mas" />
        </button>
      </div>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  const id = useId();
  return (
    <div className="row-line gap-3.5 py-4">
      <label htmlFor={id} className="cursor-pointer">
        <p className="text-base font-bold">{label}</p>
        {description && <p className="mt-0.5 text-[13px] font-medium opacity-70">{description}</p>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors ${checked ? 'bg-senal' : 'bg-gris'}`}
      >
        <span
          className={`absolute top-[3px] size-6 rounded-full transition-all ${checked ? 'bg-tinta left-[25px]' : 'bg-tiza left-[3px]'}`}
        />
      </button>
    </div>
  );
}

/** Hoja que sube desde abajo. Cierra con Escape o tocando afuera. */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
  className = 'bg-fuego text-tinta',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      // En React el "close" de un diálogo de adentro (por ejemplo la foto ampliada) llega
      // también a este; solo se cierra la hoja si el que se cerró es ella misma.
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="sheet mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-[430px] bg-transparent p-0"
    >
      <div
        className={`flex max-h-[88dvh] flex-col rounded-t-[34px] px-[22px] pt-3.5 pb-8 ${className}`}
      >
        <div className="mx-auto mb-4 h-[5px] w-12 rounded-full bg-current opacity-40" />
        {children}
      </div>
    </dialog>
  );
}

/** Barras verticales simples. La última se resalta. */
export function Bars({
  values,
  height = 150,
  color = 'bg-tinta',
  dim = 'opacity-55',
  label,
}: {
  values: number[];
  height?: number;
  color?: string;
  dim?: string;
  label: string;
}) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values);
  // Escala desde un poco debajo del mínimo para que se note la subida.
  const flat = max === min;
  const floor = values.length > 1 && !flat ? Math.max(0, min - (max - min) * 0.6) : 0;
  return (
    <div role="img" aria-label={label} className="flex items-end gap-1.5" style={{ height }}>
      {values.map((v, i) => (
        <span
          key={i}
          className={`flex-1 rounded-t-lg ${color} ${i === values.length - 1 ? '' : dim}`}
          style={{
            height: flat ? '60%' : `${Math.max(6, ((v - floor) / (max - floor || 1)) * 100)}%`,
          }}
        />
      ))}
    </div>
  );
}

/** Confirmación en pantalla (en vez de window.confirm). */
export function ConfirmSheet({
  open,
  title,
  body,
  confirm,
  secondary,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirm: string;
  /** Otra salida además de confirmar y cancelar. */
  secondary?: { label: string; onClick: () => void };
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <BottomSheet open={open} onClose={onCancel} title={title} className="bg-tiza text-tinta">
      <p className="display text-[40px]">{title}</p>
      <p className="mt-3 text-base font-medium">{body}</p>
      <div className="mt-6 flex flex-col gap-3">
        <button type="button" className="btn bg-fuego text-tinta" onClick={onConfirm}>
          {confirm}
        </button>
        {secondary && (
          <button type="button" className="btn-outline" onClick={secondary.onClick}>
            {secondary.label}
          </button>
        )}
        <button type="button" className="btn-outline" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </BottomSheet>
  );
}

export function Loading({ className = '' }: { className?: string }) {
  return (
    <div className={`flex min-h-dvh items-center justify-center ${className}`} aria-busy="true">
      <p className="loading-late display text-5xl opacity-30">…</p>
    </div>
  );
}
