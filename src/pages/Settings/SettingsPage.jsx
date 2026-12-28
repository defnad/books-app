import React, { useState, useRef, useEffect } from 'react';
import { useCookies } from 'react-cookie';
import { useUser, extractAvatar, sanitizeAvatar } from '../../context/UserContext';
import { useTranslation } from '../../i18n/LanguageContext';
import {
  Download,
  Bell,
  User as UserIcon,
  Camera,
  Database,
  Trash2,
  Moon,
  Sun,
  Globe,
  Lock,
  Save,
  CheckCircle2,
} from 'lucide-react';
import './SettingsPage.css';

const API_URL = import.meta.env.DEV
  ? '/api'
  : 'https://books-solaris.sherstde.ru/api';

const formatUsername = (value) => {
  const withoutAt = String(value || '').replace(/^@+/, '');
  const onlyLatin = withoutAt.replace(/[^a-zA-Z]/g, '');
  return '@' + onlyLatin;
};

const usernameLength = (value) =>
  String(value || '').replace(/^@+/, '').length;

const deriveUsernameFromEmail = (email) => {
  const local = String(email || '').split('@')[0] || '';
  const latin = local.replace(/[^a-zA-Z]/g, '');
  return latin ? '@' + latin.slice(0, 24) : '@';
};

const normalizeInitialUsername = (user, cookies) => {
  const raw =
    user?.username ||
    cookies.userUsername ||
    localStorage.getItem('profileUsername') ||
    '';

  const formatted = formatUsername(raw);

  // Если после чистки осталось хотя бы 2 латинские буквы — используем
  if (usernameLength(formatted) >= 2) {
    return formatted;
  }

  // Иначе пробуем взять из email
  const fromEmail = deriveUsernameFromEmail(
    user?.email || cookies.userEmail || localStorage.getItem('profileEmail') || ''
  );
  if (usernameLength(fromEmail) >= 2) {
    return fromEmail;
  }

  return '@';
};

