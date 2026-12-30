import { useState, useEffect, useCallback } from 'react';
import { useCookies } from 'react-cookie';
import { extractAvatar } from './UserContext';

const API_BASE = import.meta.env.DEV
  ? '/api'
  : 'https://books-solaris.sherstde.ru/api';

const REQUESTS_KEY = 'bookRequests';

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
  if (!userId && userId !== 0) return;
  const list = readNotifications(userId);
  const next = list.filter((n) => String(n.bookId) !== String(bookId));
  if (next.length !== list.length) writeNotifications(userId, next);
};

// ==== ЛОКАЛЬНЫЕ ЗАПРОСЫ (для совместимости) ====
export const readRequests = () => readRaw(REQUESTS_KEY);

export const writeRequests = (list) => {
  try {
    localStorage.setItem(REQUESTS_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event('requests-updated'));
    window.dispatchEvent(new Event('storage'));
  } catch {
    // ignore
  }
};

export const createBookRequest = (data) => {
  const requests = readRequests();
  const id = Date.now() + Math.floor(Math.random() * 1000);
  const request = {
    id,
    bookId: data.bookId,
    bookTitle: data.bookTitle || '',
    bookAuthor: data.bookAuthor || '',
    bookCover: data.bookCover || '',
    ownerId: data.ownerId,
    ownerName: data.ownerName || '',
    ownerUsername: data.ownerUsername || '',
    ownerAvatar: data.ownerAvatar || '',
    requesterId: data.requesterId,
    requesterName: data.requesterName || '',
    requesterUsername: data.requesterUsername || '',
    requesterAvatar: data.requesterAvatar || '',
    returnDate: data.returnDate || '',
    status: 'pending',
    createdAt: Date.now(),
  };
  writeRequests([...requests, request]);

  const ownerNotifs = readNotifications(data.ownerId);
  ownerNotifs.unshift({
    id: Date.now() + Math.floor(Math.random() * 1000),
    type: 'request',
    requestId: id,
    bookId: data.bookId,
    bookTitle: data.bookTitle || '',
    bookAuthor: data.bookAuthor || '',
    bookCover: data.bookCover || '',
    requesterId: data.requesterId,
    requesterName: data.requesterName || data.requesterUsername || '',
    requesterAvatar: data.requesterAvatar || '',
    returnDate: data.returnDate || '',
    createdAt: Date.now(),
    read: false,
  });
  writeNotifications(data.ownerId, ownerNotifs);

  return request;
};

export const respondToRequest = (requestId, accept) => {
  const requests = readRequests();
  const req = requests.find((r) => String(r.id) === String(requestId));
  if (!req) return null;

  const next = requests.map((r) =>
    String(r.id) === String(requestId)
      ? { ...r, status: accept ? 'accepted' : 'denied', respondedAt: Date.now() }
      : r
  );
  writeRequests(next);

  const requesterNotifs = readNotifications(req.requesterId);
  requesterNotifs.unshift({
    id: Date.now() + Math.floor(Math.random() * 1000),
    type: accept ? 'request-accepted' : 'request-denied',
    requestId: req.id,
    bookId: req.bookId,
    bookTitle: req.bookTitle,
    bookAuthor: req.bookAuthor,
    bookCover: req.bookCover,
    ownerId: req.ownerId,
    ownerName: req.ownerName || req.ownerUsername,
    returnDate: req.returnDate,
    createdAt: Date.now(),
    read: false,
  });
  writeNotifications(req.requesterId, requesterNotifs);

  return next.find((r) => String(r.id) === String(requestId));
};

export const respondToBookRequest = async (request, accept, sessionId) => {
  if (!request) return;
  respondToRequest(request.id, accept);

  if (accept) {
    try {
      await fetch(`${API_BASE}/share`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionId ? { SessionID: sessionId } : {}),
        },
        body: JSON.stringify({
          book_id: Number(request.bookId),
          taker_id: Number(request.requesterId),
          final_date: request.returnDate || null,
        }),
      });
      window.dispatchEvent(new Event('books-updated'));
      window.dispatchEvent(new Event('requests-updated'));
    } catch (e) {
      console.error('Не удалось создать /share:', e);
    }
  }
};

// ===== ЗАПРОСЫ НА КНИГИ (API) =====

export const fetchBookRequests = async (sessionId, direction) => {
  const qs = direction ? `?direction=${direction}` : '';
  const res = await fetch(`${API_BASE}/requests${qs}`, {
    headers: sessionId ? { SessionID: sessionId } : {},
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : data.requests || data.results || [];
};

export const createBookRequestApi = async (sessionId, bookId, finalDate) => {
  const res = await fetch(`${API_BASE}/request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(sessionId ? { SessionID: sessionId } : {}),
    },
    body: JSON.stringify({
      book_id: Number(bookId),
      final_date: finalDate || null,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Ошибка запроса: ${res.status}`);
  }
  return res.json();
};

export const respondBookRequestApi = async (sessionId, requestId, status) => {
  const res = await fetch(`${API_BASE}/request/${requestId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(sessionId ? { SessionID: sessionId } : {}),
    },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Ошибка ответа: ${res.status}`);
  }
  return res.json();
};

