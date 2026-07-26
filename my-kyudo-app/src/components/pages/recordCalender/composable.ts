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

export const useRecordCalender = (initialMonth?: string) => {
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

  const currentPeriod = computed(() => {
    const date = calendarViewDate.value ? new Date(calendarViewDate.value) : new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  });

  const movePeriod = (offset: number) => {
    const date = new Date(calendarViewDate.value);
    date.setMonth(date.getMonth() + offset);
    calendarViewDate.value = date.toISOString().substring(0, 10);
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

  const fetchMonthSessions = async () => {
    const userId = getUserId();
    if (!userId) {
      return;
    }
    try {
      const res = await fetchRecordsByUserAndMonths(userId, [currentPeriod.value]);
      monthSessions.value = mapRecordItemsToSessions(res.data);
    } catch {
      monthSessions.value = [];
    }
  };

  watch(currentPeriod, () => {
    fetchMonthSessions();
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
