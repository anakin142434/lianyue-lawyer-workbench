using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// 连越律师工作台 —— Windows 绿色包启动器（.NET Framework 4.x，系统自带 csc.exe 编译）
//
// 职责：
//   1. 定位包内 runtime\node\bin\node.exe（缺失时回退 PATH 中的 node），都找不到则弹窗提示；
//   2. 读取包根 .env（KEY=VALUE，忽略注释与空行）注入子进程环境变量，PORT 缺省 3090；
//   3. 工作目录=包根，启动 apps\server\dist\index.js；
//   4. 轮询 /api/health，服务就绪后立刻在默认浏览器打开 http://127.0.0.1:<PORT>/；
//      若同一端口已有工作台在跑，则不启动服务，只补开一个页面（重复双击不再报错）；
//   5. 转发子进程 stdout/stderr；关闭本窗口（或本进程被杀）即结束服务；退出码透传。
//
// 注意：本文件须保持 C# 5 语法（系统 csc.exe 不支持插值字符串等新语法），
//       源码以 UTF-8 保存，编译时用 /codepage:65001 保证中文常量正确。

namespace LianyuePortableLauncher
{
    internal static class Program
    {
        private const string DefaultPort = "3090";
        private const string ServerEntryRelative = @"apps\server\dist\index.js";
        private const string NodeRelative = @"runtime\node\bin\node.exe";
        private const string PythonRelative = @"runtime\python\python.exe";
        private const string PopplerRelative = @"runtime\poppler\bin\pdftoppm.exe";
        private const string LibreOfficeRelative = @"runtime\libreoffice\program\soffice.com";
        private const string EnvFileName = ".env";
        private const string NoBrowserEnvKey = "WORKBENCH_LAUNCHER_NO_BROWSER";

        // ── Win32：消息框 + Job 对象（父进程消失时强制带走整棵子进程树）─────────
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int MessageBoxW(IntPtr hWnd, string text, string caption, uint type);

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern IntPtr CreateJobObject(IntPtr securityAttributes, string name);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool SetInformationJobObject(IntPtr job, int infoClass, ref JOBOBJECT_EXTENDED_LIMIT_INFORMATION info, uint length);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CloseHandle(IntPtr handle);

