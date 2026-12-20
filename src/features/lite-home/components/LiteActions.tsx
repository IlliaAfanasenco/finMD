import { ArrowDownLeft, ArrowUpRight, Camera, Receipt } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { DocumentUploadDialog } from '@/features/documents/components/DocumentUploadDialog';
import { useFinance } from '@/features/finance/use-finance';
import { QuickActions } from '@/features/quick-actions/components/QuickActions';

const records = [
  { kind: 'income', icon: ArrowDownLeft, needsAccount: true },
  { kind: 'expense', icon: ArrowUpRight, needsAccount: true },
  { kind: 'invoice', icon: Receipt, needsAccount: false },
] as const;
const layout =
  'h-full min-h-20 w-full flex-col gap-1.5 px-2 py-3 text-center [&_svg]:size-5 [&_svg]:text-primary';

export function LiteActions({
  registrationId,
  hasAccount,
}: {
  registrationId: string;
  hasAccount: boolean;
}) {
  const t = useTranslations('LiteHome');
  const session = useFinance();
  const create = session.canInCompany('finance.create');
  const upload = session.canInCompany('documents.upload');
  if (!create && !upload) return null;
  return (
    <section aria-labelledby="lite-actions" className="grid gap-2">
      <h2 id="lite-actions" className="text-section font-semibold tracking-tight">
        {t('actions')}
      </h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {create &&
          records
            .filter(({ needsAccount }) => hasAccount || !needsAccount)
            .map(({ kind, icon: Icon }) => (
              <li key={kind}>
                <QuickActions
                  key={registrationId}
                  initialKind={kind}
                  registrationId={registrationId}
                  trigger={
                    <Button variant="outline" className={layout}>
                      <Icon aria-hidden="true" />
                      {t(kind)}
                    </Button>
                  }
                />
              </li>
            ))}
        {upload && (
          <li>
            <DocumentUploadDialog
              key={registrationId}
              intent="receipt"
              registrationId={registrationId}
              trigger={
                <Button variant="outline" className={layout}>
                  <Camera aria-hidden="true" />
                  {t('receipt')}
                </Button>
              }
            />
          </li>
        )}
      </ul>
    </section>
  );
}
