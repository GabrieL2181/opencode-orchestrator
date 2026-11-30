"""Abre uma sessão existente num PTY Linux e observa texto do painel."""
import fcntl
import os
import pty
import select
import signal
import struct
import sys
import termios
import time

executable, session = sys.argv[1:]
pid, fd = pty.fork()
if not pid:
    os.environ["TERM"] = "xterm-256color"
    os.execvp(executable, [executable, "--session", session])

fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", 45, 160, 0, 0))
output = bytearray()
deadline = time.monotonic() + 45
replied = False
try:
    while time.monotonic() < deadline:
        if not select.select([fd], [], [], 0.25)[0]:
            continue
        try:
            output.extend(os.read(fd, 65536))
        except OSError:
            break
        if not replied and b"\x1b]11;?" in output:
            os.write(
                fd,
                b"\x1b]10;rgb:ffff/ffff/ffff\x07\x1b]11;rgb:0000/0000/0000\x07"
                b"\x1b]4;0;rgb:0000/0000/0000\x07\x1b[?1;2c",
            )
            replied = True
        if "3/3 concluídas".encode() in output:
            print("A TUI real renderizou o histórico dos três nós.")
            break
    else:
        raise AssertionError("Tempo limite aguardando o painel Orchestrator")
    assert "3/3 concluídas".encode() in output, "O processo encerrou antes de renderizar o DAG"
finally:
    try:
        os.kill(pid, signal.SIGTERM)
    except ProcessLookupError:
        pass
    os.waitpid(pid, 0)
