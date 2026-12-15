# Ideen teilen: Messenger, Versionen und Studio

Konzept für die Musik-App. Stand 15.12.2026, Entwurf zur Abstimmung. Das Dokument richtet sich an den Eigentümer der App. Gebaut ist davon noch nichts.

## 1. Kurzfassung

Du willst mit deinem Kumpel Song-Ideen hin- und herschicken und dabei schreiben wie in einem Messenger. Jede geteilte Version einer Idee eröffnet einen eigenen Thread. Die Versionen entstehen in einem einfachen Studio: Spuren aufnehmen, Abschnitte neu aufnehmen, aus mehreren Takes den besten wählen, Hall und Echo dazu, Spuren ganz oder teilweise stummschalten.

Mein Vorschlag in vier Sätzen:

- Eine **Idee** ist eine Unterhaltung. Jede **Version** ist ein unveränderlicher Stand der Idee und eröffnet darin einen **Thread**.
- Das **Studio** wächst aus der Loopstation heraus. Es arbeitet im Taktraster mit Abschnitten, nicht mit einer freien Zeitleiste wie Logic.
- Audio wird je Aufnahme genau einmal gespeichert. Eine Version ist nur eine kleine Beschreibung: welche Spuren, was stumm, welche Effekte.
- Gebaut wird in **fünf Stufen**. Nach Stufe 1 könnt ihr schon Ideen hin- und herschicken, dazu schreiben und Spuren stummschalten.

### Was ich von dir brauche

Fünf Entscheidungen. Schreibst du zu einer nichts, gilt meine Empfehlung.

1. **Eine Unterhaltung je Idee** oder ein einziger Chat für alles? Empfehlung: je Idee. Sonst mischen sich die Versionen verschiedener Ideen.
2. **Wo in der App?** Empfehlung: Der Reiter „Loopstation“ wird zu „Ideen“. Dort liegen deine Ideenliste und das Studio; die schnelle Loopstation bleibt als Einstieg erhalten. Mit dem neuen Reiter „Songs“ hat die Leiste dann fünf Reiter, ein sechster kommt nicht dazu.
3. **Reihenfolge der Stufen** (Abschnitt 6). Empfehlung: erst Teilen und Schreiben, dann Benachrichtigungen, dann Abschnitte, Takes, Effekte.
4. **Benachrichtigungen aufs Handy?** Empfehlung: ja, in Stufe 2. Am iPhone geht das nur, wenn die App auf dem Home-Bildschirm liegt.
5. **Darf der andere deine Spuren löschen?** Empfehlung: nein. Er schaltet sie stumm und teilt eine neue Version; dein Stand bleibt immer erhalten.

## 2. Zielbild, so wie ich dich verstanden habe

Der Ablauf, den die App tragen soll:

1. Du nimmst im Studio eine Idee auf, zum Beispiel Gitarre und eine Gesangslinie.
2. Du teilst sie als Version 1 und schreibst etwas dazu.
3. Dein Kumpel bekommt Bescheid, hört die Version und antwortet im Thread.
4. Er öffnet die Version im Studio, schaltet deine Gesangsspur stumm, nimmt eine Rap-Spur auf und teilt das als Version 2. Damit beginnt ein neuer Thread.
5. Ihr schreibt unter Version 2 weiter. Version 1 klappt zu, bleibt aber lesbar und abspielbar.
6. Du nimmst den Refrain neu auf, wählst aus drei Takes den besten, legst etwas Hall auf den Gesang und teilst Version 3.

So sieht eine Idee aus:

```
Idee „Sommerriff“
────────────────────────────────────────
▸ Version 1 · du · 12.12.        3 Nachrichten
▸ Version 2 · Kumpel · 13.12.    5 Nachrichten
▾ Version 3 · du · heute 21:04
   ▶ 0:00 ────●──────────── 0:48
   Spuren: Gitarre · Gesang (stumm) · Rap
   [ Im Studio weiterarbeiten ]

   du:      Refrain ist jetzt doppelt so lang
   Kumpel:  Stark. Ich probiere eine neue Hook
────────────────────────────────────────
[ Nachricht schreiben …            ] [Senden]
```

Es ist eine **Ideenskizze, kein fertiger Song**. Jede Funktion gibt es deshalb in einer einfachen Form.

## 3. Begriffe

