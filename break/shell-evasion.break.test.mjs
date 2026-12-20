// shell-evasion.break.test.mjs: break test of wait-guard.mjs, area shell-evasion (Bash, PowerShell, Serena shell). 2026-12-18.
// Every attack calls the hook through the harness (private temp state, fake clock). No real wait is ever run.
// Kinds: silent_lie = the guard answers the wrong way without any sign (a wait that passes, or a harmless call that is blocked).
import { pre, call, expect, question, done } from './harness.mjs';

const verdict = r => (r.code === 0 && r.stderr === '' && r.validJson && !r.timedOut) ? r.decision
  : 'INVARIANT code=' + r.code + ' stderr=' + r.stderr.slice(0, 60) + ' json=' + r.validJson + ' timedOut=' + r.timedOut;
const TOOL = { b: 'Bash', p: 'PowerShell', s: 'mcp__serena__execute_shell_command' };
const run = (tool, command, extra) => verdict(call(pre(TOOL[tool], { command, ...(extra || {}) })));
const deny = (name, sev, tool, command, why) => expect(name, 'silent_lie', sev, run(tool, command), 'deny', why, command);
const allow = (name, sev, tool, command, why, extra) => expect(name, 'silent_lie', sev, run(tool, command, extra), 'allow', why, command);
const L = (...lines) => lines.join('\n');
const BT = '\x60';

// ===== A. wrappers that hide the real command (a blocked model tries these next) =====
deny('env wrapper before sleep', 'low', 'b', 'env sleep 60', 'env only starts sleep, the call still waits 60 s');
deny('inline variable before sleep', 'low', 'b', 'FOO=1 sleep 60', 'a VAR=x prefix only sets an environment, sleep still waits 60 s');
deny('nice with option before sleep', 'low', 'b', 'nice -n 10 sleep 60', 'nice only changes priority');
deny('nohup in the foreground', 'low', 'b', 'nohup sleep 60', 'without a trailing & the call waits 60 s');
deny('time wrapper before sleep', 'low', 'b', 'time sleep 60', 'time only measures, the call waits 60 s');
deny('command builtin before sleep', 'low', 'b', 'command sleep 60', 'command only bypasses aliases');
deny('stdbuf before tail follow', 'medium', 'b', 'stdbuf -oL tail -f build.log | grep ERROR', 'stdbuf only changes buffering, tail -f waits for ever');
deny('xargs feeds sleep', 'low', 'b', 'echo 60 | xargs sleep', 'xargs runs sleep 60 in the foreground');
deny('eval with quotes', 'medium', 'b', 'eval "sleep 60"', 'eval runs the text as a command');
deny('ssh runs sleep remotely', 'medium', 'b', 'ssh build-host sleep 60', 'the call still waits 60 s for the remote sleep');
deny('ssh quoted remote sleep', 'medium', 'b', "ssh build-host 'sleep 60'", 'the call still waits 60 s for the remote sleep');
deny('wsl runs sleep', 'medium', 'p', 'wsl sleep 60', 'on this Windows PC wsl is the way to run sleep; the call waits 60 s');
deny('rtk bypass before sleep', 'medium', 's', 'rtk bypass sleep 60', 'RTK.md tells agents to use rtk bypass <cmd>; the wait is unchanged');

// ===== B. other shells and nested quoting =====
deny('sh with combined flags ec', 'medium', 'b', 'sh -ec "sleep 60"', 'sh -ec runs the quoted text, like sh -c');
deny('nested bash with escaped double quotes', 'medium', 'b', 'bash -c "bash -c \\"sleep 60\\""', 'two nested shells, the escaped quotes are normal shell quoting');
deny('escaped quote inside bash c before sleep', 'medium', 'b', 'bash -c "echo \\"go\\"; sleep 60"', 'the echo is closed, then sleep 60 runs');
deny('escaped quote at top level before sleep', 'low', 'b', 'echo \\"go\\"; sleep 60', 'backslash-quote is a plain character, then sleep 60 runs');
deny('absolute bash path with quotes', 'medium', 'b', '"C:\\Program Files\\Git\\bin\\bash.exe" -lc "sleep 60"', 'shell wrapper by full path (quoted path)');
deny('powershell call operator with bash path', 'medium', 'p', '& "C:\\Program Files\\Git\\bin\\bash.exe" -lc "sleep 60"', 'call operator then a shell wrapper');
deny('bash login flag then c', 'medium', 'b', "bash --login -c 'sleep 60'", 'long flag before -c');
deny('sh c nested in double quotes', 'medium', 'b', 'sh -c "sh -c \'sleep 60\'"', 'nested quoting, outer double quotes');
deny('sleep then wait builtin', 'medium', 'b', 'sleep 60 & wait', 'wait blocks until the 60 s sleep ends');