        [StructLayout(LayoutKind.Sequential)]
        private struct IO_COUNTERS
        {
            public ulong ReadOperationCount;
            public ulong WriteOperationCount;
            public ulong OtherOperationCount;
            public ulong ReadTransferCount;
            public ulong WriteTransferCount;
            public ulong OtherTransferCount;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_BASIC_LIMIT_INFORMATION
        {
            public long PerProcessUserTimeLimit;
            public long PerJobUserTimeLimit;
            public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize;
            public UIntPtr MaximumWorkingSetSize;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass;
            public uint SchedulingClass;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
        {
            public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
            public IO_COUNTERS IoInfo;
            public UIntPtr ProcessMemoryLimit;
            public UIntPtr JobMemoryLimit;
            public UIntPtr PeakProcessMemoryUsed;
            public UIntPtr PeakJobMemoryUsed;
        }

        private const int JobObjectExtendedLimitInformation = 9;
        private const uint JobObjectLimitKillOnJobClose = 0x2000;
        private const uint MessageBoxIconError = 0x10;

        private static readonly object ConsoleLock = new object();

        private static int Main(string[] args)
        {
            try { Console.OutputEncoding = new UTF8Encoding(false); }
            catch { /* 旧控制台宿主不支持切换编码时保持默认 */ }

            string root = AppDomain.CurrentDomain.BaseDirectory;
            if (!string.IsNullOrEmpty(root) && root.EndsWith(Path.DirectorySeparatorChar.ToString()))
            {
                root = root.TrimEnd(Path.DirectorySeparatorChar);
            }

            WriteLine("");
            WriteLine("============================================");
            WriteLine("  连越律师工作台（绿色包）");
            WriteLine("============================================");
            WriteLine("包目录: " + root);

            Dictionary<string, string> envFile = LoadEnvFile(Path.Combine(root, EnvFileName));

            string port = ResolvePort(envFile);
            string url = "http://127.0.0.1:" + port + "/";

            // 重复双击 / 已有实例：先探一次健康接口，通了就直接开页面，不重复启动服务、不报错。
            if (ProbeHealth(port, 800))
            {
                WriteLine("[提示] 工作台已在运行（端口 " + port + "），直接打开浏览器。");
                OpenBrowser(url);
                return 0;
            }

            string nodeExe = ResolveNode(root);
            if (nodeExe == null)
            {
                string message = "未找到 Node 运行时。" + Environment.NewLine + Environment.NewLine
                    + "已尝试：" + Environment.NewLine
                    + "  1. " + Path.Combine(root, NodeRelative) + Environment.NewLine
                    + "  2. 系统 PATH 中的 node" + Environment.NewLine + Environment.NewLine
                    + "请确认绿色包完整（runtime\\node\\bin\\node.exe 未被删除），" + Environment.NewLine
                    + "或安装 Node.js 20 以上版本后重试。";
                WriteLine("[错误] " + message);
                MessageBoxW(IntPtr.Zero, message, "连越律师工作台 - 启动失败", MessageBoxIconError);
                Pause();
                return 2;
            }
            WriteLine("使用 Node: " + nodeExe);

            string serverEntry = Path.Combine(root, ServerEntryRelative);
            if (!File.Exists(serverEntry))
            {
                string message = "缺少服务端产物：" + serverEntry + Environment.NewLine + Environment.NewLine
                    + "该目录不是完整的绿色包，请重新解压或重新打包。";
                WriteLine("[错误] " + message);
                MessageBoxW(IntPtr.Zero, message, "连越律师工作台 - 启动失败", MessageBoxIconError);
                Pause();
                return 3;
            }

            if (envFile.Count == 0)
            {
                WriteLine("[提示] 未找到或未读取到 .env，将使用默认设置（没有模型 Key 时对话不可用）。");
                WriteLine("       可复制 .env.example 为 .env 后填写模型 Key 与案卷目录。");
            }

            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = nodeExe;
            psi.Arguments = Quote(serverEntry);
            psi.WorkingDirectory = root;
            psi.UseShellExecute = false;
            psi.CreateNoWindow = false;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            try
            {
                psi.StandardOutputEncoding = Encoding.UTF8;
                psi.StandardErrorEncoding = Encoding.UTF8;
            }
            catch { /* 老版本 Framework 不支持流编码设置时退回默认 */ }

            foreach (KeyValuePair<string, string> pair in envFile)
            {
                if (!string.IsNullOrEmpty(pair.Value)) psi.EnvironmentVariables[pair.Key] = pair.Value;
            }
            // .env 未显式指定 PYTHON_BIN 时，注入包内 Python（委托手续、时间轴、立案台账需要 python-docx）。
            string bundledPython = Path.Combine(root, PythonRelative);
            if (File.Exists(bundledPython) && !envFile.ContainsKey("PYTHON_BIN"))
            {
                psi.EnvironmentVariables["PYTHON_BIN"] = bundledPython;
                WriteLine("使用内置 Python: " + bundledPython);
            }
            // 绿色包自带 LibreOffice/Poppler：按启动器所在目录注入绝对路径，换盘符/目录无需改配置。
            if (!envFile.ContainsKey("LIANYUE_WORKBENCH_ROOT"))
            {
                psi.EnvironmentVariables["LIANYUE_WORKBENCH_ROOT"] = root;
            }
            string bundledLibreOffice = Path.Combine(root, LibreOfficeRelative);
            if (File.Exists(bundledLibreOffice) && !envFile.ContainsKey("LIBREOFFICE_BIN"))
            {
                psi.EnvironmentVariables["LIBREOFFICE_BIN"] = bundledLibreOffice;
                WriteLine("使用内置 LibreOffice: " + bundledLibreOffice);
            }
            string bundledPoppler = Path.Combine(root, PopplerRelative);
            if (File.Exists(bundledPoppler) && !envFile.ContainsKey("PDFTOPPM_BIN"))
            {
                psi.EnvironmentVariables["PDFTOPPM_BIN"] = bundledPoppler;
                WriteLine("使用内置 Poppler: " + bundledPoppler);
            }
            if (File.Exists(bundledPython))
            {
                // contract-review 的 run.ps1 优先读取 CONTRACT_REVIEW_PYTHON。
                if (!envFile.ContainsKey("CONTRACT_REVIEW_PYTHON"))
                {
                    psi.EnvironmentVariables["CONTRACT_REVIEW_PYTHON"] = bundledPython;
                }
                // 技能文档里的 `python scripts\...` 依赖子进程 PATH；仅改本进程派生环境，不动系统 PATH。
                string pythonDir = Path.GetDirectoryName(bundledPython);
                if (!string.IsNullOrEmpty(pythonDir))
                {
                    string currentPath = psi.EnvironmentVariables["PATH"];
                    if (currentPath == null)
                    {
                        currentPath = Environment.GetEnvironmentVariable("PATH") ?? "";
                    }
                    if (currentPath.IndexOf(pythonDir, StringComparison.OrdinalIgnoreCase) < 0)
                    {
                        psi.EnvironmentVariables["PATH"] = pythonDir + ";" + currentPath;
                    }
                }
            }
            psi.EnvironmentVariables["PORT"] = port;

            Process child;
            try
            {
                child = Process.Start(psi);
            }
            catch (Exception ex)
            {
                string message = "启动 Node 服务失败：" + ex.Message;
                WriteLine("[错误] " + message);
                MessageBoxW(IntPtr.Zero, message, "连越律师工作台 - 启动失败", MessageBoxIconError);
                Pause();
                return 4;
            }

            IntPtr job = AttachKillOnCloseJob(child);

            child.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e)
            {
                if (e.Data != null) WriteLine(e.Data);
            };
            child.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e)
            {
                if (e.Data != null)
                {
                    AppendErrorTail(e.Data);
                    WriteLine(e.Data);
                }
            };
            child.BeginOutputReadLine();
            child.BeginErrorReadLine();