- **Idee:** ein Songentwurf, zugleich eine Unterhaltung zwischen den Mitgliedern. Du nennst es auch „Tape“.
- **Version:** ein fester Stand der Idee, den jemand geteilt hat. Sie ändert sich danach nie mehr.
- **Thread:** eine Version mit allen Nachrichten, die bis zur nächsten Version geschrieben werden.
- **Entwurf:** dein lokaler Arbeitsstand im Studio, bevor du ihn als Version teilst.
- **Spur:** eine Stimme der Idee, etwa Gitarre, Gesang oder Rap.
- **Abschnitt:** ein Teil der Idee mit fester Taktzahl, etwa Strophe oder Refrain.
- **Take:** eine von mehreren Aufnahmen derselben Stelle. Der **Favorit** ist der Take, der klingt.
- **Stummschalten:** Eine Spur klingt nicht, ganz oder nur in einem Bereich. Die Aufnahme bleibt erhalten.

## 4. Anforderungen

Jede Anforderung hat eine Kennung, eine Stufe (Muss, Soll, Kann) und eine Herkunft. „Von dir“ heißt, du hast es so gesagt. „Ergänzt“ heißt, ich halte es für nötig, damit dein Zielbild funktioniert. Ergänzungen kannst du streichen.

### 4.1 Messenger und Threads

- **M-1 (Muss, von dir):** Du und dein Kumpel schreiben euch Textnachrichten in der App. Nach der Einladung läuft alles zu euren Ideen dort, getrennt vom privaten Chat.
- **M-2 (Muss, von dir):** Teilt jemand eine Version, entsteht ein neuer Thread. Die Version steht oben im Thread und lässt sich dort abspielen.
- **M-3 (Muss, von dir):** Jede Nachricht gehört zum Thread der Version, die beim Senden die neueste ist.
- **M-4 (Muss, von dir):** Der neueste Thread ist ausgeklappt, ältere sind eingeklappt.
- **M-5 (Muss, ergänzt):** Eingeklappte Threads zeigen Version, Autor, Datum und die Zahl der Nachrichten. Ein Tipp klappt sie auf.
- **M-6 (Muss, ergänzt):** Zum Teilen einer Version gehört ein Nachrichtentext. Er darf leer sein.
- **M-7 (Soll, ergänzt):** Die Ideenliste zeigt je Idee die letzte Aktivität und eine Marke für Ungelesenes, wie die Chatliste eines Messengers.
- **M-8 (Soll, ergänzt):** Ist die Idee offen, erscheinen neue Nachrichten nach wenigen Sekunden von selbst.
- **M-9 (Kann, ergänzt):** Eine Nachricht kann auf eine Stelle der Version zeigen, etwa „bei 0:32“. Ein Tipp springt dorthin.
- **M-10 (Kann, ergänzt):** Nachrichten löschen, Emojis als Reaktion.

### 4.2 Ideen und Versionen

- **V-1 (Muss, von dir):** Eine Idee hat beliebig viele Versionen. Jede hat einen Autor und einen Zeitpunkt.
- **V-2 (Muss, ergänzt):** Eine geteilte Version ändert sich nie mehr. Wer etwas ändern will, teilt eine neue Version.
- **V-3 (Muss, von dir):** Jede Version lässt sich im Studio öffnen und weiterbearbeiten. Das Ergebnis ist eine neue Version.
- **V-4 (Muss, ergänzt):** Jede Version lässt sich im Thread direkt anhören, ohne das Studio zu öffnen.
- **V-5 (Muss, ergänzt):** Teilen beide fast gleichzeitig eine Version, bleiben beide erhalten. Es entstehen zwei Threads in der Reihenfolge der Ankunft; niemand überschreibt den anderen.
- **V-6 (Soll, ergänzt):** Eine Version zeigt, was sich gegenüber ihrer Vorgängerin geändert hat, etwa „neu: Rap“ oder „stumm: Gesang“.
- **V-7 (Soll, ergänzt):** Ein lokaler Entwurf bleibt erhalten, auch wenn du die App schließt.
- **V-8 (Kann, ergänzt):** Eine alte Version als Ausgangspunkt nehmen („von Version 2 aus weitermachen“).

### 4.3 Studio: Aufnehmen