// ===== ЗАПРОСЫ НА ВОЗВРАТ (API) =====

export const fetchReturnRequests = async (sessionId, direction) => {
  const qs = direction ? `?direction=${direction}` : '';
  const res = await fetch(`${API_BASE}/return-requests${qs}`, {
    headers: sessionId ? { SessionID: sessionId } : {},
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data) ? data : data.requests || data.results || [];
};

export const createReturnRequestApi = async (sessionId, shareId) => {
  const res = await fetch(`${API_BASE}/return-request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(sessionId ? { SessionID: sessionId } : {}),
    },
    body: JSON.stringify({ share_id: Number(shareId) }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Ошибка запроса возврата: ${res.status}`);
  }
  return res.json();
};

export const respondReturnRequestApi = async (
  sessionId,
  returnRequestId,
  status
) => {
  const res = await fetch(`${API_BASE}/return-request/${returnRequestId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(sessionId ? { SessionID: sessionId } : {}),
    },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Ошибка ответа на возврат: ${res.status}`);
  }
  return res.json();
};

// ==== ДЕДЛАЙНЫ ВОЗВРАТА ====
const getLocalTodayStr = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const checkReturnDeadlines = (allShares, bookMap, userMap, meId) => {
  if (!meId) return;
  const todayStr = getLocalTodayStr();

  allShares.forEach((share) => {
    if (!share || !share.final_date) return;

    const finalDate = String(share.final_date).trim();
    if (!finalDate) return;
    if (todayStr < finalDate) return;

    const giverId = share.giver_id != null ? String(share.giver_id) : '';
    const takerId = share.taker_id != null ? String(share.taker_id) : '';
    if (giverId !== meId && takerId !== meId) return;

    const book = bookMap[share.book_id];
    const giver = userMap[giverId];
    const taker = userMap[takerId];

    const baseNotif = {
      shareId: share.id,
      bookId: share.book_id,
      bookTitle: book?.title || '',
      bookAuthor: book?.author || '',
      bookCover: book?.cover || '',
      returnDate: finalDate,
      createdAt: Date.now(),
      read: false,
    };

    if (giverId === meId) {
      const notifs = readNotifications(giverId);
      const exists = notifs.some(
        (n) =>
          n.type === 'return-due-owner' &&
          String(n.shareId) === String(share.id)
      );
      if (!exists) {
        notifs.unshift({
          ...baseNotif,
          id: Date.now() + Math.floor(Math.random() * 100000),
          type: 'return-due-owner',
          otherUserId: takerId,
          otherName: taker
            ? `@${taker.username || taker.name || `user${takerId}`}`
            : `@user${takerId}`,
          otherAvatar: extractAvatar(taker),
        });
        writeNotifications(giverId, notifs);
      }
    }

    if (takerId === meId) {
      const notifs = readNotifications(takerId);
      const exists = notifs.some(
        (n) =>
          n.type === 'return-due-borrower' &&
          String(n.shareId) === String(share.id)
      );
      if (!exists) {
        notifs.unshift({
          ...baseNotif,
          id: Date.now() + Math.floor(Math.random() * 100000),
          type: 'return-due-borrower',
          otherUserId: giverId,
          otherName: giver
            ? `@${giver.username || giver.name || `user${giverId}`}`
            : `@user${giverId}`,
          otherAvatar: extractAvatar(giver),
        });
        writeNotifications(takerId, notifs);
      }
    }
  });
};

// ==== helpers ====
export function syncGivenBooks() {
  return false;
}

const extractCover = (book) =>
  book?.cover_url || book?.cover || book?.image || book?.image_url || '';

const toArray = (
  data,
  keys = ['books', 'users', 'shares', 'results', 'items']
) => {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  for (const k of keys) {
    if (Array.isArray(data[k])) return data[k];
  }
  return [];
};

const normalizeUserId = (u) => {
  const id = u?.id ?? u?.user_id ?? u?.userId;
  return id == null ? '' : String(id);
};

