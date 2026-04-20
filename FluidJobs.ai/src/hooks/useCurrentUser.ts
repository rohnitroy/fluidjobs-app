import { useState, useEffect, useCallback } from 'react';

/**
 * Returns the current logged-in user with profile_picture,
 * and re-reads from storage whenever the profile is updated.
 */
export function useCurrentUser() {
  const readUser = useCallback(() => {
    try {
      // Admin/Recruiter/HR etc use sessionStorage
      const sessionUser = sessionStorage.getItem('fluidjobs_user');
      if (sessionUser) return JSON.parse(sessionUser);
      // SuperAdmin uses localStorage
      const localUser = localStorage.getItem('superadmin');
      if (localUser) return JSON.parse(localUser);
    } catch (_) {}
    return {};
  }, []);

  const [user, setUser] = useState(readUser);

  useEffect(() => {
    // Re-read on storage events (cross-tab) and custom profile-updated events
    const onStorage = () => setUser(readUser());
    const onProfileUpdate = () => setUser(readUser());

    window.addEventListener('storage', onStorage);
    window.addEventListener('profile-updated', onProfileUpdate);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('profile-updated', onProfileUpdate);
    };
  }, [readUser]);

  /** Call this after updating profile picture to trigger re-render */
  const refreshUser = useCallback(() => {
    setUser(readUser());
    window.dispatchEvent(new Event('profile-updated'));
  }, [readUser]);

  const profilePicture: string | null =
    user?.profile_picture || user?.profilePicture || user?.avatar || null;

  return { user, profilePicture, refreshUser };
}
