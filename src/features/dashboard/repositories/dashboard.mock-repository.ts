import { addDays, firstOfMonth } from '@/domain/finance/calendar';
import { openings } from '@/domain/finance/demo-openings';
import type { DashboardRepository, DemoReport } from '../types/dashboard.types';

export const dashboardMockRepository: DashboardRepository = {
  getWorkspace({ id, today, currency, jurisdiction }) {
    const opening = openings[id];
    if (!opening || (id === 'beauty-studio' ? 'moldova' : 'pmr') !== jurisdiction) {
      return { accounts: [], reports: [] };
    }
    const keys = ['bank', 'cash', 'reserve'] as const;
    const accounts = keys.flatMap((key) => {
      const amount = opening[key];
      return amount === undefined
        ? []
        : [{ key, companyId: id, currency, openingDate: '2025-01-01', opening: amount }];
    });
    const month = firstOfMonth(today);
    const previous = firstOfMonth(today, -1);
    const reports: DemoReport[] = [
      {
        key: 'cashReview',
        history: [
          { date: month, status: 'notStarted' },
          { date: addDays(month, 1), status: 'draft' },
        ],
      },
      {
        key: 'documentReview',
        history: [
          { date: month, status: 'draft' },
          { date: addDays(month, 3), status: 'review' },
        ],
      },
      {
        key: 'reconciliation',
        history: [
          { date: addDays(previous, 20), status: 'draft' },
          { date: month, status: 'ready' },
        ],
      },
      {
        key: 'financeReview',
        history: [
          { date: addDays(previous, 18), status: 'draft' },
          { date: addDays(previous, 22), status: 'ready' },
          { date: addDays(previous, 25), status: 'sent' },
          { date: month, status: id === 'retail-company' ? 'rejected' : 'accepted' },
        ],
      },
    ];
    return {
      accounts,
      reports: reports.map(({ key, history }) => ({
        key,
        history: history.filter(({ date }) => date <= today),
      })),
      reportingDue: addDays(firstOfMonth(today, 1), id === 'it-studio' ? 3 : 5),
    };
  },
};
