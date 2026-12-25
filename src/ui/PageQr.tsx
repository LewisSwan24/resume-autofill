// A link as a QR code, to go on with the page on the phone. Drawn here; the link goes nowhere else.
import { useMemo } from 'react';
import { useT } from '../i18n';
import { encodeQrMatrix } from '../sync/qr';

/** A link this long makes a code too fine for a phone to read off a screen. */
const MAX_BYTES = 900;

export interface PageQrProps {
  /** The link, or any other short text. */
  url: string;
  label?: string;
  how?: string;
}

export function PageQr({ url, label, how }: PageQrProps) {
  const t = useT();
  const drawing = useMemo(() => {
    if (new TextEncoder().encode(url).length > MAX_BYTES) return null;
    try {
      const { size, modules } = encodeQrMatrix(url);
      let path = '';
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (modules[r * size + c]) path += `M${c + 4},${r + 4}h1v1h-1z`;
      return { total: size + 8, path };
    } catch {
      return null;
    }
  }, [url]);
  if (!drawing) return <p className="raf-help raf-caption">{t('qr.tooLong')}</p>;
  return (
    <figure className="raf-page-qr">
      <svg viewBox={`0 0 ${drawing.total} ${drawing.total}`} role="img" aria-label={label ?? t('qr.label')} shapeRendering="crispEdges">
        <rect width={drawing.total} height={drawing.total} fill="#ffffff" />
        <path d={drawing.path} fill="#000000" />
      </svg>
      <figcaption className="raf-help raf-caption">{how ?? t('qr.how')}</figcaption>
    </figure>
  );
}
