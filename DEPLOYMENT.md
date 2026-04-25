# 🚀 即时群聊Web应用 - 快速部署指南

## 📋 部署前准备

### 1. 确保Supabase后端已配置
- ✅ 数据库表已创建（migrations已应用）
- ✅ RLS策略已启用
- ✅ Edge Functions已部署
- ✅ Realtime已启用

### 2. 获取Supabase凭证
登录 [Supabase Dashboard](https://app.supabase.com/)，获取：
- `SUPABASE_URL`：项目URL
- `SUPABASE_ANON_KEY`：匿名密钥（anon key）

---

## 🌐 方式一：部署到Vercel（推荐，最简单）

### 步骤：

1. **推送代码到GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin YOUR_GITHUB_REPO_URL
   git push -u origin main
   ```

2. **登录Vercel**
   - 访问 [vercel.com](https://vercel.com/)
   - 使用GitHub账号登录

3. **导入项目**
   - 点击 "New Project"
   - 选择你的GitHub仓库
   - 点击 "Import"

4. **配置环境变量**（可选）
   - 在 "Environment Variables" 中添加：
     ```
     VITE_SUPABASE_URL=your_supabase_url
     VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
     ```
   - 或者直接在代码中配置（`src/client/supabase.ts`）

5. **部署**
   - 点击 "Deploy"
   - 等待几分钟，部署完成！
   - 获得一个 `https://your-app.vercel.app` 地址

### 优势：
- ✅ 完全免费
- ✅ 自动HTTPS
- ✅ 全球CDN加速
- ✅ 每次git push自动部署
- ✅ 零配置，开箱即用

---

## 🎯 方式二：部署到Netlify

### 步骤：

1. **推送代码到GitHub**（同上）

2. **登录Netlify**
   - 访问 [netlify.com](https://www.netlify.com/)
   - 使用GitHub账号登录

3. **导入项目**
   - 点击 "Add new site" → "Import an existing project"
   - 选择你的GitHub仓库

4. **配置构建设置**
   - Build command: `pnpm build`
   - Publish directory: `dist`

5. **配置环境变量**（可选）
   - 在 "Site settings" → "Environment variables" 中添加：
     ```
     VITE_SUPABASE_URL=your_supabase_url
     VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
     ```

6. **部署**
   - 点击 "Deploy site"
   - 获得一个 `https://your-app.netlify.app` 地址

---

## 💻 方式三：部署到自己的服务器

### 步骤：

1. **本地构建**
   ```bash
   pnpm install
   pnpm build
   ```

2. **上传文件**
   - 将 `dist/` 目录中的所有文件上传到服务器
   - 可以使用FTP、SCP或其他方式

3. **配置Web服务器**

   **Nginx配置示例：**
   ```nginx
   server {
       listen 80;
       server_name your-domain.com;
       root /path/to/dist;
       index index.html;

       location / {
           try_files $uri $uri/ /index.html;
       }
   }
   ```

   **Apache配置示例：**
   ```apache
   <VirtualHost *:80>
       ServerName your-domain.com
       DocumentRoot /path/to/dist

       <Directory /path/to/dist>
           Options Indexes FollowSymLinks
           AllowOverride All
           Require all granted
           RewriteEngine On
           RewriteBase /
           RewriteRule ^index\.html$ - [L]
           RewriteCond %{REQUEST_FILENAME} !-f
           RewriteCond %{REQUEST_FILENAME} !-d
           RewriteRule . /index.html [L]
       </Directory>
   </VirtualHost>
   ```

4. **重启Web服务器**
   ```bash
   # Nginx
   sudo systemctl restart nginx

   # Apache
   sudo systemctl restart apache2
   ```

---

## 🔧 配置Supabase连接

### 方式A：直接在代码中配置（简单）

编辑 `src/client/supabase.ts`：

```typescript
const supabaseUrl = 'https://your-project.supabase.co'
const supabaseAnonKey = 'your-anon-key'
```

然后重新构建和部署。

### 方式B：使用环境变量（推荐）

1. **创建 `.env` 文件**（本地开发）
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

2. **修改 `src/client/supabase.ts`**
   ```typescript
   const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
   const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
   ```

3. **在部署平台配置环境变量**
   - Vercel: Project Settings → Environment Variables
   - Netlify: Site settings → Environment variables

---

## ✅ 部署后检查清单

- [ ] 网站可以正常访问
- [ ] 可以注册新用户
- [ ] 可以登录
- [ ] 可以创建聊天室
- [ ] 可以发送消息
- [ ] 实时消息推送正常工作
- [ ] 可以撤回消息
- [ ] 访客模式正常工作

---

## 🎉 分享给朋友

部署完成后，你可以：

1. **直接分享链接**
   - 发送你的网站地址给朋友
   - 例如：`https://your-app.vercel.app`

2. **生成二维码**
   - 使用在线工具生成网站二维码
   - 朋友扫码即可访问

3. **添加到手机主屏幕**
   - 在手机浏览器中打开网站
   - 点击"添加到主屏幕"
   - 像App一样使用

---

## 🆘 常见问题

### Q1: 部署后无法连接Supabase？
**A:** 检查Supabase URL和Key是否正确配置。

### Q2: 实时消息不工作？
**A:** 确保Supabase Realtime已启用，并且表已添加到Realtime publication。

### Q3: 页面刷新后404？
**A:** 需要配置Web服务器的路由重写规则（见上方配置示例）。

### Q4: 如何更新网站？
**A:** 
- Vercel/Netlify: 直接git push，自动部署
- 自己的服务器: 重新构建后上传dist目录

---

## 📞 需要帮助？

如果遇到问题：
1. 检查浏览器控制台的错误信息
2. 检查Supabase Dashboard的日志
3. 确保所有配置正确

---

**恭喜！你的即时群聊应用已经上线了！** 🎊

现在任何人都可以通过浏览器访问你的应用，无需下载、无需审核、即开即用！