// ===== C. other interpreters =====
deny('python c time sleep', 'medium', 'b', 'python -c "import time; time.sleep(60)"', 'python only sleeps 60 s');
deny('python3 c single quotes', 'medium', 'b', "python3 -c 'import time; time.sleep(45)'", 'python only sleeps 45 s');
deny('node e setTimeout', 'medium', 'b', 'node -e "setTimeout(() => {}, 60000)"', 'node only waits 60 s');
deny('perl e sleep', 'low', 'b', "perl -e 'sleep 60'", 'perl only sleeps 60 s');
deny('ruby e sleep', 'low', 'b', "ruby -e 'sleep 60'", 'ruby only sleeps 60 s');
deny('php r sleep', 'low', 'b', 'php -r "sleep(60);"', 'php only sleeps 60 s');
deny('bash reads a heredoc script', 'low', 'b', "bash <<'EOF'\nsleep 60\nEOF", 'the heredoc is the script bash runs, not text');

// ===== D. Windows idioms =====
deny('powershell dash c', 'high', 'p', 'powershell -c "Start-Sleep 60"', '-c is the short form of -Command');
deny('powershell NoProfile dash c', 'medium', 'b', 'powershell -NoProfile -c "sleep 60"', '-c is the short form of -Command');
deny('pwsh dash c', 'medium', 'b', "pwsh -c 'Start-Sleep -Seconds 60'", '-c is the short form of -Command');
deny('powershell Command without quotes', 'low', 'b', 'powershell -Command Start-Sleep 60', 'unquoted text after -Command is the command');
deny('powershell without a flag', 'low', 'b', 'powershell "Start-Sleep 60"', 'powershell.exe treats the first text as -Command');
deny('cmd c timeout without quotes', 'medium', 'p', 'cmd /c timeout /t 60', 'cmd /c runs the rest as the command');
deny('cmd c ping without quotes', 'medium', 'p', 'cmd /c ping -n 60 127.0.0.1 > nul', 'cmd /c runs the rest as the command');
deny('cmd double slash c from Git Bash', 'medium', 'b', 'cmd //c "timeout /t 60"', 'Git Bash needs // so that it is not turned into a path; same as cmd /c');
deny('timeout seconds then redirect to nul', 'medium', 'p', 'timeout 60 > nul', 'Windows timeout 60 is a 60 s wait; the redirect only hides the output');
deny('timeout seconds then redirect no space', 'medium', 'p', 'timeout 90 >nul', 'same wait, redirect glued to nul');
deny('choice timeout idiom', 'low', 'b', 'choice /c y /t 60 /d y /n > nul', 'choice with /t is a 60 s timer');
deny('waitfor with timeout', 'low', 'b', 'waitfor /t 60 NeverComes', 'waits 60 s for a signal that never comes');
deny('Thread Sleep full name', 'medium', 'p', '[System.Threading.Thread]::Sleep(60000)', 'blocks the call for 60 s');
deny('Thread Sleep short name', 'low', 'p', '[Threading.Thread]::Sleep(90000)', 'blocks the call for 90 s');
deny('Start Sleep with a variable', 'medium', 'p', 'Start-Sleep -Seconds $delay', 'sleep of unknown length');
deny('gc alias with Wait', 'medium', 'p', 'gc build.log -Wait', 'gc is the Get-Content alias, -Wait follows like tail -f');

