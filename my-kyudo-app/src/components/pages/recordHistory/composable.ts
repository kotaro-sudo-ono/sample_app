import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import {
  fetchMonthlySummaryByUser,
  fetchRecordsByUserAndMonths,
  type MonthlySummary,
  type RecordItem,
} from '@/API/record/recordApi';
import { authStore } from '@/store/auth';
import { notificationStore } from '@/store/notification';
import { apiCallWithErrorHandling } from '@/shared/utils/apiCall';
import { gsap } from 'gsap';

type View = 'summary' | 'calendar';

type PeriodOption = {
  label: string;
  value: number;
};

const HIT_RATE_BAR_ANIMATION_DURATION = 0.3;

export const useRecordHistory = () => {
  const view = ref<View>('summary');
  const selectedMonth = ref<string>('');
  const monthlySummaries = ref<MonthlySummary[]>([]);
  const selectedMonthRecords = ref<RecordItem[]>([]);
  const loading = ref(false);
  const errorMessage = ref('');

  const animatedHitRates = ref<Record<string, number>>({});
  const hitRateTweenTargets = new Map<string, { value: number }>();

  const getHitRateTweenTarget = (month: string): { value: number } => {
    const existingTweenTarget = hitRateTweenTargets.get(month);
    if (existingTweenTarget) {
      return existingTweenTarget;
    }
    const createdTweenTarget = { value: 0 };
    hitRateTweenTargets.set(month, createdTweenTarget);
    return createdTweenTarget;
  };

  const periodOptions: PeriodOption[] = [
    { label: '直近3ヶ月', value: 3 },
    { label: '直近6ヶ月', value: 6 },
    { label: '直近12ヶ月', value: 12 },
  ];
  const selectedPeriod = ref(3);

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

  const fetchSummary = async () => {
    const userId = getUserId();
    if (!userId) {
      errorMessage.value = 'ログインしてください';
      return;
    }
    loading.value = true;
    try {
      const months = generateMonthList(selectedPeriod.value);
      const res = await apiCallWithErrorHandling(fetchMonthlySummaryByUser, [userId, months]);
      monthlySummaries.value = res.data;
    } finally {
      loading.value = false;
    }
  };

  const formatMonth = (month: string): string => {
    const [year, mon] = month.split('-');
    return `${year}年${parseInt(mon)}月`;
  };

  const formatHitRate = (hitRate: number): string => {
    return `${Math.round(hitRate * 100)}%`;
  };

  const hitPointsForSelectedMonth = computed(() => {
    return selectedMonthRecords.value
      .flatMap((record) => record.arrows)
      .filter((arrow) => arrow.hit && arrow.positionX != null && arrow.positionY != null)
      .map((arrow) => ({ x: arrow.positionX!, y: arrow.positionY!, arrowNumber: arrow.arrowNumber }));
  });

  const selectedMonthStats = computed(() => {
    // カレンダーでサマリーの期間外の月にも移動できるため、取得した記録から集計する
    const hitCount = selectedMonthRecords.value.reduce((sum, record) => sum + record.hitCount, 0);
    const totalShots = selectedMonthRecords.value.reduce((sum, record) => sum + record.totalShots, 0);
    return { hitCount, totalShots, hitRate: totalShots > 0 ? hitCount / totalShots : 0 };
  });

  let latestRecordsRequestId = 0;

  const showMonth = async (month: string) => {
    selectedMonth.value = month;
    selectedMonthRecords.value = [];
    const requestId = ++latestRecordsRequestId;
    const userId = getUserId();
    if (!userId) {
      return;
    }
    try {
      const res = await apiCallWithErrorHandling(fetchRecordsByUserAndMonths, [userId, [month]], {
        // 別の月に切り替えたあとは、前の月の取得エラーを通知しない
        shouldNotifyError: () => requestId === latestRecordsRequestId,
      });
      if (requestId === latestRecordsRequestId) {
        selectedMonthRecords.value = res.data;
      }
    } catch {
      // 必要なエラー通知は apiCallWithErrorHandling で表示済み
    }
  };

  const onMonthClick = (month: string) => {
    view.value = 'calendar';
    showMonth(month);
  };

  const backToSummary = () => {
    view.value = 'summary';
    selectedMonth.value = '';
  };

  watch(monthlySummaries, (summaries) => {
    summaries.forEach((summary) => {
      const tweenTarget = getHitRateTweenTarget(summary.month);
      gsap.to(tweenTarget, {
        value: summary.hitRate * 100,
        duration: HIT_RATE_BAR_ANIMATION_DURATION,
        ease: 'power2.out',
        onUpdate: () => {
          animatedHitRates.value = {
            ...animatedHitRates.value,
            [summary.month]: tweenTarget.value,
          };
        },
      });
    });
  });

  onMounted(() => {
    fetchSummary();
  });

  onBeforeUnmount(() => {
    hitRateTweenTargets.forEach((tweenTarget) => {
      gsap.killTweensOf(tweenTarget);
    });
  });

  return {
    view,
    selectedMonth,
    monthlySummaries,
    loading,
    errorMessage,
    periodOptions,
    selectedPeriod,
    hitPointsForSelectedMonth,
    selectedMonthStats,
    fetchSummary,
    formatMonth,
    formatHitRate,
    onMonthClick,
    showMonth,
    backToSummary,
    animatedHitRates,
  };
};
