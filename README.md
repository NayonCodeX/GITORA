# 💻 Gitora — Terminal & Git Playground

**Gitora** is a free, offline-first web terminal by [Nayon Ahamed — NayonCodeX](https://github.com/NayonCodeX).
A personal Android terminal inspired by Termux, rebuilt for the browser: run Linux-like commands, manage files,
use Git, and run JavaScript — all on your device, no account, no server, no install needed.

> গিটোরা — ব্রাউজারে টার্মিনাল। অফলাইনে চলে, আপনার ফাইল আপনার ডিভাইসেই থাকে। কোনো অ্যাকাউন্ট লাগে না।

## ⬇️ Download

**[⬇️ Download Gitora (ZIP)](https://github.com/NayonCodeX/GITORA/archive/refs/heads/main.zip)** — one click, the whole app downloads as a ZIP file. Unzip it and double-click `index.html`.

Or on GitHub: click the green **Code** button → **Download ZIP**.

**🌐 Use it online (no download needed):** https://nayoncodex.github.io/GITORA/

## ✨ Features

- **💻 Real working terminal** — a command parser that actually runs commands, not a demo
- **📁 Virtual file system** — `ls`, `cd`, `mkdir`, `touch`, `cat`, `write`, `rm`, `cp`, `mv`, `wc`, `grep` — files are saved in localStorage and survive reloads
- **📝 File editor** — `edit <file>` opens any file in the editor pane below the terminal
- **🔀 Git simulation** — `git init`, `git status`, `git add`, `git commit -m "msg"`, `git log`, `git branch`, `git checkout -b` with real commit objects (hash, message, timestamp, file snapshot) stored on your device
- **⚡ JavaScript runner** — `js <expression>` evaluates JavaScript and prints the result (the Node.js stand-in)
- **⌨️ Shell comforts** — command history with ↑ / ↓, Tab completion for commands and file names, `Ctrl+L` to clear
- **↩️ Redirection** — `echo hello > file.txt` writes a file, `>>` appends
- **📴 Works offline** — PWA manifest + service worker, installable on phone and desktop
- **⬇ Export / ⬆ Import** — back up and restore your whole virtual file system as JSON
- **📱 Mobile-first, responsive** — dark terminal theme, designed for phones first
- **🌐 Bangla + English** — UI text in both languages where sensible

## ⌨️ Commands

| Command | What it does |
|---|---|
| `help` | Show the full command list |
| `echo <text>` | Print text (`echo hi > file.txt` writes a file, `>>` appends) |
| `pwd` | Print the current directory |
| `ls [-a] [dir]` | List files |
| `cd <dir>` | Change directory (`cd ~` home, `cd ..` up) |
| `mkdir [-p] <dir>` | Create a directory |
| `touch <file>` | Create an empty file |
| `cat <file>…` | Show file contents |
| `write <file> <text>` | Write text into a file |
| `edit <file>` | Open a file in the editor pane |
| `rm [-r] <path>` | Delete a file (or a directory with `-r`) |
| `cp <src> <dst>` | Copy a file |
| `mv <src> <dst>` | Move / rename a file or directory |
| `wc <file>` | Count lines, words and characters |
| `grep [-i] <pattern> <file>` | Show lines matching a pattern |
| `js <expression>` | Run JavaScript and print the result |
| `git init` | Start a Git repo in the current directory |
| `git status` | Show staged, modified and untracked files |
| `git add <file|.` | Stage changes |
| `git commit -m "msg"` | Save a snapshot commit |
| `git log` | Show commit history |
| `git branch [name]` | List branches or create one |
| `git checkout [-b] <branch>` | Switch branch (or create and switch with `-b`) |
| `date` | Current date and time |
| `whoami` | Current user |
| `uname [-a]` | System name |
| `neofetch` | System information |
| `history` | Commands you typed |
| `clear` | Clear the screen |
| `reset` | Reset the file system to its fresh state |

## 🚀 How to use (download & run)

Anyone can download and use it — no build step, no install, no server:

1. **Download:** Click the green **Code** button on GitHub → **Download ZIP**, unzip it.
   Or clone it:
   ```bash
   git clone https://github.com/NayonCodeX/GITORA.git
   cd GITORA
   ```
2. **Open:** Double-click `index.html` — the terminal opens in your browser.
3. **Install (optional):** In Chrome/Edge on Android or desktop, use the **Install** button in the app (or the browser's "Install app" menu) to add it to your home screen. It then works offline.
4. **Use:** Try `ls`, `cat welcome.txt`, `cd projects/hello`, then `git init`, `git add .`, `git commit -m "first commit"`, `git log`.

> **Live app:** https://nayoncodex.github.io/GITORA/ — the terminal runs directly in your browser via GitHub Pages, no download needed.

## 🗂 Files

| File | What it does |
|---|---|
| `index.html` | Terminal UI + SEO meta / Open Graph tags |
| `styles.css` | Mobile-first dark terminal theme |
| `app.js` | All logic: terminal, virtual file system, Git, JavaScript runner |
| `manifest.json` | PWA manifest (installable) |
| `sw.js` | Service worker (offline cache) |
| `icon.svg` | App icon (terminal prompt) |
| `sitemap.xml` / `robots.txt` | Search-engine discoverability |

## 🔒 Privacy

Your files, Git repos and command history are stored **only on your device** (localStorage). Nothing is uploaded to any server. Export JSON only when you choose to.

## 🛠 Built with

Plain HTML, CSS and JavaScript — no framework, no build step, no dependencies.

## 👤 Author

**Nayon Ahamed — NayonCodeX**
- GitHub: https://github.com/NayonCodeX
- Email: treadingnayon@gmail.com
- Company: NayonCodeX Technologies, Bangladesh

## 📄 License

Open-source under the **GNU General Public License v3.0 (GPL-3.0)** — free to use, share and modify under its terms.
