#!/usr/bin/env bash
set -euo pipefail
sudo dnf install --assumeyes --skip-broken -- \
  docker xz \
  nss nspr libxkbcommon atk at-spi2-atk at-spi2-core \
  libXcomposite libXdamage libXrandr libXfixes libXcursor libXi libXtst \
  libXScrnSaver libXext mesa-libgbm libdrm mesa-libGL mesa-libEGL \
  cups-libs alsa-lib pango cairo gtk3 dbus-libs
sudo ldconfig
command -v docker > /dev/null
command -v xz > /dev/null
