'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist';
import { Button } from '@/components/ui/Button';
import { FormError } from '@/components/forms/Fields';

export function PdfPreview({ file, zoom }: { file: Blob; zoom: number }) {
  const t = useTranslations('Documents');
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(1);
  const [loadError, setLoadError] = useState(false);
  const [renderError, setRenderError] = useState(false);

  useEffect(() => {
    let active = true;
    let task: PDFDocumentLoadingTask | undefined;
    async function open() {
      try {
        const [library, data] = await Promise.all([import('pdfjs-dist'), file.arrayBuffer()]);
        if (!active) return;
        library.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url,
        ).toString();
        task = library.getDocument({
          data,
          enableXfa: false,
          useWasm: false,
          isOffscreenCanvasSupported: false,
          disableFontFace: true,
          useSystemFonts: true,
          maxImageSize: 16_000_000,
        });
        const document = await task.promise;
        if (active) setPdf(document);
      } catch {
        if (active) setLoadError(true);
      }
    }
    void open();
    return () => {
      active = false;
      void task?.destroy().catch(() => undefined);
    };
  }, [file]);

  useEffect(() => {
    let active = true;
    let task: RenderTask | undefined;
    async function render() {
      const element = canvas.current;
      if (!pdf || !element) return;
      try {
        const rendered = await pdf.getPage(page);
        if (!active) return;
        const base = rendered.getViewport({ scale: 1 });
        const scale = Math.min(1.25, 800 / base.width, 1400 / base.height) * zoom;
        const viewport = rendered.getViewport({ scale });
        element.width = Math.ceil(viewport.width);
        element.height = Math.ceil(viewport.height);
        // Paint page content only. No annotation, scripting, attachment or form layer.
        task = rendered.render({ canvas: element, viewport, annotationMode: 0 });
        await task.promise;
        if (active) setRenderError(false);
      } catch {
        if (active) setRenderError(true);
      }
    }
    void render();
    return () => {
      active = false;
      task?.cancel();
    };
  }, [pdf, page, zoom]);

  if (loadError) return <FormError>{t('previewError')}</FormError>;
  if (!pdf) return <p role="status">{t('loading')}</p>;
  return (
    <div className="grid min-w-0 justify-items-center gap-2">
      {renderError && <FormError>{t('previewError')}</FormError>}
      <canvas
        ref={canvas}
        role="img"
        aria-label={t('pdfPage', { page, pages: pdf.numPages })}
        className="mx-auto bg-white shadow-sm"
      />
      {pdf.numPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            {t('previous')}
          </Button>
          <span className="text-sm">{t('pdfPage', { page, pages: pdf.numPages })}</span>
          <Button
            size="sm"
            variant="outline"
            disabled={page === pdf.numPages}
            onClick={() => setPage(page + 1)}
          >
            {t('next')}
          </Button>
        </div>
      )}
    </div>
  );
}
