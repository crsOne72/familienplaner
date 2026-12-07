// Einstellungen für den Familienplaner.
// Solange "firebase" leer ist, speichert der Planer nur im Browser dieses Geräts.
// Wie du die Werte bekommst, steht in der README.md unter "Firebase einrichten".
export const CONFIG = {
  // Name eurer Familie im Speicher. Einmal festlegen und dann nicht mehr ändern.
  familie: 'familie',

  // Aus der Firebase-Konsole kopieren: Projekteinstellungen > Allgemein > Deine Apps > SDK-Konfiguration
  firebase: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    appId: ''
  }
};
