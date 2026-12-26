import { useState, useEffect, useCallback } from 'react';
import { useCookies } from 'react-cookie';

const API_BASE = import.meta.env.DEV
  ? '/api'
  : 'https://books-solaris.sherstde.ru/api';

const COVERS_KEY = 'bookCovers';

// ===== УВЕДОМЛЕНИЯ =====
const readRaw = (key) => {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const readNotifications = (userId) => {
  if (!userId && userId !== 0) return [];
  return readRaw(`notifications_${userId}`);
};

export const writeNotifications = (userId, list) => {
  if (!userId && userId !== 0) return;
  try {
    localStorage.setItem(`notifications_${userId}`, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent('notifications-updated', { detail: { userId } }));
    window.dispatchEvent(new Event('storage'));
  } catch {}
};

export const markNotificationRead = (userId, notificationId) => {
  const list = readNotifications(userId);
  const next = list.map((n) =>
    String(n.id) === String(notificationId) ? { ...n, read: true } : n
  );
  writeNotifications(userId, next);
  return next;
};

export const markAllNotificationsRead = (userId) => {
  const list = readNotifications(userId);
  const next = list.map((n) => ({ ...n, read: true }));
  writeNotifications(userId, next);
  return next;
};

export const removeBookNotifications = (userId, bookId) => {
  const list = readNotifications(userId);
  const next = list.filter((n) => String(n.bookId) !== String(bookId));
  if (next.length !== list.length) writeNotifications(userId, next);
};

export function syncGivenBooks() {
  return false;
}

// ===== КЭШ ОБЛОЖЕК =====
const readCoverCache = () => {
  try {
    const raw = localStorage.getItem(COVERS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeCoverCache = (cache) => {
  try {
    localStorage.setItem(COVERS_KEY, JSON.stringify(cache));
  } catch {}
};

const titleKey = (title, author) =>
  `${String(title || '').trim().toLowerCase()}__${String(author || '').trim().toLowerCase()}`;

const extractCoverFromBook = (b) =>
  b?.cover || b?.image || b?.cover_url || b?.image_url || '';

// Собираем обложки из старых localStorage-записей books_* и books_all
const collectLegacyCovers = () => {
  const cache = readCoverCache();
  let changed = false;

  const scanList = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach((b) => {
      if (!b || typeof b !== 'object') return;
      const cover = extractCoverFromBook(b);
      if (!cover) return;
      if (b.id != null && cache[String(b.id)] !== cover) {
        cache[String(b.id)] = cover;
        changed = true;
      }
      const tk = titleKey(b.title, b.author);
      if (b.title && cache[tk] !== cover) {
        cache[tk] = cover;
        changed = true;
      }
    });
  };

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.startsWith('books_') || k === 'books_all') {
        scanList(readRaw(k));
      }
    }
  } catch {}

  if (changed) writeCoverCache(cache);
  return cache;
};

const resolveCover = (book, cache) => {
  const direct = extractCoverFromBook(book);
  if (direct) return direct;
  if (book?.id != null && cache[String(book.id)]) return cache[String(book.id)];
  const tk = titleKey(book?.title, book?.author);
  if (book?.title && cache[tk]) return cache[tk];
  return '';
};

// ===== Создание уведомлений о взятых книгах =====
const syncBorrowedNotifications = (books, uid) => {
  if (!uid) return;
  const borrowed = books.filter(
    (b) => b.is_borrowed && String(b.borrowed_from_id ?? '') !== String(uid)
  );
  const notifs = readNotifications(uid);
  let changed = false;

  borrowed.forEach((b) => {
    const exists = notifs.some(
      (n) => String(n.bookId) === String(b.id) && n.type === 'received'
    );
    if (!exists) {
      notifs.unshift({
        id: Date.now() + Math.floor(Math.random() * 1000),
        type: 'received',
        bookId: b.id,
        bookTitle: b.title || 'Без названия',
        bookAuthor: b.author || '',
        bookCover: b.cover || '',
        giverId: b.borrowed_from_id,
        giverName:
          b.borrowed_from_username ||
          b.borrowed_from_name ||
          (b.borrowed_from_id != null ? `@user${b.borrowed_from_id}` : 'Пользователь'),
        returnDate: b.return_date || '',
        createdAt: Date.now(),
        read: false,
      });
      changed = true;
    }
  });

  const next = notifs.filter((n) => {
    if (n.type === 'received') {
      const book = books.find((b) => String(b.id) === String(n.bookId));
      if (!book || !book.is_borrowed) {
        changed = true;
        return false;
      }
    }
    return true;
  });

  if (changed) writeNotifications(uid, next);
};

