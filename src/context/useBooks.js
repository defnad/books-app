import { useState, useEffect } from 'react';
import { useCookies } from 'react-cookie';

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
  if (next.length !== list.length) {
    writeNotifications(userId, next);
  }
};

export function syncGivenBooks() {
  try {
    const stores = {};
    const keys = [];

    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('books_')) keys.push(k);
    }

    let usersCache = [];
    try {
      const rawUsers = localStorage.getItem('usersCache');
      if (rawUsers) usersCache = JSON.parse(rawUsers) || [];
    } catch {
      usersCache = [];
    }

    keys.forEach((key) => {
      const ownerId = key.slice('books_'.length);
      stores[ownerId] = readRaw(key);
    });

    let changed = false;

    const ensureStore = (id) => {
      if (!stores[id]) {
        stores[id] = [];
        changed = true;
      }
      return stores[id];
    };

    const findRecipientId = (book) => {
      const direct =
        book.given_to_id ??
        book.recipient_id ??
        book.borrower_id ??
        book.given_to;

      if (direct != null && typeof direct !== 'object') return String(direct);
      if (direct && typeof direct === 'object' && direct.id != null) {
        return String(direct.id);
      }

      const handle = String(book.given_to_username || '')
        .trim()
        .toLowerCase()
        .replace(/^@/, '');
      const name = String(book.given_to_name || '').trim().toLowerCase();
      const email = String(book.given_to_email || '').trim().toLowerCase();

      if (!handle && !name && !email) return null;

      const found = usersCache.find((u) => {
        const uname = String(u.username || u.login || u.name || '')
          .trim()
          .toLowerCase()
          .replace(/^@/, '');
        const ureal = String(u.name || u.user_name || '').trim().toLowerCase();
        const uemail = String(u.email || '').trim().toLowerCase();

        return (
          (handle && (uname === handle || ureal === handle)) ||
          (name && (ureal === name || uname === name)) ||
          (email && uemail === email)
        );
      });

      if (!found) return null;
      return String(found.id ?? found.user_id ?? found.userId);
    };

    // 1. Все ранее отданные книги -> копируем получателю + создаём уведомление
    Object.entries(stores).forEach(([ownerId, list]) => {
      list.forEach((book) => {
        if (!book || typeof book !== 'object') return;
        if (!book.is_taken) return;

        const recipientId = findRecipientId(book);
        if (!recipientId || recipientId === String(ownerId)) return;

        if (String(book.given_to_id ?? '') !== recipientId) {
          book.given_to_id = recipientId;
          changed = true;
        }

        const recList = ensureStore(recipientId);
        const already = recList.some(
          (b) =>
            String(b.id) === String(book.id) &&
            String(b.borrowed_from_id ?? '') === String(ownerId)
        );

        const giverLabel =
          book.borrowed_from_username ||
          book.given_to_username ||
          book.given_to_name ||
          `@user${ownerId}`;

        if (!already) {
          recList.push({
            ...book,
            is_taken: false,
            is_borrowed: true,
            given_to_id: null,
            given_to_username: '',
            given_to_name: '',
            given_to_email: '',
            borrowed_from_id: ownerId,
            borrowed_from_username: giverLabel,
            borrowed_from_name: book.given_to_name || '',
            return_date: book.return_date || '',
          });
          changed = true;
        }

        // Уведомление для получателя (если ещё нет)
        const recNotifs = readNotifications(recipientId);
        const hasNotif = recNotifs.some(
          (n) => String(n.bookId) === String(book.id) && n.type === 'received'
        );
        if (!hasNotif) {
          recNotifs.unshift({
            id: Date.now() + Math.floor(Math.random() * 1000),
            type: 'received',
            bookId: book.id,
            bookTitle: book.title || 'Без названия',
            bookAuthor: book.author || '',
            bookCover: book.cover || book.image || '',
            giverId: ownerId,
            giverName: giverLabel,
            returnDate: book.return_date || '',
            createdAt: Date.now(),
            read: true, // для старых книг не спамим бейджем, либо можно false
          });
          writeNotifications(recipientId, recNotifs);
        }
      });
    });

    // 2. Чистим копии, если владелец уже вернул/удалил книгу
    Object.entries(stores).forEach(([userId, list]) => {
      const next = list.filter((book) => {
        if (book && book.is_borrowed && book.borrowed_from_id != null) {
          const ownerId = String(book.borrowed_from_id);
          const ownerList = stores[ownerId];
          if (!ownerList) return true;

          const ownerBook = ownerList.find(
            (b) => String(b.id) === String(book.id)
          );

          if (!ownerBook) {
            changed = true;
            return false;
          }

          if (!ownerBook.is_taken) {
            changed = true;
            return false;
          }
        }
        return true;
      });

      if (next.length !== list.length) {
        stores[userId] = next;
      }
    });

    if (changed) {
      Object.entries(stores).forEach(([uid, list]) => {
        localStorage.setItem(`books_${uid}`, JSON.stringify(list));
      });
      try {
        window.dispatchEvent(new Event('storage'));
        window.dispatchEvent(new CustomEvent('books-updated', { detail: {} }));
        window.dispatchEvent(
          new CustomEvent('notifications-updated', { detail: {} })
        );
      } catch {
        // ignore
      }
    }

    return changed;
  } catch {
    return false;
  }
}