- **A-1 (Muss, von dir):** Mehrere Spuren aufnehmen, eine nach der anderen, während die vorhandenen laufen.
- **A-2 (Muss, von dir):** Weitere Spuren hinzufügen und benennen, etwa „Gesang“ oder „Rap“.
- **A-3 (Muss, ergänzt):** Tempo und Takt gelten für die ganze Idee. Ein Klick und ein Einzähler helfen beim Einstieg.
- **A-4 (Muss, ergänzt):** Aufnahmen landen zeitlich dort, wo man sie gespielt hat. Dafür misst jedes Gerät einmal seine Latenz; „Kalibrieren“ gibt es schon.
- **A-5 (Soll, ergänzt):** Eine erste Skizze geht auch frei, ohne Klick. Die erste Aufnahme legt dann Länge und Tempo fest, so wie heute in der Loopstation.
- **A-6 (Soll, ergänzt):** Eine Spur lässt sich fein nach vorn oder hinten schieben, falls sie trotz Kalibrieren neben dem Takt liegt.
- **A-7 (Soll, ergänzt):** Das Tempo einer Idee lässt sich später ändern, ohne dass Aufnahmen neu hochgeladen werden.
- **A-8 (Soll, ergänzt):** Die App weist darauf hin, dass Bluetooth-Kopfhörer für Aufnahmen ungeeignet sind, weil sie den Ton verzögern.

### 4.4 Spuren, Stummschalten, Mischen

- **S-1 (Muss, von dir):** Jede Spur lässt sich ganz stummschalten.
- **S-2 (Muss, von dir):** Jede Spur lässt sich teilweise stummschalten, also nur in einem Bereich von Takten.
- **S-3 (Muss, von dir):** Auch fremde Spuren lassen sich stummschalten. Die Aufnahme des anderen bleibt dabei unberührt.
- **S-4 (Muss, ergänzt):** Was stumm ist, gehört zur Version. Öffnet der andere sie, hört er dasselbe wie du.
- **S-5 (Soll, ergänzt):** Lautstärke je Spur, in wenigen Stufen.
- **S-6 (Soll, ergänzt):** „Solo“: eine Spur allein anhören.
- **S-7 (Kann, ergänzt):** Die ganze Version als eine Audiodatei exportieren.

### 4.5 Abschnitte und Takes

- **T-1 (Muss, von dir):** Einzelne Abschnitte neu aufnehmen, ohne den Rest anzufassen.
- **T-2 (Muss, von dir):** Einen Abschnitt in Schleife mehrmals hintereinander aufnehmen. Jeder Durchgang ist ein Take.
- **T-3 (Muss, von dir):** Aus den Takes einen Favoriten wählen. Nur er klingt.
- **T-4 (Muss, ergänzt):** Eine Idee besteht aus Abschnitten mit fester Taktzahl in einer Reihenfolge, etwa Strophe, Refrain, Strophe, Refrain.
- **T-5 (Muss, ergänzt):** Eine Spur kann über mehrere Abschnitte durchlaufen, etwa ein langer Rap über Strophe und Refrain.
- **T-6 (Soll, ergänzt):** Nicht gewählte Takes bleiben im Entwurf. In eine geteilte Version geht nur der Favorit, damit sie klein bleibt.
- **T-7 (Kann, ergänzt):** Abschnitte umbenennen, verdoppeln, umstellen und löschen.

### 4.6 Effekte

- **E-1 (Muss, von dir):** Hall je Spur. Reverb und Hall sind dasselbe, es gibt also einen Regler dafür.
- **E-2 (Muss, von dir):** Echo je Spur.
- **E-3 (Muss, von dir):** Die Bedienung ist einfach: je Effekt wenige feste Stufen wie Aus, Leicht, Viel. Es gibt keine Parameterlisten.
- **E-4 (Muss, ergänzt):** Effekte verändern die Aufnahme nicht. Sie lassen sich jederzeit ändern oder abschalten und gehören zur Version.
- **E-5 (Soll, ergänzt):** Das Echo läuft im Tempo der Idee.
- **E-6 (Kann, ergänzt):** Ein oder zwei weitere einfache Effekte, etwa „Telefon“ oder „dunkler“.

### 4.7 Konten, Einladung, Rechte

- **K-1 (Muss, von dir):** Jeder hat ein eigenes Konto und meldet sich an.
- **K-2 (Muss, von dir):** Konten entstehen nur über deine Einladung. Den Einladungslink schickst du selbst, etwa per WhatsApp. Fremde können sich nicht anmelden.
- **K-3 (Muss, ergänzt):** Eine Idee sehen nur ihre Mitglieder. Niemand sonst kann sie lesen, hören oder ändern.
- **K-4 (Muss, ergänzt):** Jedes Mitglied darf hören, schreiben und Versionen teilen.
- **K-5 (Muss, ergänzt):** Löschen darf nur der Besitzer der Idee, und zwar die ganze Idee. Einzelne Versionen bleiben stehen, solange die Idee lebt.
- **K-6 (Muss, ergänzt):** Ein Konto lässt sich löschen. Dabei verschwinden die eigenen Ideen, die eigenen Aufnahmen und die eigenen Nachrichten.
- **K-7 (Soll, ergänzt):** Das Modell erlaubt mehr als zwei Mitglieder je Idee. Die Oberfläche ist für zwei gedacht.
- **K-8 (Muss, ergänzt):** Ohne Anmeldung bleibt alles lokal wie heute: Stimmen, Metronom, Loopstation, Lernen.

