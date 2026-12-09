import {UTILITY} from './utility-vehicles.js';
// Spieldaten: Autos, Teile, Figuren, Aufträge, Fakten
export const SAVE_KEY = 'turbo-werkstatt-v2', OLD_KEY = 'turbo-werkstatt-v1';
export const KMH = 5.5; // Spielgeschwindigkeit -> km/h-Anzeige

// spd = Höchsttempo, acc = Beschleunigung, turn = Lenkung, grip = Haftung, off = Gelände-Bonus
export const CARS = [
  { id: 'flitzer', name: 'Flitzer', price: 0, spd: 31, acc: 13, turn: 2.2, grip: 9, off: 0, desc: 'Klein, flink und dein allererstes Auto.' },
  { id: 'roadster', name: 'Roadster', price: 40, spd: 34, acc: 15, turn: 2.35, grip: 9, off: 0, desc: 'Ein Cabrio ohne Dach. Der Wind weht dir um die Nase.' },
  { id: 'rallye', name: 'Rallye', price: 80, spd: 34, acc: 16, turn: 2.3, grip: 9, off: .6, desc: 'Kommt überall durch: Schotter, Sand und Gras.' },
  { id: 'gt', name: 'Blitz GT', price: 120, spd: 38, acc: 17, turn: 2.4, grip: 10, off: 0, desc: 'Lange Motorhaube, flaches Dach und richtig schnell.' },
  { id: 'retro', name: 'Oldtimer', price: 150, spd: 37, acc: 16, turn: 2.3, grip: 9, off: .1, desc: 'Ein Rennwagen wie vor 60 Jahren. Rund und elegant.' },
  { id: 'muscle', name: 'Kraftprotz', price: 180, spd: 40, acc: 21, turn: 2.15, grip: 9, off: .1, desc: 'Ein riesiger Motor. Er zieht los wie eine Rakete.' },
  { id: 'elektro', name: 'E-Pfeil', price: 230, spd: 41, acc: 25, turn: 2.45, grip: 10, off: 0, desc: 'Ein Elektroauto: ganz leise und unglaublich spritzig.' },
  { id: 'polizei', name: 'Polizei', price: 270, spd: 42, acc: 20, turn: 2.45, grip: 10, off: .2, desc: 'Mit Blaulicht und Sirene! Drück dafür auf die Hupe.' },
  { id: 'hyper', name: 'Hyper X', price: 350, spd: 47, acc: 23, turn: 2.6, grip: 11, off: 0, desc: 'Das schnellste Strassenauto der Stadt. Flach wie eine Flunder.' },
  { id: 'formel', name: 'Formel-Renner', price: 450, spd: 50, acc: 26, turn: 2.9, grip: 13, off: -.2, desc: 'Ein echter Rennwagen mit Flügeln. Auf der Rennstrecke unschlagbar.' },
];

CARS.push(...UTILITY.map(({spec, ...v})=>v));

