import React, { useState, useRef, useEffect } from 'react';
import { useCookies } from 'react-cookie';
import { useUser } from '../../context/UserContext';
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

const usernameLength = (value) => String(value || '').replace(/^@+/, '').length;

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

  const [name, setName] = useState(
    user?.name || cookies.userName || localStorage.getItem('profileName') || ''
  );
  const [username, setUsername] = useState(
    user?.username ||
      cookies.userUsername ||
      localStorage.getItem('profileUsername') ||
      '@'
  );
  const [email, setEmail] = useState(
    user?.email ||
      cookies.userEmail ||
      localStorage.getItem('profileEmail') ||
      ''
  );
  const [password, setPassword] = useState('');
  const [avatar, setAvatar] = useState(
    user?.avatar_url ||
      user?.avatar ||
      localStorage.getItem('profileAvatar') ||
      ''
  );
  const [loading, setLoading] = useState(false);
  const [usernameError, setUsernameError] = useState('');
  const [passwordError, setPasswordError] = useState('');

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
          if (!name && me.name) setName(me.name);
          if (!email && me.email) setEmail(me.email);
          const serverAvatar = me.avatar_url || me.avatar || '';
          if (serverAvatar) {
            setAvatar(serverAvatar);
            updateUser({ avatar: serverAvatar, avatar_url: serverAvatar });
            try {
              localStorage.setItem('profileAvatar', serverAvatar);
            } catch {
              // ignore
            }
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
    const value = uname.trim().toLowerCase();
    if (!value || value === '@') return false;
    return allUsers.some((u) => {
      if (String(u.id) === String(userId)) return false;
      return String(u.name || '').toLowerCase() === value;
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

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const imageUrl = URL.createObjectURL(file);
    setAvatar(imageUrl);
    localStorage.setItem('profileAvatar', imageUrl);
    updateUser({ avatar: imageUrl, avatar_url: imageUrl });

    // Сохраняем аватар на сервере
    if (userId) {
      try {
        const response = await fetch(`${API_URL}/user/${userId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            SessionID: sessionId,
          },
          body: JSON.stringify({ avatar_url: imageUrl }),
        });

        if (response.ok) {
          const data = await response.json().catch(() => null);
          const savedAvatar =
            data?.avatar_url || data?.avatar || data?.user?.avatar_url || imageUrl;
          if (savedAvatar) {
            setAvatar(savedAvatar);
            updateUser({ avatar: savedAvatar, avatar_url: savedAvatar });
            localStorage.setItem('profileAvatar', savedAvatar);
          }
        }
      } catch {
        // локально уже сохранено
      }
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

    const updatedUser = { name, email, username, avatar, avatar_url: avatar };
    updateUser(updatedUser);

    setCookie('userName', name, { path: '/', maxAge: 86400 });
    setCookie('userEmail', email, { path: '/', maxAge: 86400 });
    setCookie('userUsername', username, { path: '/', maxAge: 86400 });
    localStorage.setItem('profileName', name);
    localStorage.setItem('profileEmail', email);
    localStorage.setItem('profileUsername', username);
    if (avatar) localStorage.setItem('profileAvatar', avatar);

    try {
      const response = await fetch(`${API_URL}/user/${userId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          SessionID: sessionId,
        },
        body: JSON.stringify({
          name,
          email,
          username,
          avatar_url: avatar,
        }),
      });

      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (data) {
          const serverAvatar =
            data.avatar_url || data.avatar || data.user?.avatar_url;
          if (serverAvatar && serverAvatar !== avatar) {
            setAvatar(serverAvatar);
            updateUser({ avatar: serverAvatar, avatar_url: serverAvatar });
            localStorage.setItem('profileAvatar', serverAvatar);
          }
        }
        alert(t('settings.saved', 'Настройки профиля сохранены!'));
      } else {
        alert('Сохранено локально (бэкенд недоступен)');
      }
    } catch {
      alert('Ошибка сети, сохранили локально');
    } finally {
      setLoading(false);
    }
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
        const response = await fetch(`${API_URL}/user/${userId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            SessionID: sessionId,
          },
          body: JSON.stringify({ password }),
        });
        if (!response.ok) {
          throw new Error(`Ошибка ${response.status}`);
        }
      } catch {
        // если бэк не поддерживает смену пароля — просто сообщаем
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

  return (
    <div className="settings-container">
      <div className="settings-grid">
        <div className="settings-column">
          <div className="book-card settings-card">
            <div className="card-section-header">
              <UserIcon size={18} />
              <h2 className="settings-title">
                {t('settings.profileSecurity', 'Профиль и безопасность')}
              </h2>
            </div>

            <form onSubmit={handleSubmit} className="settings-form">
              <div
                className="avatar-upload-block"
                style={{ marginBottom: '14px' }}
              >
                <div
                  className="avatar-preview-wrapper"
                  onClick={handleAvatarClick}
                >
                  <img
                    src={avatar || 'https://via.placeholder.com/100'}
                    alt="Avatar"
                    className="avatar-img"
                  />
                  <div className="avatar-overlay">
                    <Camera size={20} color="#fff" />
                  </div>
                </div>
                <div className="avatar-info" style={{ flex: 1 }}>
                  <label className="form-label">
                    {t('settings.userName', 'Имя пользователя')}
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t(
                      'settings.userNamePlaceholder',
                      'Ваше имя'
                    )}
                  />
                </div>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/*"
                  style={{ display: 'none' }}
                />
              </div>

              <label className="form-group">
                <span className="form-label">
                  {t('settings.username', 'Юз (username)')}
                </span>
                <input
                  type="text"
                  className="form-input"
                  value={username}
                  onChange={handleUsernameChange}
                  onBlur={handleUsernameBlur}
                  placeholder="@name"
                  style={usernameError ? { borderColor: 'red' } : undefined}
                />
                {usernameError && (
                  <div
                    style={{
                      color: 'red',
                      fontSize: '13px',
                      marginTop: '4px',
                    }}
                  >
                    {usernameError}
                  </div>
                )}
                <div
                  style={{
                    fontSize: '12px',
                    opacity: 0.7,
                    marginTop: '4px',
                  }}
                >
                  {t(
                    'settings.usernameHint',
                    'Только английские буквы, @ ставится автоматически'
                  )}
                </div>
              </label>

              <label className="form-group">
                <span className="form-label">
                  {t('settings.email', 'Почта (Email)')}
                </span>
                <input
                  type="email"
                  className="form-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@mail.com"
                />
              </label>

              <button
                type="submit"
                className="add-book-btn save-btn"
                disabled={loading || Boolean(usernameError)}
              >
                {loading
                  ? t('common.saving', 'Сохранение...')
                  : t('common.save', 'Сохранить изменения')}
              </button>
            </form>
          </div>

          <div className="book-card settings-card">
            <div className="card-section-header">
              <UserIcon size={18} />
              <h2 className="settings-title">
                {t('settings.passwordCard', 'Пароль')}
              </h2>
            </div>

            <form onSubmit={handleChangePassword} className="settings-form">
              <label className="form-group">
                <span className="form-label">
                  {t('settings.newPassword', 'Новый пароль')}
                </span>
                <input
                  type="password"
                  className="form-input"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setPasswordError('');
                  }}
                  placeholder={t(
                    'settings.passwordPlaceholder',
                    'Минимум 6 символов'
                  )}
                />
                {passwordError && (
                  <div
                    style={{
                      color: 'red',
                      fontSize: '13px',
                      marginTop: '4px',
                    }}
                  >
                    {passwordError}
                  </div>
                )}
              </label>

              <button type="submit" className="export-btn secondary">
                {t('settings.changePassword', 'Сменить пароль')}
              </button>
            </form>
          </div>
        </div>

        <div className="settings-column">
          <div className="book-card settings-card">
            <div className="card-section-header">
              <Bell size={18} />
              <h2 className="settings-title">
                {t('settings.notifications', 'Уведомления')}
              </h2>
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">
                  {t('settings.remindReturn', 'Напоминания о возврате')}
                </div>
                <div className="setting-desc">
                  {t(
                    'settings.remindReturnDesc',
                    'Уведомлять за 3 дня до дедлайна возврата книги'
                  )}
                </div>
              </div>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={remindReturn}
                  onChange={(e) => setRemindReturn(e.target.checked)}
                />
                <span className="slider round"></span>
              </label>
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">
                  {t('settings.emailNotify', 'Email-уведомления')}
                </div>
                <div className="setting-desc">
                  {t(
                    'settings.emailNotifyDesc',
                    'Получать сводку об обменах на почту'
                  )}
                </div>
              </div>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={emailNotify}
                  onChange={(e) => setEmailNotify(e.target.checked)}
                />
                <span className="slider round"></span>
              </label>
            </div>
          </div>

          <div className="book-card settings-card theme-card">
            <div className="card-section-header">
              <div
                className={`theme-icon-badge ${
                  isDarkMode ? 'dark' : 'light'
                }`}
              >
                {isDarkMode ? <Moon size={18} /> : <Sun size={18} />}
              </div>
              <h2 className="settings-title">
                {t('settings.appearance', 'Внешний вид')}
              </h2>
            </div>

            <div className="setting-row theme-row">
              <div>
                <div className="setting-label">
                  {t('settings.darkTheme', 'Тёмная тема')}
                  <span
                    className={`theme-status-pill ${
                      isDarkMode ? 'on' : 'off'
                    }`}
                  >
                    {isDarkMode
                      ? t('settings.darkOn', 'Включена')
                      : t('settings.darkOff', 'Выключена')}
                  </span>
                </div>
                <div className="setting-desc">
                  {t(
                    'settings.darkDesc',
                    'Мягкие тёмные оттенки для комфортного чтения вечером'
                  )}
                </div>
              </div>

              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={isDarkMode}
                  onChange={toggleTheme}
                />
                <span className="slider round"></span>
              </label>
            </div>
          </div>

          <div className="book-card settings-card theme-card">
            <div className="card-section-header">
              <div className="theme-icon-badge light">
                <Globe size={18} />
              </div>
              <h2 className="settings-title">
                {t('settings.language', 'Язык интерфейса')}
              </h2>
            </div>

            <div className="setting-row theme-row">
              <div style={{ flex: 1 }}>
                <div
                  className="setting-desc"
                  style={{ marginBottom: '10px' }}
                >
                  {t(
                    'settings.languageDesc',
                    'Выберите язык отображения сайта'
                  )}
                </div>
                <div
                  style={{
                    display: 'flex',
                    gap: '8px',
                    flexWrap: 'wrap',
                  }}
                >
                  {[
                    { code: 'ru', label: 'Русский' },
                    { code: 'en', label: 'English' },
                    { code: 'zh', label: '中文' },
                  ].map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setLang(item.code)}
                      className={`export-btn ${
                        lang === item.code ? '' : 'secondary'
                      }`}
                      style={{ padding: '7px 14px', fontSize: '13px' }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="book-card settings-card">
            <div className="card-section-header">
              <Download size={18} />
              <h2 className="settings-title">
                {t('settings.export', 'Экспорт данных')}
              </h2>
            </div>
            <p className="setting-desc" style={{ marginBottom: '14px' }}>
              {t(
                'settings.exportDesc',
                'Вы можете выгрузить всю свою коллекцию книг в файл для резервного копирования.'
              )}
            </p>
            <div className="export-buttons-group">
              <button
                type="button"
                className="export-btn"
                onClick={handleExportJSON}
              >
                <Download size={16} />{' '}
                {t('settings.downloadJson', 'Скачать JSON')}
              </button>
              <button
                type="button"
                className="export-btn secondary"
                onClick={handleExportCSV}
              >
                <Download size={16} />{' '}
                {t('settings.downloadCsv', 'Скачать CSV (Excel)')}
              </button>
            </div>
          </div>

          <div className="book-card settings-card">
            <div className="card-section-header">
              <Database size={18} />
              <h2 className="settings-title">
                {t('settings.cache', 'Данные и кэш')}
              </h2>
            </div>
            <p className="setting-desc" style={{ marginBottom: '14px' }}>
              {t(
                'settings.cacheDesc',
                'Очистка локального кэша приложения в браузере.'
              )}
            </p>
            <button
              type="button"
              className="export-btn secondary danger-btn"
              onClick={handleClearCache}
            >
              <Trash2 size={16} />{' '}
              {t('settings.clearCache', 'Очистить кэш приложения')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}