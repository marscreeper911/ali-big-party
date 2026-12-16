# 🦊 《阿狸大聚会》零门槛联机部署指南（保姆级）

本游戏采用**前后端一体化架构**（网页端 + WebSocket 实时联机服务器运行在同一个端口上），无需折腾数据库或跨域配置。下面提供两种免费方案，按需任选其一即可！

---

## 方案一：立即可玩 · Windows 一键本地开服（最简单，0 注册）

适合：**现在就想拉朋友开黑玩几把**，无需注册任何云平台账号，无需设置路由器端口转发。

### 操作步骤（仅需 2 步）
1. 在项目文件夹中，**双击运行 `一键开服联机.bat`**。
2. 等待 5 秒左右，黑色窗口中会出现一段类似下面的绿色/白色公网链接：
   ```text
   https://happy-fox-party.trycloudflare.com
   ```
3. **开始联机**：
   - 你自己可以在浏览器打开 `http://localhost:3001`（或直接打开上面那个公网链接）。
   - **把 `https://xxxx.trycloudflare.com` 发给微信/QQ 好友**（手机和电脑都能直接点开！）。
   - 你点击「创建联机房间」后，点右上角**「复制邀请链接」**发给朋友，朋友点开就能自动填入房间号一键入座！

> **温馨提示**：
> - 首次运行会自动下载约 30MB 的官方 `cloudflared.exe` 穿透工具到 `tools/` 目录，以后双击秒开。
> - 玩完后直接关闭两个命令行窗口即可停止服务，不占用电脑后台资源。
> - 每次重新启动生成的临时公网链接会变化；如果希望链接**永久固定**，请看下方方案二。

---

## 方案二：永久在线 · 免费云平台 Render 一键部署（推荐长期玩）

适合：**希望拥有一个永久固定网址**，电脑关机后朋友也能随时打开一起玩。Render 免费套餐原生完美支持 WebSocket 实时联机。

### 准备工作（约 3 分钟）
1. 注册一个免费的 [GitHub](https://github.com) 账号（已有可跳过）。
2. 注册一个免费的 [Render](https://render.com) 账号（直接点「Continue with GitHub」一键登录最快）。

### 上传与部署步骤
1. **上传代码到 GitHub**：
   - 登录 GitHub，点击右上角 **`+` → `New repository`**，仓库名填 `ali-big-party`，点击 `Create repository`。
   - 项目已内置 `.gitignore`，会自动跳过庞大的原始扫描图，只上传约 6MB 的高清 WebP 压缩素材和代码，上传极快！
   - 在本文件夹打开终端（在文件夹地址栏输入 `cmd` 回车），依次复制执行：
     ```bash
     git init
     git add .
     git commit -m "init ali big party"
     git branch -M main
     git remote add origin https://github.com/你的用户名/ali-big-party.git
     git push -u origin main
     ```
2. **在 Render 一键部署**：
   - 打开 [Render Dashboard](https://dashboard.render.com)，点击右上角 **`New +` → `Blueprint`**（蓝图部署）。
   - 选择你刚刚上传的 `ali-big-party` 仓库，点击 **`Connect`**。
   - Render 会自动识别项目根目录已配置好的 `render.yaml`（自动选择新加坡节点、免费套餐、自动执行 `npm install && npm run build` 与 `npm start`）。
   - 点击底部的 **`Apply`**，等待约 2 分钟构建完成。
3. **获取永久联机网址**：
   - 状态变为绿色的 **`Live`** 后，页面左上角会出现类似 `https://ali-big-party.onrender.com` 的永久 HTTPS 网址，发给朋友即可随时跨端联机！

> **Render 免费版小贴士**：
> - 免费实例如果连续 15 分钟无人访问会自动休眠，下次有人打开网页时等待约 20–30 秒即可自动唤醒，对局进行期间（有 WebSocket 心跳连接）不会休眠。

---

## 常用本地开发命令（进阶可选）

```bash
# 开发模式（前端热更新 + 后端自动重载）
npm run dev

# 生产构建（编译前端 dist/ 与服务端 dist-server/）
npm run build

# 启动生产服务器（默认端口 3001）
npm start

# 运行权威规则引擎自动化对战校验测试
npm test
```
