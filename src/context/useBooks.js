import { useState, useEffect, useCallback } from 'react';
import { useCookies } from 'react-cookie';

const API_BASE = import.meta.env.DEV
  ? '/api'
  : 'https://books-solaris.sherstde.ru/api';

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
    window.dispatchEvent(
      new CustomEvent('notifications-updated', { detail: { userId } })
    );
    window.dispatchEvent(new Event('storage'));
  } catch {
    // ignore
  }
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

const extractCover = (book) =>
  book?.cover_url || book?.cover || book?.image || book?.image_url || '';

const avOf = (u) => {
  if (!u) return '';
  const raw =
    u.avatar_url ||
    u.avatarUrl ||
    u.avatar ||
    u.photo_url ||
    u.photo ||
    u.image_url ||
    u.image ||
    u.avatar_path ||
    '';
  if (!raw) return '';
  const s = String(raw).trim();
  if (!s) return '';
  if (
    s.startsWith('data:image') ||
    s.startsWith('http://') ||
    s.startsWith('https://') ||
    s.startsWith('blob:')
  )
    return s;
  if (s.startsWith('/')) return `https://books-solaris.sherstde.ru${s}`;
  return `https://books-solaris.sherstde.ru/${s}`;
};

export function useBooks(userId) {
  const [cookies] = useCookies(['sessionId', 'userId']);
  const effectiveUserId = userId || cookies.userId;
  const sessionId = cookies.sessionId;
  const headers = sessionId ? { SessionID: sessionId } : {};

  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadBooks = useCallback(async () => {
    if (!effectiveUserId) {
      setBooks([]);
      return;
    }
    setLoading(true);
    try {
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
        bookMap[b.id] = {
          ...b,
          cover: extractCover(b),
          language: b.language || '',
          genre: b.genre || '',
          description: b.description || '',
          pages: b.pages || '',
          year: b.year || b.release_year || '',
        };
      });

      allShares.forEach((share) => {
        const book = bookMap[share.book_id];
        if (!book) return;

        if (share.giver_id === Number(effectiveUserId)) {
          book.is_taken = true;
          book.given_to_id = share.taker_id;
          const taker = userMap[share.taker_id];
          book.given_to_username = taker
            ? `@${taker.name}`
            : `@user${share.taker_id}`;
          book.given_to_name = taker ? taker.name : '';
          book.given_to_email = taker ? taker.email : '';
          book.given_to_avatar = avOf(taker);
          book.return_date = share.final_date || '';
          book.share_id = share.id;
        }

        if (share.taker_id === Number(effectiveUserId)) {
          book.is_borrowed = true;
          book.borrowed_from_id = share.giver_id;
          const giver = userMap[share.giver_id];
          book.borrowed_from_username = giver
            ? `@${giver.name}`
            : `@user${share.giver_id}`;
          book.borrowed_from_name = giver ? giver.name : '';
          book.borrowed_from_avatar = avOf(giver);
          book.return_date = share.final_date || '';
          book.share_id = share.id;
        }
      });

      const visible = Object.values(bookMap).filter(
        (b) => b.owner_id === Number(effectiveUserId) || b.is_borrowed
      );

      setBooks(visible);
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
    const payload = {
      title: newBook.title || '',
      author: newBook.author || '',
      release_year: Number(newBook.year || newBook.release_year) || 0,
      cover_url: newBook.cover || newBook.cover_url || '',
      language: newBook.language || '',
      genre: newBook.genre || '',
      pages: newBook.pages ? Number(newBook.pages) : undefined,
      description: newBook.description || '',
    };
    try {
      const res = await fetch(`${API_BASE}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(payload),
      });
      if (res.ok) await loadBooks();
    } catch (e) {
      console.error(e);
    }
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

    if (updates.is_taken === false || updates.is_borrowed === false) {
      const shareId = updates.share_id;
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

    const payload = {};
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.author !== undefined) payload.author = updates.author;
    if (updates.year !== undefined)
      payload.release_year = Number(updates.year) || 0;
    if (updates.cover !== undefined) payload.cover_url = updates.cover;
    if (updates.language !== undefined) payload.language = updates.language;
    if (updates.genre !== undefined) payload.genre = updates.genre;
    if (updates.pages !== undefined)
      payload.pages = updates.pages ? Number(updates.pages) : undefined;
    if (updates.description !== undefined)
      payload.description = updates.description;

    if (Object.keys(payload).length > 0) {
      try {
        const res = await fetch(`${API_BASE}/book/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(payload),
        });
        if (res.ok) await loadBooks();
      } catch (e) {
        console.error(e);
      }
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