### 4.8 Benachrichtigungen

- **B-1 (Soll, ergänzt):** Du bekommst Bescheid, wenn der andere eine Version teilt oder schreibt, auch bei geschlossener App.
- **B-2 (Muss, ergänzt):** Die App fragt erst nach der Erlaubnis, wenn du auf „Benachrichtigungen einschalten“ tippst.
- **B-3 (Soll, ergänzt):** Ein Tipp auf die Benachrichtigung öffnet die Idee.
- **B-4 (Kann, ergänzt):** Benachrichtigungen je Idee abschalten.

### 4.9 Speicher, Offline, Abgleich

- **O-1 (Muss, ergänzt):** Aufnehmen geht ohne Netz. Geteilt wird, sobald wieder Netz da ist.
- **O-2 (Muss, ergänzt):** Beim Teilen lädt die App nur hoch, was neu ist. Eine neue Rap-Spur lädt die Gitarre nicht noch einmal hoch.
- **O-3 (Muss, ergänzt):** Heruntergeladene Aufnahmen bleiben auf dem Gerät, damit eine Version beim zweiten Öffnen sofort spielt.
- **O-4 (Soll, ergänzt):** Ein abgebrochener Upload setzt später fort, ohne dass etwas verloren geht.
- **O-5 (Soll, ergänzt):** Die App zeigt, wie viel Speicher eine Idee belegt, und kann den lokalen Zwischenspeicher leeren.

### 4.10 Qualität und Grenzen

- **Q-1 (Muss):** Alles funktioniert am iPhone im Hochformat. Jeder Knopf ist mindestens 44 mal 44 Pixel groß.
- **Q-2 (Muss):** Eine geteilte Spur liegt beim anderen im Takt, auch wenn er ein anderes Gerät hat.
- **Q-3 (Muss):** Eine Skizze hat Grenzen, damit das Handy sie tragen kann. Vorschlag zum Start: höchstens 4 Minuten und 8 Spuren. Die echten Werte messe ich an deinem iPhone.
- **Q-4 (Muss):** Wer welche Ideen sehen darf, ist durch Tests abgesichert und wird vor jedem Merge eigens geprüft.
- **Q-5 (Muss):** Die laufenden Kosten bleiben bei zwei Leuten unter einem Euro im Monat.
- **Q-6 (Muss):** Die App läuft unter der strengen Sicherheitsregel von aiandi.de. Dort müssen drei Serveradressen freigegeben werden.
- **Q-7 (Muss):** Jede Stufe kommt mit Tests. Kein Test wird abgeschaltet, um grün zu werden.

### 4.11 Bewusst nicht

- Kein gemeinsames Spielen in Echtzeit über das Netz.
- Keine freie Zeitleiste mit Schneiden und Verschieben einzelner Schnipsel.
- Kein Mischpult mit EQ, Kompressor, Automation oder Plugins.
- Keine virtuellen Instrumente, kein MIDI, kein Stereo.
- Kein öffentliches Teilen und kein Link für Leute ohne Konto.
- Keine Sprach- oder Bildnachrichten im ersten Wurf.

## 5. Umsetzung

### 5.1 Leitgedanken

1. **Auf der Loopstation aufbauen.** Ihre Zeitbasis ist sample-genau. Der frühere Mehrspur-Recorder mit freier Zeitleiste lief nicht verlässlich und wurde deshalb durch sie ersetzt. Denselben Weg gehe ich nicht noch einmal.
2. **Taktraster statt freier Zeitleiste.** Eine Idee ist eine Folge von Abschnitten mit fester Taktzahl. „Abschnitt neu aufnehmen“, „Takes“ und „teilweise stumm“ sind in einem Raster einfach zu bedienen und sicher zu bauen.
3. **Versionen sind unveränderlich.** Daraus folgt alles Weitere: kein Überschreiben, kein Zusammenführen, klare Threads.
4. **Audio einmal, Beschreibung oft.** Eine Aufnahme wird einmal hochgeladen und nie verändert. Stummschalten, Effekte, Tempo und Take-Auswahl stehen in der Beschreibung der Version.
5. **Erst lokal, dann teilen.** Du arbeitest in einem lokalen Entwurf. Das Netz braucht es erst beim Teilen.
6. **Erst absichern, dann umbauen.** Für die Aufnahme-Engine gibt es heute nur Tests durch den ganzen Browser. Vor dem Umbau kommt ein Test-Gerüst, das sie ohne Mikrofon prüft.

