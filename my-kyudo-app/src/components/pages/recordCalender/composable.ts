import { ref, computed, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { fetchRecordsByUserAndMonths } from '@/API/record/recordApi';
import { mapRecordItemsToSessions, type PracticeSession } from '@/store/practice';
import { authStore } from '@/store/auth';
import type { CalendarTimestamp } from 'vuetify/lib/labs/VCalendar/types.mjs';

const extractJSTDate = (isoString: string): string => {
  const date = new Date(isoString);
  const jstDate = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return jstDate.toISOString().substring(0, 10);
};

export const useRecordCalender = (initialMonth?: string, onMonthChange?: (month: string) => void) => {
  const router = useRouter();

  const type = 'month' as const;
  const mode = ref<'stack' | 'column'>('stack');

  const nowJSTDate = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().substring(0, 10);
  const initialDate = initialMonth ? `${initialMonth}-01` : nowJSTDate;
  const calendarViewDate = ref<string>(initialDate);
  const selectedDate = ref<string | undefined>(undefined);

  const monthSessions = ref<PracticeSession[]>([]);

  const showDialog = computed(() => selectedDate.value !== undefined);

  const calendarEvents = computed(() => {
    const dateMap = new Map<string, { hits: number; arrows: number }>();
    monthSessions.value.forEach((session) => {
      const date = extractJSTDate(session.date);
      const existing = dateMap.get(date) ?? { hits: 0, arrows: 0 };
      dateMap.set(date, {
        hits: existing.hits + session.totalHits,
        arrows: existing.arrows + session.totalArrows,
      });
    });
    return Array.from(dateMap.entries()).map(([date, { hits, arrows }]) => {
      const rate = arrows > 0 ? Math.round((hits / arrows) * 100) : 0;
      return {
        title: `${rate}%`,
        start: date,
        end: date,
        color: rate >= 70 ? 'green' : rate >= 50 ? 'orange' : 'red',
      };
    });
  });

  const selectedSessions = computed<PracticeSession[]>(() => {
    if (!selectedDate.value) {
      return [];
    }
    return monthSessions.value.filter((session) => extractJSTDate(session.date) === selectedDate.value);
  });

  // Date に変換すると端末のタイムゾーンで月がずれるため、日付文字列(YYYY-MM-DD)から取り出す
  const currentPeriod = computed(() => calendarViewDate.value.substring(0, 7));

  const movePeriod = (offset: number) => {
    const [year, month] = currentPeriod.value.split('-').map(Number);
    calendarViewDate.value = new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().substring(0, 10);
  };

  const onDateClick = (_event: Event, timestamp: CalendarTimestamp) => {
    if (selectedDate.value === timestamp.date) {
      selectedDate.value = undefined;
    } else {
      selectedDate.value = timestamp.date;
    }
  };

  const clearSelectDate = () => {
    selectedDate.value = undefined;
  };

  const navigateToEdit = (session: PracticeSession) => {
    router.push({ name: 'recordHits', query: { sessionId: session.id } });
  };

  const formatAccuracy = (session: PracticeSession) => {
    if (session.totalArrows === 0) {
      return '0.0';
    }
    return ((session.totalHits / session.totalArrows) * 100).toFixed(1);
  };

  const getUserId = (): string | null => {
    const auth = authStore();
    const token = auth.token;
    if (!token) {
      return null;
    }
    try {
      const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const payload = JSON.parse(atob(padded));
      return payload.sub ?? null;
    } catch {
      return null;
    }
  };

  let latestRequestId = 0;

  const fetchMonthSessions = async () => {
    const userId = getUserId();
    if (!userId) {
      return;
    }
    const requestId = ++latestRequestId;
    try {
      const res = await fetchRecordsByUserAndMonths(userId, [currentPeriod.value]);
      if (requestId === latestRequestId) {
        monthSessions.value = mapRecordItemsToSessions(res.data);
      }
    } catch {
      if (requestId === latestRequestId) {
        monthSessions.value = [];
      }
    }
  };

  watch(currentPeriod, (month) => {
    fetchMonthSessions();
    onMonthChange?.(month);
  });

  onMounted(() => {
    fetchMonthSessions();
  });

  return {
    type,
    mode,
    calendarViewDate,
    selectedDate,
    showDialog,
    calendarEvents,
    selectedSessions,
    currentPeriod,
    movePeriod,
    onDateClick,
    clearSelectDate,
    formatAccuracy,
    navigateToEdit,
  };
};
