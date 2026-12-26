import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import { useUser } from '../../context/UserContext';
import { useTranslation } from '../../i18n/LanguageContext';
import './RegisterPage.css';

const API_BASE = import.meta.env.DEV
  ? '/api'
  : 'https://books-solaris.sherstde.ru/api';

const formatUsername = (value) => {
  const withoutAt = String(value || '').replace(/^@+/, '');
  const onlyLatin = withoutAt.replace(/[^a-zA-Z]/g, '');
  return '@' + onlyLatin;
};

const usernameLength = (value) => String(value || '').replace(/^@+/, '').length;

const checkUsernameTaken = async (uname) => {
  const value = uname.trim();
  if (usernameLength(value) < 3) return false;

  try {
    let res = await fetch(
      `${API_BASE}/users/search?username=${encodeURIComponent(value)}`
    );

    if (res.status === 404) {
      res = await fetch(`${API_BASE}/users`);
    }

    if (!res.ok) return false;

    const data = await res.json();
    const list = Array.isArray(data) ? data : data.users || data.results || [];

    return list.some(
      (u) =>
        String(u.username || u.login || u.name || '').toLowerCase() ===
        value.toLowerCase()
    );
  } catch {
    return false;
  }
};

const Register = () => {
  const [formData, setFormData] = useState({
    email: '',
    name: '',
    username: '@',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const navigate = useNavigate();

  const [, setCookie] = useCookies(['userName', 'userEmail', 'userUsername']);
  const { updateUser } = useUser();
  const { t } = useTranslation();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (name === 'username') setUsernameError('');
  };

  const handleUsernameChange = (e) => {
    const formatted = formatUsername(e.target.value);
    setFormData((prev) => ({ ...prev, username: formatted }));
    setUsernameError('');
  };

  const handleUsernameBlur = async () => {
    const value = formData.username.trim();

    if (usernameLength(value) < 3) {
      setUsernameError(
        t('settings.usernameShort', 'После @ должно быть минимум 3 английские буквы')
      );
      return;
    }

    const taken = await checkUsernameTaken(value);
    setUsernameError(
      taken ? t('settings.usernameTaken', 'Этот юз уже занят') : ''
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (usernameLength(formData.username) < 3) {
      setUsernameError(
        t('settings.usernameShort', 'После @ должно быть минимум 3 английские буквы')
      );
      return;
    }
    if (usernameError) return;

    setLoading(true);
    setError('');

    try {
      const taken = await checkUsernameTaken(formData.username);
      if (taken) {
        setUsernameError(t('settings.usernameTaken', 'Этот юз уже занят'));
        setLoading(false);
        return;
      }

      const response = await fetch(`${API_BASE}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      let data;
      const contentType = response.headers.get('content-type');

      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
        if (!response.ok) {
          const msg = String(data.message || data.error || '');
          if (response.status === 409 || /username|already|занят|exists/i.test(msg)) {
            setUsernameError(msg || t('settings.usernameTaken', 'Этот юз уже занят'));
            throw new Error(msg || t('settings.usernameTaken', 'Этот юз уже занят'));
          }
          throw new Error(msg || 'Ошибка регистрации');
        }
      } else {
        await response.text();
        if (response.ok) {
          const userName = formData.name;
          const userUsername = formData.username;

          setCookie('userName', userName, { path: '/', maxAge: 86400 });
          setCookie('userEmail', formData.email, { path: '/', maxAge: 86400 });
          setCookie('userUsername', userUsername, { path: '/', maxAge: 86400 });

          updateUser({
            name: userName,
            email: formData.email,
            username: userUsername,
          });

          alert(t('register.success', 'Регистрация успешна! Теперь войдите.'));
          navigate('/login');
          return;
        }
        throw new Error(`Сервер вернул HTML. Ошибка ${response.status}`);
      }

      const userName = data.name || formData.name;
      const userUsername = data.username || data.login || formData.username;

      setCookie('userName', userName, { path: '/', maxAge: 86400 });
      setCookie('userEmail', formData.email, { path: '/', maxAge: 86400 });
      setCookie('userUsername', userUsername, { path: '/', maxAge: 86400 });

      updateUser({
        name: userName,
        email: formData.email,
        username: userUsername,
      });

      alert(t('register.success', 'Регистрация успешна! Теперь войдите.'));
      navigate('/login');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="registration-container">
      <form className="registration-form" onSubmit={handleSubmit}>
        <h2>{t('register.title', 'Регистрация')}</h2>
        {error && (
          <p style={{ color: 'red', textAlign: 'center', marginBottom: '10px' }}>
            {error}
          </p>
        )}

        <div className="input-group">
          <label htmlFor="email">{t('register.email', 'Электронная почта')}</label>
          <input
            type="email"
            id="email"
            name="email"
            placeholder="example@mail.com"
            required
            value={formData.email}
            onChange={handleChange}
          />
        </div>

        <div className="input-group">
          <label htmlFor="name">{t('register.name', 'Имя')}</label>
          <input
            type="text"
            id="name"
            name="name"
            placeholder={t('settings.userNamePlaceholder', 'Ваше имя')}
            required
            value={formData.name}
            onChange={handleChange}
          />
        </div>

        <div className="input-group">
          <label htmlFor="username">{t('register.username', 'Юз (username)')}</label>
          <input
            type="text"
            id="username"
            name="username"
            placeholder="@name"
            required
            value={formData.username}
            onChange={handleUsernameChange}
            onBlur={handleUsernameBlur}
            style={usernameError ? { borderColor: 'red' } : undefined}
          />
          {usernameError && (
            <div style={{ color: 'red', fontSize: '13px', marginTop: '4px' }}>
              {usernameError}
            </div>
          )}
          <div style={{ fontSize: '12px', opacity: 0.7, marginTop: '4px' }}>
            {t('settings.usernameHint', 'Только английские буквы, @ ставится автоматически')}
          </div>
        </div>

        <div className="input-group">
          <label htmlFor="password">{t('register.password', 'Пароль')}</label>
          <input
            type="password"
            id="password"
            name="password"
            placeholder={t('settings.passwordPlaceholder', 'Минимум 6 символов')}
            required
            minLength={6}
            value={formData.password}
            onChange={handleChange}
          />
        </div>

        <button
          type="submit"
          className="submit-btn"
          disabled={loading || Boolean(usernameError)}
        >
          {loading ? t('register.loading', 'Отправка...') : t('register.submit', 'Зарегистрироваться')}
        </button>

        <p className="login-link">
          {t('register.hasAccount', 'Уже есть аккаунт?')}{' '}
          <Link to="/login">{t('register.loginLink', 'Войти')}</Link>
        </p>
      </form>
    </div>
  );
};

export default Register;