### 5.2 Bedienung

Drei Bildschirme:

- **Ideenliste:** alle Ideen, die neueste Aktivität oben, mit Marke für Ungelesenes. Ein Knopf „Neue Idee“ öffnet das Studio.
- **Idee:** die Threads wie in der Skizze oben, unten das Feld zum Schreiben. Jede Version hat „Abspielen“ und „Im Studio weiterarbeiten“.
- **Studio:** oben die Abschnitte als Leiste, darunter die Spuren. Je Spur: Name, Stumm, Lautstärke, Effekte. Unten der große Aufnahmeknopf wie in der Loopstation. Oben rechts „Teilen“.

Das Studio in der Skizze:

```
[Strophe 4 T.] [Refrain 8 T.] [+]          [Teilen]
──────────────────────────────────────────────────
Gitarre   ████████████  ████████████████   M  Hall
Gesang    ████░░░░████  ████████████████   M  Echo
Rap       ▁▁▁▁▁▁▁▁▁▁▁▁  ████████████████   M
          ░ = stumm     Takes: 1  2  [3]
──────────────────────────────────────────────────
              ( ● Aufnehmen )   ▶   Klick
```

Die schnelle Loopstation bleibt: Sie ist das Studio mit genau einem Abschnitt. Aus einem Loop wird mit einem Tipp eine Idee.

### 5.3 Datenmodell

Eine Version beschreibt alles, was man zum Abspielen braucht. Die Aufnahmen selbst liegen getrennt und werden über ihren Fingerabdruck angesprochen.

```json
{
  "nummer": 3,
  "vorgaenger": 2,
  "autor": "konto-a",
  "tempo": { "bpm": 92, "schlaegeProTakt": 4 },
  "abschnitte": [
    { "id": "a", "name": "Strophe", "takte": 4 },
    { "id": "b", "name": "Refrain", "takte": 8 }
  ],
  "ablauf": ["a", "b", "a", "b"],
  "spuren": [
    {
      "id": "s2",
      "name": "Gesang",
      "von": "konto-a",
      "aufnahmen": [{ "abschnitt": "b", "audio": "sha256-9f3c…", "aufnahmeBpm": 92 }],
      "stumm": false,
      "stummeBereiche": [{ "vonTakt": 5, "bisTakt": 9 }],
      "lautstaerke": 1.0,
      "effekte": { "hall": "leicht", "echo": "aus" }
    }
  ]
}
```

Dazu kommen:

- **Idee:** Name, Besitzer, Mitglieder, Zeitpunkt der letzten Aktivität.
- **Nachricht:** Idee, Nummer der Version, Autor, Zeit, Text.
- **Aufnahme:** eine Audiodatei, unveränderlich, mit Abtastrate, Länge und Aufnahmetempo.
- **Entwurf (nur lokal):** wie eine Version, dazu alle Takes und die Rückgängig-Schritte.

### 5.4 Was beim Teilen passiert

1. Die App baut aus dem Entwurf die Beschreibung der Version. Hinein gehen nur die Favoriten-Takes.
2. Sie fragt den Server, welche Aufnahmen er schon hat, und lädt nur die fehlenden hoch.
3. Der Server legt die Version mit der nächsten Nummer an und hängt deine Nachricht als erste in den neuen Thread.
4. Der andere bekommt Bescheid. Öffnet er die Idee, lädt sein Gerät die fehlenden Aufnahmen und merkt sie sich.

Öffnet er die Version im Studio, entsteht bei ihm ein eigener lokaler Entwurf. Was er dort stummschaltet oder dazunimmt, ändert deine Version nicht.

### 5.5 Studio und Audio

**Heute** kann die Loopstation: ein Loop mit Overdub-Spuren, Stumm je Spur, Rückgängig, Tempo ändern, Latenz kalibrieren, lokal speichern, WAV-Export. Jede Spur ist genau so lang wie der Loop. Auf dieser Regel beruht die ganze Engine.

