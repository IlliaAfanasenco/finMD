'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, FileText, Maximize, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Overlays';
import { FormError } from '@/components/forms/Fields';
import { browserDocumentRepository } from '../storage';
import type { DocumentVersion } from '../model';
import { PdfPreview } from './PdfPreview';

type Original = { file: Blob; url: string };

export function DocumentViewer({ version }: { version?: DocumentVersion }) {
  const t = useTranslations('Documents');
  const close = useTranslations('Shell')('close');
  const format = useFormatter();
  const versionId = version?.id;
  const [original, setOriginal] = useState<Original>();
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [imageError, setImageError] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const zoomIn = () => setZoom((value) => Math.min(3, value + 0.25));
  const zoomOut = () => setZoom((value) => Math.max(0.5, value - 0.25));
  const rotate = () => setRotation((value) => (value + 90) % 360);

  useEffect(() => {
    if (!versionId) return;
    let active = true;
    let url: string | undefined;
    void browserDocumentRepository
      .read(versionId)
      .then((file) => {
        if (!active) return;
        if (!file) {
          setError(true);
          return;
        }
        url = URL.createObjectURL(file);
        setOriginal({ file, url });
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [versionId]);

  function fullScreen() {
    if (surface.current?.requestFullscreen) {
      void surface.current.requestFullscreen().catch(() => setFallback(true));
    } else setFallback(true);
  }

  const image = version?.mediaType.startsWith('image/');
  const pdf = version?.format === 'pdf';
  const canPreview = image || pdf;
  const preview =
    original &&
    version &&
    (pdf ? (
      <PdfPreview file={original.file} zoom={zoom} />
    ) : image && !imageError ? (
      /* eslint-disable-next-line @next/next/no-img-element -- Local sanitized image MIME, read from IndexedDB. */
      <img
        src={original.url}
        alt={version.originalName}
        className="mx-auto block max-w-none rounded-sm"
        style={{ width: `${zoom * 100}%`, transform: `rotate(${rotation}deg)` }}
        onError={() => setImageError(true)}
      />
    ) : (
      <div className="grid justify-items-center gap-3 p-6 text-center text-sm text-muted-foreground">
        <FileText aria-hidden="true" className="size-8" />
        <p>{t(imageError ? 'previewError' : 'previewUnsupported')}</p>
      </div>
    ));

  return (
    <Card className="grid min-w-0 gap-3">
      <div ref={surface} className="grid min-w-0 content-start gap-3 bg-card fullscreen:p-4">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-semibold">{t('original')}</h2>
            {version && (
              <p className="break-all text-xs text-muted-foreground">
                {version.originalName} · {version.format.toUpperCase()} ·{' '}
                {format.number(version.size, { style: 'unit', unit: 'byte' })}
              </p>
            )}
          </div>
          {original && version && (
            <div className="flex flex-wrap items-center gap-1">
              {canPreview && (
                <>
                  <IconButton label={t('zoomOut')} disabled={zoom <= 0.5} onClick={zoomOut}>
                    <ZoomOut />
                  </IconButton>
                  <span className="text-xs tabular-nums">
                    {format.number(zoom, { style: 'percent' })}
                  </span>
                  <IconButton label={t('zoomIn')} disabled={zoom >= 3} onClick={zoomIn}>
                    <ZoomIn />
                  </IconButton>
                  {image && (
                    <IconButton label={t('rotate')} onClick={rotate}>
                      <RotateCw />
                    </IconButton>
                  )}
                  <IconButton label={t('fullscreen')} onClick={fullScreen}>
                    <Maximize />
                  </IconButton>
                </>
              )}
              <a
                href={original.url}
                download={version.originalName}
                className="inline-flex min-h-9 items-center gap-2 rounded-md px-2 text-sm font-medium hover:bg-muted"
              >
                <Download aria-hidden="true" className="size-4" />
                {t('download')}
              </a>
            </div>
          )}
        </div>
        <div
          className="grid max-h-[65dvh] min-h-44 min-w-0 overflow-auto rounded-md border border-border bg-muted/50 p-3 fullscreen:max-h-none"
          role="region"
          aria-label={t('original')}
          tabIndex={0}
        >
          {!version ? (
            <p className="m-auto text-center text-sm text-muted-foreground">
              {t('legacyOriginal')}
            </p>
          ) : error ? (
            <FormError>{t('errors.missing')}</FormError>
          ) : !original ? (
            <p role="status" className="m-auto text-sm">
              {t('loading')}
            </p>
          ) : (
            preview
          )}
        </div>
      </div>
      {fallback && (
        <Dialog
          open={fallback}
          onOpenChange={setFallback}
          title={t('original')}
          description={version?.originalName ?? ''}
          closeLabel={close}
          trigger={<Button variant="outline">{t('fullscreen')}</Button>}
        >
          <div className="overflow-auto">{preview}</div>
        </Dialog>
      )}
    </Card>
  );
}
