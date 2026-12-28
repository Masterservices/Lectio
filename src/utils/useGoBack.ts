import { useRouter } from 'expo-router';

/** A screen may be opened from a link, with nothing to go back to. */
export function useGoBack(): () => void {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/'));
}
