/* @refresh reload */
import { render } from 'solid-js/web';
import './index.css';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary';

const root = document.getElementById('root');

if (root) {
  render(
    () => (
      <AppErrorBoundary variant="page" contextLabel="Aplikasi Utama">
        <App />
      </AppErrorBoundary>
    ),
    root,
  );
} else {
  console.error('[MyDashboard] Elemen #root tidak ditemukan pada dokumen.');
}
