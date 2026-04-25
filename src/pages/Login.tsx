import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContextWeb'

export default function Login() {
  const navigate = useNavigate()
  const { signInWithUsername, signUpWithUsername } = useAuth()
  const [mode, setMode] = useState<'login' | 'register' | 'guest'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleLogin = async () => {
    if (!username || !password) {
      alert('请输入用户名和密码')
      return
    }

    if (!agreed) {
      alert('请同意用户协议和隐私政策')
      return
    }

    setLoading(true)
    const { error } = await signInWithUsername(username, password)
    setLoading(false)

    if (error) {
      alert(error.message || '登录失败')
    } else {
      navigate('/rooms')
    }
  }

  const handleRegister = async () => {
    if (!username || !password) {
      alert('请输入用户名和密码')
      return
    }

    if (!agreed) {
      alert('请同意用户协议和隐私政策')
      return
    }

    setLoading(true)
    const { error } = await signUpWithUsername(username, password)
    setLoading(false)

    if (error) {
      alert(error.message || '注册失败')
    } else {
      navigate('/rooms')
    }
  }

  const handleGuestEnter = () => {
    if (!nickname.trim()) {
      alert('请输入昵称')
      return
    }

    if (!agreed) {
      alert('请同意用户协议和隐私政策')
      return
    }

    localStorage.setItem('guestNickname', nickname)
    localStorage.setItem('isGuest', 'true')
    navigate('/rooms')
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-6 py-8">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-24 h-24 bg-gradient-primary rounded-2xl flex items-center justify-center mb-4 shadow-elegant">
            <div className="i-mdi-chat text-6xl text-primary-foreground" />
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">即时群聊</h1>
          <p className="text-xl text-muted-foreground">安全、匿名、实时</p>
        </div>

        <div className="bg-card rounded-xl p-6 shadow-card mb-6">
          <div className="flex gap-2 mb-6">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 py-3 rounded-lg text-xl font-medium transition-all ${
                mode === 'login'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary text-secondary-foreground'
              }`}
            >
              登录
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 py-3 rounded-lg text-xl font-medium transition-all ${
                mode === 'register'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary text-secondary-foreground'
              }`}
            >
              注册
            </button>
            <button
              type="button"
              onClick={() => setMode('guest')}
              className={`flex-1 py-3 rounded-lg text-xl font-medium transition-all ${
                mode === 'guest'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary text-secondary-foreground'
              }`}
            >
              访客
            </button>
          </div>

          {mode === 'guest' ? (
            <div className="space-y-4">
              <div>
                <div className="block text-xl text-foreground mb-2">昵称</div>
                <input
                  className="w-full text-xl text-foreground bg-background border-2 border-input rounded-lg px-4 py-3 outline-none focus:border-primary transition-colors"
                  placeholder="请输入昵称"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="block text-xl text-foreground mb-2">用户名</div>
                <input
                  className="w-full text-xl text-foreground bg-background border-2 border-input rounded-lg px-4 py-3 outline-none focus:border-primary transition-colors"
                  placeholder="请输入用户名"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>

              <div>
                <div className="block text-xl text-foreground mb-2">密码</div>
                <input
                  type="password"
                  className="w-full text-xl text-foreground bg-background border-2 border-input rounded-lg px-4 py-3 outline-none focus:border-primary transition-colors"
                  placeholder="请输入密码"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 mt-6 mb-6 cursor-pointer" onClick={() => setAgreed(!agreed)}>
            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
              agreed ? 'bg-primary border-primary' : 'border-border'
            }`}>
              {agreed && <div className="i-mdi-check text-xl text-primary-foreground" />}
            </div>
            <span className="text-base text-muted-foreground">
              我已阅读并同意《用户协议》和《隐私政策》
            </span>
          </div>

          {mode === 'guest' ? (
            <button
              type="button"
              onClick={handleGuestEnter}
              disabled={loading}
              className="w-full py-4 bg-gradient-primary text-primary-foreground text-xl font-medium rounded-lg shadow-elegant disabled:opacity-50"
            >
              {loading ? '进入中...' : '进入聊天室'}
            </button>
          ) : (
            <button
              type="button"
              onClick={mode === 'login' ? handleLogin : handleRegister}
              disabled={loading}
              className="w-full py-4 bg-gradient-primary text-primary-foreground text-xl font-medium rounded-lg shadow-elegant disabled:opacity-50"
            >
              {loading ? '处理中...' : mode === 'login' ? '登录' : '注册'}
            </button>
          )}
        </div>

        <p className="text-center text-base text-muted-foreground">
          支持匿名聊天、语音消息、消息撤回等功能
        </p>
      </div>
    </div>
  )
}