**Das Zielmodell:**

- **Ein Raster für die ganze Idee.** Ein Abschnitt ist ein Bereich von Takten. Der Loop von heute ist ein einzelner Abschnitt, der sich wiederholt.
- **Die Regel bleibt, nur kleiner:** Jedes Stück Audio ist genau so lang wie sein Abschnitt. Eine durchlaufende Spur besteht aus Stücken je Abschnitt, die nahtlos aneinander spielen.
- **Aufnahme-Arten:**
  - in Schleife über einen Abschnitt, daraus werden Takes;
  - im Durchlauf über mehrere Abschnitte, etwa der lange Rap;
  - frei ohne Raster für die allererste Skizze.
- **Takes:** je Spur und Abschnitt eine Liste. Der Favorit klingt, die anderen warten im Entwurf.
- **Teilweise stumm:** Bereiche im Taktraster, je Spur. An den Rändern blendet die App wenige Millisekunden aus und ein, damit nichts knackt. Die Aufnahme selbst wird nicht geschnitten.
- **Tempo:** Heute speichert die Loopstation das gestreckte Audio. Künftig bleibt jede Aufnahme unverändert und trägt ihr Aufnahmetempo; gestreckt wird beim Laden. Sonst würde jede Version eine Streckung einbacken.
- **Effekte:** Hall und Echo laufen beim Abspielen im Browser mit. Alle Spuren teilen sich einen Hall, jede Spur bestimmt ihren Anteil; das schont das Handy. Der Hall wird im Code erzeugt und braucht keine zusätzliche Datei.
- **Verschiedene Geräte:** Jedes Gerät gleicht seine eigene Latenz aus, bevor es speichert. Die Spur deines Kumpels liegt also schon richtig, wenn sie bei dir ankommt. Weicht die Abtastrate ab, rechnet die App beim Laden um; diese Funktion gibt es schon.

Aufwand in der Engine, geschätzt aus dem heutigen Code. Gemessen ist das nicht.

| Baustein                     | Aufwand | Warum                                                                                            |
| ---------------------------- | ------- | ------------------------------------------------------------------------------------------------ |
| Teilweise stummschalten      | klein   | eine Lautstärke-Kurve je Spur an Taktgrenzen; Tempo und Takte kennt die Engine schon             |
| Hall und Echo                | mittel  | eine Effektkette je Spur, dazu der Export mit Effekten                                           |
| Takes je Abschnitt           | mittel  | Aufnahme, Wiedergabe und Speicherformat ändern sich; gespeicherte Loops brauchen eine Umstellung |
| Spur über mehrere Abschnitte | groß    | Wiedergabe und Aufnahme laufen dann über einen Ablauf statt über einen Loop                      |

Zum bisherigen Plan „Loop verlängern“ (×2, ×4, ×8): Er ist der schnelle Weg zur langen Rap-Spur und gehört in Stufe 1. Die Länge wird dabei schon in Takten gespeichert, damit daraus in Stufe 3 ohne Umbau Abschnitte werden.

### 5.6 Server

Ich baue auf dem Plan für Konten und gemeinsame Projekte auf. Der Server liegt in deinem AWS-Konto in Frankfurt; das hast du am 14.12.2026 entschieden.

- **Anmeldung:** E-Mail und Passwort, Konten nur per Einladung. Nur du stellst Einladungen aus, die ein Konto anlegen; sie gelten einmal und sieben Tage.
- **Schnittstelle:** eine kleine API, die bei jeder Anfrage prüft, ob du Mitglied der Idee bist.
- **Daten:** Ideen, Mitglieder, Versionen und Nachrichten in einer Datenbank. Aufnahmen in einem privaten Speicher, erreichbar nur über kurzlebige Adressen für Mitglieder.
- **Grenzen:** Höchstgröße je Aufnahme und ein Kontingent je Konto.
- **Neues holen:** Ist die Idee offen, fragt die App alle paar Sekunden nach. Das reicht für zwei Leute. Eine Dauerverbindung bräuchte eine weitere Freigabe bei aiandi.de, das Nachfragen kommt ohne aus.
- **Benachrichtigungen:** Der Server schickt sie über den Standard „Web Push“. Der Schlüssel dafür liegt im Geheimnisspeicher deines Kontos.

**Die wichtigste Änderung am bisherigen Plan:** Dort ist ein Projekt ein gemeinsamer Loop, an den jeder Spuren anhängt. Für dein Zielbild braucht es stattdessen Ideen mit unveränderlichen Versionen und Nachrichten. Das Backend ist noch nicht gebaut. Ich empfehle, es gleich so zu schneiden, denn ein späterer Umbau wäre teurer.

