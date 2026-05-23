import React from 'react'
import ReactDOM from 'react-dom/client'
import 'posthog-js/dist/exception-autocapture'
import posthog from 'posthog-js/dist/module.no-external'
import App from './App.jsx'
import './index.css'

const phKey = import.meta.env.VITE_POSTHOG_KEY
const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
if (phKey && !isLocal) {
  posthog.init(phKey, {
    api_host: import.meta.env.VITE_POSTHOG_HOST ?? 'https://us.i.posthog.com',
    defaults: '2026-01-30',
    person_profiles: 'identified_only',
    capture_pageview: true,
    capture_pageleave: true,
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