            WriteLine("");
            WriteLine("工作台地址: " + url);
            WriteLine("关闭本窗口即停止服务。");
            WriteLine("");

            Thread browserThread = new Thread(delegate()
            {
                Stopwatch readyWatch = Stopwatch.StartNew();
                if (WaitForReady(port, ReadyTimeoutMs))
                {
                    ReadySeen = true;
                    WriteLine("[信息] 服务已就绪（" + readyWatch.ElapsedMilliseconds.ToString() + " ms），正在打开浏览器。");
                    OpenBrowser(url);
                }
                else
                {
                    WriteLine("[提示] 服务 " + (ReadyTimeoutMs / 1000).ToString() + " 秒内未就绪，已跳过自动打开浏览器。若上方有报错请按提示处理，否则请手动访问 " + url);
                }
            });
            browserThread.IsBackground = true;
            browserThread.Start();

            child.WaitForExit();
            child.WaitForExit(); // 第二次等待确保异步输出全部落地
            int exitCode = child.ExitCode;

            if (job != IntPtr.Zero) CloseHandle(job);

            if (exitCode != 0)
            {
                string errorText = SnapshotErrorTail();
                WriteLine("");
                if (errorText.IndexOf("正由另一个工作台进程", StringComparison.Ordinal) >= 0
                    || errorText.IndexOf("已锁定存储目录", StringComparison.Ordinal) >= 0)
                {
                    // 竞态：探活时还没起来，起服务时被另一个实例抢先。不报错，直接把页面给他。
                    WriteLine("[提示] 已有另一个工作台在使用同一案卷目录，本次不重复启动服务，已为你打开页面。");
                    OpenBrowser(url);
                    return 0;
                }
                if (errorText.IndexOf("EADDRINUSE", StringComparison.Ordinal) >= 0
                    || errorText.IndexOf("address already in use", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    WriteLine("[错误] 端口 " + port + " 已被其他程序占用。");
                    WriteLine("       办法一：关闭本窗口，在 .env 里写 PORT=3091，重新双击。");
                    WriteLine("       办法二：先结束占用进程，再在 PowerShell 执行：");
                    WriteLine("         Get-NetTCPConnection -LocalPort " + port + " -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }");
                }
                else
                {
                    WriteLine("服务异常退出（退出码 " + exitCode.ToString() + "）。请查看上方日志；常见原因是端口被占用或案卷目录已被另一个工作台占用。");
                }
                Pause();
            }
            else if (!ReadySeen)
            {
                // 服务进程正常退出却从未就绪：最典型的原因是包目录位于符号链接/目录联接之下，
                // 老版本入口判定会把这种情况判成「不是入口」，于是什么都不做就退出 0。
                WriteLine("");
                WriteLine("[提示] 服务进程启动后未就绪就退出了（退出码 0，无报错）。");
                WriteLine("       常见原因：绿色包放在符号链接/目录联接（junction）之下，或依赖不完整。");
                WriteLine("       建议：把整个「连越工作台」文件夹拷贝到本机真实磁盘路径后再双击。");
                Pause();
            }
            return exitCode;
        }

