// Einstellungen für den Familienplaner.
// Solange "firebase" leer ist, speichert der Planer nur im Browser dieses Geräts.
// Wie du die Werte bekommst, steht in der README.md unter "Firebase einrichten".
export const CONFIG = {
  // Name eurer Familie im Speicher. Einmal festlegen und dann nicht mehr ändern.
  familie: 'familie',

  // Aus der Firebase-Konsole kopieren: Projekteinstellungen > Allgemein > Deine Apps > SDK-Konfiguration
  firebase: {
    apiKey: 'AIzaSyDmIbCUs6Jb0BTsr1cf-6F48KtY1l-mPXg',
    authDomain: 'familienplaner-ae2f5.firebaseapp.com',
    projectId: 'familienplaner-ae2f5',
    appId: '1:288612428343:web:ddb453fc1a7bb827c1adb2',
    // für Push-Nachrichten (Firebase Cloud Messaging), steckt auch in der appId
    messagingSenderId: '288612428343'
  },

  // Für Push-Nachrichten aufs Handy: Firebase-Konsole > Projekteinstellungen > Cloud Messaging >
  // Web-Push-Zertifikate > Schlüsselpaar generieren, den angezeigten Schlüssel hier eintragen.
  // Er ist öffentlich und darf im Code stehen. Leer = Push ist im Planer ausgeblendet.
  vapidKey: 'BGAfY6yapJaHikXRXIpXxkPAELhgbeHvAuCOlbfrK4iEZzla0uFvfHZCbXDrfbqua_NdXyD4QwFvpOK3C0bzLi4'
};
