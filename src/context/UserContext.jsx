import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useCookies } from 'react-cookie';

const UserContext = createContext(null);

const API_BASE = import.meta.env.DEV
  ? '/api'
  : 'https://books-solaris.sherstde.ru/api';

export const sanitizeAvatar = (val) => {
  if (!val) return '';
  if (typeof val === 'object') {
    val = val.url || val.path || val.src || '';
  }
  const s = String(val).trim();
  if (!s) return '';
  if (s.startsWith('blob:')) return '';
  if (
    s.startsWith('data:image') ||
    s.startsWith('http://') ||
    s.startsWith('https://')
  ) {
    return s;
  }
  if (s.startsWith('/')) return `https://books-solaris.sherstde.ru${s}`;
  return `https://books-solaris.sherstde.ru/${s}`;
};

export const extractAvatar = (u) => {
  if (!u) return '';
  const raw =
    u.avatar_url ||
    u.avatarUrl ||
    u.avatar ||
    u.photo_url ||
    u.photoUrl ||
    u.photo ||
    u.image_url ||
    u.image ||
    u.avatar_path ||
    u.profile_photo ||
    u.picture ||
    u.profile?.avatar_url ||
    u.profile?.avatar ||
    '';
  return sanitizeAvatar(raw);
};

const cleanLegacyBlobs = () => {
  try {
    ['profileAvatar', 'userProfile', 'usersCache'].forEach((k) => {
      const val = localStorage.getItem(k);
      if (val && val.includes('blob:')) {
        localStorage.removeItem(k);
      }
    });
  } catch {
    // ignore
  }
};

export function UserProvider({ children }) {
  const [cookies] = useCookies([
    'userId',
    'sessionId',
    'userName',
    'userEmail',
    'userUsername',
  ]);

  const [user, setUser] = useState(() => {
    cleanLegacyBlobs();
    try {
      const saved = localStorage.getItem('userProfile');
      const parsed = saved ? JSON.parse(saved) : {};
      const av = sanitizeAvatar(
        parsed.avatar_url ||
          parsed.avatar ||
          localStorage.getItem('profileAvatar') ||
          ''
      );
      return {
        id: cookies.userId,
        name:
          parsed.name ||
          cookies.userName ||
          localStorage.getItem('profileName') ||
          '',
        email:
          parsed.email ||
          cookies.userEmail ||
          localStorage.getItem('profileEmail') ||
          '',
        username:
          parsed.username ||
          cookies.userUsername ||
          localStorage.getItem('profileUsername') ||
          '',
        avatar: av,
        avatar_url: av,
      };
    } catch {
      return {};
    }
  });

  const updateUser = useCallback((updates = {}) => {
    setUser((prev) => {
      const next = { ...prev, ...updates };
      const av =
        extractAvatar(updates) ||
        sanitizeAvatar(updates.avatar_url || updates.avatar) ||
        sanitizeAvatar(next.avatar_url || next.avatar) ||
        '';
      next.avatar = av;
      next.avatar_url = av;
      try {
        localStorage.setItem('userProfile', JSON.stringify(next));
        if (next.name) localStorage.setItem('profileName', next.name);
        if (next.email) localStorage.setItem('profileEmail', next.email);
        if (next.username)
          localStorage.setItem('profileUsername', next.username);
        if (av) localStorage.setItem('profileAvatar', av);
        else localStorage.removeItem('profileAvatar');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const syncCurrentUser = useCallback(async () => {
    const uid = cookies.userId;
    if (!uid) return;
    const headers = cookies.sessionId
      ? { SessionID: cookies.sessionId }
      : {};

    try {
      const res = await fetch(`${API_BASE}/users`, { headers });
      if (!res.ok) return;

      const data = await res.json();
      const list = Array.isArray(data)
        ? data
        : data.users || data.results || [];
      try {
        localStorage.setItem('usersCache', JSON.stringify(list));
      } catch {
        // ignore
      }

      const me = list.find(
        (u) => String(u.id ?? u.user_id ?? u.userId) === String(uid)
      );
      if (!me) return;

      const av = extractAvatar(me);
      updateUser({
        id: me.id ?? me.user_id ?? uid,
        name:
          me.name ||
          me.user_name ||
          cookies.userName ||
          localStorage.getItem('profileName') ||
          '',
        email:
          me.email ||
          cookies.userEmail ||
          localStorage.getItem('profileEmail') ||
          '',
        username:
          me.username ||
          me.login ||
          me.name ||
          cookies.userUsername ||
          localStorage.getItem('profileUsername') ||
          '',
        ...(av ? { avatar: av, avatar_url: av } : {}),
      });
    } catch {
      // ignore
    }
  }, [cookies.userId, cookies.sessionId, updateUser]);

  useEffect(() => {
    syncCurrentUser();
    const onFocus = () => syncCurrentUser();
    const onUpdated = () => syncCurrentUser();
    window.addEventListener('focus', onFocus);
    window.addEventListener('user-updated', onUpdated);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('user-updated', onUpdated);
    };
  }, [syncCurrentUser]);

  return (
    <UserContext.Provider value={{ user, updateUser, syncCurrentUser }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error('useUser must be used within UserProvider');
  return ctx;
}