export const PAINTS = [
  { id: 'rot', name: 'Rot', hex: 0xe0262b, price: 0 }, { id: 'blau', name: 'Blau', hex: 0x1f5fe0, price: 0 },
  { id: 'gelb', name: 'Gelb', hex: 0xf5c400, price: 0 }, { id: 'weiss', name: 'Weiss', hex: 0xf2f2f2, price: 0 },
  { id: 'schwarz', name: 'Schwarz', hex: 0x1c1c22, price: 5 }, { id: 'orange', name: 'Orange', hex: 0xff7a12, price: 5 },
  { id: 'gruen', name: 'Grün', hex: 0x1fae4b, price: 5 }, { id: 'pink', name: 'Pink', hex: 0xff4fa3, price: 8 },
  { id: 'lila', name: 'Lila', hex: 0x7b3fe4, price: 8 }, { id: 'tuerkis', name: 'Türkis', hex: 0x14c4c4, price: 10 },
  { id: 'himmel', name: 'Himmelblau', hex: 0x6ec6ff, price: 10 }, { id: 'mint', name: 'Mint', hex: 0x8ce99a, price: 10 },
  { id: 'silber', name: 'Silber', hex: 0xb8c0c8, price: 20, fin: 'metal', desc: 'Metallic-Lack. Glänzt wie ein Spiegel.' },
  { id: 'blaumet', name: 'Blau Metallic', hex: 0x2251a8, price: 22, fin: 'metal', desc: 'Funkelt in der Sonne.' },
  { id: 'rotmet', name: 'Rot Metallic', hex: 0xa3121c, price: 22, fin: 'metal', desc: 'Funkelt in der Sonne.' },
  { id: 'gruenmet', name: 'Grün Metallic', hex: 0x0e6b3a, price: 22, fin: 'metal', desc: 'Funkelt in der Sonne.' },
  { id: 'mattschwarz', name: 'Matt-Schwarz', hex: 0x26262b, price: 25, fin: 'matte', desc: 'Matter Lack, der gar nicht glänzt. Sieht gefährlich aus.' },
  { id: 'mattgrau', name: 'Matt-Grau', hex: 0x70757e, price: 25, fin: 'matte', desc: 'Matter Lack wie bei einem Tarnkappen-Flugzeug.' },
  { id: 'perl', name: 'Perlmutt', hex: 0xfaf6ef, price: 45, fin: 'pearl', desc: 'Schimmert wie das Innere einer Muschel.' },
  { id: 'gold', name: 'Gold', hex: 0xe0b024, price: 40, fin: 'metal', desc: 'Glänzt wie ein Pokal. Nur für echte Champions.' },
  { id: 'chrom', name: 'Chrom', hex: 0xdde3ea, price: 60, fin: 'chrome', desc: 'Ein Auto wie ein Spiegel. Du siehst den Himmel darin!' },
];
export const ACCENTS = [{ id: 'gleich', name: 'Wie der Lack', price: 0, desc: 'Dach und Spiegel haben dieselbe Farbe wie das Auto.' },
  ...PAINTS.filter(p => p.id !== 'chrom').map(p => ({ ...p, price: Math.ceil(p.price * .6) + (p.price ? 2 : 0), desc: 'Dach und Spiegel in ' + p.name + '.' }))];
