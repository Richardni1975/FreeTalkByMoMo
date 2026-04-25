import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContextWeb'
import Login from './pages/Login'
import Rooms from './pages/Rooms'
import Chat from './pages/Chat'
import Profile from './pages/Profile'
import History from './pages/History'
import Search from './pages/Search'

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/rooms" element={<Rooms />} />
        <Route path="/chat/:roomId" element={<Chat />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/history/:roomId" element={<History />} />
        <Route path="/search/:roomId" element={<Search />} />
        <Route path="/" element={<Navigate to="/rooms" replace />} />
      </Routes>
    </AuthProvider>
  )
}
