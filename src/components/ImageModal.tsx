import {useState} from 'react';
import {ImageOff, X} from 'lucide-react';

interface ImageModalProps {
  src: string | null;
  title: string;
  subtitle?: string;
  onClose: () => void;
}

export function ImageModal({src, title, subtitle, onClose}: ImageModalProps) {
  const [hasError, setHasError] = useState(false);

  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-zinc-800 px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-white">{title}</h3>
            {subtitle && <p className="truncate text-xs text-zinc-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white focus-visible:outline-2 focus-visible:outline-orange-500"
            aria-label="Tutup pratinjau gambar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-[260px] flex-1 items-center justify-center overflow-auto bg-zinc-950 p-4">
          {!hasError ? (
            <img
              src={src}
              alt={title}
              referrerPolicy="no-referrer"
              onError={() => setHasError(true)}
              className="max-h-[70vh] w-auto rounded-lg border border-zinc-800 bg-zinc-900 object-contain"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 py-12 text-center text-zinc-400">
              <ImageOff className="h-10 w-10 text-zinc-500" />
              <p className="text-sm font-medium text-zinc-200">Gambar tidak dapat dimuat</p>
              <p className="text-xs text-zinc-500">Lampiran tidak tersedia atau format rusak.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