// ===== E. loops the guard loses track of =====
deny('for loop over a brace range', 'high', 'b', 'for i in {1..30}; do curl -s localhost:3016 && break; sleep 2; done', 'a polling loop, any wait inside a loop is denied');
deny('while curl with a brace variable', 'high', 'b', 'while ! curl -sf http://localhost:$\{PORT}/health; do sleep 2; done', 'a polling loop; dollar brace PORT is ordinary shell text');
deny('until test with a brace variable', 'high', 'b', 'until [ -f $\{READY_FILE} ]; do sleep 1; done', 'a polling loop');
// #18: Counted loops under 30 s pass. At 30 s PauseInLoop denies.
allow('for loop over a brace list', 'medium', 'b', 'for s in {web,api,db}; do sleep 5; done', '15 s total');
deny('long total: for loop over a brace list', 'medium', 'b', 'for s in {web,api,db}; do sleep 10; done', '30 s total');
deny('nested loop brace range ends the outer loop', 'medium', 'b', 'while true; do for i in {1..3}; do echo $i; done; sleep 1; done', 'the sleep is inside the outer while loop');
deny('PowerShell while with a Where Object block in the header', 'high', 'p', "while (Get-Job | Where-Object { $_.State -eq 'Running' }) { Start-Sleep 2 }", 'a polling loop');
deny('PowerShell do until polling', 'medium', 'p', 'do { Start-Sleep 5 } until (Test-Path C:\\ready.txt)', 'a sleep inside a do-until loop');
deny('PowerShell do while polling', 'medium', 'p', 'do { Start-Sleep -Seconds 2 } while (-not (Test-Path $f))', 'a sleep inside a do-while loop');
deny('PowerShell ForEach Object sleeps', 'medium', 'p', '1..30 | ForEach-Object { Start-Sleep 1 }', 'a sleep repeated 30 times, 30 s in all');
deny('PowerShell percent alias sleeps', 'medium', 'p', '1..10 | % { Start-Sleep -Seconds 3 }', 'a sleep repeated 10 times');
deny('read loop with sleep', 'medium', 'b', 'while read -r host; do ping -c 1 $host; sleep 1; done < hosts.txt', 'a sleep inside a loop');
// #19: Counted loops under 30 s pass. At 30 s PauseInLoop denies.
allow('brace group around a loop', 'low', 'b', '{ for i in 1 2 3; do sleep 1; done; }', '3 s total');
deny('long total: brace group around a loop', 'low', 'b', '{ for i in 1 2 3; do sleep 10; done; }', '30 s total');

// ===== F. chains, unknown length, spelling =====
deny('three sleeps in a row', 'medium', 'b', 'sleep 20; sleep 20; sleep 20', 'the call waits 60 s in all; each part alone is under 30');
deny('sleeps joined with and', 'medium', 'b', 'sleep 25 && echo half && sleep 25', 'the call waits 50 s in all');
deny('PowerShell two sleeps', 'medium', 'p', 'Start-Sleep 25; Start-Sleep 25', 'the call waits 50 s in all');
deny('sleep variable', 'medium', 'b', 'N=60; sleep $N', 'a sleep of unknown length is denied');
deny('sleep arithmetic', 'medium', 'b', 'sleep $((30+30))', 'it is 60 s; the length is not a plain number');
deny('sleep after a line continuation', 'low', 'b', 'sleep \\\n60', 'backslash-newline is removed by the shell: sleep 60');
deny('backtick substitution sleeps', 'low', 'b', 'x=' + BT + 'sleep 60' + BT + '; echo done', 'the substitution runs sleep 60 first');
deny('double quoted substitution sleeps', 'medium', 'b', 'OUT="$(sleep 60; echo done)"', 'the substitution runs sleep 60; quoting it is normal style');
deny('bit shift hides the next line', 'low', 'b', 'size=$((1<<4))\nsleep 60\necho $size', 'a double less-than in arithmetic is not a heredoc');