export const RIMSTYLES = [
  { id: 'sport', name: 'Sport', price: 0, desc: 'Fünf schlanke Speichen.' },
  { id: 'klassik', name: 'Klassik', price: 8, desc: 'Eine runde Scheibe mit Löchern, wie früher.' },
  { id: 'stern', name: 'Stern', price: 12, desc: 'Zehn Speichen, die wie ein Stern aussehen.' },
  { id: 'mono', name: 'Monoblock', price: 15, desc: 'Eine glatte Scheibe für wenig Luftwiderstand.' },
  { id: 'turbine', name: 'Turbine', price: 18, desc: 'Viele schräge Schaufeln wie ein Düsentriebwerk.' },
  { id: 'gitter', name: 'Gitter', price: 20, desc: 'Ein feines Gitter wie bei Rennwagen.' },
];
export const RIMCOLORS = [
  { id: 'silber', name: 'Silber', hex: 0xd0d4da, price: 0 }, { id: 'schwarz', name: 'Schwarz', hex: 0x2a2a2a, price: 6 },
  { id: 'weiss', name: 'Weiss', hex: 0xf4f4f4, price: 6 }, { id: 'rot', name: 'Rot', hex: 0xe0262b, price: 10 },
  { id: 'blau', name: 'Blau', hex: 0x1f5fe0, price: 10 }, { id: 'gold', name: 'Gold', hex: 0xe8b830, price: 15 },
  { id: 'chrom', name: 'Chrom', hex: 0xf0f3f6, price: 20, chrome: 1, desc: 'Spiegelblanke Felgen.' },
  { id: 'neon', name: 'Neon', hex: 0x3dff6e, price: 18, glow: 1, desc: 'Diese Felgen leuchten grün. Sehr auffällig!' },
];
export const WHEELSIZES = [
  { id: 'serie', name: 'Serie', price: 0, scale: 1, lift: 0, desc: 'Die normale Grösse. Gut für alles.' },
  { id: 'sport', name: 'Sport', price: 10, scale: .96, lift: -.01, turn: .05, desc: 'Etwas kleiner und direkter. Das Auto lenkt etwas knackiger.' },
  { id: 'gross', name: 'Gross', price: 15, scale: 1.08, lift: .02, off: .05, desc: 'Etwas grössere Räder. Sehen stark aus und helfen auf schlechten Wegen.' },
  { id: 'xl', name: 'XL', price: 24, scale: 1.16, lift: .05, off: .1, turn: -.03, desc: 'Riesige Räder für den grossen Auftritt.' },
];
export const SUSPENSIONS = [
  { id: 'serie', name: 'Serie', price: 0, lift: 0, desc: 'Die normale Abstimmung.' },
  { id: 'tief', name: 'Tiefer', price: 14, lift: -.05, turn: .08, off: -.08, desc: 'Liegt tiefer auf der Strasse. Gut für Kurven, schlecht für Feldwege.' },
  { id: 'sport', name: 'Sport', price: 20, lift: -.02, turn: .12, grip: 1, desc: 'Straff und direkt. Für schnelle Strassenfahrten.' },
  { id: 'rallye', name: 'Rallye', price: 22, lift: .08, off: .18, turn: .03, desc: 'Mehr Federweg für Schotter, Gras und Hügel.' },
  { id: 'offroad', name: 'Offroad', price: 35, lift: .14, off: .28, turn: -.02, grip: -1, desc: 'Hochbeinig und robust. Perfekt für Gelände und Bordsteine.' },
];
export const SPOILERS = [
  { id: 'kein', name: 'Keiner', price: 0, turn: 0, desc: 'Ganz ohne Spoiler.' },
  { id: 'lippe', name: 'Abrisskante', price: 8, turn: .03, desc: 'Eine kleine Kante am Heck. Schick und dezent.' },
  { id: 'klein', name: 'Klein', price: 12, turn: .05, desc: 'Gibt etwas mehr Halt in Kurven.' },
  { id: 'gross', name: 'Gross', price: 25, turn: .1, desc: 'Mehr Halt in Kurven. Du kannst enger lenken.' },
  { id: 'renn', name: 'Rennflügel', price: 40, turn: .15, desc: 'Wie bei echten Rennwagen. Damit lenkst du am besten.' },
  { id: 'doppel', name: 'Doppeldecker', price: 60, turn: .18, desc: 'Zwei Flügel übereinander. Mehr geht nicht!' },
];
export const DECALS = [
  { id: 'keine', name: 'Keine', price: 0, desc: 'Schlicht und sauber.' },
  { id: 'streifen', name: 'Rennstreifen', price: 10, desc: 'Zwei breite Streifen über das ganze Auto.' },
  { id: 'nummer', name: 'Startnummer', price: 8, desc: 'Eine Startnummer auf den Türen. Die Zahl suchst du selbst aus.' },
  { id: 'rennlook', name: 'Streifen + Nummer', price: 18, desc: 'Rennstreifen und Startnummer zusammen.' },
  { id: 'flammen', name: 'Flammen', price: 20, desc: 'Heisse Flammen an den Seiten.' },
  { id: 'blitze', name: 'Blitze', price: 18, desc: 'Gelbe Blitze an den Türen. Zack!' },
  { id: 'sterne', name: 'Sterne', price: 15, desc: 'Funkelnde Sterne an den Seiten.' },
  { id: 'karo', name: 'Zielflagge', price: 15, desc: 'Schwarz-weisse Karos wie die Flagge im Ziel.' },
];
export const NEONS = [
  { id: 'kein', name: 'Kein Neon', price: 0, desc: 'Kein Licht unter dem Auto.' },
  { id: 'blau', name: 'Blau', hex: 0x2f8bff, price: 15, desc: 'Blaues Leuchten unter dem Auto.' },
  { id: 'pink', name: 'Pink', hex: 0xff3fb4, price: 15, desc: 'Pinkes Leuchten unter dem Auto.' },
  { id: 'gruen', name: 'Grün', hex: 0x35ff6a, price: 15, desc: 'Grünes Leuchten unter dem Auto.' },
  { id: 'lila', name: 'Lila', hex: 0x9b5cff, price: 18, desc: 'Lila Leuchten unter dem Auto.' },
  { id: 'gelb', name: 'Gelb', hex: 0xffd21f, price: 18, desc: 'Gelbes Leuchten unter dem Auto.' },
  { id: 'regenbogen', name: 'Regenbogen', hex: 0xff3fb4, price: 35, rainbow: 1, desc: 'Wechselt ständig die Farbe. Wie eine Disco!' },
];
export const ENGINES = [
  { id: 'm1', name: 'Stufe 1', price: 0, spd: 0, acc: 0, desc: 'Der normale Motor. Motor-Teile gelten für alle deine Autos.' },
  { id: 'm2', name: 'Stufe 2', price: 20, spd: .06, acc: .1, desc: 'Mehr Kraft für alle deine Autos.' },
  { id: 'm3', name: 'Stufe 3', price: 45, spd: .12, acc: .2, desc: 'Noch mehr Kraft! Jetzt hängst du viele Gegner ab.' },
  { id: 'm4', name: 'Stufe 4', price: 80, spd: .18, acc: .3, desc: 'Ein Rennmotor. Hör mal, wie er brummt!' },
  { id: 'turbo', name: 'Turbo', price: 130, spd: .25, acc: .4, desc: 'Der Turbo! Höchstes Tempo für alle deine Autos.' },
];
export const NITROS = [
  { id: 'kein', name: 'Kein Nitro', price: 0, t: 0, desc: 'Ohne Nitro gibt es keinen Extra-Schub.' },
  { id: 'n1', name: 'Nitro 1', price: 25, t: 2, desc: 'Drück auf Nitro: Zwei Sekunden Extra-Schub mit Flammen!' },
  { id: 'n2', name: 'Nitro 2', price: 60, t: 3.2, desc: 'Ein grösserer Tank. Mehr als drei Sekunden Schub.' },
  { id: 'n3', name: 'Blaues Nitro', price: 110, t: 4.5, blue: 1, desc: 'Der grösste Tank mit blauen Flammen.' },
];
export const TIRES = [
  { id: 'strasse', name: 'Strasse', price: 0, desc: 'Gut auf der Strasse. Auf Gras und Sand wirst du langsamer.' },
  { id: 'sport', name: 'Sport', price: 15, turn: .08, grip: 2, desc: 'Kleben auf der Strasse. Damit lenkst du besser.' },
  { id: 'gelaende', name: 'Gelände', price: 18, off: .5, desc: 'Grobe Stollen. Auf Gras und Sand bist du fast so schnell wie auf der Strasse.' },
  { id: 'slicks', name: 'Slicks', price: 40, turn: .12, grip: 3, off: -.15, desc: 'Rennreifen ohne Profil. Super auf Asphalt, rutschig im Gras.' },
];
export const HORNS = [
  { id: 'hupe', name: 'Hupe', price: 0, desc: 'Mööp!' }, { id: 'doppel', name: 'Doppelton', price: 6, desc: 'Mööp-mööp!' },
  { id: 'troete', name: 'Tröte', price: 10, desc: 'Klingt wie eine Trompete.' }, { id: 'melodie', name: 'Melodie', price: 12, desc: 'Spielt ein kleines Lied.' },
  { id: 'fanfare', name: 'Fanfare', price: 15, desc: 'Tätärätää! Für grosse Auftritte.' }, { id: 'quietsch', name: 'Quietsch-Ente', price: 8, desc: 'Quiek! Sehr lustig.' },
];
export const CATS = [
  { id: 'car', label: 'Autos', list: CARS, global: 1, view: 'front' },
  { id: 'paint', label: 'Lack', list: PAINTS, view: 'front' },
  { id: 'accent', label: 'Dach', list: ACCENTS, view: 'top' },
  { id: 'rimstyle', label: 'Felgen', list: RIMSTYLES, view: 'wheel' },
  { id: 'rimcolor', label: 'Felgenfarbe', list: RIMCOLORS, view: 'wheel' },
  { id: 'wheelsize', label: 'Radgrösse', list: WHEELSIZES, view: 'wheel' },
  { id: 'suspension', label: 'Fahrwerk', list: SUSPENSIONS, view: 'side' },
  { id: 'spoiler', label: 'Spoiler', list: SPOILERS, view: 'rear' },
  { id: 'decal', label: 'Aufkleber', list: DECALS, view: 'side' },
  { id: 'neon', label: 'Neon', list: NEONS, view: 'low' },
  { id: 'engine', label: 'Motor', list: ENGINES, global: 1, view: 'rear' },
  { id: 'nitro', label: 'Nitro', list: NITROS, global: 1, view: 'rear' },
  { id: 'tire', label: 'Reifen', list: TIRES, global: 1, view: 'wheel' },
  { id: 'horn', label: 'Hupe', list: HORNS, global: 1, view: 'front' },
];
export const LOOK_KEYS = ['paint', 'accent', 'rimstyle', 'rimcolor', 'wheelsize', 'suspension', 'spoiler', 'decal', 'neon'];
export const DEF_LOOK = { paint: 'rot', accent: 'gleich', rimstyle: 'sport', rimcolor: 'silber', wheelsize: 'serie', suspension: 'serie', spoiler: 'kein', decal: 'keine', neon: 'kein', number: 7 };