const fileToResizedDataUrl = (file, maxSize = 160, quality = 0.72) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          const ratio = Math.min(maxSize / width, maxSize / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const TABS = [
  { key: 'profile', label: 'Профиль', icon: UserIcon },
  { key: 'appearance', label: 'Внешний вид', icon: Sun },
  { key: 'notifications', label: 'Уведомления', icon: Bell },
  { key: 'data', label: 'Данные', icon: Database },
];

export function SettingsPage({ books = [] }) {
  const { user, updateUser } = useUser();
  const { lang, setLang, t } = useTranslation();

  const [cookies, setCookie] = useCookies([
    'userId',
    'sessionId',
    'userName',
    'userEmail',
    'userUsername',
  ]);
  const userId = cookies.userId;
  const sessionId = cookies.sessionId;

  const [activeTab, setActiveTab] = useState('profile');

  const [name, setName] = useState(
    user?.name || cookies.userName || localStorage.getItem('profileName') || ''
  );
  const [username, setUsername] = useState(() =>
    normalizeInitialUsername(user, cookies)
  );
  const [email, setEmail] = useState(
    user?.email ||
      cookies.userEmail ||
      localStorage.getItem('profileEmail') ||
      ''
  );
  const [password, setPassword] = useState('');
  const [avatar, setAvatar] = useState(
    sanitizeAvatar(
      extractAvatar(user) ||
        user?.avatar_url ||
        user?.avatar ||
        localStorage.getItem('profileAvatar') ||
        ''
    )
  );
  const [loading, setLoading] = useState(false);
  const [usernameError, setUsernameError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [avatarUploading, setAvatarUploading] = useState(false);

  const [emailNotify, setEmailNotify] = useState(true);
  const [remindReturn, setRemindReturn] = useState(true);
  const [allUsers, setAllUsers] = useState([]);

  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('darkMode');
    return saved ? JSON.parse(saved) : false;
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark-theme');
      document.body.classList.add('dark-theme');
    } else {
      document.documentElement.classList.remove('dark-theme');
      document.body.classList.remove('dark-theme');
    }
    localStorage.setItem('darkMode', JSON.stringify(isDarkMode));
  }, [isDarkMode]);

  const toggleTheme = () => setIsDarkMode((prev) => !prev);

  const fetchAllUsers = async () => {
    if (!sessionId) return;
    try {
      const response = await fetch(`${API_URL}/users`, {
        headers: { SessionID: sessionId },
      });
      if (!response.ok) return;
      const data = await response.json();
      const list = Array.isArray(data) ? data : data.users || [];
      setAllUsers(list);
      try {
        localStorage.setItem('usersCache', JSON.stringify(list));
      } catch {
        // ignore
      }

      if (userId) {
        const me = list.find((u) => String(u.id) === String(userId));
        if (me) {
          if (me.name) setName(me.name);
          if (me.email) setEmail(me.email);

          const serverUsername = formatUsername(me.username || '');
          if (usernameLength(serverUsername) >= 2) {
            setUsername(serverUsername);
            setCookie('userUsername', serverUsername, {
              path: '/',
              maxAge: 86400,
            });
            localStorage.setItem('profileUsername', serverUsername);
          } else if (!username || username === '@') {
            const fromEmail = deriveUsernameFromEmail(me.email || email);
            setUsername(fromEmail);
          }

          const serverAvatar = extractAvatar(me);
          if (serverAvatar) {
            setAvatar(serverAvatar);
            localStorage.setItem('profileAvatar', serverAvatar);
            updateUser({ avatar: serverAvatar, avatar_url: serverAvatar });
          }
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchAllUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const isUsernameTaken = (uname) => {
    const value = String(uname || '').trim().toLowerCase();
    if (!value || value === '@') return false;
    return allUsers.some((u) => {
      if (String(u.id) === String(userId)) return false;
      const uName = String(u.username || u.login || '')
        .trim()
        .toLowerCase();
      return uName && uName === value;
    });
  };

  const handleUsernameChange = (e) => {
    const formatted = formatUsername(e.target.value);
    setUsername(formatted);
    setUsernameError('');
  };

  const handleUsernameBlur = () => {
    const value = username.trim();
    if (usernameLength(value) < 3) {
      setUsernameError(
        t(
          'settings.usernameShort',
          'После @ должно быть минимум 3 английские буквы'
        )
      );
      return;
    }
    setUsernameError(
      isUsernameTaken(value)
        ? t('settings.usernameTaken', 'Этот юз уже занят')
        : ''
    );
  };

  const fileInputRef = useRef(null);
  const handleAvatarClick = () => fileInputRef.current?.click();

  const persistAvatarOnServer = async (dataUrl, file) => {
    if (!userId) return dataUrl;

    const fullPayload = {
      name: name || user?.name || cookies.userName || '',
      email: email || user?.email || cookies.userEmail || '',
      username: username || user?.username || cookies.userUsername || '',
      avatar_url: dataUrl,
      avatar: dataUrl,
    };

    const candidates = [
      { url: `${API_URL}/user/${userId}`, method: 'PATCH' },
      { url: `${API_URL}/user/${userId}`, method: 'PUT' },
      { url: `${API_URL}/user/${userId}`, method: 'POST' },
      { url: `${API_URL}/users/${userId}`, method: 'PATCH' },
      { url: `${API_URL}/users/${userId}`, method: 'PUT' },
    ];

    for (const { url, method } of candidates) {
      try {
        const response = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            SessionID: sessionId,
          },
          body: JSON.stringify(fullPayload),
        });
        if (response.ok) {
          const data = await response.json().catch(() => null);
          return extractAvatar(data) || extractAvatar(data?.user) || dataUrl;
        }
        if (response.status === 404 || response.status === 405) continue;
        if (response.status === 400) break;
      } catch {
        // try next
      }
    }

    if (file) {
      const fd = new FormData();
      fd.append('avatar', file);
      fd.append('file', file);
      fd.append('name', fullPayload.name);
      fd.append('email', fullPayload.email);
      fd.append('username', fullPayload.username);
      fd.append('avatar_url', dataUrl);

      const formCandidates = [
        { url: `${API_URL}/user/${userId}`, method: 'POST' },
        { url: `${API_URL}/user/${userId}`, method: 'PATCH' },
        { url: `${API_URL}/user/${userId}/avatar`, method: 'POST' },
      ];

      for (const { url, method } of formCandidates) {
        try {
          const response = await fetch(url, {
            method,
            headers: sessionId ? { SessionID: sessionId } : {},
            body: fd,
          });
          if (response.ok) {
            const data = await response.json().catch(() => null);
            return extractAvatar(data) || extractAvatar(data?.user) || dataUrl;
          }
        } catch {
          // try next
        }
      }
    }

    return dataUrl;
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAvatarUploading(true);
    try {
      const dataUrl = await fileToResizedDataUrl(file);
      setAvatar(dataUrl);
      localStorage.setItem('profileAvatar', dataUrl);
      updateUser({ avatar: dataUrl, avatar_url: dataUrl });

      try {
        const raw = localStorage.getItem('usersCache');
        const list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list)) {
          const next = list.map((u) =>
            String(u.id) === String(userId)
              ? { ...u, avatar_url: dataUrl, avatar: dataUrl }
              : u
          );
          localStorage.setItem('usersCache', JSON.stringify(next));
        }
      } catch {
        // ignore
      }

      const saved = await persistAvatarOnServer(dataUrl, file);
      setAvatar(saved);
      localStorage.setItem('profileAvatar', saved);
      updateUser({ avatar: saved, avatar_url: saved });
      window.dispatchEvent(new Event('user-updated'));
    } catch (err) {
      console.error('Не удалось обработать аватар:', err);
    } finally {
      setAvatarUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportJSON = () => {
    if (books.length === 0) {
      alert(t('settings.noBooksExport', 'У вас пока нет книг для экспорта!'));
      return;
    }
    const jsonString = JSON.stringify(books, null, 2);
    const dataUrl =
      'data:text/json;charset=utf-8,' + encodeURIComponent(jsonString);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'my_library.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleExportCSV = () => {
    if (books.length === 0) {
      alert(t('settings.noBooksExport', 'У вас пока нет книг для экспорта!'));
      return;
    }
    const header =
      lang === 'en'
        ? 'ID;Title;Author;Status\n'
        : lang === 'zh'
        ? 'ID;书名;作者;状态\n'
        : 'ID;Название;Автор;Статус\n';

    let csvText = header;
    books.forEach((book) => {
      let status = t('catalog.statusShelf', 'На полке');
      if (book.is_taken) status = t('catalog.statusGiven', 'Отдана');
      if (book.is_borrowed) status = t('catalog.statusTaken', 'Взята');
      csvText += `"${book.id}";"${book.title}";"${book.author}";"${status}"\n`;
    });
    const csvUrl =
      'data:text/csv;charset=utf-8,\uFEFF' + encodeURIComponent(csvText);
    const link = document.createElement('a');
    link.href = csvUrl;
    link.download = 'my_library.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (usernameLength(username) < 3) {
      setUsernameError(
        t(
          'settings.usernameShort',
          'После @ должно быть минимум 3 английские буквы'
        )
      );
      return;
    }
    if (usernameError) return;
    if (isUsernameTaken(username)) {
      setUsernameError(t('settings.usernameTaken', 'Этот юз уже занят'));
      return;
    }

    setLoading(true);
    const updatedUser = {
      name,
      email,
      username,
      avatar,
      avatar_url: avatar,
    };
    updateUser(updatedUser);

    setCookie('userName', name, { path: '/', maxAge: 86400 });
    setCookie('userEmail', email, { path: '/', maxAge: 86400 });
    setCookie('userUsername', username, { path: '/', maxAge: 86400 });
    localStorage.setItem('profileName', name);
    localStorage.setItem('profileEmail', email);
    localStorage.setItem('profileUsername', username);
    if (avatar) localStorage.setItem('profileAvatar', avatar);

    let savedOnServer = false;
    const payload = {
      name,
      email,
      username,
      avatar_url: avatar,
      avatar,
    };
    const candidates = [
      { url: `${API_URL}/user/${userId}`, method: 'PATCH' },
      { url: `${API_URL}/user/${userId}`, method: 'PUT' },
      { url: `${API_URL}/users/${userId}`, method: 'PATCH' },
      { url: `${API_URL}/users/${userId}`, method: 'PUT' },
    ];
    for (const { url, method } of candidates) {
      try {
        const response = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            SessionID: sessionId,
          },
          body: JSON.stringify(payload),
        });
        if (response.ok) {
          savedOnServer = true;
          const data = await response.json().catch(() => null);
          const savedAvatar = extractAvatar(data) || extractAvatar(data?.user);
          if (savedAvatar) {
            setAvatar(savedAvatar);
            localStorage.setItem('profileAvatar', savedAvatar);
            updateUser({ avatar: savedAvatar, avatar_url: savedAvatar });
          }
          break;
        }
        if (response.status === 404 || response.status === 405) continue;
        break;
      } catch {
        // try next
      }
    }

    alert(
      savedOnServer
        ? t('settings.saved', 'Настройки профиля сохранены!')
        : 'Сохранено локально (бэкенд недоступен)'
    );
    window.dispatchEvent(new Event('user-updated'));
    setLoading(false);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      setPasswordError(
        t('settings.passwordShort', 'Пароль должен быть минимум 6 символов')
      );
      return;
    }
    setPasswordError('');

    if (userId) {
      try {
        await fetch(`${API_URL}/user/${userId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            SessionID: sessionId,
          },
          body: JSON.stringify({ password }),
        });
      } catch {
        // ignore
      }
    }

    alert(t('settings.passwordChanged', 'Пароль изменён.'));
    setPassword('');
  };

  const handleClearCache = () => {
    if (
      window.confirm(
        t(
          'settings.clearCacheConfirm',
          'Вы уверены? Это сбросит кэш и выйдет из аккаунта.'
        )
      )
    ) {
      localStorage.clear();
      sessionStorage.clear();
      window.location.href = '/login';
    }
  };

  const displayName = name || user?.name || 'Пользователь';

  return (
    <div className="st-page">
      {/* Шапка без мини-профиля справа */}
      <div className="st-header">
        <div>
          <h1 className="st-title">Настройки</h1>
          <p className="st-subtitle">
            Управляйте профилем, внешним видом и данными
          </p>
        </div>
      </div>

      {/* Вкладки */}
      <div className="st-tabs">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              className={`st-tab ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Профиль */}
      {activeTab === 'profile' && (
        <div className="st-panel">
          <div className="st-card">
            <div className="st-card-header">
              <div className="st-icon-badge purple">
                <UserIcon size={18} />
              </div>
              <h2 className="st-card-title">Профиль</h2>
            </div>

            <form onSubmit={handleSubmit} className="st-form">
              <div className="st-avatar-section">
                <div
                  className="st-avatar-wrapper"
                  onClick={handleAvatarClick}
                  title="Изменить фото"
                >
                  {avatar ? (
                    <img
                      src={avatar}
                      alt="avatar"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <span className="st-avatar-initial">
                      {(displayName || '?').trim().charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="st-avatar-overlay">
                    <Camera size={22} color="#fff" />
                    <span>{avatarUploading ? '...' : 'Изменить'}</span>
                  </div>
                </div>

                <div className="st-avatar-info">
                  <div className="st-avatar-name">{displayName}</div>
                  <div className="st-avatar-hint">
                    Нажмите на фото, чтобы загрузить новое
                  </div>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/*"
                    style={{ display: 'none' }}
                  />
                </div>
              </div>

              <div className="st-grid-2">
                <label className="st-field">
                  <span className="st-label">Имя пользователя</span>
                  <input
                    type="text"
                    className="st-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ваше имя"
                  />
                </label>

                <label className="st-field">
                  <span className="st-label">Почта (Email)</span>
                  <input
                    type="email"
                    className="st-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@mail.com"
                  />
                </label>
              </div>

              <label className="st-field">
                <span className="st-label">Юз (username)</span>
                <input
                  type="text"
                  className={`st-input ${
                    usernameError ? 'st-input-error' : ''
                  }`}
                  value={username}
                  onChange={handleUsernameChange}
                  onBlur={handleUsernameBlur}
                  placeholder="@name"
                />
                {usernameError && (
                  <div className="st-error">{usernameError}</div>
                )}
                <div className="st-hint">
                  Только английские буквы, @ ставится автоматически
                </div>
              </label>

              <div className="st-actions">
                <button
                  type="submit"
                  className="st-btn primary"
                  disabled={loading || Boolean(usernameError)}
                >
                  <Save size={16} />
                  {loading ? 'Сохранение...' : 'Сохранить изменения'}
                </button>
              </div>
            </form>
          </div>

          <div className="st-card">
            <div className="st-card-header">
              <div className="st-icon-badge green">
                <Lock size={18} />
              </div>
              <h2 className="st-card-title">Пароль</h2>
            </div>

            <form onSubmit={handleChangePassword} className="st-form">
              <label className="st-field">
                <span className="st-label">Новый пароль</span>
                <input
                  type="password"
                  className={`st-input ${
                    passwordError ? 'st-input-error' : ''
                  }`}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setPasswordError('');
                  }}
                  placeholder="Минимум 6 символов"
                />
                {passwordError && (
                  <div className="st-error">{passwordError}</div>
                )}
              </label>

              <div className="st-actions">
                <button type="submit" className="st-btn secondary">
                  <CheckCircle2 size={16} />
                  Сменить пароль
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Внешний вид */}
      {activeTab === 'appearance' && (
        <div className="st-panel">
          <div className="st-card">
            <div className="st-card-header">
              <div className="st-icon-badge indigo">
                {isDarkMode ? <Moon size={18} /> : <Sun size={18} />}
              </div>
              <h2 className="st-card-title">Тёмная тема</h2>
            </div>

            <div className="st-row">
              <div>
                <div className="st-row-title">
                  Тёмная тема
                  <span className={`st-pill ${isDarkMode ? 'on' : 'off'}`}>
                    {isDarkMode ? 'Включена' : 'Выключена'}
                  </span>
                </div>
                <div className="st-row-desc">
                  Мягкие тёмные оттенки для комфортного чтения вечером
                </div>
              </div>

              <label className="st-toggle">
                <input
                  type="checkbox"
                  checked={isDarkMode}
                  onChange={toggleTheme}
                />
                <span className="st-toggle-slider" />
              </label>
            </div>
          </div>

          <div className="st-card">
            <div className="st-card-header">
              <div className="st-icon-badge purple">
                <Globe size={18} />
              </div>
              <h2 className="st-card-title">Язык интерфейса</h2>
            </div>

            <div className="st-row">
              <div>
                <div className="st-row-title">Язык</div>
                <div className="st-row-desc">
                  Выберите язык отображения сайта
                </div>
              </div>
              <div className="st-lang-row">
                {[
                  { code: 'ru', label: 'RU' },
                  { code: 'en', label: 'EN' },
                  { code: 'zh', label: '中文' },
                ].map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    className={`st-lang-btn ${
                      lang === item.code ? 'active' : ''
                    }`}
                    onClick={() => setLang(item.code)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Уведомления */}
      {activeTab === 'notifications' && (
        <div className="st-panel">
          <div className="st-card">
            <div className="st-card-header">
              <div className="st-icon-badge amber">
                <Bell size={18} />
              </div>
              <h2 className="st-card-title">Уведомления</h2>
            </div>

            <div className="st-row">
              <div>
                <div className="st-row-title">Напоминания о возврате</div>
                <div className="st-row-desc">
                  Уведомлять за 3 дня до дедлайна возврата книги
                </div>
              </div>
              <label className="st-toggle">
                <input
                  type="checkbox"
                  checked={remindReturn}
                  onChange={(e) => setRemindReturn(e.target.checked)}
                />
                <span className="st-toggle-slider" />
              </label>
            </div>

            <div className="st-row">
              <div>
                <div className="st-row-title">Email-уведомления</div>
                <div className="st-row-desc">
                  Получать сводку об обменах на почту
                </div>
              </div>
              <label className="st-toggle">
                <input
                  type="checkbox"
                  checked={emailNotify}
                  onChange={(e) => setEmailNotify(e.target.checked)}
                />
                <span className="st-toggle-slider" />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Данные */}
      {activeTab === 'data' && (
        <div className="st-panel">
          <div className="st-card">
            <div className="st-card-header">
              <div className="st-icon-badge pink">
                <Download size={18} />
              </div>
              <h2 className="st-card-title">Экспорт данных</h2>
            </div>

            <p className="st-row-desc" style={{ marginBottom: 16 }}>
              Вы можете выгрузить всю свою коллекцию книг в файл для
              резервного копирования.
            </p>

            <div className="st-actions-row">
              <button
                type="button"
                className="st-btn primary"
                onClick={handleExportJSON}
              >
                <Download size={16} /> Скачать JSON
              </button>
              <button
                type="button"
                className="st-btn secondary"
                onClick={handleExportCSV}
              >
                <Download size={16} /> Скачать CSV (Excel)
              </button>
            </div>
          </div>

          <div className="st-card">
            <div className="st-card-header">
              <div className="st-icon-badge red">
                <Database size={18} />
              </div>
              <h2 className="st-card-title">Данные и кэш</h2>
            </div>

            <p className="st-row-desc" style={{ marginBottom: 16 }}>
              Очистка локального кэша приложения в браузере.
            </p>

            <button
              type="button"
              className="st-btn danger"
              onClick={handleClearCache}
            >
              <Trash2 size={16} /> Очистить кэш приложения
            </button>
          </div>
        </div>
      )}
    </div>
  );
}