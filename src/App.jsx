import React from 'react'
import { BrowserRouter } from 'react-router-dom'
import { BASE_URL } from './config.js'
import AppRoutes from './routes/AppRoutes.jsx'
import { SidebarProvider } from './contexts/SidebarContext.jsx'
import { ToastProvider } from './contexts/ToastContext.jsx'

function App() {
  return (
    <BrowserRouter basename={BASE_URL || undefined}>
      <ToastProvider>
        <SidebarProvider>
          <AppRoutes />
        </SidebarProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}

export default App