export function useBooks(userId) {
  const [cookies] = useCookies([
    'sessionId',
    'userId',
    'userName',
    'userUsername',
    'userEmail',
  ]);

  const effectiveUserId = userId || cookies.userId;

  const getKey = (id) => (id || id === 0 ? `books_${id}` : null);

  const readBooks = (id) => {
    const key = getKey(id);
    if (!key) return [];
    return readRaw(key);
  };

  const writeBooks = (id, list) => {
    const key = getKey(id);
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {
      // ignore
    }
  };

  const notifyChanged = (targetUserId) => {
    try {
      window.dispatchEvent(
        new CustomEvent('books-updated', { detail: { userId: targetUserId } })
      );
      window.dispatchEvent(new Event('storage'));
    } catch {
      // ignore
    }
  };

  const [books, setBooks] = useState(() => {
    try {
      syncGivenBooks();
    } catch {
      // ignore
    }
    return readBooks(effectiveUserId);
  });

  useEffect(() => {
    try {
      syncGivenBooks();
    } catch {
      // ignore
    }
    setBooks(readBooks(effectiveUserId));
  }, [effectiveUserId]);

  useEffect(() => {
    const handleUpdate = (e) => {
      if (
        e?.detail?.userId != null &&
        String(e.detail.userId) !== String(effectiveUserId)
      ) {
        return;
      }
      try {
        syncGivenBooks();
      } catch {
        // ignore
      }
      setBooks(readBooks(effectiveUserId));
    };

    window.addEventListener('books-updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener('books-updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [effectiveUserId]);

  const handleAddBook = (newBook) => {
    const bookWithId = {
      ...newBook,
      id: newBook?.id ?? Date.now(),
      owner_id: newBook?.owner_id ?? effectiveUserId,
      user_id: newBook?.user_id ?? effectiveUserId,
    };
    const current = readBooks(effectiveUserId);
    const next = [...current, bookWithId];
    writeBooks(effectiveUserId, next);
    setBooks(next);
    notifyChanged(effectiveUserId);
  };

  const handleDeleteBook = (id) => {
    if (!window.confirm('Вы уверены, что хотите удалить эту книгу?')) return;

    const current = readBooks(effectiveUserId);
    const target = current.find((b) => String(b.id) === String(id));

    if (target?.is_taken && target.given_to_id) {
      const recipientId = target.given_to_id;
      if (String(recipientId) !== String(effectiveUserId)) {
        const recipientBooks = readBooks(recipientId);
        const filtered = recipientBooks.filter(
          (b) =>
            !(
              String(b.id) === String(id) &&
              (b.borrowed_from_id || b.is_borrowed)
            )
        );
        writeBooks(recipientId, filtered);
        removeBookNotifications(recipientId, id);
        notifyChanged(recipientId);
      }
    }

    if (target?.is_borrowed && target.borrowed_from_id) {
      const ownerId = target.borrowed_from_id;
      if (String(ownerId) !== String(effectiveUserId)) {
        const ownerBooks = readBooks(ownerId);
        const nextOwner = ownerBooks.map((b) => {
          if (String(b.id) === String(id)) {
            return {
              ...b,
              is_taken: false,
              given_to_id: null,
              given_to_username: '',
              given_to_name: '',
              given_to_email: '',
              return_date: '',
            };
          }
          return b;
        });
        writeBooks(ownerId, nextOwner);
        notifyChanged(ownerId);
      }
      removeBookNotifications(effectiveUserId, id);
    }

    const nextCurrent = current.filter((b) => String(b.id) !== String(id));
    writeBooks(effectiveUserId, nextCurrent);
    setBooks(nextCurrent);
    notifyChanged(effectiveUserId);
  };

  const handleUpdateBook = (id, updates = {}) => {
    const current = readBooks(effectiveUserId);
    const prevBook = current.find((b) => String(b.id) === String(id));
    const updatedBook = prevBook
      ? { ...prevBook, ...updates }
      : { id, ...updates };

    // 1. Получатель возвращает взятую книгу
    if (updates.is_borrowed === false && prevBook?.borrowed_from_id) {
      const ownerId = prevBook.borrowed_from_id;

      const nextCurrent = current.filter((b) => String(b.id) !== String(id));
      writeBooks(effectiveUserId, nextCurrent);
      setBooks(nextCurrent);
      removeBookNotifications(effectiveUserId, id);

      if (String(ownerId) !== String(effectiveUserId)) {
        const ownerBooks = readBooks(ownerId);
        const nextOwner = ownerBooks.map((b) => {
          if (String(b.id) === String(id)) {
            return {
              ...b,
              is_taken: false,
              given_to_id: null,
              given_to_username: '',
              given_to_name: '',
              given_to_email: '',
              return_date: '',
            };
          }
          return b;
        });
        writeBooks(ownerId, nextOwner);
        notifyChanged(ownerId);
      }

      notifyChanged(effectiveUserId);
      return;
    }

    // 2. Обычное обновление у себя
    const nextCurrent = current.map((b) =>
      String(b.id) === String(id) ? updatedBook : b
    );
    writeBooks(effectiveUserId, nextCurrent);
    setBooks(nextCurrent);

    // 3. Отдаём книгу другому пользователю
    if (updates.is_taken === true && updates.given_to_id) {
      const recipientId = updates.given_to_id;

      if (String(recipientId) !== String(effectiveUserId)) {
        const recipientBooks = readBooks(recipientId);
        const withoutOld = recipientBooks.filter(
          (b) =>
            !(
              String(b.id) === String(id) &&
              (b.borrowed_from_id || b.is_borrowed)
            )
        );

        const myName =
          cookies.userName || localStorage.getItem('profileName') || '';
        const myUsername =
          cookies.userUsername ||
          localStorage.getItem('profileUsername') ||
          '';
        const giverLabel = myUsername || myName || `@user${effectiveUserId}`;

        const borrowedCopy = {
          ...updatedBook,
          is_taken: false,
          is_borrowed: true,
          given_to_id: null,
          given_to_username: '',
          given_to_name: '',
          given_to_email: '',
          borrowed_from_id: effectiveUserId,
          borrowed_from_username: giverLabel,
          borrowed_from_name: myName || myUsername || '',
        };

        writeBooks(recipientId, [...withoutOld, borrowedCopy]);

        // Создаём уведомление получателю
        const recNotifs = readNotifications(recipientId);
        const cleaned = recNotifs.filter(
          (n) => !(String(n.bookId) === String(id) && n.type === 'received')
        );
        cleaned.unshift({
          id: Date.now() + Math.floor(Math.random() * 1000),
          type: 'received',
          bookId: updatedBook.id,
          bookTitle: updatedBook.title || 'Без названия',
          bookAuthor: updatedBook.author || '',
          bookCover: updatedBook.cover || updatedBook.image || '',
          giverId: effectiveUserId,
          giverName: giverLabel,
          returnDate: updates.return_date || '',
          createdAt: Date.now(),
          read: false,
        });
        writeNotifications(recipientId, cleaned);

        notifyChanged(recipientId);
      }
    }

    // 4. Владелец забирает книгу из «Отдано» обратно на полку
    if (
      updates.is_taken === false &&
      prevBook?.given_to_id &&
      String(prevBook.given_to_id) !== String(effectiveUserId)
    ) {
      const recipientId = prevBook.given_to_id;
      const recipientBooks = readBooks(recipientId);
      const filtered = recipientBooks.filter(
        (b) =>
          !(
            String(b.id) === String(id) &&
            (b.borrowed_from_id || b.is_borrowed)
          )
      );
      writeBooks(recipientId, filtered);
      removeBookNotifications(recipientId, id);
      notifyChanged(recipientId);
    }

    notifyChanged(effectiveUserId);
  };

  return {
    books,
    handleAddBook,
    handleDeleteBook,
    handleUpdateBook,
  };
}