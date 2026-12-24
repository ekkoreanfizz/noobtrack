import { execFile } from 'node:child_process';

/**
 * What the .exe asks Windows, through the PowerShell that comes with it: the evening task and the notifications.
 * The scripts are fixed; the names and prices only travel as environment variables, never inside the script.
 */
export function runPowerShell(script: string, env: Record<string, string> = {}): Promise<string> {
  const encoded = Buffer.from(`$ErrorActionPreference = 'Stop'\n$ProgressPreference = 'SilentlyContinue'\n${script}`, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { env: { ...process.env, ...env }, windowsHide: true, timeout: 60_000 },
      (e, out, err) => (e ? reject(new Error((err || e.message).toString().slice(0, 500))) : resolve(out.toString().trim())));
  });
}

export const TASK = 'Noobitracker (alertes du soir)';
export const EVENING = '18:30';

/** Every day at 18:30, or as soon as the PC is on again; no window, no administrator rights. */
export const addTask = (exe: string, dir: string) => runPowerShell(`
$a = New-ScheduledTaskAction -Execute $env:NBT_EXE -Argument '--veille' -WorkingDirectory $env:NBT_DIR
$t = New-ScheduledTaskTrigger -Daily -At '${EVENING}'
$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName $env:NBT_TASK -Action $a -Trigger $t -Settings $s -Description 'Previent quand une alerte de prix est atteinte. Se coupe dans Noobitracker, Reglages, Automatismes.' -Force | Out-Null
`, { NBT_EXE: exe, NBT_DIR: dir, NBT_TASK: TASK });

export const removeTask = () => runPowerShell(`
if (Get-ScheduledTask -TaskName $env:NBT_TASK -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName $env:NBT_TASK -Confirm:$false }
Remove-Item -Path 'HKCU:\\Software\\Classes\\AppUserModelId\\Noobitracker' -Recurse -ErrorAction SilentlyContinue
`, { NBT_TASK: TASK });

const xml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A Windows notification signed « Noobitracker » (the name is declared for this Windows user only). */
export const notify = (title: string, text: string) => runPowerShell(`
$key = 'HKCU:\\Software\\Classes\\AppUserModelId\\Noobitracker'
if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
New-ItemProperty -Path $key -Name DisplayName -Value 'Noobitracker' -PropertyType String -Force | Out-Null
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml($env:NBT_XML)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Noobitracker').Show([Windows.UI.Notifications.ToastNotification]::new($x))
Start-Sleep -Seconds 1
`, { NBT_XML: `<toast><visual><binding template="ToastGeneric"><text>${xml(title)}</text><text>${xml(text)}</text></binding></visual></toast>` });
