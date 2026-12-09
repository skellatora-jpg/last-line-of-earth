// Desktop wrapper: runs the same browser build (game/) in its own window. F11 toggles fullscreen.
const { app, BrowserWindow, globalShortcut } = require('electron');
const path = require('path');

// GPU: on dual-GPU laptops pick the dedicated card, keep WebGL hardware-accelerated even on blocklisted drivers,
// rasterise on the GPU and never cap the frame rate to a background timer.
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

function createWindow() {
  const win = new BrowserWindow({
    width: 1600, height: 900, backgroundColor: '#000000', autoHideMenuBar: true, title: 'Last Line of Earth',
    webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, '..', 'game', 'index.html'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
