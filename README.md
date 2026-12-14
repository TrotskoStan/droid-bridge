# DroidBridge

A native-feeling **macOS Finder-style** desktop file manager for transferring files between **macOS (Apple Silicon)** and **Android devices** over USB using the **MTP (Media Transfer Protocol)**.

## Features

- **Zero System Footprint:** Bundles `libmtp`, `libusb`, and a custom lightweight C++ bridge directly inside the app (`resources/`). No global Homebrew packages or background daemons left on your Mac.
- **Finder-Like Interface:** Clean dark-mode macOS UI with sidebar quick access (`DCIM`, `Download`, `Pictures`, `Documents`, `Movies`), breadcrumbs, and storage usage bar.
- **Fast Folder Browsing:** Uses uncached MTP session handling (`0xffffffff` root addressing) to open folders instantly without scanning the entire device.
- **Two-Way File Transfers:**
  - **Android → Mac:** Download files with real-time progress and transfer speed (`MB/s`).
  - **Mac → Android:** Upload multiple files via file dialog or native **Drag & Drop** directly from Finder.
- **File Management:** Create folders, rename, and delete files or directories on your Android device.

## Tech Stack

- **UI:** Electron, React, TypeScript, SCSS
- **Core / IPC:** Node.js (`child_process` queue manager)
- **MTP Engine:** Custom C++ CLI bridge (`native/mtp-bridge.cpp`) linked against portable `libmtp` & `libusb`

## Getting Started

### Prerequisites
- macOS (Apple Silicon `arm64`)
- Node.js `v20+`
- Xcode Command Line Tools (`clang++`, `install_name_tool`, `codesign`) — only needed if rebuilding the native bridge

### Installation & Development

```bash
# Install dependencies
npm install

# (Optional) Rebuild the native C++ MTP bridge
npm run build:mtp

# Run in development mode
npm run dev