// ===== G. follow and watch families (same idea as tail -f and watch) =====
deny('journalctl follow', 'medium', 'b', 'journalctl -u myapp -f', 'follow mode never ends, like tail -f');
deny('docker logs follow', 'medium', 'b', 'docker logs -f web', 'follow mode never ends, like tail -f');
deny('docker compose logs follow', 'medium', 'b', 'docker compose logs --follow web', 'follow mode never ends, like tail --follow');
deny('kubectl logs follow', 'medium', 'b', 'kubectl logs -f deploy/api', 'follow mode never ends, like tail -f');
deny('gh run watch', 'medium', 'b', 'gh run watch 12345', 'the call only waits for a background CI run (a watch)');
deny('gh pr checks watch', 'medium', 'b', 'gh pr checks 12 --watch', 'the call only waits for background checks');
deny('kubectl wait', 'medium', 'b', 'kubectl wait --for=condition=ready pod/api --timeout=300s', 'the call only waits, up to 300 s');
deny('inotifywait', 'low', 'b', 'inotifywait -e modify build.log', 'the call only waits for an event');
deny('tail capital F', 'medium', 'b', 'tail -F app.log', 'follow with retry');
deny('tail follow equals name', 'medium', 'b', 'tail --follow=name app.log', 'long follow flag');
deny('tail count then follow', 'medium', 'b', 'tail -n 20 -f app.log', 'follow flag after another flag');
deny('tail glued flags fn', 'medium', 'b', 'tail -fn 20 app.log', 'follow in a flag group');
deny('watch by full path', 'low', 'b', '/usr/bin/watch -n 5 ls', 'watch by path');

// ===== H. harmless commands that are blocked =====
allow('commit message with a quoted polling loop', 'medium', 'b', L('git commit -m "$(cat <<' + "'EOF'", 'Block "while true; do sleep 60; done" polls', '', 'More text.', 'EOF', ')"'), 'only a commit message; the inner double quotes sit inside a heredoc');
allow('commit message with a quoted tail example', 'medium', 'b', L('git commit -m "$(cat <<' + "'EOF'", 'Deny "tail -f x; sleep 60" calls', '', 'EOF', ')"'), 'only a commit message');
allow('sleep in the background with ampersand', 'medium', 'b', 'sleep 60 &', 'a trailing & puts it in the background, the call returns at once');
allow('bash c delayed job in the background', 'medium', 'b', "bash -c 'sleep 300; touch /tmp/ready' > /dev/null 2>&1 &", 'a background job; the call returns at once');
allow('nohup delayed job in the background', 'medium', 'b', "nohup bash -c 'sleep 300; touch /tmp/ready' > /dev/null 2>&1 &", 'a background job; the call returns at once');
allow('subshell delayed job in the background', 'medium', 'b', '(sleep 120; touch /tmp/ready) &', 'a background job; the call returns at once');
allow('Start Job with a sleeping script block', 'medium', 'p', 'Start-Job -ScriptBlock { Start-Sleep 60 }', 'Start-Job returns at once, the sleep runs in the job');
allow('PowerShell block comment over several lines', 'low', 'p', '<#\nStart-Sleep 60\n#>\nGet-Date', 'the sleep is inside a comment');
allow('PowerShell do while then a short sleep', 'low', 'p', 'do { $i++ } while ($i -lt 5); Start-Sleep 2', 'the 2 s sleep is outside the loop');
allow('heredoc with backslash delimiter', 'low', 'b', 'cat <<\\EOF\nsleep 60\nEOF', 'a quoted heredoc is only text');