const readUsersCache = () => {
  try {
    const raw = localStorage.getItem('usersCache');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export function useBooks(userId) {
  const [cookies] = useCookies(['sessionId', 'userId']);
  const effectiveUserId = userId || cookies.userId;
  const sessionId = cookies.sessionId;
  const headers = sessionId ? { SessionID: sessionId } : {};

  const [books, setBooks] = useState([]);
  const [allBooks, setAllBooks] = useState([]);
  const [allShares, setAllShares] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadBooks = useCallback(async () => {
    if (!effectiveUserId) {
      setBooks([]);
      setAllBooks([]);
      setAllShares([]);
      return;
    }
    setLoading(true);
    try {
      const [booksRes, sharesRes, usersRes] = await Promise.all([
        fetch(`${API_BASE}/books`, { headers }),
        fetch(`${API_BASE}/shares`, { headers }),
        fetch(`${API_BASE}/users`, { headers }),
      ]);

      const booksData = booksRes.ok ? await booksRes.json() : [];
      const sharesData = sharesRes.ok ? await sharesRes.json() : [];
      const usersData = usersRes.ok ? await usersRes.json() : [];

      const allBooksRaw = toArray(booksData, ['books', 'book', 'items', 'results']);
      const allSharesRaw = toArray(sharesData, ['shares', 'share', 'items', 'results']);
      const apiUsers = toArray(usersData, ['users', 'results', 'items']);

      const cacheUsers = readUsersCache();
      const userMap = {};

      cacheUsers.forEach((u) => {
        const key = normalizeUserId(u);
        if (key) userMap[key] = u;
      });

      apiUsers.forEach((u) => {
        const key = normalizeUserId(u);
        if (key) userMap[key] = u;
      });

      const allUsers = Object.values(userMap);
      try {
        if (allUsers.length > 0) {
          localStorage.setItem('usersCache', JSON.stringify(allUsers));
        }
      } catch {
        // ignore
      }

      const meId = String(effectiveUserId);

      const bookMap = {};
      allBooksRaw.forEach((b) => {
        bookMap[b.id] = {
          ...b,
          cover: extractCover(b),
          language: b.language || '',
          genre: b.genre || '',
          description: b.description || '',
          pages: b.pages || '',
          year: b.year || b.release_year || '',
          is_taken: false,
          is_borrowed: false,
          given_to_id: null,
          given_to_username: '',
          given_to_name: '',
          given_to_email: '',
          given_to_avatar: '',
          borrowed_from_id: null,
          borrowed_from_username: '',
          borrowed_from_name: '',
          borrowed_from_email: '',
          borrowed_from_avatar: '',
          return_date: '',
          share_id: null,
        };
      });

      allSharesRaw.forEach((share) => {
        const book = bookMap[share.book_id];
        if (!book) return;

        const giverId = share.giver_id != null ? String(share.giver_id) : '';
        const takerId = share.taker_id != null ? String(share.taker_id) : '';

        if (giverId === meId) {
          book.is_taken = true;
          book.given_to_id = share.taker_id;

          const taker = userMap[takerId];
          book.given_to_username = taker
            ? `@${taker.username || taker.name || `user${takerId}`}`
            : `@user${takerId}`;
          book.given_to_name = taker ? taker.name || '' : '';
          book.given_to_email = taker ? taker.email || '' : '';
          book.given_to_avatar = extractAvatar(taker);

          book.return_date = share.final_date || '';
          book.share_id = share.id;
        }

        if (takerId === meId) {
          book.is_borrowed = true;
          book.borrowed_from_id = share.giver_id;

          const giver = userMap[giverId];
          book.borrowed_from_username = giver
            ? `@${giver.username || giver.name || `user${giverId}`}`
            : `@user${giverId}`;
          book.borrowed_from_name = giver ? giver.name || '' : '';
          book.borrowed_from_email = giver ? giver.email || '' : '';
          book.borrowed_from_avatar = extractAvatar(giver);

          book.return_date = share.final_date || '';
          book.share_id = share.id;
        }
      });

      checkReturnDeadlines(allSharesRaw, bookMap, userMap, meId);

      const visible = Object.values(bookMap).filter(
        (b) =>
          String(b.owner_id ?? b.user_id ?? '') === meId || b.is_borrowed
      );

      setBooks(visible);
      setAllBooks(Object.values(bookMap));
      setAllShares(allSharesRaw);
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
    const onBooksUpdated = () => loadBooks();
    window.addEventListener('focus', onFocus);
    window.addEventListener('books-updated', onBooksUpdated);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('books-updated', onBooksUpdated);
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
          if (res.ok) {
            const currentBook = books.find((b) => String(b.id) === String(id));
            removeBookNotifications(effectiveUserId, id);
            if (currentBook?.given_to_id != null) {
              removeBookNotifications(currentBook.given_to_id, id);
            }
            if (currentBook?.borrowed_from_id != null) {
              removeBookNotifications(currentBook.borrowed_from_id, id);
            }
            await loadBooks();
          }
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
    allBooks,
    allShares,
    loading,
    handleAddBook,
    handleDeleteBook,
    handleUpdateBook,
    refreshBooks: loadBooks,
  };
}