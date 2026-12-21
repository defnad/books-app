import React, { useState, useRef, useEffect } from 'react';
import { useCookies } from 'react-cookie';
import { useUser } from '../../context/UserContext';
import {
  Download, Bell, User as UserIcon, Camera, Database, Trash2, Moon, Sun,
} from 'lucide-react';
import './SettingsPage.css';

const API_URL = 'https://books-solaris.sherstde.ru/api';

const formatUsername = (value) => {
  const withoutAt = String(value || '').replace(/^@+/, '');
  const onlyLatin = withoutAt.replace(/[^a-zA-Z]/g, '');
  return '@' + onlyLatin;
};

const usernameLength = (value) => String(value || '').replace(/^@+/, '').length;

export function SettingsPage({ books = [] }) {
  const { user, updateUser } = useUser();
  const [cookies, setCookie] = useCookies([
    'userId', 'sessionId', 'userName', 'userEmail', 'userUsername',
  ]);
  const userId = cookies.userId;
  const sessionId = cookies.sessionId;

  const [name, setName] = useState(
    user?.name || cookies.userName || localStorage.getItem('profileName') || ''
  );
  const [username, setUsername] = useState(
    user?.username || cookies.userUsername || localStorage.getItem('profileUsername') || '@'
  );
  const [email, setEmail] = useState(
    user?.email || cookies.userEmail || localStorage.getItem('profileEmail') || ''
  );
  const [password, setPassword] = useState('');
  const [avatar, setAvatar] = useState(
    user?.avatar || localStorage.getItem('profileAvatar') || ''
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

      if (userId) {
        const me = list.find((u) => String(u.id) === String(userId));
        if (me) {
          if (!name && me.name) setName(me.name);
          if (!email && me.email) setEmail(me.email);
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
      setUsernameError('После @ должно быть минимум 3 английские буквы');
      return;
    }
    setUsernameError(isUsernameTaken(value) ? 'Этот юз уже занят' : '');
  };

  const fileInputRef = useRef(null);

  const handleAvatarClick = () => {
    if (fileInputRef.current) fileInputRef.current.click();
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const imageUrl = URL.createObjectURL(file);
      setAvatar(imageUrl);
      localStorage.setItem('profileAvatar', imageUrl);
      updateUser({ avatar: imageUrl });
    }
  };

  const handleExportJSON = () => {
    if (books.length === 0) {
      alert('У вас пока нет книг для экспорта!');
      return;
    }
    const jsonString = JSON.stringify(books, null, 2);
    const dataUrl = 'data:text/json;charset=utf-8,' + encodeURIComponent(jsonString);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'my_library.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleExportCSV = () => {
    if (books.length === 0) {
      alert('У вас пока нет книг для экспорта!');
      return;
    }
    let csvText = 'ID;Название;Автор;Статус\n';
    books.forEach((book) => {
      let status = 'На полке';
      if (book.is_taken) status = 'Отдана другу';
      if (book.is_borrowed) status = 'Взята почитать';
      csvText += `"${book.id}";"${book.title}";"${book.author}";"${status}"\n`;
    });
    const csvUrl = 'data:text/csv;charset=utf-8,\uFEFF' + encodeURIComponent(csvText);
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
      setUsernameError('После @ должно быть минимум 3 английские буквы');
      return;
    }
    if (usernameError) return;
    if (isUsernameTaken(username)) {
      setUsernameError('Этот юз уже занят');
      return;
    }

    setLoading(true);

    const updatedUser = { name, email, username, avatar };
    updateUser(updatedUser);

    setCookie('userName', name, { path: '/', maxAge: 86400 });
    setCookie('userEmail', email, { path: '/', maxAge: 86400 });
    setCookie('userUsername', username, { path: '/', maxAge: 86400 });
    localStorage.setItem('profileName', name);
    localStorage.setItem('profileEmail', email);
    localStorage.setItem('profileUsername', username);
    if (avatar) localStorage.setItem('profileAvatar', avatar);

    setTimeout(() => {
      setLoading(false);
      alert('Настройки профиля сохранены!');
    }, 200);
  };

  const handleChangePassword = (e) => {
    e.preventDefault();
    if (password.length < 6) {
      setPasswordError('Пароль должен быть минимум 6 символов');
      return;
    }
    setPasswordError('');
    alert('Пароль изменён (локально). Для смены на сервере нужен эндпоинт на бэкенде.');
    setPassword('');
  };

  const handleClearCache = () => {
    if (window.confirm('Вы уверены? Это сбросит кэш и выйдет из аккаунта.')) {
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
              <h2 className="settings-title">Профиль и безопасность</h2>
            </div>

            <form onSubmit={handleSubmit} className="settings-form">
              <div className="avatar-upload-block" style={{ marginBottom: '14px' }}>
                <div className="avatar-preview-wrapper" onClick={handleAvatarClick}>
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
                  <label className="form-label">Имя пользователя</label>
                  <input
                    type="text"
                    className="form-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ваше имя"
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
                <span className="form-label">Юз (username)</span>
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
                  <div style={{ color: 'red', fontSize: '13px', marginTop: '4px' }}>
                    {usernameError}
                  </div>
                )}
                <div style={{ fontSize: '12px', opacity: 0.7, marginTop: '4px' }}>
                  Только английские буквы, @ ставится автоматически
                </div>
              </label>

              <label className="form-group">
                <span className="form-label">Почта (Email)</span>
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
                {loading ? 'Сохранение...' : 'Сохранить изменения'}
              </button>
            </form>
          </div>

          <div className="book-card settings-card">
            <div className="card-section-header">
              <UserIcon size={18} />
              <h2 className="settings-title">Пароль</h2>
            </div>

            <form onSubmit={handleChangePassword} className="settings-form">
              <label className="form-group">
                <span className="form-label">Новый пароль</span>
                <input
                  type="password"
                  className="form-input"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setPasswordError('');
                  }}
                  placeholder="Минимум 6 символов"
                />
                {passwordError && (
                  <div style={{ color: 'red', fontSize: '13px', marginTop: '4px' }}>
                    {passwordError}
                  </div>
                )}
              </label>

              <button type="submit" className="export-btn secondary">
                Сменить пароль
              </button>
            </form>
          </div>
        </div>

        <div className="settings-column">
          <div className="book-card settings-card">
            <div className="card-section-header">
              <Bell size={18} />
              <h2 className="settings-title">Уведомления</h2>
            </div>
            <div className="setting-row">
              <div>
                <div className="setting-label">Напоминания о возврате</div>
                <div className="setting-desc">Уведомлять за 3 дня до дедлайна возврата книги</div>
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
                <div className="setting-label">Email-уведомления</div>
                <div className="setting-desc">Получать сводку об обменах на почту</div>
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
              <div className={`theme-icon-badge ${isDarkMode ? 'dark' : 'light'}`}>
                {isDarkMode ? <Moon size={18} /> : <Sun size={18} />}
              </div>
              <h2 className="settings-title">Внешний вид</h2>
            </div>

            <div className="setting-row theme-row">
              <div>
                <div className="setting-label">
                  Тёмная тема
                  <span className={`theme-status-pill ${isDarkMode ? 'on' : 'off'}`}>
                    {isDarkMode ? 'Включена' : 'Выключена'}
                  </span>
                </div>
                <div className="setting-desc">
                  Мягкие тёмные оттенки для комфортного чтения вечером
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

          <div className="book-card settings-card">
            <div className="card-section-header">
              <Download size={18} />
              <h2 className="settings-title">Экспорт данных</h2>
            </div>
            <p className="setting-desc" style={{ marginBottom: '14px' }}>
              Вы можете выгрузить всю свою коллекцию книг в файл для резервного копирования.
            </p>
            <div className="export-buttons-group">
              <button type="button" className="export-btn" onClick={handleExportJSON}>
                <Download size={16} /> Скачать JSON
              </button>
              <button type="button" className="export-btn secondary" onClick={handleExportCSV}>
                <Download size={16} /> Скачать CSV (Excel)
              </button>
            </div>
          </div>

          <div className="book-card settings-card">
            <div className="card-section-header">
              <Database size={18} />
              <h2 className="settings-title">Данные и кэш</h2>
            </div>
            <p className="setting-desc" style={{ marginBottom: '14px' }}>
              Очистка локального кэша приложения в браузере.
            </p>
            <button type="button" className="export-btn secondary danger-btn" onClick={handleClearCache}>
              <Trash2 size={16} /> Очистить кэш приложения
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}