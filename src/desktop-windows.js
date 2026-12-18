// Membaca posisi jendela-jendela yang terbuka (khusus Windows) agar kucing bisa duduk di atasnya.
// Tanpa modul native: satu proses PowerShell kecil berjalan di latar dan mengirim daftar jendela
// sebagai JSON setiap ±0,7 detik (hanya saat ada perubahan).
const { spawn } = require('child_process');

const PS_SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class KucingWin {
  public delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr p);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern IntPtr SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int s);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  public static string Scan() {
    var sb = new StringBuilder("[");
    bool first = true; int n = 0;
    EnumWindows(delegate (IntPtr h, IntPtr p) {
      if (n >= 40) return false;
      if (!IsWindowVisible(h) || IsIconic(h)) return true;
      if (GetWindowTextLength(h) == 0) return true;
      int ex = GetWindowLong(h, -20);
      if ((ex & 0x80) != 0) return true; // WS_EX_TOOLWINDOW
      int cloaked = 0; DwmGetWindowAttribute(h, 14, out cloaked, 4);
      if (cloaked != 0) return true;
      RECT r; if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) return true;
      if (r.R - r.L < 120 || r.B - r.T < 80) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (!first) sb.Append(","); first = false; n++;
      sb.Append("{\"id\":").Append(h.ToInt64()).Append(",\"pid\":").Append(pid)
        .Append(",\"x\":").Append(r.L).Append(",\"y\":").Append(r.T)
        .Append(",\"w\":").Append(r.R - r.L).Append(",\"h\":").Append(r.B - r.T).Append("}");
      return true;
    }, IntPtr.Zero);
    return sb.Append("]").ToString();
  }
}
"@
try { [void][KucingWin]::SetProcessDpiAwarenessContext([IntPtr](-4)) } catch { [void][KucingWin]::SetProcessDPIAware() }
$last = ''
while ($true) {
  $s = [KucingWin]::Scan()
  if ($s -ne $last) { [Console]::Out.WriteLine($s); [Console]::Out.Flush(); $last = $s }
  Start-Sleep -Milliseconds 700
}
`;

/**
 * Mulai memantau jendela. onChange menerima array {id,pid,x,y,w,h} dalam piksel FISIK,
 * diurutkan dari jendela paling atas (z-order) ke paling bawah.
 * Mengembalikan fungsi stop().
 */
function watchWindows(onChange, log = () => {}) {
  if (process.platform !== 'win32') return () => {};
  let child = null;
  let stopped = false;
  let restarts = 0;

  const start = () => {
    const encoded = Buffer.from(PS_SCRIPT, 'utf16le').toString('base64');
    child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buf = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line.startsWith('[')) continue;
        try { onChange(JSON.parse(line)); } catch (e) { log('parse', e.message); }
      }
    });
    child.stderr.on('data', (d) => log('ps', String(d).slice(0, 200)));
    child.on('exit', () => {
      child = null;
      if (!stopped && restarts < 5) { restarts += 1; setTimeout(start, 3000); }
    });
    child.on('error', (e) => log('spawn', e.message));
  };
  start();
  return () => {
    stopped = true;
    if (child) child.kill();
  };
}

/**
 * Ubah daftar jendela menjadi "pijakan": potongan tepi atas jendela yang tidak tertutup
 * jendela lain di atasnya. Semua koordinat dalam DIP relatif terhadap jendela kucing.
 */
function computePlatforms(wins, { originX, originY, width, groundY, minWidth = 90 }) {
  const out = [];
  wins.forEach((w, i) => {
    const y = w.y - originY;
    if (y < 70 || y > groundY - 50) return; // terlalu tinggi (maksimal) atau terlalu dekat taskbar
    if (w.w >= width - 4 && w.y - originY <= 4) return;
    let segs = [[Math.max(0, w.x - originX), Math.min(width, w.x - originX + w.w)]];
    for (let j = 0; j < i && segs.length; j++) {
      const o = wins[j];
      const oy0 = o.y - originY, oy1 = oy0 + o.h;
      if (oy0 > y - 6 || oy1 < y - 2) continue; // tidak menutupi garis tepi atas ini
      const ox0 = o.x - originX, ox1 = ox0 + o.w;
      const next = [];
      for (const [a, b] of segs) {
        if (ox1 <= a || ox0 >= b) { next.push([a, b]); continue; }
        if (ox0 > a) next.push([a, ox0]);
        if (ox1 < b) next.push([ox1, b]);
      }
      segs = next;
    }
    segs.forEach(([a, b], k) => {
      if (b - a >= minWidth) out.push({ id: `${w.id}:${k}`, win: w.id, x0: a, x1: b, y, wx: w.x - originX });
    });
  });
  return out;
}

module.exports = { watchWindows, computePlatforms };
