import './i18n.js' // must init before App renders — synchronous, so no flash of untranslated content
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import '@fontsource/inter' // Defaults to weight 400
import '@fontsource/inter/300.css' // Light weight
import './index.css'

// Browser extensions (MetaMask, ad blockers, password managers, etc.) inject scripts into every
// page and can throw their own unrelated errors/rejections in the page's global scope — those
// aren't bugs in this app, so blowing away the whole UI for them would be a false alarm. Our own
// bundled code never runs from a *-extension:// origin, so that's a reliable way to tell "someone
// else's extension broke" apart from "our app broke".
function isExtensionNoise(err) {
  const stack = (err && err.stack) || String(err);
  return /-extension:\/\//.test(stack);
}

window.addEventListener('error', (event) => {
  if (isExtensionNoise(event.error)) return;
  document.body.innerHTML = `<div style="padding: 2rem; background: #fff; z-index: 9999; position: fixed; inset: 0; color: red; font-family: monospace;"><h1>ERROR CAUGHT:</h1><pre>${event.error ? event.error.stack : event.message}</pre></div>`;
});

window.addEventListener('unhandledrejection', (event) => {
  if (isExtensionNoise(event.reason)) return;
  document.body.innerHTML = `<div style="padding: 2rem; background: #fff; z-index: 9999; position: fixed; inset: 0; color: red; font-family: monospace;"><h1>PROMISE ERROR CAUGHT:</h1><pre>${event.reason.stack || event.reason}</pre></div>`;
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />,
)
