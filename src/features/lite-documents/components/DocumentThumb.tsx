'use client';

import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import type { BusinessDocument } from '@/features/documents/model';
import { browserDocumentRepository } from '@/features/documents/storage';

// Callers pass documents from the session, which already holds only readable ones.
export function DocumentThumb({ document }: { document: BusinessDocument }) {
  const version = document.versions.at(-1);
  const id = version?.mediaType.startsWith('image/') ? version.id : undefined;
  const [image, setImage] = useState<{ id: string; url: string }>();
  useEffect(() => {
    if (!id) return;
    let active = true;
    let url: string | undefined;
    void browserDocumentRepository
      .read(id)
      .then((file) => {
        if (!active || !file) return;
        url = URL.createObjectURL(file);
        setImage({ id, url });
      })
      .catch(() => {});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return (
    <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">
      {image && image.id === id ? (
        // A local object URL cannot go through the Next image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image.url} alt="" className="size-full object-cover" />
      ) : (
        <FileText aria-hidden="true" className="size-5" />
      )}
    </span>
  );
}
