Name: piano-sight-reading
Version: 0.1.2
Release: 1%{?dist}
Summary: Offline piano sight-reading practice
License: GPL-2.0-only AND CC0-1.0
BuildArch: noarch
Source0: %{name}-%{version}-linux-portable.tar.gz
Source1: %{name}.desktop
Source2: %{name}.svg
Requires: python3
Requires: chromium

%description
Offline sight-reading course with a sampled piano and MIDI input.

%prep
%setup -q -n %{name}

%install
app=%{buildroot}%{_datadir}/%{name}
mkdir -p "$app" %{buildroot}%{_bindir}
cp -r launcher.py web scores assets docs "$app/"
printf '#!/bin/sh\nexec python3 %{_datadir}/%{name}/launcher.py "$@"\n' > %{buildroot}%{_bindir}/%{name}
chmod 755 %{buildroot}%{_bindir}/%{name}
install -Dm644 %{SOURCE1} %{buildroot}%{_datadir}/applications/%{name}.desktop
install -Dm644 %{SOURCE2} %{buildroot}%{_datadir}/icons/hicolor/scalable/apps/%{name}.svg

%files
%license LICENSE
%doc README.md
%{_bindir}/%{name}
%{_datadir}/%{name}
%{_datadir}/applications/%{name}.desktop
%{_datadir}/icons/hicolor/scalable/apps/%{name}.svg