### 5.7 Größen und Speicher

- Eine Spur braucht unkomprimiert rund 5,8 MB je Minute.
- Eine Idee mit 5 Spuren und 1:30 Länge liegt bei etwa 43 MB auf dem Server.
- Eine neue Version mit einer zusätzlichen Spur lädt nur diese hoch, also rund 9 MB.
- 10 GB Speicher kosten in Frankfurt etwa 25 Cent im Monat.
- Im Arbeitsspeicher des Handys braucht eine Spur etwa doppelt so viel wie auf dem Server. Daher die Grenzen aus Q-3.
- Kompression spart später etwa neun Zehntel. Der Browser kann das am iPhone erst ab iOS 26 selbst. Ich starte deshalb unkomprimiert und messe, ob es nötig wird.

### 5.8 Sicherheit und Datenschutz

- Jede Anfrage wird am Server gegen die Mitgliedschaft geprüft, nie gegen Angaben aus der Anfrage selbst.
- Für die Zugriffsgrenzen gibt es Tests mit drei Rollen: Besitzer, Mitglied, Fremder. Vor jedem Merge läuft dazu eine eigene Prüfung.
- Geheimnisse liegen nur im Geheimnisspeicher deines Kontos, nie im Repo.
- Unter aiandi.de teilt sich die App den Browser-Speicher mit den anderen Seiten dort. Das hast du so entschieden; es steht als bekannte Grenze in der Doku.
- Für aiandi.de ist zugesagt, welche Daten die Musik-App speichert: E-Mail, Anzeigename, Projektnamen, Aufnahmen und Zeitstempel, in Frankfurt, sichtbar nur für Mitglieder, und Löschen entfernt alles. **Nachrichten und die Push-Adresse deines Geräts sind neue Datenarten.** Der Datenschutzabsatz von aiandi.de muss erweitert sein, bevor der Messenger dort live geht.

### 5.9 Tests und Abnahme

- **Rechenlogik** (Versionen, Takes, stumme Bereiche, Abgleich): Unit-Tests.
- **Engine:** zuerst das Test-Gerüst ohne Mikrofon, dann Tests für Nahtstellen, Taktlage und Speicherformat.
- **Zwei Geräte:** ein automatischer Lauf mit zwei Browsern und zwei Testkonten gegen den Teststand.
- **Du und dein Kumpel:** Am Ende jeder Stufe probiert ihr es mit echten Handys auf der Vorschau. Erst danach geht es live.

## 6. Stufenplan

Jede Stufe ist für sich nutzbar. Jede kommt in eigenen PRs mit Review, und nichts geht ohne dein Ja live.

| Stufe             | Was ihr danach könnt                                                                                                                                                                             | Umfang              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- |
| 1 Hin und her     | Konto, Einladung, Idee als Version teilen, im Thread schreiben, Version anhören, im Studio eine Spur dazu aufnehmen, Spuren ganz oder teilweise stummschalten, lange Spur über „Loop verlängern“ | groß, 4 bis 5 PRs   |
| 2 Bescheid wissen | Benachrichtigung aufs Handy, Marken für Ungelesenes                                                                                                                                              | mittel, 1 bis 2 PRs |
| 3 Abschnitte      | Test-Gerüst für die Engine, Idee aus mehreren Abschnitten, Spur über mehrere Abschnitte                                                                                                          | groß, 2 bis 3 PRs   |
| 4 Takes           | Abschnitt neu aufnehmen, in Schleife mehrere Takes, Favorit wählen                                                                                                                               | mittel, 1 bis 2 PRs |
| 5 Effekte         | Hall und Echo je Spur in festen Stufen                                                                                                                                                           | mittel, 1 PR        |
| Danach            | Export als eine Datei, Zeitmarken in Nachrichten, Kompression, weitere Effekte                                                                                                                   | je klein            |

Anmerkungen zur Reihenfolge:

- Stufe 1 trägt schon deinen ganzen Ablauf aus Abschnitt 2 bis einschließlich Schritt 5.
- „Teilweise stumm“ steht in Stufe 1, weil es wenig kostet und du es ausdrücklich brauchst. Dort gilt es für Takte innerhalb des Loops, ab Stufe 3 für die ganze Idee.
- Takes kommen nach den Abschnitten, weil beide das Speicherformat ändern. In dieser Reihenfolge wird es nur einmal umgestellt. Sind dir Takes wichtiger, lassen sie sich für einen einzelnen Loop vorziehen; dann wird das Format zweimal angefasst.
- Stufe 5 hängt an nichts außer Stufe 1 und kann früher kommen.

