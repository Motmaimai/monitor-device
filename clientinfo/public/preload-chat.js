const {
  contextBridge,
  ipcRenderer,
} = require("electron");

process.once("loaded", () => {
  contextBridge.exposeInMainWorld("clientAPI", {
    onReceiveChat: (callback) => {
      ipcRenderer.removeAllListeners('receive-chat-from-admin');
      ipcRenderer.on('receive-chat-from-admin', (event, message) => callback(message));
    },
    sendChatToAdmin: (text) => ipcRenderer.send('send-chat-to-user', text),
  });
});