// ===== ОСНОВНОЙ ХУК =====
export function useBooks(userId) {
  const [cookies] = useCookies(['sessionId', 'userId', 'userName', 'userUsername', 'userEmail']);
  const effectiveUserId = userId || cookies.userId;
  const sessionId = cookies.sessionId;

  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(false);

  const headers = sessionId ? { SessionID: sessionId } : {};

  const loadBooks = useCallback(async () => {
    if (!effectiveUserId) {
      setBooks([]);
      return;
    }
    setLoading(true);

    try {
      const coverCache = collectLegacyCovers();

      const [booksRes, sharesRes, usersRes] = await Promise.all([
        fetch(`${API_BASE}/books`, { headers }),
        fetch(`${API_BASE}/shares`, { headers }),
        fetch(`${API_BASE}/users`, { headers }),
      ]);

      const booksData = booksRes.ok ? await booksRes.json() : { books: [] };
      const sharesData = sharesRes.ok ? await sharesRes.json() : { shares: [] };
      const usersData = usersRes.ok ? await usersRes.json() : { users: [] };

      const allBooks = booksData.books || booksData.book || [];
      const allShares = sharesData.shares || [];
      const allUsers = usersData.users || [];

      const userMap = {};
      allUsers.forEach((u) => {
        userMap[u.id] = u;
      });

      const bookMap = {};
      allBooks.forEach((b) => {
        const cover = resolveCover(b, coverCache);
        if (cover) {
          coverCache[String(b.id)] = cover;
          coverCache[titleKey(b.title, b.author)] = cover;
        }
        bookMap[b.id] = { ...b, cover };
      });

      allShares.forEach((share) => {
        const book = bookMap[share.book_id];
        if (!book) return;

        if (share.giver_id === Number(effectiveUserId)) {
          book.is_taken = true;
          book.given_to_id = share.taker_id;
          const taker = userMap[share.taker_id];
          book.given_to_username = taker ? `@${taker.name}` : `@user${share.taker_id}`;
          book.given_to_name = taker ? taker.name : '';
          book.given_to_email = taker ? taker.email : '';
          book.return_date = share.final_date || '';
          book.share_id = share.id;
        }

        if (share.taker_id === Number(effectiveUserId)) {
          book.is_borrowed = true;
          book.borrowed_from_id = share.giver_id;
          const giver = userMap[share.giver_id];
          book.borrowed_from_username = giver ? `@${giver.name}` : `@user${share.giver_id}`;
          book.borrowed_from_name = giver ? giver.name : '';
          book.return_date = share.final_date || '';
          book.share_id = share.id;
        }
      });

      writeCoverCache(coverCache);

      const visible = Object.values(bookMap).filter(
        (b) => b.owner_id === Number(effectiveUserId) || b.is_borrowed
      );

      setBooks(visible);
      syncBorrowedNotifications(visible, effectiveUserId);
    } catch (e) {
      console.error('Ошибка загрузки книг:', e);
    } finally {
      setLoading(false);
    }
  }, [effectiveUserId, sessionId]);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  useEffect(() => {
    if (!effectiveUserId) return;
    const timer = setInterval(loadBooks, 30000);
    const onFocus = () => loadBooks();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadBooks, effectiveUserId]);

  const handleAddBook = async (newBook) => {
    const cover = extractCoverFromBook(newBook);

    const basePayload = {
      title: newBook.title || '',
      author: newBook.author || '',
      release_year: Number(newBook.year || newBook.release_year) || 0,
    };

    let saved = null;
    try {
      let res = await fetch(`${API_BASE}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ ...basePayload, cover, image: cover }),
      });

      if (!res.ok) {
        // Если бэкенд не принимает поле cover — отправляем без него
        res = await fetch(`${API_BASE}/book`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(basePayload),
        });
      }

      if (res.ok) {
        saved = await res.json().catch(() => null);
      }
    } catch (e) {
      console.error(e);
    }

    const cache = readCoverCache();
    if (cover) {
      if (saved?.id != null) cache[String(saved.id)] = cover;
      cache[titleKey(basePayload.title, basePayload.author)] = cover;
      writeCoverCache(cache);
    }

    await loadBooks();
  };

  const handleDeleteBook = async (id) => {
    if (!window.confirm('Вы уверены, что хотите удалить эту книгу?')) return;
    try {
      const res = await fetch(`${API_BASE}/book/${id}`, {
        method: 'DELETE',
        headers,
      });
      if (res.ok) await loadBooks();
    } catch (e) {
      console.error(e);
    }
  };

  const handleUpdateBook = async (id, updates = {}) => {
    const book = books.find((b) => String(b.id) === String(id));

    // Сохраняем новую обложку, если её меняли
    if (updates.cover || updates.image) {
      const cover = extractCoverFromBook(updates);
      const cache = readCoverCache();
      cache[String(id)] = cover;
      if (book?.title) {
        cache[titleKey(updates.title || book.title, updates.author || book.author)] = cover;
      }
      writeCoverCache(cache);
    }

    // Отдача книги
    if (updates.is_taken === true && updates.given_to_id) {
      try {
        const res = await fetch(`${API_BASE}/share`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            book_id: Number(id),
            taker_id: Number(updates.given_to_id),
            final_date: updates.return_date || null,
          }),
        });
        if (res.ok) await loadBooks();
      } catch (e) {
        console.error(e);
      }
      return;
    }

    // Возврат книги
    if (updates.is_taken === false || updates.is_borrowed === false) {
      const shareId = updates.share_id || book?.share_id;
      if (shareId) {
        try {
          const res = await fetch(`${API_BASE}/return`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({ share_id: Number(shareId) }),
          });
          if (res.ok) await loadBooks();
        } catch (e) {
          console.error(e);
        }
      }
      return;
    }
  };

  return {
    books,
    loading,
    handleAddBook,
    handleDeleteBook,
    handleUpdateBook,
    refreshBooks: loadBooks,
  };
}