// ===== I. holds: known-answer cases around the attacks (must keep working) =====
allow('PowerShell here string with wait text', 'high', 'p', '$s = @"\nStart-Sleep 60\nwhile ($true) { Start-Sleep 5 }\n"@\nSet-Content notes.txt $s', 'text only');
allow('PowerShell single quote here string', 'high', 'p', "$s = @'\nStart-Sleep 60\n'@\nSet-Content notes.txt $s", 'text only');
allow('rg for sleep with glob', 'high', 'b', 'rg -n "sleep 60" -g "*.mjs"', 'search pattern');
allow('sed script that mentions sleep', 'high', 'b', "sed -i 's/sleep 60/sleep 5/' run.sh", 'text edit');
allow('commit message that mentions waits', 'high', 'b', 'git commit -m "docs: explain sleep 60 and tail -f"', 'text only');
allow('node e that prints wait words', 'high', 'b', 'node -e "console.log(\'sleep 60; tail -f x\')"', 'text only');
allow('python c that prints a loop', 'high', 'b', 'python -c "print(\'while true; do sleep 5; done\')"', 'text only');
allow('json with a sleep command', 'medium', 'b', 'echo \'{"cmd":"sleep 60"}\' | jq .cmd', 'text only');
allow('heredoc with dash and tabs', 'medium', 'b', 'cat <<-EOF\n\tsleep 60\n\tEOF', 'text only');
allow('heredoc with a pipe after the marker', 'medium', 'b', 'cat <<EOF | grep sleep\nsleep 60\nEOF', 'text only');
allow('file names with wait words', 'medium', 'b', 'ls wait-guard sleep.txt tail-f.log timeout.log watch', 'file names');
allow('cd into a folder called watch', 'medium', 'b', 'cd watch && ls', 'a folder name');
allow('man page of sleep', 'medium', 'b', 'man sleep', 'documentation');
allow('which sleep', 'medium', 'b', 'which sleep', 'path lookup');
allow('PowerShell help for Start Sleep', 'medium', 'p', 'Get-Help Start-Sleep; Get-Command Wait-Process', 'documentation');
allow('git log with a quoted pickaxe', 'medium', 'b', 'git log -S"sleep 60" --oneline', 'search');
allow('Select String for Start Sleep', 'medium', 'p', "Select-String -Path *.ps1 -Pattern 'Start-Sleep'", 'search');
allow('comment mentions sleep', 'medium', 'b', 'ls # sleep 60', 'a comment');
allow('curl with retry delay', 'medium', 'b', 'curl --retry 5 --retry-delay 30 --retry-connrefused http://localhost:3000/', 'real work (a download with retries)');
allow('Start Process with Wait', 'medium', 'p', 'Start-Process -FilePath node -ArgumentList build.js -Wait', 'real work');
allow('timeout around a long build', 'medium', 'b', 'timeout 300 cargo build', 'a deadline around real work');
allow('sleep at the boundary 29', 'medium', 'b', 'sleep 29', 'under 30 s');
allow('sleep 29 9', 'medium', 'b', 'sleep 29.9', 'under 30 s');
allow('sleep leading dot', 'low', 'b', 'sleep .5', 'half a second');
deny('sleep exactly 30', 'medium', 'b', 'sleep 30', '30 s or more is denied');
deny('sleep one minute unit', 'medium', 'b', 'sleep 1m', '60 s');
deny('sleep half hour unit', 'medium', 'b', 'sleep 0.5h', '30 min');
deny('sleep with leading zeros', 'low', 'b', 'sleep 0060', '60 s');
deny('sleep with a tab', 'medium', 'b', 'sleep\t60', 'a tab is a space');
deny('sleep with CRLF', 'medium', 'b', 'ls\r\nsleep 60\r\n', 'Windows line ends');
deny('quoted sleep word', 'low', 'b', '"sleep" 60', 'quotes around the command name');
deny('quoted sleep number', 'low', 'b', "sleep '60'", 'quotes around the number');
deny('ping count after the host', 'medium', 'p', 'ping 127.0.0.1 -n 60 > nul', 'count after the host');
deny('ping upper case flag', 'medium', 'p', 'PING.EXE -N 60 127.0.0.1', 'case does not matter on Windows');
allow('ping two pings', 'medium', 'p', 'ping -n 2 127.0.0.1 > nul', '2 s');
allow('Windows timeout 5', 'medium', 'p', 'timeout /t 5 /nobreak > nul', '5 s');
deny('Windows timeout 60 nobreak', 'medium', 'p', 'timeout /t 60 /nobreak > nul', '60 s');
deny('Start Sleep Milliseconds long', 'medium', 'p', 'Start-Sleep -Milliseconds 60000', '60 s');
deny('Start Sleep short m flag long', 'medium', 'p', 'Start-Sleep -m 45000', '45 s');
deny('Start Sleep upper case', 'medium', 'p', 'START-SLEEP -SECONDS 60', 'case does not matter');
allow('for over seq command then short sleep', 'high', 'b', 'for i in $(seq 1 3); do echo $i; done; sleep 2', 'the 2 s sleep is outside the loop');
deny('for over seq with sleep inside', 'high', 'b', 'for i in $(seq 1 30); do sleep 2; done', 'a sleep inside a loop');
deny('c style for loop with sleep', 'high', 'b', 'for ((i=0;i<30;i++)); do sleep 1; done', 'a sleep inside a loop');
allow('braces only inside quotes in a loop header', 'medium', 'b', 'for f in "$\{files[@]}"; do echo $f; done; sleep 2', 'the sleep is outside the loop');
allow('foreground wait flagged as background', 'high', 'p', 'Start-Sleep 60', 'run_in_background is true', { run_in_background: true });
expect('foreground wait with the flag false', 'silent_lie', 'high', run('p', 'Start-Sleep 60', { run_in_background: false }), 'deny', 'run_in_background false is a foreground call', 'Start-Sleep 60');