        // ── .env 解析：KEY=VALUE，忽略注释/空行，去掉成对引号 ────────────────────
        private static Dictionary<string, string> LoadEnvFile(string path)
        {
            Dictionary<string, string> result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            if (!File.Exists(path)) return result;
            string[] lines;
            try { lines = ReadAllLinesAuto(path); }
            catch (Exception ex)
            {
                WriteLine("[警告] 读取 .env 失败，将忽略：" + ex.Message);
                return result;
            }
            WriteLine("读取配置文件: " + path);
            foreach (string rawLine in lines)
            {
                string line = rawLine.Trim();
                if (line.Length == 0 || line.StartsWith("#")) continue;
                if (line.StartsWith("export ")) line = line.Substring(7).Trim();
                int eq = line.IndexOf('=');
                if (eq <= 0) continue;
                string key = line.Substring(0, eq).Trim();
                string value = line.Substring(eq + 1).Trim();
                if (key.Length == 0) continue;
                if (value.Length >= 2 &&
                    ((value.StartsWith("\"") && value.EndsWith("\"")) || (value.StartsWith("'") && value.EndsWith("'"))))
                {
                    value = value.Substring(1, value.Length - 2);
                }
                result[key] = value;
            }
            WriteLine("已加载配置项: " + result.Count.ToString() + " 项");
            return result;
        }

        // .env 编码兼容：记事本「另存为 ANSI」时在中文 Windows 上得到 GBK，值里可能含中文路径。
        // 先按 UTF-8（有 BOM 去 BOM）严格解码，遇到非法字节再回退系统默认编码，
        // 避免把 CASE_STORAGE_ROOT=E:\案卷 这种值读成乱码。
        private static string[] ReadAllLinesAuto(string path)
        {
            byte[] bytes = File.ReadAllBytes(path);
            string text;
            if (bytes.Length >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF)
            {
                text = Encoding.UTF8.GetString(bytes, 3, bytes.Length - 3);
            }
            else
            {
                try
                {
                    UTF8Encoding strict = new UTF8Encoding(false, true);
                    text = strict.GetString(bytes);
                }
                catch (DecoderFallbackException)
                {
                    text = Encoding.Default.GetString(bytes);
                }
            }
            return text.Replace("\r\n", "\n").Replace('\r', '\n').Split('\n');
        }

        private static string ResolvePort(Dictionary<string, string> envFile)
        {
            string port;
            if (!envFile.TryGetValue("PORT", out port) || string.IsNullOrEmpty(port))
            {
                port = Environment.GetEnvironmentVariable("PORT");
            }
            if (!string.IsNullOrEmpty(port)) port = port.Trim();
            int parsed;
            if (!string.IsNullOrEmpty(port) && int.TryParse(port, out parsed) && parsed > 0 && parsed <= 65535)
            {
                return port;
            }
            return DefaultPort;
        }

        // ── 定位 node：包内运行时优先，其次 PATH ────────────────────────────────
        private static string ResolveNode(string root)
        {
            string[] bundled =
            {
                Path.Combine(root, NodeRelative),
                Path.Combine(root, "runtime", "node", "node.exe")
            };
            foreach (string candidate in bundled)
            {
                if (File.Exists(candidate)) return candidate;
            }
            string pathValue = Environment.GetEnvironmentVariable("PATH");
            if (!string.IsNullOrEmpty(pathValue))
            {
                foreach (string dir in pathValue.Split(';'))
                {
                    if (string.IsNullOrEmpty(dir)) continue;
                    string cleaned = dir.Trim().Trim('"');
                    if (cleaned.Length == 0) continue;
                    try
                    {
                        string candidate = Path.Combine(cleaned, "node.exe");
                        if (File.Exists(candidate)) return candidate;
                    }
                    catch { /* PATH 中含非法字符时跳过该项 */ }
                }
            }
            return null;
        }

        private static IntPtr AttachKillOnCloseJob(Process child)
        {
            try
            {
                IntPtr job = CreateJobObject(IntPtr.Zero, null);
                if (job == IntPtr.Zero) return IntPtr.Zero;
                JOBOBJECT_EXTENDED_LIMIT_INFORMATION info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
                info.BasicLimitInformation.LimitFlags = JobObjectLimitKillOnJobClose;
                bool configured = SetInformationJobObject(job, JobObjectExtendedLimitInformation, ref info,
                    (uint)Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION)));
                if (!configured)
                {
                    CloseHandle(job);
                    return IntPtr.Zero;
                }
                // 已在本机其他 Job 中的进程无法直接改挂；失败时仅失去「强杀父进程也要带走子进程」的兜底，
                // 关闭控制台窗口时子进程仍会随控制台一同退出。
                if (!AssignProcessToJobObject(job, child.Handle))
                {
                    CloseHandle(job);
                    return IntPtr.Zero;
                }
                return job;
            }
            catch
            {
                return IntPtr.Zero;
            }
        }

