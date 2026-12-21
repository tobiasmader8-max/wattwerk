# Wattwerk

Wattgesteuertes Intervalltraining im Browser. Verbindet Smarttrainer und das Wahoo KICKR BIKE / BIKE PRO per Web Bluetooth und steuert sie im ERG-Modus.

- Intervalle mit eigenen Wattwerten bauen: Blöcke, Rampen, Intervall-Serien, Vorlagen, Bibliothek
- Live-Cockpit mit Leistungsring, Countdown, Kadenz, Puls, Geschwindigkeit und Intensität ±5 %
- Verlauf mit NP, TSS und TCX-Export
- Demo-Modus ohne Hardware

## Öffnen

Die App ist eine einzelne Datei, `index.html`. Bluetooth funktioniert in Chrome oder Edge (Windows, macOS, Linux, ChromeOS, Android), auf iPhone und iPad in der App Bluefy. Die Seite muss über https oder direkt als Datei geöffnet werden.

Mit GitHub Pages (Settings → Pages → Branch `main`, Ordner `/`) läuft sie unter `https://<benutzer>.github.io/wattwerk/`.

## Unterstützte Geräte

- Trainer mit Bluetooth FTMS (z. B. Wahoo KICKR, KICKR CORE, KICKR BIKE / BIKE PRO, Tacx, Elite, Saris)
- Ältere Wahoo-Trainer über das Wahoo-Steuerprotokoll
- Pulsgurte mit Standard-Herzfrequenz-Profil

Design-Feinschliff mit unslop von Damir Sokolovsky ([@heydamir](https://x.com/heydamir)).

Das Apple-Liquid-Glass-Design (Seitenleiste, Tab-Leiste, Steuerleiste) folgt dem Skill apple-liquid-glass von Xenit (Mehmet), MIT-Lizenz; js/refraction.js stammt daraus.
