"""Sign a verified Viya Android workflow artifact locally with the existing upload key."""
import argparse
import hashlib
import re
import subprocess
import tempfile
import zipfile
from pathlib import Path


def fingerprint(value):
    value = value.lower().removeprefix('sha256:').replace(':', '').strip()
    if not re.fullmatch('[0-9a-f]{64}', value):
        raise ValueError('Expected a SHA-256 fingerprint')
    return value


def read_bundle(artifact, digest):
    with artifact.open('rb') as stream:
        if hashlib.sha256(stream.read()).hexdigest() != fingerprint(digest):
            raise ValueError('ZIP digest differs from GitHub Actions')
        stream.seek(0)
        with zipfile.ZipFile(stream) as archive:
            if len(set(archive.namelist())) != len(archive.namelist()):
                raise ValueError('Unexpected duplicate paths')
            package = archive.read('package.txt').decode()
            if "package: name='com.heyviya.app'" not in package or "targetSdkVersion:'36'" not in package:
                raise ValueError('Unexpected APK metadata')
            payload = archive.read('Viya-unsigned.aab')
            expected = hashlib.sha256(payload).hexdigest() + '  Viya-unsigned.aab'
            if expected not in archive.read('SHA256SUMS').decode().splitlines():
                raise ValueError('Bundle checksum mismatch')
            return payload


def verify(bundle, certificate):
    result = subprocess.check_output(['jarsigner', '-J-Duser.language=en', '-verify', str(bundle)], text=True)
    if 'jar verified.' not in result or 'unsigned entries' in result:
        raise ValueError('Incomplete bundle signature')
    info = subprocess.check_output(['keytool', '-J-Duser.language=en', '-printcert',
                                    '-jarfile', str(bundle)], text=True)
    signed_by = re.findall(r'SHA256:\s*([A-F0-9:]+)', info)
    if not signed_by or fingerprint(signed_by[0]) != fingerprint(certificate):
        raise ValueError('Certificate does not match the expected Play upload certificate')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('artifact', type=Path)
    parser.add_argument('--digest', required=True, help='ZIP digest from GitHub Actions')
    parser.add_argument('--certificate', required=True, help='Play upload certificate SHA-256')
    parser.add_argument('--keystore', required=True, type=Path)
    parser.add_argument('--alias', required=True)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    if args.out.exists() or args.out.suffix != '.aab' or not args.keystore.is_file():
        parser.error('Choose your existing keystore and a new .aab destination')
    if not re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]*', args.alias):
        parser.error('Invalid key alias')
    fingerprint(args.certificate)
    with tempfile.TemporaryDirectory() as directory:
        bundle = Path(directory) / 'release.aab'
        bundle.write_bytes(read_bundle(args.artifact, args.digest))
        with zipfile.ZipFile(bundle) as contents:
            if 'base/assets/public/index.html' not in contents.namelist() or contents.testzip():
                raise ValueError('Corrupt or unexpected bundle')
            if b'com.heyviya.app' not in contents.read('base/manifest/AndroidManifest.xml'):
                raise ValueError('Unexpected Android bundle identity')
        # jarsigner prompts on the console. Keep passwords out of arguments and logs.
        subprocess.run(['jarsigner', '-keystore', str(args.keystore.resolve()), str(bundle), args.alias], check=True)
        verify(bundle, args.certificate)
        data = bundle.read_bytes()
        with args.out.open('xb') as output:
            output.write(data)
        print('Verified signed AAB', args.out, hashlib.sha256(data).hexdigest())


if __name__ == '__main__':
    main()