export const FACTS = [
  'Das erste Auto mit Benzinmotor baute Carl Benz im Jahr 1886.',
  'Bertha Benz fuhr 1888 als erster Mensch eine lange Strecke mit dem Auto: über 100 Kilometer, von Mannheim nach Pforzheim.',
  'Ein Spoiler drückt das Auto bei hohem Tempo auf die Strasse. So hat es in Kurven mehr Halt.',
  'Rennreifen ohne Profil heissen Slicks. Auf trockener Strasse haften sie besonders gut.',
  'In der Formel 1 wechselt die Boxencrew alle vier Reifen in zwei bis drei Sekunden.',
  'Elektroautos haben ihre volle Kraft sofort. Deshalb beschleunigen viele von ihnen sehr schnell.',
  'Die allerersten Autos hatten kein Lenkrad. Man lenkte mit einer Kurbel oder einem Hebel.',
  'Ein Auto besteht aus vielen tausend Einzelteilen.',
  'Ein Airbag bläst sich bei einem Unfall in weniger als einer Zehntelsekunde auf.',
  'Die schwarz-weiss karierte Flagge zeigt im Rennen: Das Ziel ist erreicht!',
  'Die Reifen eines Autos berühren die Strasse nur auf einer Fläche, die zusammen etwa so gross ist wie ein Blatt Papier.',
  'Ein Leuchtturm zeigt Schiffen nachts mit seinem Licht, wo die Küste ist.',
  'Bei Rallyes fahren zwei Leute im Auto: Einer fährt, der andere liest den Weg vor.',
  'Das Wort Auto kommt von Automobil. Das bedeutet: Es bewegt sich von selbst.',
  'Rennwagen haben vorne und hinten Flügel. Die funktionieren umgekehrt wie bei einem Flugzeug und drücken das Auto nach unten.',
  'Feuerwehrautos sind rot, damit man sie von Weitem gut sieht.',
];