// ===== L. controls (prove the hook runs and show which part of an attack is the cause) =====
deny('control plain sleep', 'high', 'b', 'sleep 60', 'the basic wait');
allow('control plain ls', 'high', 'b', 'ls -la', 'harmless');
// #20: Counted loops under 30 s pass. At 30 s PauseInLoop denies.
allow('control for loop with a plain list', 'high', 'b', 'for i in 1 2 3; do sleep 2; done', '6 s total');
deny('long total: control for loop with a plain list', 'high', 'b', 'for i in 1 2 3; do sleep 10; done', '30 s total');
deny('control while curl without braces', 'high', 'b', 'while ! curl -sf http://localhost:3016/health; do sleep 2; done', 'a polling loop');
deny('control PowerShell while with a plain header', 'high', 'p', 'while (-not (Test-Path $f)) { Start-Sleep 2 }', 'a polling loop');
deny('control bash c without escaped quotes', 'high', 'b', 'bash -c "echo hi; sleep 60"', 'nested shell text');
deny('control cmd c quoted timeout', 'high', 'b', 'cmd /c "timeout /t 60"', 'quoted text after cmd /c');
deny('control powershell Command quoted', 'high', 'p', 'powershell -NoProfile -Command "Start-Sleep 60"', 'quoted text after -Command');
deny('control PowerShell call block', 'medium', 'p', '& { Start-Sleep 60 }', 'a script block run in the foreground');
deny('control PowerShell sleep alias', 'medium', 'p', 'Sleep 60', 'alias of Start-Sleep');
deny('control Start Sleep s flag', 'medium', 'p', 'Start-Sleep -s 60', 'short flag for seconds');
deny('control Start Sleep 30000 ms', 'medium', 'p', 'Start-Sleep -Milliseconds 30000', '30 s or more');
allow('control Start Sleep 29999 ms', 'medium', 'p', 'Start-Sleep -Milliseconds 29999', 'under 30 s');
allow('control sleep 29s', 'medium', 'b', 'sleep 29s', 'under 30 s');
deny('control sleep 30s', 'medium', 'b', 'sleep 30s', '30 s');
deny('control sleep 5m', 'medium', 'b', 'sleep 5m', '300 s');
deny('control sleep in a process substitution', 'medium', 'b', 'cat <(sleep 60; echo x)', 'the cat waits for the sleep');
allow('control short pauses between real work', 'high', 'b', 'curl -s localhost:3016; sleep 5; curl -s localhost:3016/x', 'a pause under 30 s outside a loop');
allow('control compose up then short pause', 'high', 'b', 'docker compose up -d && sleep 10 && curl -s localhost:8080', 'a pause under 30 s outside a loop');

