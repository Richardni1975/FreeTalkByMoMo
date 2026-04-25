import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContextWeb'

export default function Profile() {
  const navigate = useNavigate()
  const { user, profile, signOut } = useAuth()

  const handleLogout = async () => {
    if (window.confirm('确定要退出登录吗？')) {
      await signOut()
      navigate('/login')
    }
  }

  const isGuest = localStorage.getItem('isGuest') === 'true'
  const guestNickname = localStorage.getItem('guestNickname')

  return (
    <div className="min-h-screen bg-background">
      <div className="px-6 py-8 bg-gradient-primary">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 bg-primary-foreground/20 rounded-full flex items-center justify-center">
              <div className="i-mdi-account text-5xl text-primary-foreground" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-primary-foreground mb-1">
                {isGuest ? guestNickname : profile?.nickname || profile?.username || '未登录'}
              </h2>
              <p className="text-xl text-primary-foreground opacity-90">
                {isGuest ? '访客用户' : profile?.role === 'admin' ? '管理员' : '普通用户'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-6 space-y-3">
        <button
          type="button"
          onClick={() => navigate('/rooms')}
          className="w-full bg-card rounded-xl p-4 shadow-card border border-border text-left hover:shadow-elegant transition-shadow"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="i-mdi-chat text-3xl text-primary" />
              <span className="text-xl text-foreground">返回聊天室列表</span>
            </div>
            <div className="i-mdi-chevron-right text-2xl text-muted-foreground" />
          </div>
        </button>

        {!isGuest && user ? (
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-4 bg-destructive text-destructive-foreground text-xl font-medium rounded-xl shadow-card"
          >
            <div className="flex items-center justify-center gap-2">
              <div className="i-mdi-logout text-2xl" />
              退出登录
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="w-full py-4 bg-primary text-primary-foreground text-xl font-medium rounded-xl shadow-elegant"
          >
            <div className="flex items-center justify-center gap-2">
              <div className="i-mdi-login text-2xl" />
              登录/注册
            </div>
          </button>
        )}
      </div>

      <div className="max-w-4xl mx-auto px-6 py-4">
        <p className="text-center text-base text-muted-foreground">
          即时群聊Web应用 v1.0.0
        </p>
        <p className="text-center text-base text-muted-foreground mt-2">
          支持匿名聊天、实时消息、消息撤回
        </p>
      </div>
    </div>
  )
}