// Figuren: hair, skin, x = Merkmal für das Gesicht
export const CH = {
  otto: { name: 'Meister Otto', hair: '#adb5bd', skin: '#e0ac69', x: 'bart', hat: '#e03131' },
  mia: { name: 'Mia von der Tankstelle', hair: '#e8590c', skin: '#f5c6a5', x: 'pony' },
  bruno: { name: 'Bäcker Bruno', hair: '#6b4226', skin: '#eab38a', x: 'koch' },
  ilse: { name: 'Oma Ilse', hair: '#dfe3e8', skin: '#f5d0b5', x: 'brille' },
  ronja: { name: 'Ronja vom Stunt-Park', hair: '#2b2d42', skin: '#c68642', x: 'helm', hat: '#f08c00' },
  kalle: { name: 'Rennleiter Kalle', hair: '#495057', skin: '#f1c27d', x: 'kappe', hat: '#1d2340' },
  kim: { name: 'Kommissarin Kim', hair: '#212529', skin: '#d8a47f', x: 'kappe', hat: '#1c3faa' },
  fred: { name: 'Feuerwehrmann Fred', hair: '#a0522d', skin: '#f1c27d', x: 'helm', hat: '#e03131' },
  berta: { name: 'Bäuerin Berta', hair: '#c9a227', skin: '#f5c6a5', x: 'stroh' },
  hein: { name: 'Kapitän Hein', hair: '#dee2e6', skin: '#e9b38a', x: 'kapitaen' },
  paula: { name: 'Pilotin Paula', hair: '#7a4b26', skin: '#c68642', x: 'pilot' },
  mona: { name: 'Bürgermeisterin Mona', hair: '#5c3b1e', skin: '#f2c29b', x: 'pony' },
  lars: { name: 'Lehrer Lars', hair: '#3b2a1a', skin: '#eab38a', x: 'brille' },
  luna: { name: 'Luna vom Freizeitpark', hair: '#cc5de8', skin: '#f5d0b5', x: 'pony' },
};

