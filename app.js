/* Gitora — a real working web terminal + Git playground.
   Plain JavaScript, no dependencies. Virtual file system and Git
   repos live in localStorage, so files and commits survive reloads. */
(function () {
  'use strict';

  /* ---------- storage keys ---------- */
  var FS_KEY = 'gitora-fs-v1';
  var GIT_KEY = 'gitora-git-v1';
  var HIST_KEY = 'gitora-history-v1';

  /* ---------- DOM ---------- */
  var terminal = document.getElementById('terminal');
  var input = document.getElementById('cmdInput');
  var promptLabel = document.getElementById('promptLabel');
  var helpPanel = document.getElementById('helpPanel');
  var helpToggle = document.getElementById('helpToggle');
  var editorPane = document.getElementById('editorPane');
  var editorFile = document.getElementById('editorFile');
  var editorText = document.getElementById('editorText');
  var editorStatus = document.getElementById('editorStatus');
  var sessionStart = Date.now();

  /* ---------- seed file system ---------- */
  function seedFS() {
    return {
      type: 'dir',
      children: {
        home: {
          type: 'dir',
          children: {
            nayon: {
              type: 'dir',
              children: {
                'welcome.txt': {
                  type: 'file',
                  content: [
                    'Welcome to Gitora!',
                    '',
                    'Gitora is a personal terminal in your browser, inspired by Termux.',
                    'Type "help" to see every command.',
                    '',
                    'Try these first:',
                    '  ls                     list files here',
                    '  cat welcome.txt        read this file',
                    '  cd projects/hello      enter the sample project',
                    '  git init               start a Git repo',
                    '  git add .              stage everything',
                    '  git commit -m "first commit"',
                    '  git log                see your commit',
                    '  js 2 + 3 * 4           run JavaScript',
                    '',
                    'স্বাগতম! "help" লিখে সব কমান্ড দেখুন।',
                    'আপনার ফাইল শুধু এই ব্রাউজারেই থাকে — কিছুই সার্ভারে যায় না।'
                  ].join('\n')
                },
                'notes.txt': {
                  type: 'file',
                  content: [
                    'My notes',
                    '--------',
                    '- Gitora runs fully offline in the browser.',
                    '- Files live in localStorage, commits too.',
                    '- Use "edit notes.txt" to open this file in the editor below.',
                    '- Use "Export FS" (top right) to back up everything as JSON.'
                  ].join('\n')
                },
                projects: {
                  type: 'dir',
                  children: {
                    hello: {
                      type: 'dir',
                      children: {
                        'README.md': {
                          type: 'file',
                          content: [
                            '# hello',
                            '',
                            'A tiny sample project inside Gitora.',
                            'Run `git init` here, then add and commit it.',
                            '',
                            'Files:',
                            '- main.py — prints a greeting',
                            '- app.js — prints a greeting'
                          ].join('\n')
                        },
                        'main.py': {
                          type: 'file',
                          content: 'print("Hello from Gitora!")\nprint("Try: js 40 + 2")\n'
                        },
                        'app.js': {
                          type: 'file',
                          content: 'console.log("Hello from Gitora!");\nconsole.log("Try: js [1, 2, 3].map(x => x * 2)");\n'
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    };
  }

  /* ---------- state ---------- */
  var fs = loadJSON(FS_KEY) || seedFS();
  var git = loadJSON(GIT_KEY) || {};
  var history = loadJSON(HIST_KEY) || [];
  var cwd = ['home', 'nayon'];
  var histIndex = -1;
  var savedInput = '';

  function loadJSON(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function saveAll() {
    try {
      localStorage.setItem(FS_KEY, JSON.stringify(fs));
      localStorage.setItem(GIT_KEY, JSON.stringify(git));
      localStorage.setItem(HIST_KEY, JSON.stringify(history.slice(-200)));
    } catch (e) { /* storage full or unavailable; keep running in memory */ }
  }

  /* ---------- terminal output ---------- */
  function print(text, cls) {
    var line = document.createElement('div');
    line.className = 'line' + (cls ? ' ' + cls : '');
    line.textContent = text === '' ? ' ' : text;
    terminal.appendChild(line);
    terminal.scrollTop = terminal.scrollHeight;
  }
  function printLines(text, cls) {
    String(text).split('\n').forEach(function (l) { print(l, cls); });
  }
  function printError(text) { printLines(text, 'err'); }
  function printOk(text) { printLines(text, 'ok'); }
  function echoCommand(cmd) {
    var line = document.createElement('div');
    line.className = 'line cmd';
    var p = document.createElement('span');
    p.className = 'prompt-echo';
    p.textContent = promptText();
    var c = document.createElement('span');
    c.textContent = cmd;
    line.appendChild(p);
    line.appendChild(c);
    terminal.appendChild(line);
    terminal.scrollTop = terminal.scrollHeight;
  }
  function clearScreen() { terminal.innerHTML = ''; }

  /* ---------- path helpers ---------- */
  var HOME = ['home', 'nayon'];
  function promptText() {
    var p = pathString(cwd);
    var shown = p === '/home/nayon' ? '~' : p.replace('/home/nayon', '~');
    return 'nayon@gitora:' + shown + '$';
  }
  function updatePrompt() { promptLabel.textContent = promptText(); }
  function pathString(parts) { return '/' + parts.join('/'); }
  function resolvePath(raw) {
    var parts;
    if (!raw || raw === '~') { return HOME.slice(); }
    if (raw.charAt(0) === '/') { parts = []; }
    else if (raw.charAt(0) === '~') { parts = HOME.slice(); raw = raw.slice(1); }
    else { parts = cwd.slice(); }
    raw.split('/').forEach(function (seg) {
      if (seg === '' || seg === '.') { return; }
      if (seg === '..') { parts.pop(); }
      else { parts.push(seg); }
    });
    return parts;
  }
  function getNode(parts) {
    var node = fs;
    for (var i = 0; i < parts.length; i++) {
      if (!node || node.type !== 'dir') return null;
      node = node.children[parts[i]];
      if (!node) return null;
    }
    return node;
  }
  function parentOf(parts) {
    if (parts.length === 0) return null;
    return getNode(parts.slice(0, -1));
  }
  function ensureDir(parts) {
    var node = fs;
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (node.type !== 'dir') return null;
      if (!node.children[seg]) node.children[seg] = { type: 'dir', children: {} };
      node = node.children[seg];
      if (node.type !== 'dir') return null;
    }
    return node;
  }
  function fileExists(parts) { var n = getNode(parts); return !!n && n.type === 'file'; }
  function dirExists(parts) { var n = getNode(parts); return !!n && n.type === 'dir'; }
  /* Returns true on success, false when the target cannot be written:
     an existing directory must never be replaced by a file, and a path
     that runs through a file is not a directory. */
  function writeFile(parts, content) {
    var existing = getNode(parts);
    if (existing && existing.type === 'dir') return false;
    var parent = ensureDir(parts.slice(0, -1));
    if (!parent) return false;
    parent.children[parts[parts.length - 1]] = { type: 'file', content: content };
    saveAll();
    return true;
  }
  function readFile(parts) {
    var n = getNode(parts);
    return n && n.type === 'file' ? n.content : null;
  }
  function listDir(parts, showHidden) {
    var node = getNode(parts);
    if (!node || node.type !== 'dir') return null;
    return Object.keys(node.children).sort().filter(function (name) {
      return showHidden || name.charAt(0) !== '.';
    });
  }
  function allFilesUnder(parts, prefix) {
    var node = getNode(parts);
    var out = [];
    if (!node || node.type !== 'dir') return out;
    Object.keys(node.children).sort().forEach(function (name) {
      var child = node.children[name];
      var rel = prefix ? prefix + '/' + name : name;
      if (child.type === 'file') out.push(rel);
      else out.push.apply(out, allFilesUnder(parts.concat(name), rel));
    });
    return out;
  }
  function countFiles(node) {
    if (!node) return 0;
    if (node.type === 'file') return 1;
    var n = 0;
    Object.keys(node.children).forEach(function (k) { n += countFiles(node.children[k]); });
    return n;
  }

  /* ---------- tokenizer (respects quotes) ---------- */
  function tokenize(line) {
    var tokens = [];
    var cur = '';
    var quote = null;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (quote) {
        if (ch === quote) { quote = null; }
        else { cur += ch; }
      } else if (ch === '"' || ch === "'") { quote = ch; }
      else if (ch === ' ' || ch === '\t') {
        if (cur !== '') { tokens.push(cur); cur = ''; }
      } else { cur += ch; }
    }
    if (cur !== '') tokens.push(cur);
    return tokens;
  }
  function stripQuotes(s) {
    if (s.length >= 2 && ((s[0] === '"' && s[s.length - 1] === '"') || (s[0] === "'" && s[s.length - 1] === "'"))) {
      return s.slice(1, -1);
    }
    return s;
  }
  /* Find an echo redirection operator outside of quotes.
     Returns {text, op, target} or null when the line has no redirection. */
  function splitEchoRedir(line) {
    if (line !== 'echo' && line.indexOf('echo ') !== 0 && line.indexOf('echo\t') !== 0) return null;
    var quote = null;
    for (var i = 4; i < line.length; i++) {
      var ch = line.charAt(i);
      if (quote) { if (ch === quote) quote = null; continue; }
      if (ch === '"' || ch === "'") { quote = ch; continue; }
      if (ch === '>') {
        var op = '>';
        var j = i + 1;
        if (line.charAt(j) === '>') { op = '>>'; j++; }
        var target = line.slice(j).trim().split(/\s+/)[0] || '';
        if (!target) return null;
        return { text: line.slice(4, i), op: op, target: target };
      }
    }
    return null;
  }

  /* ---------- git ---------- */
  function hashString(s) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }
  function findRepo() {
    // nearest repo at or above cwd
    for (var i = cwd.length; i >= 0; i--) {
      var root = pathString(cwd.slice(0, i));
      if (git[root]) return { root: root, repo: git[root] };
    }
    return null;
  }
  function repoRootParts(found) {
    return found.root === '/' ? [] : found.root.slice(1).split('/');
  }
  function headTree(repo) {
    var branch = repo.branches[repo.current];
    if (!branch || branch.length === 0) return {};
    return branch[branch.length - 1].tree || {};
  }
  function gitStatusLines(found) {
    var repo = found.repo;
    var rootParts = repoRootParts(found);
    var head = headTree(repo);
    var working = {};
    allFilesUnder(rootParts, '').forEach(function (rel) {
      working[rel] = readFile(rootParts.concat(rel.split('/')));
    });
    var lines = [];
    var staged = repo.staged || {};
    var stagedNames = Object.keys(staged);
    var modified = [];
    var untracked = [];
    Object.keys(working).forEach(function (rel) {
      if (rel in staged) return;
      if (!(rel in head)) { untracked.push(rel); }
      else if (working[rel] !== head[rel]) { modified.push(rel); }
    });
    var deleted = Object.keys(head).filter(function (rel) { return !(rel in working) && !(rel in staged); });
    lines.push('On branch ' + repo.current);
    if (stagedNames.length === 0 && modified.length === 0 && untracked.length === 0 && deleted.length === 0) {
      lines.push('nothing to commit, working tree clean');
      return lines;
    }
    if (stagedNames.length) {
      lines.push('Changes to be committed:');
      stagedNames.forEach(function (rel) {
        var kind = staged[rel] === null ? 'deleted:   ' : ((rel in head) ? 'modified:   ' : 'new file:   ');
        lines.push('  ' + kind + rel);
      });
      lines.push('');
    }
    if (modified.length || deleted.length) {
      lines.push('Changes not staged for commit:');
      modified.forEach(function (rel) { lines.push('  modified:   ' + rel); });
      deleted.forEach(function (rel) { lines.push('  deleted:    ' + rel); });
      lines.push('');
    }
    if (untracked.length) {
      lines.push('Untracked files:');
      untracked.forEach(function (rel) { lines.push('  ' + rel); });
    }
    return lines;
  }

  function cmdGit(args) {
    var sub = args[0];
    if (!sub) { printError('usage: git <init|status|add|commit|log|branch|checkout>'); return; }

    if (sub === 'init') {
      var root = pathString(cwd);
      if (git[root]) { print('Reinitialized existing Git repository in ' + root + '/'); return; }
      git[root] = { current: 'main', branches: { main: [] }, staged: {} };
      saveAll();
      printOk('Initialized empty Git repository in ' + root + '/');
      print('Hint: use "git add ." then "git commit -m \\"first commit\\""');
      return;
    }

    var found = findRepo();
    if (!found) { printError('fatal: not a git repository (or any of the parent directories)'); print('Run "git init" first.'); return; }
    var repo = found.repo;
    var rootParts = repoRootParts(found);

    if (sub === 'status') {
      printLines(gitStatusLines(found).join('\n'));
      return;
    }

    if (sub === 'add') {
      var target = args[1];
      if (!target) { printError('usage: git add <file> | git add .'); return; }
      var rootPartsLen = rootParts.length;
      if (target === '.') {
        var head = headTree(repo);
        allFilesUnder(rootParts, '').forEach(function (rel) {
          var content = readFile(rootParts.concat(rel.split('/')));
          if (!(rel in head) || head[rel] !== content) repo.staged[rel] = content;
        });
        // deletions under root
        Object.keys(head).forEach(function (rel) {
          if (!(rel in (function () { var w = {}; allFilesUnder(rootParts, '').forEach(function (r) { w[r] = 1; }); return w; })())) {
            repo.staged[rel] = null;
          }
        });
        saveAll();
        printOk('Staged all changes under ' + found.root);
        return;
      }
      var parts = resolvePath(target);
      var rel = pathString(parts.slice(rootPartsLen)).replace(/^\//, '');
      if (rel === '' || rel.indexOf('..') === 0) { printError('fatal: ' + target + ' is outside the repository'); return; }
      if (fileExists(parts)) {
        repo.staged[rel] = readFile(parts);
        saveAll();
        printOk('Staged ' + rel);
      } else if (dirExists(parts)) {
        allFilesUnder(parts, rel).forEach(function (r) {
          repo.staged[r] = readFile(rootParts.concat(r.split('/')));
        });
        saveAll();
        printOk('Staged ' + rel + '/');
      } else {
        printError('fatal: pathspec \'' + target + '\' did not match any files');
      }
      return;
    }

    if (sub === 'commit') {
      var mIdx = args.indexOf('-m');
      if (mIdx === -1 || !args[mIdx + 1]) { printError('usage: git commit -m "message"'); return; }
      var msg = stripQuotes(args[mIdx + 1]);
      var staged = repo.staged || {};
      var names = Object.keys(staged);
      if (names.length === 0) { print('nothing to commit, working tree clean'); return; }
      var head = headTree(repo);
      var tree = {};
      Object.keys(head).forEach(function (k) { tree[k] = head[k]; });
      names.forEach(function (rel) {
        if (staged[rel] === null) delete tree[rel];
        else tree[rel] = staged[rel];
      });
      var parent = (repo.branches[repo.current].length ? repo.branches[repo.current][repo.branches[repo.current].length - 1].hash : 'root');
      var stamp = new Date().toISOString();
      var hash = hashString(parent + msg + stamp + JSON.stringify(tree)).slice(0, 12);
      var commit = { hash: hash, message: msg, date: stamp, author: 'nayon <nayon@gitora>', parent: parent, tree: tree };
      repo.branches[repo.current].push(commit);
      repo.staged = {};
      saveAll();
      printOk('[' + repo.current + ' ' + hash + '] ' + msg);
      print(' ' + names.length + ' file(s) changed');
      return;
    }

    if (sub === 'log') {
      var commits = repo.branches[repo.current];
      if (!commits || commits.length === 0) { print('No commits yet on branch ' + repo.current + '.'); return; }
      for (var i = commits.length - 1; i >= 0; i--) {
        var c = commits[i];
        print('commit ' + c.hash, 'ok');
        print('Author: ' + c.author);
        print('Date:   ' + new Date(c.date).toString());
        print('');
        print('    ' + c.message);
        print('');
      }
      return;
    }

    if (sub === 'branch') {
      var name = args[1];
      if (!name) {
        Object.keys(repo.branches).sort().forEach(function (b) {
          print((b === repo.current ? '* ' : '  ') + b, b === repo.current ? 'ok' : '');
        });
        return;
      }
      if (repo.branches[name]) { printError("fatal: A branch named '" + name + "' already exists."); return; }
      repo.branches[name] = repo.branches[repo.current].slice();
      saveAll();
      printOk("Created branch '" + name + "'");
      return;
    }

    if (sub === 'checkout') {
      var create = false;
      var bname = args[1];
      if (bname === '-b') { create = true; bname = args[2]; }
      if (!bname) { printError('usage: git checkout [-b] <branch>'); return; }
      if (create) {
        if (repo.branches[bname]) { printError("fatal: A branch named '" + bname + "' already exists."); return; }
        repo.branches[bname] = repo.branches[repo.current].slice();
        repo.current = bname;
        saveAll();
        printOk("Switched to a new branch '" + bname + "'");
        return;
      }
      if (!repo.branches[bname]) { printError("error: pathspec '" + bname + "' did not match any branch known to git"); return; }
      repo.current = bname;
      repo.staged = {};
      saveAll();
      printOk("Switched to branch '" + bname + "'");
      return;
    }

    printError("git: '" + sub + "' is not a supported git command here. Try: init, status, add, commit, log, branch, checkout");
  }

  /* ---------- commands ---------- */
  var COMMANDS = ['help', 'echo', 'pwd', 'ls', 'cd', 'mkdir', 'touch', 'cat', 'write', 'edit', 'rm', 'cp', 'mv', 'wc', 'grep', 'find', 'tree', 'js', 'git', 'date', 'whoami', 'uname', 'neofetch', 'history', 'clear', 'reset'];

  function cmdHelp() {
    printLines([
      'Gitora — Terminal & Git Playground',
      'গিটোরা — ব্রাউজারে টার্মিনাল',
      '',
      '  help                 show this list',
      '  echo <text>          print text (echo hi > file.txt writes a file)',
      '  pwd                  print current directory',
      '  ls [-a] [dir]        list files',
      '  cd <dir>             change directory (cd ~ home, cd .. up)',
      '  mkdir [-p] <dir>     create a directory',
      '  touch <file>         create an empty file',
      '  cat <file>...        show file contents',
      '  write <file> <text>  write text into a file',
      '  edit <file>          open a file in the editor pane',
      '  rm [-r] <path>       delete a file or directory (-r)',
      '  cp <src> <dst>       copy a file',
      '  mv <src> <dst>       move / rename a file or directory',
      '  wc <file>            count lines, words, characters',
      '  grep [-i] <pat> <file>  show matching lines',
      '  find <pattern>       search file names under this directory',
      '  tree [dir]           show the directory tree',
      '  js <expression>      run JavaScript, print the result',
      '  git init | status | add | commit | log | branch | checkout',
      '  date                 current date and time',
      '  whoami               current user',
      '  uname [-a]           system name',
      '  neofetch             system information',
      '  history              commands you typed',
      '  clear                clear the screen',
      '  reset                reset the file system to its fresh state',
      '',
      'Tips: ↑ / ↓ history • Tab completes names • "Command list" button above shows details.'
    ]);
  }

  function cmdNeofetch() {
    var upMin = Math.max(1, Math.round((Date.now() - sessionStart) / 60000));
    var files = countFiles(fs);
    var repos = Object.keys(git).length;
    printLines([
      '                   nayon@gitora',
      '      >_           ─────────────',
      '    ┌─────┐        OS: GitoraOS 1.1 (Web)',
      '    │ >_  │        Host: browser (offline PWA)',
      '    │     │        Kernel: gitora-sh 1.1',
      '    └─────┘        Shell: gitora-sh',
      '                   Terminal: Gitora web terminal',
      '  Gitora           User: nayon',
      '                   Home: /home/nayon',
      '                   Files: ' + files + '  •  Git repos: ' + repos,
      '                   Uptime: ' + upMin + ' min  •  Language: English / বাংলা',
      '                   Storage: localStorage (on this device)'
    ], 'ok');
  }

  function runCommand(rawLine) {
    var line = rawLine.trim();
    if (!line) return;
    echoCommand(line);
    history.push(line);
    if (history.length > 200) history = history.slice(-200);
    saveAll();
    histIndex = -1;

    // echo redirection: echo text > file / >> — the '>' must sit outside
    // quotes, so echo "a > b" prints literally instead of writing a file.
    var redir = splitEchoRedir(line);
    if (redir) {
      var text = stripQuotes(redir.text.trim());
      var parts = resolvePath(redir.target);
      var existing = redir.op === '>>' ? (readFile(parts) || '') : '';
      if (!writeFile(parts, existing + text + '\n')) {
        var why = (getNode(parts) && getNode(parts).type === 'dir') ? 'Is a directory' : 'Not a directory';
        printError('echo: cannot write to \'' + redir.target + '\': ' + why);
      } else {
        printOk('Wrote to ' + redir.target);
      }
      return;
    }

    var args = tokenize(line);
    var cmd = args[0];
    var rest = args.slice(1);

    switch (cmd) {
      case 'help': cmdHelp(); break;

      case 'echo': print(rest.join(' ')); break;

      case 'pwd': print(pathString(cwd)); break;

      case 'ls': {
        var showHidden = false, target = null;
        rest.forEach(function (a) {
          if (a === '-a' || a === '-la' || a === '-l') showHidden = (a !== '-l');
          else if (!target) target = a;
        });
        var dirParts = target ? resolvePath(target) : cwd;
        var names = listDir(dirParts, showHidden);
        if (names === null) { printError('ls: cannot access \'' + (target || '') + '\': No such file or directory'); break; }
        if (names.length === 0) { print('(empty directory)'); break; }
        var node = getNode(dirParts);
        names.forEach(function (n) {
          var isDir = node.children[n].type === 'dir';
          print(n + (isDir ? '/' : ''), isDir ? 'ok' : '');
        });
        break;
      }

      case 'cd': {
        var dest = rest[0] || '~';
        var parts = resolvePath(dest);
        var node = getNode(parts);
        if (!node) { printError('cd: no such file or directory: ' + dest); break; }
        if (node.type !== 'dir') { printError('cd: not a directory: ' + dest); break; }
        cwd = parts;
        updatePrompt();
        break;
      }

      case 'mkdir': {
        var dirArgs = rest.filter(function (a) { return a !== '-p'; });
        if (!dirArgs[0]) { printError('usage: mkdir <dir>'); break; }
        var mp = resolvePath(dirArgs[0]);
        if (getNode(mp)) { printError('mkdir: cannot create directory \'' + dirArgs[0] + '\': File exists'); break; }
        if (!ensureDir(mp)) { printError('mkdir: cannot create directory \'' + dirArgs[0] + '\': Not a directory'); break; }
        saveAll();
        break;
      }

      case 'touch': {
        if (!rest[0]) { printError('usage: touch <file>'); break; }
        var tp = resolvePath(rest[0]);
        var tn = getNode(tp);
        if (tn && tn.type === 'dir') { printError('touch: cannot touch \'' + rest[0] + '\': Is a directory'); break; }
        if (!tn && !writeFile(tp, '')) { printError('touch: cannot touch \'' + rest[0] + '\': Not a directory'); break; }
        break;
      }

      case 'cat': {
        if (!rest[0]) { printError('usage: cat <file>...'); break; }
        rest.forEach(function (f) {
          var cp = resolvePath(f);
          var content = readFile(cp);
          if (content === null) { printError('cat: ' + f + ': No such file or directory'); }
          else { printLines(content); }
        });
        break;
      }

      case 'write': {
        if (!rest[0] || rest.length < 2) { printError('usage: write <file> <text>'); break; }
        var wp = resolvePath(rest[0]);
        var wtext = rest.slice(1).join(' ');
        if (!writeFile(wp, stripQuotes(wtext) + '\n')) {
          printError('write: cannot write to \'' + rest[0] + '\': ' + ((getNode(wp) && getNode(wp).type === 'dir') ? 'Is a directory' : 'Not a directory'));
          break;
        }
        printOk('Wrote ' + rest[0]);
        break;
      }

      case 'edit': {
        if (!rest[0]) { printError('usage: edit <file>'); break; }
        openEditor(rest[0]);
        break;
      }

      case 'rm': {
        var rmArgs = rest.filter(function (a) { return a !== '-r' && a !== '-rf'; });
        var recursive = rest.indexOf('-r') !== -1 || rest.indexOf('-rf') !== -1;
        if (!rmArgs[0]) { printError('usage: rm [-r] <path>'); break; }
        var rp = resolvePath(rmArgs[0]);
        var rn = getNode(rp);
        if (!rn) { printError('rm: cannot remove \'' + rmArgs[0] + '\': No such file or directory'); break; }
        if (rn.type === 'dir' && !recursive) { printError('rm: cannot remove \'' + rmArgs[0] + '\': Is a directory (use rm -r)'); break; }
        var parent = parentOf(rp);
        delete parent.children[rp[rp.length - 1]];
        saveAll();
        // deleting the current directory (or one above it) leaves the
        // prompt pointing at a path that no longer exists — go home.
        if (rp.length <= cwd.length && rp.every(function (seg, i) { return seg === cwd[i]; })) {
          cwd = HOME.slice();
          updatePrompt();
        }
        printOk('Removed ' + rmArgs[0]);
        break;
      }

      case 'cp': {
        if (!rest[0] || !rest[1]) { printError('usage: cp <src> <dst>'); break; }
        var sp = resolvePath(rest[0]);
        var srcNode = getNode(sp);
        if (!srcNode || srcNode.type !== 'file') { printError('cp: cannot copy \'' + rest[0] + '\': No such file'); break; }
        var cpDst = resolvePath(rest[1]);
        var cpDstNode = getNode(cpDst);
        if (cpDstNode && cpDstNode.type === 'dir') cpDst = cpDst.concat(sp[sp.length - 1]);
        if (!writeFile(cpDst, srcNode.content)) { printError('cp: cannot copy to \'' + rest[1] + '\': Not a directory'); break; }
        printOk('Copied ' + rest[0] + ' to ' + rest[1]);
        break;
      }

      case 'mv': {
        if (!rest[0] || !rest[1]) { printError('usage: mv <src> <dst>'); break; }
        var mvp = resolvePath(rest[0]);
        var mvNode = getNode(mvp);
        if (!mvNode) { printError('mv: cannot move \'' + rest[0] + '\': No such file or directory'); break; }
        var dp = resolvePath(rest[1]);
        var dpNode = getNode(dp);
        if (dpNode && dpNode.type === 'dir') dp = dp.concat(mvp[mvp.length - 1]);
        var dParent = parentOf(dp);
        if (!dParent) { printError('mv: cannot move to \'' + rest[1] + '\''); break; }
        var copy = JSON.parse(JSON.stringify(mvNode));
        var srcParent = parentOf(mvp);
        delete srcParent.children[mvp[mvp.length - 1]];
        dParent.children[dp[dp.length - 1]] = copy;
        saveAll();
        // moving the current directory (or one above it) leaves the
        // prompt pointing at a path that no longer exists — follow it.
        if (mvp.length <= cwd.length && mvp.every(function (seg, i) { return seg === cwd[i]; })) {
          cwd = dp.concat(cwd.slice(mvp.length));
          updatePrompt();
        }
        printOk('Moved ' + rest[0] + ' to ' + rest[1]);
        break;
      }

      case 'wc': {
        if (!rest[0]) { printError('usage: wc <file>'); break; }
        var wcp = resolvePath(rest[0]);
        var wcontent = readFile(wcp);
        if (wcontent === null) { printError('wc: ' + rest[0] + ': No such file or directory'); break; }
        var wlines = wcontent === '' ? 0 : wcontent.split('\n').length - (wcontent.endsWith('\n') ? 1 : 0);
        var wwords = wcontent.trim() === '' ? 0 : wcontent.trim().split(/\s+/).length;
        print(wlines + ' ' + wwords + ' ' + wcontent.length + ' ' + rest[0]);
        break;
      }

      case 'grep': {
        var gArgs = rest.slice();
        var ignoreCase = false;
        if (gArgs[0] === '-i') { ignoreCase = true; gArgs = gArgs.slice(1); }
        if (gArgs.length < 2) { printError('usage: grep [-i] <pattern> <file>'); break; }
        var pattern = gArgs[0];
        var gp = resolvePath(gArgs[1]);
        var gcontent = readFile(gp);
        if (gcontent === null) { printError('grep: ' + gArgs[1] + ': No such file or directory'); break; }
        var foundLine = false;
        gcontent.split('\n').forEach(function (l, idx) {
          var hay = ignoreCase ? l.toLowerCase() : l;
          var needle = ignoreCase ? pattern.toLowerCase() : pattern;
          if (hay.indexOf(needle) !== -1) { print((idx + 1) + ':' + l); foundLine = true; }
        });
        if (!foundLine) print('(no matches)');
        break;
      }

      case 'find': {
        if (!rest[0]) { printError('usage: find <pattern>  e.g. find .txt'); break; }
        var needle = rest[0].toLowerCase();
        var hits = allFilesUnder(cwd, '').filter(function (rel) {
          return rel.toLowerCase().indexOf(needle) !== -1;
        });
        if (hits.length === 0) { print('(no matches for "' + rest[0] + '")'); break; }
        hits.forEach(function (rel) { print('./' + rel); });
        print(hits.length + ' file(s) found');
        break;
      }

      case 'tree': {
        var treeParts = rest[0] ? resolvePath(rest[0]) : cwd;
        var treeNode = getNode(treeParts);
        if (!treeNode || treeNode.type !== 'dir') { printError('tree: ' + (rest[0] || '') + ': No such directory'); break; }
        print(pathString(treeParts) === '/' ? '/' : pathString(treeParts));
        (function walk(parts, prefix) {
          var names = Object.keys(getNode(parts).children).sort();
          names.forEach(function (name, i) {
            var child = getNode(parts).children[name];
            var last = i === names.length - 1;
            print(prefix + (last ? '└── ' : '├── ') + name + (child.type === 'dir' ? '/' : ''));
            if (child.type === 'dir') walk(parts.concat(name), prefix + (last ? '    ' : '│   '));
          });
        })(treeParts, '');
        print(countFiles(treeNode) + ' file(s)');
        break;
      }

      case 'js': {
        var expr = line.slice(2).trim();
        if (!expr) { printError('usage: js <expression>  e.g. js 2 + 3 * 4'); break; }
        try {
          var fn = new Function('return (' + expr + ')');
          var result = fn();
          print(result === undefined ? 'undefined' : (typeof result === 'object' ? JSON.stringify(result) : String(result)), 'ok');
        } catch (e) {
          printError('js error: ' + e.message);
        }
        break;
      }

      case 'git': cmdGit(rest); break;

      case 'date': print(new Date().toString()); break;

      case 'whoami': print('nayon'); break;

      case 'uname': print(rest[0] === '-a' ? 'GitoraOS gitora-web 1.1 Web x86_64 GNU/Linux' : 'GitoraOS'); break;

      case 'neofetch': cmdNeofetch(); break;

      case 'history': {
        history.forEach(function (h, i) { print('  ' + (i + 1) + '  ' + h); });
        break;
      }

      case 'clear': clearScreen(); break;

      case 'reset': resetFS(); break;

      default:
        printError(cmd + ': command not found');
        print('Type "help" to see available commands.');
    }
  }

  /* ---------- reset ---------- */
  function resetFS() {
    fs = seedFS();
    git = {};
    cwd = HOME.slice();
    updatePrompt();
    saveAll();
    printOk('File system reset to its fresh state. Type "ls" to look around.');
  }

  /* ---------- editor pane ---------- */
  var editorPath = null;
  function openEditor(name) {
    var parts = resolvePath(name);
    var node = getNode(parts);
    if (node && node.type === 'dir') { printError('edit: ' + name + ' is a directory'); return; }
    editorPath = parts;
    editorFile.value = name;
    editorText.value = node ? node.content : '';
    editorStatus.textContent = '';
    editorPane.classList.remove('hidden');
    editorPane.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    editorText.focus();
    print('Opened ' + name + ' in the editor below.');
  }
  function saveEditor() {
    var name = editorFile.value.trim();
    if (!name) { editorStatus.textContent = 'Give the file a name first.'; return; }
    var parts = resolvePath(name);
    if (!writeFile(parts, editorText.value)) {
      editorStatus.textContent = 'Cannot save: ' + name + ' is a directory or its path runs through a file.';
      return;
    }
    editorPath = parts;
    editorStatus.textContent = 'Saved ' + name + ' at ' + new Date().toLocaleTimeString();
    printOk('Saved ' + name + ' from the editor.');
  }

  /* ---------- tab completion ---------- */
  function complete() {
    var value = input.value;
    var beforeCursor = value.slice(0, input.selectionStart);
    var afterCursor = value.slice(input.selectionStart);
    var tokens = tokenize(beforeCursor);
    var last = tokens.length ? tokens[tokens.length - 1] : '';
    var prefix = beforeCursor.match(/(\S*)$/)[1];
    var candidates = [];
    if (tokens.length <= 1 && !beforeCursor.endsWith(' ')) {
      candidates = COMMANDS.filter(function (c) { return c.indexOf(prefix) === 0; });
    } else {
      var names = listDir(cwd, false) || [];
      var isGitSub = tokens[0] === 'git';
      if (isGitSub && tokens.length === 2) {
        candidates = ['init', 'status', 'add', 'commit', 'log', 'branch', 'checkout'].filter(function (c) { return c.indexOf(prefix) === 0; });
      } else {
        candidates = names.filter(function (n) { return n.indexOf(prefix) === 0; });
      }
    }
    if (candidates.length === 1) {
      var done = candidates[0];
      input.value = beforeCursor.slice(0, beforeCursor.length - prefix.length) + done + (done.indexOf('.') === -1 && tokens.length > 1 && getNode(resolvePath(done)) && getNode(resolvePath(done)).type === 'dir' ? '/' : ' ') + afterCursor;
    } else if (candidates.length > 1) {
      var common = candidates[0];
      candidates.forEach(function (c) {
        var i = 0;
        while (i < common.length && i < c.length && common[i] === c[i]) i++;
        common = common.slice(0, i);
      });
      if (common.length > prefix.length) {
        input.value = beforeCursor.slice(0, beforeCursor.length - prefix.length) + common + afterCursor;
      } else {
        printLines(candidates.join('   '), 'ok');
      }
    }
  }

  /* ---------- input events ---------- */
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      var val = input.value;
      input.value = '';
      histIndex = -1;
      runCommand(val);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      if (histIndex === -1) { savedInput = input.value; histIndex = history.length - 1; }
      else if (histIndex > 0) { histIndex--; }
      input.value = history[histIndex];
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIndex === -1) return;
      if (histIndex < history.length - 1) { histIndex++; input.value = history[histIndex]; }
      else { histIndex = -1; input.value = savedInput; }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      complete();
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      clearScreen();
    }
  });

  terminal.addEventListener('click', function () { input.focus(); });

  /* ---------- quick commands ---------- */
  document.querySelectorAll('.quick[data-cmd]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      runCommand(btn.getAttribute('data-cmd'));
      input.focus();
    });
  });

  /* ---------- help panel ---------- */
  helpToggle.addEventListener('click', function () {
    var hidden = helpPanel.classList.toggle('hidden');
    helpToggle.setAttribute('aria-expanded', String(!hidden));
  });

  /* ---------- editor buttons ---------- */
  document.getElementById('editorSave').addEventListener('click', saveEditor);
  document.getElementById('editorClose').addEventListener('click', function () {
    editorPane.classList.add('hidden');
  });
  editorFile.addEventListener('change', function () {
    var parts = resolvePath(editorFile.value.trim());
    var content = readFile(parts);
    if (content !== null) { editorText.value = content; editorPath = parts; editorStatus.textContent = 'Loaded existing file.'; }
    else { editorText.value = ''; editorStatus.textContent = 'New file — save to create it.'; }
  });

  /* ---------- export / import / reset ---------- */
  document.getElementById('exportBtn').addEventListener('click', function () {
    var data = JSON.stringify({ app: 'gitora', version: 1, exportedAt: new Date().toISOString(), fs: fs, git: git }, null, 2);
    var blob = new Blob([data], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gitora-filesystem.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    printOk('Exported your file system as gitora-filesystem.json');
  });
  var importFile = document.getElementById('importFile');
  document.getElementById('importBtn').addEventListener('click', function () { importFile.click(); });
  importFile.addEventListener('change', function () {
    var file = importFile.files && importFile.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!data.fs || data.fs.type !== 'dir') throw new Error('bad file');
        fs = data.fs;
        if (data.git) git = data.git;
        cwd = HOME.slice();
        updatePrompt();
        saveAll();
        printOk('Imported file system from ' + file.name);
      } catch (e) {
        printError('Import failed: not a valid Gitora export file.');
      }
    };
    reader.readAsText(file);
    importFile.value = '';
  });
  document.getElementById('resetBtn').addEventListener('click', function () {
    if (window.confirm('Reset the file system and all Git repos to their fresh state?')) {
      resetFS();
    }
  });

  /* ---------- PWA install ---------- */
  var deferredPrompt = null;
  var installBtn = document.getElementById('installBtn');
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    installBtn.classList.remove('hidden');
  });
  installBtn.addEventListener('click', function () {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () {
      deferredPrompt = null;
      installBtn.classList.add('hidden');
    });
  });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }

  /* ---------- boot ---------- */
  updatePrompt();
  printLines([
    'Gitora 1.1 — Terminal & Git Playground',
    'গিটোরা — ব্রাউজারে টার্মিনাল',
    'Type "help" to see every command. Files are saved on this device.',
    ''
  ], 'ok');
  print('nayon@gitora — home: /home/nayon — try "ls", then "cat welcome.txt"');
  input.focus();
})();
