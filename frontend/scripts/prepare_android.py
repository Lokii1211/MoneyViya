"""Configure a freshly generated Capacitor Android app, never copy signing credentials."""
from pathlib import Path
import json
import re
import shutil

base = Path(__file__).resolve().parents[1]
root = base / 'android'
main = root / 'app/src/main'
res = main / 'res'
manifest = main / 'AndroidManifest.xml'
gradle = root / 'app/build.gradle'
version = json.loads((base / 'package.json').read_text())['version']
code = sum(int(n) * weight for n, weight in zip(version.split('.'), [10000, 100, 1]))
assert "targetSdkVersion = 36" in (root / 'variables.gradle').read_text()
settings = gradle.read_text()
assert 'applicationId "com.heyviya.app"' in settings
settings = re.sub(r'versionCode \d+', f'versionCode {code}', settings)
settings = re.sub(r'versionName "[^"]+"', f'versionName "{version}"', settings)
gradle.write_text(settings)
xml = manifest.read_text().replace('android:allowBackup="true"', 'android:allowBackup="false" android:usesCleartextTraffic="false"')
assert 'allowBackup="false"' in xml
manifest.write_text(xml)
# Use the same maskable artwork as the web install. Never package sample branding.
for folder in res.glob("mipmap-*"):
    for image in folder.glob("ic_launcher*.png"):
        shutil.copyfile(base / 'public/logo-maskable-512.png', image)
for image in res.glob("drawable*/splash.png"):
    image.unlink()
(res / "drawable/splash.xml").write_text('''<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/viya_launch"/>
  <item android:width="96dp" android:height="96dp" android:gravity="center" android:drawable="@mipmap/ic_launcher"/>
</layer-list>''')
(res / "drawable/ic_stat_notify.xml").write_text('''<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFFFF" android:pathData="M2,8 L7,8 L11,15 L17,6 L22,6 L14,20 Q11,23 9,20 Z M9,6 A2.3,2.3 0,1 0,13.6,6 A2.3,2.3 0,1 0,9,6"/>
</vector>''')
(res / "values/viya.xml").write_text('<resources><color name="viya_launch">#0B0C12</color></resources>')
assert not json.loads((main/'assets/capacitor.config.json').read_text()).get('server',{}).get('url')
assert (main/'assets/public/logo-192.png').read_bytes() == (base/'public/logo-192.png').read_bytes()
for name in ['ic_launcher','ic_launcher_round']:
    adaptive = res / 'mipmap-anydpi-v26' / (name + '.xml')
    if adaptive.exists():
        adaptive.write_text('''<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/viya_launch"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>''')
plugins = json.loads((main / 'assets/capacitor.plugins.json').read_text())
names = {p['pkg'] for p in plugins}
assert '@capacitor/local-notifications' in names and '@capacitor/push-notifications' not in names, names
print('Prepared', version, code, sorted(names))