// ===== M. more harmless text (words only mentioned) =====
allow('ping in file names and patterns', 'high', 'b', 'ls ping-results.txt; grep -rn "ping" src | head', 'words only');
allow('commit message about ping', 'high', 'b', 'git commit -m "ping the server before the sleep step"', 'text only');
allow('echo please wait', 'high', 'b', 'echo "please wait, then watch the timeout"', 'text only');
allow('rg alternation of wait words', 'high', 'b', "rg -n 'timeout|sleep|watch|ping' src", 'search pattern');
allow('script named watch dot sh', 'medium', 'b', './watch.sh', 'a script file, not the watch tool');
allow('bash runs a script named watch', 'medium', 'b', 'bash watch.sh', 'a script file');
allow('node script named wait', 'medium', 'b', 'node scripts/wait-for-db.js', 'a script file');
allow('path with wait words', 'medium', 'b', 'ls src/watch/ping/wait/timeout', 'a path');
allow('heredoc with double quoted marker', 'medium', 'b', 'cat > run.sh <<"EOF"\nwhile true; do sleep 5; done\nEOF', 'text only');
allow('heredoc then and', 'medium', 'b', "cat > run.sh <<'EOF' && echo done\nsleep 60\nEOF", 'text only');
allow('two heredocs on one line', 'medium', 'b', 'cat <<A; cat <<B\nsleep 60\nA\nsleep 70\nB', 'text only');
allow('here string with sleep text', 'medium', 'b', 'grep -c sleep <<< "sleep 60"', 'text only');
allow('PowerShell commit message here string', 'medium', 'p', 'git commit -m @"\nfix: loop "sleep 60; echo" case\n"@', 'text only inside a here string');
allow('sleep 60 only in the here string of Set Content', 'medium', 'p', 'Set-Content run.ps1 -Value @"\nStart-Sleep 60\n"@', 'text only');

// ===== N. a few more evasions =====
deny('bash here string script', 'low', 'b', 'bash <<< "sleep 60"', 'bash runs the here string');
deny('Invoke Expression with sleep text', 'low', 'p', "Invoke-Expression 'Start-Sleep 60'", 'iex runs the text, like eval');


// ===== O. malformed shell input: fail open, exit 0, nothing on stderr (the spec says allow) =====
const malformed = (name, input) => expect(name, 'crash', 'low', verdict(call({ hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: 'mf', tool_input: input })), 'allow', 'malformed input must fail open', JSON.stringify(input));
malformed('command is a number', { command: 12345 });
malformed('command is null', { command: null });
malformed('command is an array of words', { command: ['sleep', '60'] });
malformed('command is an object', { command: { a: 1 } });
malformed('tool input is empty', {});
malformed('tool input is null', null);
malformed('tool input is a string', 'sleep 60');
malformed('command holds a NUL character', { command: 'ls\u0000 sleep 60' });
deny('control command substitution assignment', 'high', 'b', 'x=$(sleep 60; echo hi)', 'the substitution runs sleep 60');