Verhältnis zu dem, was schon läuft:

- **Konten und gemeinsame Projekte:** Dieser Plan wird zu Stufe 1, mit dem geänderten Datenmodell aus 5.6. Der Ort des Servers ist entschieden: dein AWS-Konto.
- **Griffe und Songs:** unabhängig davon, kann parallel laufen.
- **Umzug nach aiandi.de:** Für Stufe 1 muss aiandi.de drei Serveradressen freigeben und seinen Datenschutzabsatz erweitern. Das eine ist dort angefragt, das andere kläre ich, sobald du dem Konzept zustimmst.

## 7. Risiken

- **Audio am iPhone.** Safari hat Eigenheiten bei Mikrofon, Hintergrund und Speicher. Deshalb baue ich auf der Loopstation auf und messe jede Stufe an deinem Gerät.
- **Umbau der Engine.** Sie hat heute keine eigenen Tests. Ohne das Test-Gerüst aus Stufe 3 wäre jeder Umbau ein Blindflug.
- **Takt zwischen zwei Geräten.** Kalibriert einer nicht, liegt seine Spur daneben. Die App führt beim ersten Aufnehmen durch das Kalibrieren; A-6 ist das Sicherheitsnetz.
- **Aufnehmen ohne Kopfhörer.** Das Mikrofon nimmt dann auch das Playback auf. Die App empfiehlt Kopfhörer mit Kabel.
- **Benachrichtigungen am iPhone.** Sie gehen nur, wenn die App auf dem Home-Bildschirm liegt (ab iOS 16.4). Im Safari-Tab gibt es keine. Das prüfe ich an deinem Gerät, bevor Stufe 2 gebaut wird.
- **Speicher im Browser.** Safari kann lokale Daten löschen, wenn eine Seite lange nicht besucht wird. Von der App auf dem Home-Bildschirm ist das nach den Quellen ausgenommen. Geteilte Versionen liegen ohnehin auf dem Server, gefährdet sind nur ungeteilte Entwürfe.
- **Abhängigkeit von aiandi.de.** Ohne die Freigabe der Serveradressen und den erweiterten Datenschutzabsatz läuft das Teilen nur auf der bisherigen Adresse.
- **Umfang.** Das Ganze ist mehrere große Vorhaben. Die Stufen halten das Risiko klein: Jede liefert etwas Nutzbares, und nach jeder kannst du die Richtung ändern.
- **Mehrere Vorhaben gleichzeitig.** Griffe und Songs, das Home-Symbol und der Umzug laufen parallel und fassen teils dieselben Dateien an. Die Reihenfolge der Merges wird je PR geplant.

## 8. Technische Annahmen und Quellen

Geprüft am 13.12.2026:

- Web Push am iPhone gibt es für Web-Apps auf dem Home-Bildschirm ab iOS 16.4, nach einem Tipp des Nutzers: [WebKit: Web Push for Web Apps on iOS and iPadOS](https://webkit.org/?p=13878), [Apple: Sending web push notifications](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md).
- Web-Apps auf dem Home-Bildschirm bleiben in der EU erhalten. Apple hat die geplante Abschaltung im März 2024 zurückgenommen: [TechCrunch](https://techcrunch.com/2024/03/01/apple-reverses-decision-about-blocking-web-apps-on-iphones-in-the-eu/), [MacRumors](https://www.macrumors.com/2024/03/01/apple-walks-back-decision-to-disable-eu-web-apps/). Neuere Meldungen dazu habe ich nicht gefunden.
- Audio im Browser komprimieren (WebCodecs AudioEncoder) kann Safari ab Version 26: [caniuse](https://caniuse.com/mdn-api_audioencoder), [MDN: Codec selection](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection).
- Speicher und Löschregeln in Safari: [WebKit: Updates to Storage Policy](https://webkit.org/?p=14403), [MDN: Storage quotas and eviction criteria](https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria). Die Ausnahme für Home-Bildschirm-Apps ist dort nicht ausdrücklich dokumentiert, nur in einem WebKit-Fehlerbericht erwähnt.

Nicht geprüft und vor dem Bau zu messen: die Grenzen aus Q-3 an deinem iPhone, der Aufwand der Abschnitte in der Engine und das Verhalten von Push auf deinem Gerät.
