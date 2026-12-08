import { ref, computed, watch, type Ref } from 'vue';
import { mapRecordItemsToSessions, type PracticeSession } from '@/store/practice';
import { authStore } from '@/store/auth';
import { notificationStore } from '@/store/notification';
import { fetchAiCoachAdvice } from '@/API/ai/aiSummaryApi';
import { fetchRecordsByUserAndMonths } from '@/API/record/recordApi';

const RECENT_MONTHS = 6;

export const useAiCoachDialog = (open: Ref<boolean>) => {
  const isLoading = ref(false);
  const isSessionsLoading = ref(false);
  const adviceText = ref('');
  const errorMessage = ref('');
  const selectedSessionIds = ref<string[]>([]);
  const sessions = ref<PracticeSession[]>([]);

  const allSessions = computed(() =>
    [...sessions.value].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    )
  );

  const selectedSessions = computed(() =>
    allSessions.value.filter((session) => selectedSessionIds.value.includes(session.id))
  );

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

  const generateMonthList = (months: number): string[] => {
    const result: string[] = [];
    const now = new Date();
    for (let i = 0; i < months; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      result.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return result;
  };

  let latestRequestId = 0;

  const fetchSessions = async () => {
    const userId = getUserId();
    if (!userId) {
      return;
    }
    const requestId = ++latestRequestId;
    isSessionsLoading.value = true;
    try {
      const res = await fetchRecordsByUserAndMonths(userId, generateMonthList(RECENT_MONTHS));
      if (requestId === latestRequestId) {
        sessions.value = mapRecordItemsToSessions(res.data);
      }
    } catch {
      if (requestId === latestRequestId) {
        sessions.value = [];
        notificationStore().show('練習記録の取得に失敗しました。');
      }
    } finally {
      if (requestId === latestRequestId) {
        isSessionsLoading.value = false;
      }
    }
  };

  const toggleSession = (id: string) => {
    const index = selectedSessionIds.value.indexOf(id);
    if (index === -1) {
      selectedSessionIds.value.push(id);
    } else {
      selectedSessionIds.value.splice(index, 1);
    }
  };

  const handleAnalyze = async () => {
    isLoading.value = true;
    errorMessage.value = '';
    adviceText.value = '';
    try {
      adviceText.value = await fetchAiCoachAdvice(selectedSessions.value);
    } catch (error) {
      const message = error instanceof Error ? error.message : '分析中にエラーが発生しました。';
      errorMessage.value = message;
      notificationStore().show(message);
    } finally {
      isLoading.value = false;
    }
  };

  const handleReAnalyze = async () => {
    adviceText.value = '';
    await handleAnalyze();
  };

  watch(open, (newValue) => {
    if (newValue) {
      selectedSessionIds.value = [];
      adviceText.value = '';
      errorMessage.value = '';
      fetchSessions();
    }
  });

  return {
    isLoading,
    isSessionsLoading,
    adviceText,
    errorMessage,
    selectedSessionIds,
    allSessions,
    selectedSessions,
    toggleSession,
    handleAnalyze,
    handleReAnalyze,
  };
};