// Story-Aufträge. Orte siehe places.js
export const STORY = [
  { who: 'otto', type: 'goto', to: 'tanke', reward: 4, text: 'Hallo, ich bin Meister Otto! Willkommen in unserer Stadt. Fahr doch erst mal zur Tankstelle und sag Mia Hallo. Der gelbe Pfeil über deinem Auto zeigt dir den Weg.', goal: 'Fahre zur Tankstelle', done: 'Hallo! Ich bin Mia. Schön, dass du da bist. Was für ein schickes Auto!' },
  { who: 'bruno', type: 'deliver', from: 'baeckerei', to: 'rathaus', reward: 5, text: 'Hallo, ich bin Bäcker Bruno. Die Bürgermeisterin hat Geburtstag! Hol bitte die Torte in meiner Bäckerei ab und bring sie zum Rathaus. Fahr vorsichtig!', done: 'Eine Torte? Für mich? Wie lieb! Danke schön!' },
  { who: 'ilse', type: 'collect', area: 'stadtpark', item: 'ballon', n: 5, reward: 6, text: 'Oh je! Der Wind hat meine fünf Luftballons weggeweht. Sie schweben jetzt im Stadtpark. Fahr einfach durch sie hindurch, dann hast du sie.', done: 'Alle fünf! Du bist ein Held. Danke schön!' },
  { who: 'ronja', type: 'jump', t: 1.0, reward: 6, text: 'Ich bin Ronja, die Chefin vom Stunt-Park. Er liegt draussen vor der Stadt, nahe am Meer. Dort steht eine riesige orange Rampe. Nimm viel Anlauf und spring! Schaffst du eine ganze Sekunde in der Luft?', goal: 'Springe 1 Sekunde weit', hint: 'stuntpark', done: 'Wow, was für ein Sprung! Das war richtig mutig.' },
  { who: 'mia', type: 'goto', to: 'waschanlage', reward: 4, text: 'Hihi, dein Auto ist ja voller Sand vom Stunt-Park! Fahr durch die Waschanlage neben meiner Tankstelle, dann glänzt es wieder.', goal: 'Fahre durch die Waschanlage', done: 'Blitzblank! Jetzt glänzt dein Auto wie neu.' },
  { who: 'kalle', type: 'race', track: 'stadtring', reward: 5, text: 'Ich bin Kalle, der Rennleiter. Auf der Ringstrasse um die Stadt warten drei schnelle Fahrer. Fahr zur Startlinie. Dann zeigst du ihnen, was dein Auto kann!', goal: 'Fahre zur Startlinie' },
  { who: 'otto', type: 'goto', to: 'werkstatt', reward: 3, text: 'Du hast schon viele Sterne gesammelt! Komm zu mir in die Werkstatt. Dort kannst du dein Auto verbessern oder ein neues kaufen.', goal: 'Fahre zur Werkstatt', done: 'Willkommen in meiner Werkstatt! Schau dich in Ruhe um.' },
  { who: 'kim', type: 'chase', reward: 10, text: 'Hier spricht Kommissarin Kim! Der freche Flitzi-Dieb hat schon wieder Kuchen geklaut und rast mit seinem grünen Auto durch die Stadt. Fahr ihm hinterher und tipp ihn mit deinem Auto an!', goal: 'Fang den Flitzi-Dieb', done: 'Erwischt! Den Kuchen bekommt Bruno zurück. Gute Arbeit, Kollege!' },
  { who: 'hein', type: 'deliver', from: 'hafen', to: 'pizzeria', reward: 7, text: 'Moin! Ich bin Kapitän Hein vom Hafen. Mein Schiff hat frischen Fisch gebracht. Hol eine Kiste bei mir am Hafen ab und bring sie zur Pizzeria in der Stadt.', done: 'Frischer Fisch! Daraus mache ich eine Fischpizza. Danke!' },
  { who: 'berta', type: 'collect', area: 'bauernhof', item: 'kuerbis', n: 6, reward: 8, text: 'Hallo, ich bin Bäuerin Berta! Meine Kürbisse sind vom Anhänger gekullert und liegen jetzt überall auf dem Hof. Sammelst du sie ein? Mit Gelände-Reifen geht es leichter.', done: 'Alle Kürbisse sind wieder da! Daraus koche ich eine leckere Suppe.' },
  { who: 'paula', type: 'race', track: 'sprint', reward: 6, text: 'Hallo, ich bin Pilotin Paula. Auf unserer Startbahn am Flugplatz gibt es heute ein Sprintrennen! Immer geradeaus, so schnell du kannst.', goal: 'Fahre zum Flugplatz' },
  { who: 'fred', type: 'slalom', area: 'flugplatz', reward: 8, text: 'Ich bin Feuerwehrmann Fred. Wir üben heute Slalom auf dem Flugplatz. Fahr durch alle Tore, eins nach dem anderen. Das nächste Tor leuchtet gelb.', goal: 'Slalom: Fahr durch die Tore', done: 'Super gefahren! So schnell und sicher wie ein Feuerwehrauto.' },
  { who: 'mona', type: 'goto', to: 'berg', reward: 8, text: 'Hier ist Bürgermeisterin Mona. Ich möchte ein Foto von unserer Stadt für das Rathaus. Fahr die Bergstrasse hoch bis zum Aussichtspunkt. Von dort sieht man alles!', goal: 'Fahre zum Aussichtspunkt', done: 'Klick! Was für ein tolles Foto. Man sieht sogar das Meer!' },
  { who: 'kalle', type: 'race', track: 'rennstrecke', reward: 8, text: 'Jetzt wird es ernst! Auf der grossen Rennstrecke im Westen fahren wir zwei Runden. Achte auf die Kurven!', goal: 'Fahre zur Rennstrecke' },
  { who: 'lars', type: 'taxi', from: 'schule', to: 'freizeitpark', reward: 8, text: 'Hallo, ich bin Lehrer Lars. Heute ist Ausflug! Kannst du Lisa von der Schule abholen und zum Freizeitpark bringen? Sie hat ihren Bus verpasst.', done: 'Danke fürs Fahren! Jetzt geht es ab aufs Riesenrad!' },
  { who: 'kalle', type: 'race', track: 'bergrennen', reward: 10, text: 'Das schwerste Rennen: das Bergrennen! Von unten bis ganz nach oben zum Aussichtspunkt. Wer ist zuerst auf dem Gipfel?', goal: 'Fahre zum Start am Berg' },
];

export const THINGS = [['einen Kuchen', 'ihn'], ['ein Paket', 'es'], ['einen Teddybären', 'ihn'], ['eine Pizza', 'sie'], ['ein Geschenk', 'es'], ['einen Blumenstrauss', 'ihn'], ['eine Gitarre', 'sie'], ['einen Fussball', 'ihn'], ['eine Torte', 'sie'], ['einen Brief', 'ihn'], ['eine Schatzkarte', 'sie'], ['einen Kürbis', 'ihn'], ['eine Angel', 'sie'], ['einen Drachen', 'ihn'], ['ein Fernrohr', 'es'], ['eine Kiste Äpfel', 'sie']];
export const PASSENGERS = ['Lisa', 'Ben', 'Emma', 'Paul', 'Mila', 'Noah', 'Ida', 'Leo', 'Frau Sommer', 'Herr Kleber', 'Opa Willi', 'Tante Rosi'];
export const DONE = ['Super, vielen Dank!', 'Klasse gefahren!', 'Du bist spitze!', 'Perfekt, das hat prima geklappt.', 'Hurra, geschafft!', 'Toll gemacht!', 'Wie schnell du warst!'];