        // ── 就绪探测：/api/health 返回 200 且正文含 "ok":true 才算可用 ────────────
        private const int ReadyTimeoutMs = 30000;
        private const int ReadyProbeIntervalMs = 150;
        private const int ErrorTailMaxChars = 8000;
        private static readonly StringBuilder ErrorTail = new StringBuilder();
        private static volatile bool ReadySeen;

        private static string SnapshotErrorTail()
        {
            lock (ConsoleLock)
            {
                return ErrorTail.ToString();
            }
        }

        private static void AppendErrorTail(string text)
        {
            lock (ConsoleLock)
            {
                ErrorTail.AppendLine(text);
                if (ErrorTail.Length > ErrorTailMaxChars)
                {
                    ErrorTail.Remove(0, ErrorTail.Length - ErrorTailMaxChars);
                }
            }
        }

        private static bool ProbeHealth(string port, int timeoutMs)
        {
            string probeUrl = "http://127.0.0.1:" + port + "/api/health";
            HttpWebRequest request = null;
            try
            {
                request = (HttpWebRequest)WebRequest.Create(probeUrl);
                request.Method = "GET";
                request.Timeout = timeoutMs;
                request.ReadWriteTimeout = timeoutMs;
                request.Proxy = null;
                request.KeepAlive = false;
                using (HttpWebResponse response = (HttpWebResponse)request.GetResponse())
                {
                    if ((int)response.StatusCode != 200) return false;
                    using (StreamReader reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
                    {
                        string body = reader.ReadToEnd();
                        return body.IndexOf("\"ok\":true", StringComparison.Ordinal) >= 0;
                    }
                }
            }
            catch
            {
                return false;
            }
            finally
            {
                if (request != null)
                {
                    try { request.Abort(); } catch { }
                }
            }
        }

        // 就绪判定只看 /api/settings 是否 200：它 11ms 返回，而 /api/health 内含 OCR 探活（约 300ms），
        // 用它当就绪信号会平白多等 300ms。身份核验仍用 ProbeHealth（校验正文 "ok":true）。
        private static bool ProbeReady(string port, int timeoutMs)
        {
            HttpWebRequest request = null;
            try
            {
                request = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/api/settings");
                request.Method = "GET";
                request.Timeout = timeoutMs;
                request.ReadWriteTimeout = timeoutMs;
                request.Proxy = null;
                request.KeepAlive = false;
                using (HttpWebResponse response = (HttpWebResponse)request.GetResponse())
                {
                    return (int)response.StatusCode == 200;
                }
            }
            catch
            {
                return false;
            }
            finally
            {
                if (request != null)
                {
                    try { request.Abort(); } catch { }
                }
            }
        }

        private static bool WaitForReady(string port, int timeoutMs)
        {
            Stopwatch watch = Stopwatch.StartNew();
            while (watch.ElapsedMilliseconds < timeoutMs)
            {
                if (ProbeReady(port, 1500)) return true;
                Thread.Sleep(ReadyProbeIntervalMs);
            }
            return ProbeReady(port, 1500);
        }

        private static void OpenBrowser(string url)
        {
            if (Environment.GetEnvironmentVariable(NoBrowserEnvKey) == "1") return;
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo(url);
                psi.UseShellExecute = true;
                Process.Start(psi);
            }
            catch (Exception ex)
            {
                WriteLine("[提示] 自动打开浏览器失败，请手动访问 " + url + "（" + ex.Message + "）");
            }
        }

        private static string Quote(string path)
        {
            return "\"" + path + "\"";
        }

        private static void WriteLine(string text)
        {
            lock (ConsoleLock)
            {
                try { Console.WriteLine(text); }
                catch { /* 控制台已关闭时忽略 */ }
            }
        }

        private static void Pause()
        {
            try
            {
                Console.WriteLine("按回车键退出…");
                Console.ReadLine();
            }
            catch { /* 非交互宿主直接退出 */ }
        }
    }
}
