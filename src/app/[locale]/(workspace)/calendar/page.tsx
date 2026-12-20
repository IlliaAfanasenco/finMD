import { ModulePlaceholder } from '@/components/layout/ModulePlaceholder';
import { CalendarRoute } from '@/features/lite-calendar/components/LiteCalendarPage';

export default function Page() {
  return (
    <CalendarRoute>
      <ModulePlaceholder module="calendar" />
    </CalendarRoute>
  );
}
