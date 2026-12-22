// Lecteur d'écran du compagnon : photographie la fenêtre de Dofus et en lit le texte avec l'OCR de Windows.
// Ne touche jamais au jeu : ni mémoire, ni réseau, ni clavier, ni souris.
// Entrée (une commande par ligne) : info | scan <x> <y> <l> <h> (en % de la fenêtre) | file <image> | quit
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Windows.Foundation;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;
using Bitmap = System.Drawing.Bitmap;

static class Ecran {
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }

  static OcrEngine ocr; static readonly Dictionary<string, string> last = new Dictionary<string, string>();

  static string J(string s) {
    var b = new StringBuilder("\"");
    foreach (char c in s ?? "") { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32) b.Append(' '); else b.Append(c); }
    return b.Append('"').ToString();
  }
  static string Title(IntPtr h) { var s = new StringBuilder(300); GetWindowText(h, s, 300); return s.ToString(); }

  static IntPtr Find() {
    var pids = new HashSet<uint>(Process.GetProcessesByName("Dofus").Select(p => (uint)p.Id));
    if (pids.Count == 0) return IntPtr.Zero;
    IntPtr fg = GetForegroundWindow(), found = IntPtr.Zero; uint pid;
    GetWindowThreadProcessId(fg, out pid); if (pids.Contains(pid)) return fg;
    EnumWindows((h, l) => { uint q; GetWindowThreadProcessId(h, out q); if (pids.Contains(q) && IsWindowVisible(h) && !IsIconic(h) && Title(h).Length > 0) { found = h; return false; } return true; }, IntPtr.Zero);
    return found;
  }

  static Bitmap Shot(IntPtr h, double x, double y, double w, double t) {
    RECT r; GetClientRect(h, out r); int W = r.R - r.L, H = r.B - r.T; if (W < 200 || H < 200) return null;
    using (var full = new Bitmap(W, H, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(full)) { IntPtr dc = g.GetHdc(); PrintWindow(h, dc, 3); g.ReleaseHdc(dc); }
      var c = Rectangle.Intersect(new Rectangle((int)(W * x / 100), (int)(H * y / 100), (int)(W * w / 100), (int)(H * t / 100)), new Rectangle(0, 0, W, H));
      return full.Clone(c, PixelFormat.Format32bppArgb);
    }
  }

  static string Hash(Bitmap b, out bool blank) {
    using (var s = new Bitmap(48, 48, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(s)) { g.InterpolationMode = InterpolationMode.HighQualityBilinear; g.DrawImage(b, 0, 0, 48, 48); }
      var k = new StringBuilder(); int max = 0;
      for (int j = 0; j < 48; j++) for (int i = 0; i < 48; i++) { var c = s.GetPixel(i, j); int v = (c.R + c.G + c.B) / 3; if (v > max) max = v; k.Append((char)(33 + v / 12)); }
      blank = max < 6; return k.ToString();
    }
  }

  static List<string> Read(Bitmap src) {
    double z = src.Width * src.Height > 3500000 ? 1 : 2;
    using (var b = new Bitmap((int)(src.Width * z), (int)(src.Height * z), PixelFormat.Format32bppPArgb)) {
      using (var g = Graphics.FromImage(b)) { g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.Clear(Color.Black); g.DrawImage(src, 0, 0, b.Width, b.Height); }
      var d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppPArgb);
      var a = new byte[d.Stride * b.Height]; Marshal.Copy(d.Scan0, a, 0, a.Length); b.UnlockBits(d);
      IBuffer buf; using (var dw = new DataWriter()) { dw.WriteBytes(a); buf = dw.DetachBuffer(); }
      using (var sb = SoftwareBitmap.CreateCopyFromBuffer(buf, BitmapPixelFormat.Bgra8, b.Width, b.Height, BitmapAlphaMode.Premultiplied)) {
        var op = ocr.RecognizeAsync(sb); while (op.Status == AsyncStatus.Started) Thread.Sleep(8);
        if (op.Status != AsyncStatus.Completed) throw new Exception("lecture impossible");
        var res = op.GetResults();
        // L'OCR coupe parfois une ligne en deux : on recolle les morceaux situés à la même hauteur et proches.
        var parts = res.Lines.Select(l => new { l.Text, X = l.Words.Min(w => w.BoundingRect.X), R = l.Words.Max(w => w.BoundingRect.Right), Y = l.Words.Average(w => w.BoundingRect.Y + w.BoundingRect.Height / 2), H = l.Words.Max(w => w.BoundingRect.Height) }).OrderBy(l => l.Y).ToList();
        var o = new List<string>(); var used = new bool[parts.Count];
        for (int i = 0; i < parts.Count; i++) {
          if (used[i]) continue; var row = new List<int> { i }; used[i] = true;
          for (int j = i + 1; j < parts.Count && parts[j].Y - parts[i].Y < parts[i].H * 0.5; j++) if (!used[j] && row.Any(k => Math.Min(Math.Abs(parts[j].X - parts[k].R), Math.Abs(parts[k].X - parts[j].R)) < parts[k].H * 1.6)) { used[j] = true; row.Add(j); }
          o.Add(string.Join(" ", row.OrderBy(k => parts[k].X).Select(k => parts[k].Text)));
        }
        return o;
      }
    }
  }
  static string Lines(List<string> l) { return "[" + string.Join(",", l.Select(J)) + "]"; }

  static string Handle(string cmd) {
    var a = cmd.Trim().Split(new[] { ' ' }, 2);
    if (a[0] == "file") using (var b = new Bitmap(a[1])) return "{\"ok\":true,\"lines\":" + Lines(Read(b)) + "}";
    var h = Find();
    if (h == IntPtr.Zero) return "{\"ok\":true,\"game\":false}";
    string head = "{\"ok\":true,\"game\":true,\"title\":" + J(Title(h));
    if (a[0] == "info") return head + "}";
    if (a[0] == "fresh") { last.Clear(); return head + "}"; }
    var v = (a.Length > 1 ? a[1] : "0 0 100 100").Split(' ').Select(s => double.Parse(s, System.Globalization.CultureInfo.InvariantCulture)).ToArray();
    if (IsIconic(h)) return head + ",\"hidden\":true}";
    using (var b = Shot(h, v[0], v[1], v[2], v[3])) {
      if (b == null) return head + ",\"hidden\":true}";
      bool blank; string k = Hash(b, out blank);
      if (blank) return head + ",\"blank\":true}";
      string z = a.Length > 1 ? a[1] : "", prev; if (last.TryGetValue(z, out prev) && prev == k) return head + ",\"same\":true}";
      last[z] = k;
      return head + ",\"lines\":" + Lines(Read(b)) + "}";
    }
  }

  static int Main() {
    SetProcessDPIAware();
    try { Process.GetCurrentProcess().PriorityClass = ProcessPriorityClass.BelowNormal; } catch { }
    var o = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
    var i = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
    ocr = OcrEngine.TryCreateFromLanguage(new Language("fr-FR")) ?? OcrEngine.TryCreateFromUserProfileLanguages();
    if (ocr == null) { o.WriteLine("{\"ok\":false,\"error\":\"La lecture de texte de Windows n'est pas installée.\"}"); return 1; }
    string l;
    while ((l = i.ReadLine()) != null) {
      if (l == "quit") break; if (l.Trim() == "") continue;
      try { o.WriteLine(Handle(l)); } catch (Exception e) { o.WriteLine("{\"ok\":false,\"error\":" + J((e.InnerException ?? e).Message) + "}"); }
    }
    return 0;
  }
}
