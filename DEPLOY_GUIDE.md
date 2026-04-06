# 🚀 Deploying QuizAI to the Web

Since this app uses a **Node.js backend** (to securely talk to the Groq AI API and manage auth), we can't just deploy it as a static website. We need a cloud host that runs Node.js. 

**[Render](https://render.com/)** or **[Railway](https://railway.app/)** are the easiest, free ways to launch this project. 

Here is everything you need to do, step by step, using **Render**:

---

### Step 1: Push Your Code to GitHub
Render needs to pull your code from a Git repository.
1. Go to [GitHub.com](https://github.com/) and create a new repository (e.g. `quiz-ai-platform`).
2. Open a terminal in your project directory (or use VS Code's Source Control) and run these commands:
```bash
git init
git add .
git commit -m "Initial commit for QuizAI"
git branch -M main
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/quiz-ai-platform.git
git push -u origin main
```
> **Note:** I have intentionally created a `.gitignore` file that hides your `.env` so you do **not** accidentally leak your Groq or Gmail API keys to GitHub!

---

### Step 2: Create a Web Service on Render
1. Go to [Render](https://dashboard.render.com/) and sign up with GitHub.
2. Click **New +** > **Web Service**.
3. Select **"Build and deploy from a Git repository"** and click **Next**.
4. Connect the GitHub repository you just created (`quiz-ai-platform`).

---

### Step 3: Configure the Render Setup
Fill out the configuration page exactly like this:
- **Name:** `quizai-app` (or whatever you prefer)
- **Region:** Any (closest to you)
- **Branch:** `main`
- **Runtime:** `Node`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Instance Type:** `Free` (or whatever plan you prefer)

---

### Step 4: Add Environment Variables
This is the most crucial part! Since your `.env` didn't get uploaded to GitHub, we have to securely tell Render what your API keys are.

Scroll down to the **Environment Variables** section, click **"Add Environment Variable"** and add these four key-value pairs exactly as they are in your local `.env`:

* `GROQ_API_KEY` (Your Groq Key)
* `GMAIL_USER` (`jeevancharanmu@gmail.com`)
* `GMAIL_APP_PASSWORD` (`dvpyiixqyqwsdymh`)
* `JWT_SECRET` (`quizai-super-secret-2024`)

> ⚠️ Do not skip this step! Without these variables, user registration/logins and AI Quiz Generation won't work on the live URL.

---

### Step 5: Deploy!
Click the big **Create Web Service** button at the bottom. 
Render will take a minute or two to automatically download your code, install the dependencies, and start the local server.

Once the logs say _"Your service is live 🎉"_, you can click the `https://xxxx.onrender.com` URL at the top left to play your game live on the internet! 

---

### ⚠️ Important Note on Free Tier Data Resets
Because we used JSON files (`users.json`, `results.json`) to store user accounts and scores locally, they will reset periodically on Render's free tier. Every time the server sleeps or redeploys, the leaderboards and accounts will wipe. 

If this happens to be a problem, the long-term solution is moving the save logic from `users.json` to a real free database (like MongoDB or Supabase). Let me know if you want to swap the file system to a real database before deploying!
