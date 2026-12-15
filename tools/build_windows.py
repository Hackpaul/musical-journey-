"""Build the portable x64 distribution with an official embedded Python ZIP."""
import hashlib
import pathlib
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
# https://www.python.org/ftp/python/3.13.12/python-3.13.12-embed-amd64.zip
SHA256 = '76f238f606250c87c6beac75dccd35ee99070a13490555936abb6cb64ecce3d0'


def build(runtime):
    if hashlib.sha256(runtime.read_bytes()).hexdigest() != SHA256:
        sys.exit('Expected the official Python 3.13.12 embeddable Windows x64 ZIP.')
    output = ROOT / 'dist' / 'Piano-Sight-Reading-Windows-x64.zip'
    output.parent.mkdir(exist_ok=True)
    files = ['launcher.py', 'run.cmd', 'README.md', 'LICENSE']
    for folder in ('web', 'scores', 'assets', 'docs'):
        files.extend(p.relative_to(ROOT) for p in (ROOT / folder).rglob('*') if p.is_file())
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
        for path in files:
            archive.write(ROOT / path, path)
        with zipfile.ZipFile(runtime) as python:
            for name in python.namelist():
                archive.writestr('runtime/' + name, python.read(name))
    print(output)


if __name__ == '__main__':
    build(pathlib.Path(sys.argv[1]))