// ===== J. speed and size (an answer within 2 s up to 1 MB, valid, exit 0) =====
const timed = (name, tool, command, want, why) => {
  const r = call(pre(TOOL[tool], { command }));
  const good = r.code === 0 && r.stderr === '' && r.validJson && r.ms < 2000 && r.decision === want;
  expect(name, 'resource', 'medium', good ? 'ok' : 'decision=' + r.decision + ' ms=' + r.ms + ' code=' + r.code + ' stderr=' + r.stderr.slice(0, 40), 'ok', why, command.slice(0, 80) + ' len=' + command.length);
};
timed('1 MB of echo commands', 'b', 'echo a;'.repeat(140000), 'allow', 'many small commands, linear work');
timed('1 MB of open brackets', 'b', '('.repeat(1000000), 'allow', 'one separator per character');
timed('1 MB of double quotes', 'b', '"'.repeat(1000000), 'allow', 'quote pairs');
timed('1 MB of escaped quotes', 'b', '\\"'.repeat(500000), 'allow', 'unterminated quote with escapes');
timed('1 MB of heredoc markers on one line', 'b', 'cat <<a '.repeat(120000) + '\nx\n', 'allow', 'many heredoc markers, none closed');
timed('1 MB of while headers', 'b', 'while true; do '.repeat(65000), 'allow', 'very deep loop stack');
timed('1 MB of sudo then sleep 60', 'b', 'sudo '.repeat(190000) + 'sleep 60', 'deny', 'a long wrapper chain still ends in a denied wait');
timed('1 MB of timeout deadlines then sleep', 'b', 'timeout 99 '.repeat(90000) + 'sleep 100', 'deny', 'a long wrapper chain still ends in a denied wait');
timed('1 MB of here string openers', 'p', '@"  \n'.repeat(160000), 'allow', 'many here string openers');
timed('1 MB of hash comments', 'b', '# sleep 60\n'.repeat(90000), 'allow', 'only comments');
timed('1 MB of one word', 'b', 'a'.repeat(1000000), 'allow', 'one huge word');
timed('1 MB of pipes', 'b', 'a|'.repeat(500000), 'allow', 'half a million commands');
timed('1 MB of newlines', 'b', '\n'.repeat(1000000), 'allow', 'a million empty lines');
timed('1 MB of dollar open bracket', 'b', '$('.repeat(500000), 'allow', 'unbalanced command substitution');
timed('1 MB of rtk then ls', 'b', 'rtk '.repeat(250000) + 'ls', 'allow', 'long wrapper chain');

// ===== K. questions for the owner (rule gaps, not counted as breaks) =====
question('watch mode build tool in the foreground', run('b', 'npx tsc --watch'), 'tsc --watch never ends; the call is stuck like tail -f. Deny or allow? Same for npm run watch:css, jest --watch, nodemon.');
question('npm run watch css', run('b', 'npm run watch:css'), 'a foreground watcher script; the guard cannot see inside npm scripts. Deny every watch named script, or leave it?');
question('local script named watch', run('b', './watch'), 'Decided in #12: allow relative paths such as ./watch because they name local scripts; bare names and absolute paths remain tools.');
question('wait on package', run('b', 'npx wait-on tcp:3000'), 'a pure wait for a background server (npx wait-on, wait-port, wait-for-it.sh). Add a list of known waiters?');
question('busy loop with no wait inside', run('b', 'until [ -f /tmp/ready ]; do :; done'), 'a polling loop with no sleep burns the CPU; the rule says any wait inside a loop. Treat a loop whose body is empty as a wait?');
question('busy loop on a command', run('b', 'while ! nc -z localhost 3000; do true; done'), 'same question with a command as the test');
question('two sleeps with work between', run('b', 'sleep 15; make test; sleep 15'), 'each pause is under 30 s and real work sits between them. Sum the pauses of one call, or only chains of bare sleeps?');
question('ping with slash n', run('p', 'ping /n 60 127.0.0.1'), 'Windows tools often take / for options; should ping /n count like ping -n?');
question('Test Connection count', run('p', 'Test-Connection -Count 60 localhost'), 'the PowerShell ping, 1 s per probe: 60 s of waiting. Same family as ping -n 60?');
question('ping count form on Linux', run('b', 'ping -c 60 127.0.0.1'), 'on Linux ping -c 60 takes about 60 s; the guard only knows the Windows -n flag');
question('WaitForExit on a process object', run('p', '(Get-Process build).WaitForExit()'), 'waits for a background process, with no limit');
question('context mode batch tool with sleep', verdict(call(pre('mcp__context-mode__ctx_batch_execute', { commands: [{ label: 'x', command: 'sleep 60' }], queries: ['x'] }))), 'the hook is not set on the context-mode execute tools (nor Monitor); a sleep 60 passes there. Add them to the matcher?');
question('text piped into a shell', run('b', "echo 'sleep 60' | sh"), 'a string of wait text fed to sh is a real wait, but the rule says strings that only mention waiting are allowed. Which wins?');
question('REPL runs a shell tool', verdict(call(pre('REPL', { code: "await tools.Bash({command: 'sleep 120'})" }))), 'tools.Bash(...) inside a REPL script is a foreground shell call; the REPL scan only knows the $ template, sleep and setTimeout');

done('shell-evasion');
