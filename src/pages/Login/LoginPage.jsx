import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import { useUser } from '../../context/UserContext';
import { useTranslation } from '../../i18n/LanguageContext';
import './LoginPage.css';

const API_BASE = import.meta.env.DEV
  ? '/api'
  : 'https://books-solaris.sherstde.ru/api';

const Login = () => {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const [cookies, setCookie, removeCookie] = useCookies([
    'sessionId', 'userId', 'isAuth', 'userEmail', 'userName', 'userUsername',
  ]);
  const { updateUser } = useUser();
  const { t } = useTranslation();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      let data;
      const contentType = response.headers.get('content-type');

      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || `Ошибка сервера: ${response.status}`);
        }
      } else {
        await response.text();
        throw new Error(`Сервер вернул HTML с ошибкой ${response.status}.`);
      }

      removeCookie('sessionId', { path: '/' });
      removeCookie('userId', { path: '/' });
      removeCookie('isAuth', { path: '/' });
      removeCookie('userEmail', { path: '/' });
      removeCookie('userName', { path: '/' });
      removeCookie('userUsername', { path: '/' });

      if (data.session_id) {
        setCookie('sessionId', data.session_id, { path: '/', maxAge: 86400 });
        setCookie('userId', data.user_id, { path: '/', maxAge: 86400 });
        setCookie('isAuth', 'true', { path: '/', maxAge: 86400 });
        setCookie('userEmail', formData.email, { path: '/', maxAge: 86400 });

        const userName =
          data.user_name || cookies.userName || formData.email.split('@')[0];
        const userUsername =
          data.username || data.user_username || data.login || '';

        setCookie('userName', userName, { path: '/', maxAge: 86400 });
        if (userUsername) {
          setCookie('userUsername', userUsername, { path: '/', maxAge: 86400 });
        }

        updateUser({
          name: userName,
          email: formData.email,
          username: userUsername,
        });
      }

      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="registration-container">
      <form className="registration-form" onSubmit={handleSubmit}>
        <h2>{t('login.title', 'Вход')}</h2>
        {error && (
          <p style={{ color: 'red', textAlign: 'center', marginBottom: '10px' }}>
            {error}
          </p>
        )}

        <div className="input-group">
          <label htmlFor="email">{t('login.email', 'Электронная почта')}</label>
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
          <label htmlFor="password">{t('login.password', 'Пароль')}</label>
          <input
            type="password"
            id="password"
            name="password"
            placeholder="Введите пароль"
            required
            value={formData.password}
            onChange={handleChange}
          />
        </div>

        <button type="submit" className="submit-btn" disabled={loading}>
          {loading ? t('login.loading', 'Вход...') : t('login.submit', 'Войти')}
        </button>

        <p className="login-link">
          {t('login.noAccount', 'Нет аккаунта?')}{' '}
          <Link to="/register">{t('login.registerLink', 'Зарегистрироваться')}</Link>
        </p>
      </form>
    </div>
  );
};

export default Login;