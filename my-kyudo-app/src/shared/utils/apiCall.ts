import axios from 'axios';
import { notificationStore } from '@/store/notification';

const DEFAULT_ERROR_MESSAGES: Record<number, string> = {
  401: 'ログインしてください',
  403: '権限がありません',
  404: 'データが見つかりません',
};

export const apiCallWithErrorHandling = async <TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
  args: TArgs,
  options?: {
    successMessage?: string;
    errorMessages?: Record<number, string>;
    shouldNotifyError?: () => boolean;
  },
): Promise<TResult> => {
  try {
    const result = await fn(...args);
    if (options?.successMessage) {
      notificationStore().show(options.successMessage, 'success');
    }
    return result;
  } catch (error) {
    if (options?.shouldNotifyError && !options.shouldNotifyError()) {
      throw error;
    }
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const merged = { ...DEFAULT_ERROR_MESSAGES, ...options?.errorMessages };
      const message =
        (status !== undefined ? merged[status] : undefined) ??
        (status !== undefined && status >= 500
          ? 'サーバーエラーが発生しました'
          : '通信エラーが発生しました');
      notificationStore().show(message);
    } else {
      notificationStore().show('予期しないエラーが発生しました');
    }
    throw error;
  }
};
