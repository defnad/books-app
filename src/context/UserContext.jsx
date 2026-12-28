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

  // мёртвые blob-ссылки — отбрасываем
  if (s.startsWith('blob:')) return '';

  // готовый data-URL
  if (s.startsWith('data:image')) return s;

  // полный URL
  if (s.startsWith('http://') || s.startsWith('https://')) return s;

  // сырой base64 (JPEG/PNG/GIF/WEBP)
  if (s.length > 100) {
    if (s.startsWith('/9j/')) return `data:image/jpeg;base64,${s}`;
    if (s.startsWith('iVBOR')) return `data:image/png;base64,${s}`;
    if (s.startsWith('R0lGOD')) return `data:image/gif;base64,${s}`;
    if (s.startsWith('UklGR')) return `data:image/webp;base64,${s}`;
  }

  // относительный путь
  if (s.startsWith('/')) return `https://books-solaris.sherstde.ru${s}`;
  return `https://books-solaris.sherstde.ru/${s}`;
};

export const extractAvatar = (u) => {
  if (!u || typeof u !== 'object') return '';

  const isAvatarString = (s) => {
    if (typeof s !== 'string') return false;
    const t = s.trim();
    if (!t) return false;
    if (t.startsWith('data:image')) return true;
    if (t.startsWith('http://') || t.startsWith('https://')) return true;
    if (t.startsWith('/9j/') || t.startsWith('iVBOR') || t.startsWith('R0lGOD') || t.startsWith('UklGR')) return true;
    if (t.startsWith('/')) return true;
    return false;
  };

  const seen = new Set();

  const scan = (obj, depth = 0) => {
    if (!obj || depth > 4) return '';
    if (typeof obj === 'string') return isAvatarString(obj) ? obj : '';
    if (Array.isArray(obj)) {
      for (const item of obj) {
        const res = scan(item, depth + 1);
        if (res) return res;
      }
      return '';
    }
    if (typeof obj === 'object') {
      if (seen.has(obj)) return '';
      seen.add(obj);

      // 1. Сначала ищем data:image в любом поле (самый надёжный вариант)
      for (const val of Object.values(obj)) {
        if (typeof val === 'string' && val.startsWith('data:image')) {
          return val;
        }
      }

      // 2. Поля с "аватарными" названиями
      const preferredKeys = [
        'avatar_url',
        'avatarUrl',
        'avatar',
        'avatar_base64',
        'avatarBase64',
        'photo_url',
        'photoUrl',
        'photo',
        'profile_pic',
        'profilePic',
        'image_url',
        'imageUrl',
        'image',
        'picture',
        'avatar_path',
        'profile_photo',
      ];

      for (const k of preferredKeys) {
        if (obj[k]) {
          const res = scan(obj[k], depth + 1);
          if (res) return res;
        }
      }

      // 3. Остальные поля (вложенные объекты)
      for (const k of Object.keys(obj)) {
        if (preferredKeys.includes(k)) continue;
        const val = obj[k];
        if (typeof val === 'string' && isAvatarString(val)) return val;
        if (val && typeof val === 'object') {
          const res = scan(val, depth + 1);
          if (res) return res;
        }
      }
    }
    return '';
  };

  return sanitizeAvatar(scan(u));
};

const cleanLegacyBlobs = () => {
  try {
    // Чистим одиночные ключи с blob:
    ['profileAvatar', 'userProfile'].forEach((k) => {
      const val = localStorage.getItem(k);
      if (val && val.includes('blob:')) {
        localStorage.removeItem(k);
      }
    });

    // В usersCache заменяем blob:-значения на пустые строки, не удаляя весь кэш
    const raw = localStorage.getItem('usersCache');
    if (raw && raw.includes('blob:')) {
      try {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          const cleaned = list.map((u) => {
            if (!u || typeof u !== 'object') return u;
            const next = { ...u };
            ['avatar', 'avatar_url', 'photo', 'image', 'photo_url', 'image_url'].forEach((f) => {
              if (typeof next[f] === 'string' && next[f].startsWith('blob:')) {
                next[f] = '';
              }
            });
            return next;
          });
          localStorage.setItem('usersCache', JSON.stringify(cleaned));
        }
      } catch {
        localStorage.removeItem('usersCache');
      }
    }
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
        extractAvatar(parsed) ||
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