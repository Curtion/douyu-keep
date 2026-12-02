import { join } from 'node:path'
import process from 'node:process'
import { BrowserWindow, Menu, Tray, app, nativeImage, session } from 'electron'
import ipc from './ipc'

function createWindow() {
  const newSession = session.fromPartition('persist:main')
  const mainWindow = new BrowserWindow({
    width: 1000,
    height: 500,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      session: newSession,
    },
    show: false,
    resizable: false,
    icon: join(__dirname, '../', '../', 'icon.png'),
  })
  // dialog.showMessageBox({ message: app.getPath('userData').toString() })
  ipc(() => {
    mainWindow.webContents.send('startJob')
  })
  if (process.env.NODE_ENV === 'development') {
    const rendererPort = process.argv[2]
    mainWindow.loadURL(`http://localhost:${rendererPort}`, {
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36 Edg/115.0.1901.188',
    })
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(join(app.getAppPath(), 'renderer', 'index.html'))
    mainWindow.setMenuBarVisibility(false)
  }
  mainWindow.webContents.session.webRequest.onBeforeSendHeaders((details, callback) => {
    session.defaultSession.cookies.get({ url: 'https://www.douyu.com' })
      .then((cookies) => {
        const cookiesStr = cookies.map(cookie => `${cookie.name}=${cookie.value}`).join(';')
        callback({
          requestHeaders: {
            ...details.requestHeaders,
            Origin: '*',
            Referer: 'https://www.douyu.com/',
            Cookie: cookiesStr,
          },
        })
      }).catch((error) => {
        console.log(error)
        callback({
          requestHeaders: {
            ...details.requestHeaders,
            Origin: '*',
            Referer: 'https://www.douyu.com/',
          },
        })
      })
  },
  )
  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Access-Control-Allow-Origin': ['*'],
      },
    })
  })
  return mainWindow
}

app.whenReady().then(() => {
  let isQuitting = false
  app.on('before-quit', () => {
    isQuitting = true
  })

  const mainWindow = createWindow()
  const img = nativeImage.createFromPath(join(__dirname, './static/icon.png'))
  if (process.platform === 'darwin') {
    img.setTemplateImage(true)
  }
  const tray = new Tray(img)
  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示/隐藏',
      click: () => {
        mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show()
        mainWindow.isVisible() ? mainWindow.setSkipTaskbar(false) : mainWindow.setSkipTaskbar(true)
      },
    },
    {
      label: '退出',
      click: () => app.quit(),
    },
  ])
  tray.setToolTip('斗鱼续牌工具')
  tray.setContextMenu(contextMenu)
  tray.on('click', () => {
    if (!mainWindow.isVisible()) {
      mainWindow.show()
      mainWindow.setSkipTaskbar(true)
    }
  })
  mainWindow.on('close', (event) => {
    if (isQuitting) {
      return
    }

    event.preventDefault()
    mainWindow.hide()
    mainWindow.setSkipTaskbar(true)
  })
})
