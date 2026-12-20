import type { FinanceSession } from '@/features/finance/use-finance';
import { DocumentService } from './document-service';
import { publishDocuments } from './document-store';
import { DocumentError, type BusinessDocument, type DocumentScope } from './model';
import { browserDocumentRepository, withDocumentLock } from './storage';

const service = new DocumentService(browserDocumentRepository);

// One authorized, logged upload path for the Pro uploader and Lite receipts.
export async function uploadDocument(
  session: FinanceSession,
  input: {
    file: File;
    scope: DocumentScope;
    previous?: BusinessDocument;
    intent?: 'receipt' | 'review';
    signal: AbortSignal;
    progress: (value: number) => void;
  },
) {
  const { file, scope, previous, intent, signal, progress } = input;
  if (
    !session.workspace.state.registrations.some(
      ({ id, jurisdiction }) => id === scope.registrationId && jurisdiction === scope.jurisdiction,
    )
  )
    throw new DocumentError('ownership');
  const upload = () =>
    service.upload({
      file,
      scope,
      actor: session.actor,
      previous,
      ownerId: session.access.userId,
      intent,
      authorize: () =>
        session.authorize(
          'documents.upload',
          session.target(scope.registrationId, previous?.id, previous?.ownerId),
          'documents.upload',
        ) &&
        (!previous ||
          session.authorize(
            'documents.review',
            session.target(scope.registrationId, previous.id, previous.ownerId),
            'documents.version',
          )),
      signal,
      progress,
    });
  const saved = await (previous ? withDocumentLock(previous.id, upload) : upload());
  session.log('documents.upload', session.target(saved.registrationId, saved.id), saved.id);
  await publishDocuments();
  return saved;
}
