"""Windows toast notifications, sent through PowerShell (no extra dependency, works with the browser closed)."""

import base64
import logging
import os
import subprocess
import sys

log = logging.getLogger("enyaq.notify")

# Text travels in environment variables, never inside the script: no quoting or injection issues.
_SCRIPT = r"""
[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType=WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType=WindowsRuntime]
$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
$text = $xml.GetElementsByTagName('text')
[void]$text.Item(0).AppendChild($xml.CreateTextNode($env:ENYAQ_TITLE))
[void]$text.Item(1).AppendChild($xml.CreateTextNode($env:ENYAQ_BODY))
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))
"""
_ENCODED = base64.b64encode(_SCRIPT.encode("utf-16-le")).decode()


def toast(title: str, body: str) -> bool:
    """Show a toast. Returns False (and logs) when it could not be shown."""
    if sys.platform != "win32":
        return False
    env = {**os.environ, "ENYAQ_TITLE": title[:120], "ENYAQ_BODY": body[:240]}
    try:
        r = subprocess.run(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-EncodedCommand", _ENCODED],
            env=env, capture_output=True, timeout=20, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except Exception as e:  # noqa: BLE001
        log.warning("notification failed: %s", type(e).__name__)
        return False
    if r.returncode != 0:
        log.warning("notification failed (code %s): %s", r.returncode, r.stderr.decode("utf-8", "replace")[:200])
    return r.returncode == 0
