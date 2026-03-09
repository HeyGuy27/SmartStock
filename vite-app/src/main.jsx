import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import '@fontsource/inter' // Defaults to weight 400
import '@fontsource/inter/300.css' // Light weight
import './index.css'

window.addEventListener('error', (event) => {
  document.body.innerHTML = `<div style="padding: 2rem; background: #fff; z-index: 9999; position: fixed; inset: 0; color: red; font-family: monospace;"><h1>ERROR CAUGHT:</h1><pre>${event.error ? event.error.stack : event.message}</pre></div>`;
});

window.addEventListener('unhandledrejection', (event) => {
  document.body.innerHTML = `<div style="padding: 2rem; background: #fff; z-index: 9999; position: fixed; inset: 0; color: red; font-family: monospace;"><h1>PROMISE ERROR CAUGHT:</h1><pre>${event.reason.stack || event.reason}</pre></div>`;
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
