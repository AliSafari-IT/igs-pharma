import type { HelpCopy } from "../model";

export const de: HelpCopy = {
  ui: {
    title: "Hilfe-Center",
    metaDescription:
      "Antworten auf alle Fragen zum Einkaufen bei IGS-Pharma: Suche, Warenkorb, Bestellung, Zahlung, Abholung, Lieferung, Konto und Datenschutz.",
    heroKicker: "Hilfe-Center",
    heroTitle: "Wie können wir Ihnen helfen?",
    heroIntro:
      "Schritt-für-Schritt-Anleitungen für alles, was Sie in unserer Online-Apotheke tun können, von der Produktsuche bis zur Abholung Ihrer Bestellung.",
    searchLabel: "Im Hilfe-Center suchen",
    searchPlaceholder: "Zum Beispiel: bezahlen, Abholung, Passwort, Lieferung…",
    searchSubmit: "Suchen",
    searchShortcut: "Drücken Sie / zum Suchen",
    searchResults: "{count} Artikel zu „{q}“",
    searchResultsOne: "1 Artikel zu „{q}“",
    searchNone: "Nichts gefunden zu „{q}“.",
    searchNoneHint: "Versuchen Sie ein anderes Wort, oder blättern Sie in den Themen unten.",
    searchSuggestions: "Häufige Suchen",
    searchClear: "Suche löschen",
    searchKeyboardHint: "↓ zu den Ergebnissen, Enter zum Öffnen, Esc zurück",
    popularHeading: "Häufige Fragen",
    topicsHeading: "Nach Thema stöbern",
    allArticlesHeading: "Alle Hilfeartikel",
    articleCount: "{count} Artikel",
    articleCountOne: "1 Artikel",
    browseTopic: "Artikel ansehen",
    contents: "Hilfeartikel",
    onThisPage: "Auf dieser Seite",
    related: "Verwandte Artikel",
    previous: "Zurück",
    next: "Weiter",
    backToHelp: "Hilfe-Center",
    documentsNav: "Alle Hilfeartikel",
    stillNeedHelp: "Noch eine Frage?",
    stillNeedHelpText:
      "Unsere Apotheker helfen Ihnen gerne während der Öffnungszeiten, telefonisch oder per E-Mail.",
    callUs: "Apotheke anrufen",
    mailUs: "E-Mail senden",
    emergency: "Außerhalb der Öffnungszeiten",
    emergencyText: "Apotheke im Bereitschaftsdienst: 0903 99 000. Im Notfall: 112.",
    tip: "Gut zu wissen",
    warn: "Wichtig",
    faq: "Häufige Fragen",
    readingTime: "{count} Min. Lesezeit",
    footerLink: "Hilfe-Center",
    headerLink: "Hilfe",
    suggestions: ["Abholung", "bezahlen", "Lieferung", "Passwort", "CNK", "Datenschutz"],
  },
  categories: {
    start: { title: "Erste Schritte", blurb: "So funktioniert der Shop, Sprachen, die App." },
    find: { title: "Produkte finden", blurb: "Suche, Kategorien und Produktseiten." },
    cart: { title: "Ihr Warenkorb", blurb: "Produkte hinzufügen, ändern und entfernen." },
    order: {
      title: "Bestellen und bezahlen",
      blurb: "Kasse, Zahlung, die Prüfung durch den Apotheker.",
    },
    delivery: {
      title: "Abholung und Lieferung",
      blurb: "In der Apotheke abholen oder liefern lassen.",
    },
    follow: { title: "Bestellstatus", blurb: "Status, Sendungsverfolgung und Verlauf." },
    account: { title: "Ihr Konto", blurb: "Registrieren, anmelden, Angaben und Sicherheit." },
    safety: {
      title: "Datenschutz und Sicherheit",
      blurb: "Ihre Daten, sichere Arzneimittel, Kontakt.",
    },
  },
  articles: {
    "how-it-works": {
      title: "So funktioniert IGS-Pharma",
      summary:
        "Online bestellen, ein Apotheker prüft Ihre Bestellung, dann abholen oder liefern lassen.",
      keywords: ["start", "anfang", "überblick", "online-apotheke", "wie bestellen", "schritte"],
      blocks: [
        {
          type: "p",
          text: "IGS-Pharma ist der Online-Shop einer echten belgischen Apotheke. Sie wählen online rezeptfreie Produkte, und das Apothekenteam bereitet Ihre Bestellung mit derselben Sorgfalt vor wie an der Theke.",
        },
        { type: "h", text: "Ihre Bestellung in vier Schritten" },
        {
          type: "steps",
          items: [
            "**Produkte finden**: Suchen Sie nach Name, Marke oder CNK-Code, oder stöbern Sie in den Kategorien.",
            "**Warenkorb füllen und zur Kasse**: Angaben machen und wählen, wie Sie Ihre Bestellung erhalten.",
            "**Ein Apotheker prüft Ihre Bestellung**, wenn sie ein Arzneimittel enthält, bevor sie vorbereitet wird.",
            "**Abholen oder empfangen**: Wir schreiben Ihnen, sobald Ihre Bestellung in der Apotheke bereitliegt oder unterwegs ist.",
          ],
        },
        {
          type: "tip",
          text: "Sie brauchen kein Konto zum Bestellen. Mit einem Konto füllt die Kasse Ihre Angaben aus, und Sie sehen alle Bestellungen an einem Ort.",
          when: "accounts",
        },
        {
          type: "p",
          text: "Online-Bestellungen sind noch nicht möglich: siehe [Der Shop ist eine Vorschau](/help/shop-preview).",
          when: "!cart",
        },
        {
          type: "faq",
          items: [
            {
              q: "Kann ich verschreibungspflichtige Arzneimittel bestellen?",
              a: "Noch nicht. Der Shop verkauft nur rezeptfreie Produkte. Mit einem Rezept gehen Sie bitte in die Apotheke.",
            },
            {
              q: "Wer steht hinter dem Shop?",
              a: "Eine belgische Apotheke mit einem verantwortlichen Apotheker. Alle Angaben stehen unten auf jeder Seite unter „Über diese Apotheke“.",
            },
          ],
        },
      ],
    },
    "shop-preview": {
      title: "Der Shop ist eine Vorschau",
      summary:
        "Sie können sich vor der Eröffnung 2027 schon umsehen und eine Testbestellung aufgeben; echte Bestellungen gibt es ab dem Start.",
      keywords: ["vorschau", "eröffnung", "start", "2027", "bald", "nicht geöffnet", "test"],
      blocks: [
        {
          type: "p",
          text: "Bis der Shop 2027 offiziell eröffnet, zeigt ein gelbes Band oben auf der Seite, dass es eine **Vorschau** ist. Alles, was Sie sehen, ist echt, aber der Shop ist noch nicht in Betrieb.",
        },
        { type: "h", text: "Was Sie in der Vorschau tun können" },
        {
          type: "list",
          items: [
            "Alle Kategorien ansehen und Produkte suchen.",
            "Produktinformationen, Preise und Bestand lesen.",
            "Den Warenkorb füllen, eine Testbestellung aufgeben und mit einer Testzahlung bezahlen: Sie wählen, was die Bank antwortet.",
          ],
          when: "cart",
        },
        {
          type: "list",
          items: [
            "Alle Kategorien ansehen und Produkte suchen.",
            "Produktinformationen, Preise und Bestand lesen.",
          ],
          when: "!cart",
        },
        {
          type: "warn",
          text: "In der Vorschau wird kein Geld belastet, und keine Bestellung wird vorbereitet oder geliefert.",
        },
        {
          type: "tip",
          text: "Brauchen Sie heute ein Produkt? Die Apotheke selbst ist wie gewohnt geöffnet: Adresse und Öffnungszeiten stehen unten auf jeder Seite.",
        },
      ],
    },
    "language-and-theme": {
      title: "Sprache ändern oder dunkles Design wählen",
      summary:
        "Der Shop spricht Deutsch, Niederländisch, Französisch und Englisch, hell oder dunkel.",
      keywords: [
        "sprache",
        "nederlands",
        "français",
        "english",
        "dunkel",
        "hell",
        "design",
        "nachtmodus",
        "farben",
      ],
      blocks: [
        { type: "h", text: "Die Sprache ändern" },
        {
          type: "steps",
          items: [
            "Klicken Sie oben rechts auf die zwei Buchstaben (NL, FR, DE oder EN).",
            "Wählen Sie Ihre Sprache. Sie bleiben auf derselben Seite, jetzt in dieser Sprache.",
          ],
        },
        {
          type: "p",
          text: "Produkttexte stammen vom Hersteller. Gibt es einen Text noch nicht in Ihrer Sprache, steht das dabei, und er wird in einer anderen Sprache gezeigt.",
        },
        { type: "h", text: "Hell oder dunkel" },
        {
          type: "p",
          text: "Klicken Sie neben der Sprache auf die Sonne oder den Mond, um zu wechseln. Der Shop merkt sich Ihre Wahl auf diesem Gerät. Ohne Wahl folgt er der Einstellung Ihres Geräts.",
        },
        {
          type: "tip",
          text: "Die Sprache unserer E-Mails stellen Sie separat in Ihrem Konto ein, unter [Ihre Angaben](/help/details-and-addresses).",
          when: "accounts",
        },
      ],
    },
    "mobile-app": {
      title: "Der Shop auf Ihrem Handy",
      summary:
        "Die Website läuft auf jedem Handy, und die IGS-Pharma-App für Android merkt sich Ihre Liste.",
      keywords: [
        "app",
        "android",
        "mobil",
        "smartphone",
        "tablet",
        "herunterladen",
        "handy",
        "telefon",
      ],
      blocks: [
        {
          type: "p",
          text: "Die Website passt sich Ihrem Bildschirm an. Auf dem Handy finden Sie unten ein Menü mit **Shop** und **Suche**, mit einem Tipp erreichbar.",
        },
        {
          type: "p",
          text: "Auch Ihr **Warenkorb** ist dort.",
          when: "cart",
        },
        {
          type: "p",
          text: "Ebenso Ihr **Konto**.",
          when: "accounts",
        },
        { type: "h", text: "Die IGS-Pharma-App für Android" },
        {
          type: "list",
          items: [
            "Das ganze Sortiment ansehen, durchsuchen und Produktinformationen lesen.",
            "**Meine Liste** führen: Produkte, die Sie oft kaufen, auf Ihrem Handy gespeichert.",
            "Adresse, Öffnungszeiten und Telefonnummer der Apotheke finden.",
          ],
        },
        {
          type: "p",
          text: "Bestellt wird auf der Website: In der App öffnet **Meine Liste bestellen** Ihre Liste im Shop. Siehe [Ihre Liste aus der App bestellen](/help/list-from-app).",
          when: "cart",
        },
      ],
    },
    "search-products": {
      title: "Ein Produkt suchen",
      summary:
        "Suchen Sie nach Name, Marke oder CNK-Code, dann sortieren und filtern Sie die Ergebnisse.",
      keywords: [
        "finden",
        "suchen",
        "suche",
        "cnk",
        "barcode",
        "marke",
        "name",
        "nicht gefunden",
        "ergebnisse",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Tippen Sie in das Suchfeld oben auf jeder Seite: einen Produktnamen, eine Marke oder einen CNK-Code.",
            "Drücken Sie Enter oder die Lupe. Tippen Sie mindestens 2 Zeichen.",
            "Sortieren Sie nach Relevanz, Name oder Preis, oder wählen Sie **Nur vorrätige**.",
          ],
        },
        {
          type: "tip",
          text: "Der **CNK** ist der belgische 7-stellige Code eines Apothekenprodukts. Er steht auf der Packung und auf Ihrem Kassenbon und findet immer genau das richtige Produkt.",
        },
        { type: "h", text: "Nichts gefunden?" },
        {
          type: "list",
          items: [
            "Prüfen Sie die Schreibweise, oder versuchen Sie ein kürzeres Wort („ibupro“ statt des ganzen Namens).",
            "Suchen Sie nach der Marke oder dem Wirkstoff.",
            "Stöbern Sie in den Kategorien: siehe [Kategorien durchstöbern](/help/browse-categories).",
            "Immer noch nichts? Die Apotheke kann es oft bestellen: [kontaktieren Sie uns](/help/contact).",
          ],
        },
      ],
    },
    "browse-categories": {
      title: "Kategorien durchstöbern, sortieren und filtern",
      summary:
        "Entdecken Sie das Sortiment nach Kategorie und grenzen Sie es mit Sortierung und Bestandsfilter ein.",
      keywords: [
        "kategorie",
        "kategorien",
        "menü",
        "sortieren",
        "filter",
        "preis",
        "vorrätig",
        "günstigste",
      ],
      blocks: [
        {
          type: "p",
          text: "Das Menü unter dem Kopfbereich zeigt die Hauptkategorien. Öffnen Sie eine, um ihre Produkte und, falls vorhanden, ihre Unterkategorien zu sehen.",
        },
        { type: "h", text: "Sortieren und filtern" },
        {
          type: "list",
          items: [
            "**Sortieren nach**: Standard, neueste, Name (A–Z), Preis aufsteigend oder absteigend.",
            "**Nur vorrätige**: blendet Produkte aus, die gerade nicht vorrätig sind.",
            "Drücken Sie **Anwenden**, um die Liste zu aktualisieren; **Filter zurücksetzen** setzt sie zurück.",
          ],
        },
        {
          type: "p",
          text: "Lange Listen sind auf Seiten verteilt: Nutzen Sie die Seitenzahlen unten. Der Pfad oben (die Brotkrümelnavigation) bringt Sie zu einer übergeordneten Kategorie zurück.",
        },
      ],
    },
    "product-page": {
      title: "Eine Produktseite verstehen",
      summary:
        "Preis, Bestand, CNK, Beschreibung und Warnhinweise: was alles auf einer Produktseite bedeutet.",
      keywords: [
        "produkt",
        "preis",
        "mwst",
        "bestand",
        "beipackzettel",
        "warnhinweise",
        "beschreibung",
        "fast ausverkauft",
        "arzneimittel",
      ],
      blocks: [
        {
          type: "list",
          items: [
            "**Preis**: immer inklusive MwSt. „Preis folgt“ heißt, dass die Apotheke ihn noch nicht festgelegt hat.",
            "**Bestand**: „Auf Lager“, „Nur noch wenige verfügbar“ oder „Nicht auf Lager“.",
            "**CNK**: der belgische Apothekencode des Produkts.",
            "**Beschreibung und Warnhinweise**: vom Hersteller. Lesen Sie die Warnhinweise vor der Anwendung.",
          ],
        },
        {
          type: "warn",
          text: "Bei einem Arzneimittel erinnert die Seite Sie daran, die Packungsbeilage sorgfältig zu lesen. Im Zweifel fragen Sie Ihren Apotheker: siehe [Arzneimittel sicher anwenden](/help/medicine-safety).",
        },
        {
          type: "p",
          text: "Drücken Sie **In den Warenkorb**, um es zu bestellen. Siehe [Produkte in den Warenkorb legen](/help/add-to-cart).",
          when: "cart",
        },
      ],
    },
    "add-to-cart": {
      title: "Produkte in den Warenkorb legen",
      summary:
        "Legen Sie Produkte von einer Produktseite in den Warenkorb und prüfen Sie die Summe.",
      keywords: ["warenkorb", "korb", "hinzufügen", "kaufen", "einkaufswagen", "bestellen"],
      blocks: [
        {
          type: "steps",
          items: [
            "Öffnen Sie ein Produkt und drücken Sie **In den Warenkorb**.",
            "Eine Meldung bestätigt es, und die Zahl auf der Schaltfläche **Warenkorb** steigt.",
            "Öffnen Sie den Warenkorb mit der Schaltfläche oben (auf dem Handy unten).",
          ],
        },
        {
          type: "p",
          text: "Der Warenkorb zeigt jedes Produkt, seinen Preis inklusive MwSt. und die Summe. Die Summe ist unverbindlich: Die Preise werden an der Kasse neu berechnet.",
        },
        {
          type: "tip",
          text: "Ihr Warenkorb zeigt, wie viel für die kostenlose Lieferung noch fehlt, wenn die Apotheke sie anbietet.",
          when: "homeDelivery",
        },
        {
          type: "faq",
          items: [
            {
              q: "„Von diesem Produkt können Sie nicht mehr bestellen“?",
              a: "Für manche Produkte gilt eine Höchstmenge pro Bestellung, zu Ihrer Sicherheit. Ihr Apotheker sagt Ihnen mehr.",
            },
            {
              q: "„Ihr Warenkorb ist voll“?",
              a: "Ein Warenkorb fasst eine begrenzte Zahl verschiedener Produkte. Entfernen Sie eines, um ein anderes hinzuzufügen.",
            },
          ],
        },
      ],
    },
    "change-cart": {
      title: "Mengen ändern oder Produkte entfernen",
      summary:
        "Ändern Sie eine Menge, entfernen Sie ein Produkt und beheben Sie Zeilen mit zu wenig Bestand.",
      keywords: [
        "menge",
        "ändern",
        "entfernen",
        "löschen",
        "bestand",
        "nicht genug",
        "aktualisieren",
        "warenkorb leeren",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Ändern Sie im Warenkorb die Zahl bei **Menge** und drücken Sie **Ändern**.",
            "Um ein Produkt herauszunehmen, drücken Sie **Entfernen**.",
          ],
        },
        { type: "h", text: "Ein Produkt ist rot markiert" },
        {
          type: "p",
          text: "Der Bestand ändert sich im Laufe des Tages. Ist von einem Produkt nicht genug da, sagt es die Zeile:",
        },
        {
          type: "list",
          items: [
            "**Für diese Menge ist nicht genug Vorrat da**: Wählen Sie weniger.",
            "**Derzeit nicht vorrätig**: Entfernen Sie es, um den Rest zu bestellen.",
          ],
        },
        {
          type: "warn",
          text: "Zur Kasse gehen können Sie, sobald jedes markierte Produkt verringert oder entfernt ist.",
        },
      ],
    },
    "list-from-app": {
      title: "Ihre Liste aus der App bestellen",
      summary:
        "Senden Sie Meine Liste aus der Android-App mit einem Tipp in Ihren Warenkorb auf der Website.",
      keywords: [
        "app",
        "meine liste",
        "liste",
        "link",
        "abgelaufen",
        "senden",
        "meine liste bestellen",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Öffnen Sie in der IGS-Pharma-App **Meine Liste** und tippen Sie auf **Meine Liste bestellen**.",
            "Die Website öffnet sich und zeigt Ihre Liste mit den heutigen Preisen und Beständen.",
            "Drücken Sie **In meinen Warenkorb**. Vorher wird nichts hinzugefügt.",
            "Prüfen Sie die Mengen im Warenkorb und gehen Sie zur Kasse.",
          ],
        },
        {
          type: "p",
          text: "Eine Liste umfasst bis zu 30 Produkte. Produkte, die gerade nicht bestellbar sind, werden angezeigt, aber nicht hinzugefügt.",
        },
        {
          type: "warn",
          text: "Der Link ist 15 Minuten gültig. „Dieser Link ist abgelaufen“? Tippen Sie in der App erneut auf **Meine Liste bestellen**.",
        },
      ],
    },
    "place-order": {
      title: "Schritt für Schritt bestellen",
      summary: "Vom Warenkorb zur Bestellnummer: was an der Kasse passiert.",
      keywords: [
        "kasse",
        "bestellen",
        "kaufen",
        "bestellung aufgeben",
        "bestätigen",
        "angaben",
        "gast",
        "ohne konto",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Drücken Sie im Warenkorb **Zur Kasse**. Wir halten die Produkte jetzt für Sie zurück.",
            "**Ihre Bestellung**: Prüfen Sie die Produkte und die Summe.",
            "**Abholung oder Lieferung**: Wählen Sie, wie Sie Ihre Bestellung erhalten.",
            "**Ihre Angaben**: Name, E-Mail-Adresse und Telefonnummer.",
            "Drücken Sie **Zahlungspflichtig bestellen**. Bezahlt wird im nächsten Schritt.",
          ],
          when: "homeDelivery",
        },
        {
          type: "steps",
          items: [
            "Drücken Sie im Warenkorb **Zur Kasse**. Wir halten die Produkte jetzt für Sie zurück.",
            "**Ihre Bestellung**: Prüfen Sie die Produkte und die Summe.",
            "**Abholung**: Sie holen Ihre Bestellung kostenlos in der Apotheke ab.",
            "**Ihre Angaben**: Name, E-Mail-Adresse und Telefonnummer.",
            "Drücken Sie **Zahlungspflichtig bestellen**. Bezahlt wird im nächsten Schritt.",
          ],
          when: "!homeDelivery",
        },
        {
          type: "p",
          text: "Wir senden die Bestätigung an Ihre E-Mail-Adresse und eine Nachricht, sobald Ihre Bestellung bereit ist.",
        },
        {
          type: "tip",
          text: "Angemeldet? Die Kasse füllt Ihre Angaben und Ihre Hauptadresse aus. Sie können sie noch ändern.",
          when: "accounts",
        },
        {
          type: "faq",
          items: [
            {
              q: "„Der Lieferpreis hat sich während Ihrer Bestellung geändert“?",
              a: "Die Apotheke hat inzwischen ihre Lieferpreise angepasst. Prüfen Sie den neuen Betrag und bestätigen Sie erneut.",
            },
          ],
          when: "homeDelivery",
        },
        {
          type: "faq",
          items: [
            {
              q: "„Diese Bestellung wurde durch eine neuere ersetzt“?",
              a: "Sie haben die Kasse erneut geöffnet, etwa in einem anderen Tab. Nur der neueste zählt: Gehen Sie zurück zum Warenkorb.",
            },
          ],
        },
      ],
    },
    reservation: {
      title: "Wir halten Ihre Produkte 15 Minuten zurück",
      summary:
        "An der Kasse legen wir Ihre Produkte beiseite; ist die Zeit um, beginnen Sie einfach neu.",
      keywords: [
        "reservierung",
        "abgelaufen",
        "zeit",
        "timer",
        "zurückgelegt",
        "15 minuten",
        "halten",
        "neu beginnen",
      ],
      blocks: [
        {
          type: "p",
          text: "Wenn Sie zur Kasse gehen, legen wir Ihre Produkte beiseite, damit niemand anders sie kaufen kann. Die Seite zeigt, bis wann: „Wir halten diese Produkte bis … für Sie zurück“.",
        },
        {
          type: "p",
          text: "Das sind **15 Minuten**: genug Zeit, um Ihre Angaben auszufüllen und zu bezahlen.",
        },
        { type: "h", text: "Ihre Reservierung ist abgelaufen" },
        {
          type: "steps",
          items: [
            "Drücken Sie **Erneut beginnen**. Ihr Warenkorb ist noch da.",
            "Wir prüfen den Bestand erneut und halten die Produkte weitere 15 Minuten zurück.",
          ],
        },
        {
          type: "tip",
          text: "Preise und Bestand werden neu geprüft, eine Zeile kann jetzt also als knapp markiert sein. Siehe [Den Warenkorb ändern](/help/change-cart).",
        },
      ],
    },
    payment: {
      title: "Ihre Bestellung bezahlen",
      summary: "Bezahlen Sie sicher mit Bancontact, Visa, Mastercard oder Apple Pay über Mollie.",
      keywords: [
        "bezahlen",
        "zahlung",
        "bancontact",
        "visa",
        "mastercard",
        "apple pay",
        "karte",
        "mollie",
        "fehlgeschlagen",
        "erstattung",
        "geld",
      ],
      blocks: [
        {
          type: "p",
          text: "Nachdem Sie Ihre Bestellung aufgegeben haben, drücken Sie **Jetzt bezahlen**. Sie bezahlen auf der sicheren Seite von **Mollie**, unserem Zahlungsdienstleister. IGS-Pharma sieht Ihre Kartendaten nie.",
        },
        {
          type: "list",
          items: ["Bancontact (Karte oder App)", "Visa und Mastercard", "Apple Pay"],
        },
        { type: "h", text: "Nach dem Bezahlen" },
        {
          type: "statuses",
          items: [
            {
              label: "Ihre Zahlung wird bearbeitet",
              text: "Ihre Bank bestätigt noch. Die Seite aktualisiert sich selbst.",
              tone: "progress",
            },
            {
              label: "Die Zahlung ist nicht gelungen",
              text: "Es wurde nichts bezahlt und die Bestellung storniert. Ihr Warenkorb ist noch bereit: Versuchen Sie es erneut.",
              tone: "stop",
            },
            {
              label: "Bezahlt, wir prüfen den Bestand",
              text: "Selten ist ein Produkt im selben Moment ausverkauft. Wir melden uns bei Ihnen.",
              tone: "info",
            },
          ],
        },
        {
          type: "warn",
          text: "Während der Vorschau öffnet **Jetzt bezahlen** eine **Testzahlung** statt Mollie: Sie wählen, was die Bank antwortet (bezahlt, fehlgeschlagen, abgebrochen, abgelaufen, noch in Bearbeitung, …) und sehen, wie Ihre Bestellung folgt. Es wird nichts belastet.",
        },
      ],
    },
    "pharmacist-check": {
      title: "Warum ein Apotheker Ihre Bestellung prüft",
      summary:
        "Jede Bestellung mit einem Arzneimittel wird von einem Apotheker geprüft, bevor sie vorbereitet wird.",
      keywords: [
        "apotheker",
        "prüfung",
        "kontrolle",
        "arzneimittel",
        "sicherheit",
        "beratung",
        "warum",
        "wartezeit",
      ],
      blocks: [
        {
          type: "p",
          text: "Auch ohne Rezept ist ein Arzneimittel kein gewöhnliches Produkt. Deshalb sieht sich ein Apotheker jede Bestellung an, die eines enthält, genau wie an der Theke.",
        },
        {
          type: "list",
          items: [
            "Sind die Mengen angemessen?",
            "Passen die Produkte gut zusammen?",
            "Wäre eine zusätzliche Beratung für Sie nützlich?",
          ],
        },
        {
          type: "p",
          text: "In dieser Zeit hat Ihre Bestellung den Status **Beim Apotheker**.",
        },
        {
          type: "tip",
          text: "Hat der Apotheker eine Frage, rufen wir Sie unter der Nummer an, die Sie an der Kasse angegeben haben.",
        },
      ],
    },
    pickup: {
      title: "Ihre Bestellung in der Apotheke abholen",
      summary:
        "Kostenlose Abholung in der Apotheke, sobald wir Ihnen sagen, dass Ihre Bestellung bereit ist.",
      keywords: [
        "abholung",
        "abholen",
        "click and collect",
        "kostenlos",
        "geschäft",
        "öffnungszeiten",
        "bereit",
        "theke",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Wählen Sie an der Kasse **Abholung in der Apotheke**, wenn Sie die Wahl haben. Das ist immer kostenlos.",
            "Warten Sie auf unsere E-Mail: „Abholbereit“.",
            "Kommen Sie während der Öffnungszeiten in die Apotheke und nennen Sie Ihre Bestellnummer.",
          ],
        },
        {
          type: "p",
          text: "Adresse und Öffnungszeiten der Apotheke stehen an der Kasse und unten auf jeder Seite.",
        },
        {
          type: "tip",
          text: "Halten Sie die E-Mail mit Ihrer Bestellnummer bereit: Dann geht die Abholung schneller.",
        },
      ],
    },
    "home-delivery": {
      title: "Lieferung nach Hause in Belgien",
      summary:
        "Lassen Sie Ihre Bestellung überall in Belgien liefern, und verfolgen Sie Ihr Paket.",
      keywords: [
        "lieferung",
        "versand",
        "zuhause",
        "paket",
        "sendcloud",
        "versandkosten",
        "kostenlose lieferung",
        "adresse",
        "belgien",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Wählen Sie an der Kasse **Lieferung nach Hause in Belgien**.",
            "Geben Sie Straße und Hausnummer, Postleitzahl (4 Ziffern) und Ort ein.",
            "Der Lieferpreis kommt zur zu zahlenden Summe hinzu.",
          ],
        },
        {
          type: "p",
          text: "Bietet die Apotheke ab einem bestimmten Betrag kostenlose Lieferung, zeigen Warenkorb und Kasse, wie viel noch fehlt.",
        },
        { type: "h", text: "Ihr Paket verfolgen" },
        {
          type: "p",
          text: "Sobald Ihr Paket unterwegs ist, zeigt Ihre Bestellseite eine **Sendungsnummer** und einen Link zur Verfolgung beim Zusteller.",
        },
        { type: "warn", text: "Wir liefern nur innerhalb Belgiens." },
      ],
    },
    "track-order": {
      title: "Ihre Bestellung verfolgen",
      summary: "Ihre Bestellseite zeigt den Status bei jedem Schritt, auch ohne Konto.",
      keywords: [
        "status",
        "verfolgen",
        "wo ist meine bestellung",
        "sendungsverfolgung",
        "bestellnummer",
        "link",
      ],
      blocks: [
        {
          type: "p",
          text: "Nach der Bestellung erhalten Sie eine Seite mit Ihrer **Bestellnummer** und dem Status. Der Link steht in Ihrer Bestätigungs-E-Mail.",
        },
        {
          type: "warn",
          text: "Geben Sie diesen Link nicht weiter: Wer ihn hat, sieht Ihre Bestellung ohne Anmeldung.",
        },
        { type: "h", text: "Was die Status bedeuten" },
        {
          type: "statuses",
          items: [
            {
              label: "Wartet auf Zahlung",
              text: "Ihre Bestellung ist erfasst, aber noch nicht bezahlt.",
              tone: "info",
            },
            {
              label: "Beim Apotheker",
              text: "Ein Apotheker prüft Ihre Bestellung.",
              tone: "progress",
            },
            {
              label: "Wird vorbereitet",
              text: "Das Team stellt Ihre Produkte zusammen.",
              tone: "progress",
            },
            { label: "Abholbereit", text: "Holen Sie sie in der Apotheke ab.", tone: "done" },
            {
              label: "Unterwegs",
              text: "Ihr Paket ist unterwegs; verfolgen Sie es mit dem Link.",
              tone: "progress",
            },
            { label: "Abgeholt oder zugestellt", text: "Alles erledigt. Danke!", tone: "done" },
            {
              label: "Storniert oder abgelaufen",
              text: "Die Bestellung wurde nicht rechtzeitig bezahlt oder storniert.",
              tone: "stop",
            },
          ],
        },
      ],
    },
    "order-history": {
      title: "Alle Ihre Bestellungen ansehen",
      summary: "Mit einem Konto finden Sie jede Bestellung wieder, die neueste zuerst.",
      keywords: [
        "bestellungen",
        "verlauf",
        "frühere bestellungen",
        "rechnung",
        "vergangene",
        "meine bestellungen",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Melden Sie sich an und öffnen Sie **Mein Konto**.",
            "Wählen Sie **Bestellungen**: Nummer, Datum, Status und Summe jeder Bestellung.",
            "Klicken Sie auf eine Bestellnummer, um die Details zu sehen.",
          ],
        },
        {
          type: "tip",
          text: "Ihre Bestellungen sind persönliche Daten: Wir bitten Sie eventuell, sich erneut anzumelden, bevor wir sie zeigen.",
        },
      ],
    },
    "create-account": {
      title: "Ein Konto erstellen",
      summary: "Ein Konto füllt die Kasse für Sie aus und hält alle Bestellungen zusammen.",
      keywords: [
        "konto",
        "registrieren",
        "anmelden",
        "erstellen",
        "neues konto",
        "e-mail bestätigen",
        "verifizieren",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Klicken Sie oben auf **Anmelden**, dann auf **Erstellen Sie eines**.",
            "Geben Sie Namen, E-Mail-Adresse und ein Passwort ein (ein paar Wörter hintereinander merkt man sich leicht) und stimmen Sie den Geschäftsbedingungen zu.",
            "Öffnen Sie die E-Mail, die wir Ihnen senden, und klicken Sie auf den Link, um Ihre Adresse zu bestätigen.",
            "Melden Sie sich an: Ihr Konto ist bereit.",
          ],
          when: "password",
        },
        {
          type: "steps",
          items: [
            "Klicken Sie oben auf **Anmelden** und erstellen Sie ein Konto.",
            "Stimmen Sie den Geschäftsbedingungen zu und geben Sie Ihre E-Mail-Adresse ein. Wir senden Ihnen einen 6-stelligen Code.",
            "Tippen Sie den Code ein, um Ihre Adresse zu bestätigen.",
            "Fügen Sie auf Wunsch einen **Passkey** hinzu: Dann melden Sie sich künftig mit Fingerabdruck, Gesicht oder Bildschirmsperre an.",
          ],
          when: "code",
        },
        {
          type: "tip",
          text: "Keine E-Mail? Sehen Sie auch im Spam-Ordner nach. Die E-Mail kann einige Minuten dauern.",
        },
        {
          type: "warn",
          text: "Mitarbeiterkonten der Apotheke funktionieren im Shop nicht: Kaufen Sie mit einer anderen E-Mail-Adresse ein.",
        },
      ],
    },
    "sign-in": {
      title: "Anmelden, und wenn es nicht klappt",
      summary:
        "Melden Sie sich an, und kommen Sie wieder hinein, wenn Sie Ihr Passwort vergessen haben.",
      keywords: [
        "anmelden",
        "einloggen",
        "login",
        "passwort",
        "vergessen",
        "zurücksetzen",
        "code",
        "passkey",
        "gesperrt",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            "Klicken Sie oben auf der Seite auf **Anmelden**.",
            "Geben Sie Ihre E-Mail-Adresse und Ihr Passwort ein.",
          ],
          when: "password",
        },
        {
          type: "steps",
          items: [
            "Klicken Sie oben auf der Seite auf **Anmelden**.",
            "Nutzen Sie Ihren **Passkey**, oder geben Sie Ihre E-Mail-Adresse ein und tippen Sie den 6-stelligen Code, den wir Ihnen senden.",
          ],
          when: "code",
        },
        { type: "h", text: "Passwort vergessen?", when: "password" },
        {
          type: "steps",
          items: [
            "Klicken Sie auf der Anmeldeseite auf **Passwort vergessen?**",
            "Geben Sie Ihre E-Mail-Adresse ein und drücken Sie **Link senden**.",
            "Öffnen Sie die E-Mail innerhalb 1 Stunde und wählen Sie ein neues Passwort. Danach sind Sie zu Ihrer Sicherheit überall abgemeldet.",
          ],
          when: "password",
        },
        {
          type: "faq",
          items: [
            {
              q: "„Bestätigen Sie zuerst Ihre E-Mail-Adresse“?",
              a: "Ihre Adresse ist noch nicht bestätigt. Wir haben Ihnen gerade einen neuen Link gesendet.",
            },
            {
              q: "„Zu viele Versuche“?",
              a: "Warten Sie zu Ihrer Sicherheit einen Moment und versuchen Sie es erneut.",
            },
          ],
        },
      ],
    },
    "details-and-addresses": {
      title: "Ihre Angaben und Adressen",
      summary: "Speichern Sie Telefonnummer und Adressen, damit sich die Kasse selbst ausfüllt.",
      keywords: [
        "profil",
        "angaben",
        "name",
        "telefon",
        "adresse",
        "adressen",
        "hauptadresse",
        "geburtsdatum",
        "e-mail-sprache",
      ],
      blocks: [
        {
          type: "p",
          text: "Unter **Mein Konto › Profil** legen Sie Namen, Telefonnummer, die Sprache unserer E-Mails und, wenn Sie möchten, Ihr Geburtsdatum fest.",
        },
        {
          type: "tip",
          text: "Die E-Mail-Sprache ändert nicht die Sprache der Website: Dafür nutzen Sie das Sprachmenü.",
        },
        { type: "h", text: "Ihre Adressen" },
        {
          type: "steps",
          items: [
            "Öffnen Sie **Mein Konto › Adressen** und füllen Sie **Eine Adresse hinzufügen** aus.",
            "Geben Sie ihr bei Bedarf einen Namen, zum Beispiel Zuhause oder Arbeit.",
            "Wählen Sie **Als meine Hauptadresse festlegen**: Die Kasse füllt sie für Sie aus.",
          ],
        },
        {
          type: "list",
          items: [
            "Bis zu 10 Adressen, nur in Belgien (4-stellige Postleitzahl).",
            "**Ändern**, **Als Hauptadresse festlegen** oder **Entfernen** neben jeder Adresse.",
          ],
        },
        {
          type: "p",
          text: "Ein Hinweis „Ergänzen Sie Ihre Angaben“ erinnert Sie an Fehlendes. Drücken Sie **Später**, um ihn auszublenden.",
        },
      ],
    },
    "account-security": {
      title: "Ihr Konto schützen",
      summary:
        "Ändern Sie Passwort oder Passkeys, und melden Sie Geräte ab, die Sie nicht mehr nutzen.",
      keywords: [
        "sicherheit",
        "sicher",
        "passwort",
        "passwort ändern",
        "passkey",
        "geräte",
        "abmelden",
        "gehackt",
      ],
      blocks: [
        {
          type: "p",
          text: "Öffnen Sie **Mein Konto › Sicherheit**. Zu Ihrer Sicherheit bitten wir Sie eventuell, sich erst erneut anzumelden.",
        },
        {
          type: "list",
          items: [
            "**Passwort ändern**: Geben Sie das aktuelle und dann das neue Passwort ein.",
            "**Auf anderen Geräten abmelden**: überall außer hier.",
          ],
          when: "password",
        },
        {
          type: "list",
          items: [
            "**Passkeys**: Fügen Sie die Passkeys Ihrer Geräte hinzu, benennen Sie sie um oder entfernen Sie sie.",
            "**Überall abmelden**: auf allen Ihren Geräten, auch diesem.",
          ],
          when: "code",
        },
        {
          type: "tip",
          text: "Verwenden Sie ein Passwort, das Sie nirgendwo sonst nutzen. Ein paar Wörter hintereinander sind lang genug und leicht zu merken.",
          when: "password",
        },
        {
          type: "warn",
          text: "Die Apotheke fragt nie per Telefon oder E-Mail nach Ihrem Passwort oder einem Code.",
        },
      ],
    },
    privacy: {
      title: "Ihr Datenschutz und Ihre Daten",
      summary:
        "Wählen Sie, was wir mit Ihren Daten tun dürfen, und fordern Sie eine Kopie oder die Löschung an.",
      keywords: [
        "datenschutz",
        "dsgvo",
        "daten",
        "cookies",
        "marketing",
        "einwilligung",
        "löschen",
        "konto löschen",
        "kopie",
      ],
      blocks: [
        {
          type: "p",
          text: "Gesundheitsdaten verdienen besondere Sorgfalt. Wir nutzen Ihre Daten nur, um Ihre Bestellungen abzuwickeln und die gesetzlichen Pflichten einer Apotheke zu erfüllen.",
        },
        { type: "h", text: "Ihre Wahl", when: "accounts" },
        {
          type: "p",
          text: "Unter **Mein Konto › Datenschutz** erteilen oder widerrufen Sie jederzeit Ihre Einwilligung für Marketing-E-Mails und Analyse-Cookies.",
          when: "accounts",
        },
        { type: "h", text: "Eine Kopie Ihrer Daten, oder ihre Löschung" },
        {
          type: "steps",
          items: [
            "Drücken Sie unter **Mein Konto › Datenschutz** auf **Kopie meiner Daten anfordern** oder **Löschung meiner Daten anfordern**.",
            "Die Apotheke bearbeitet jede Anfrage von Hand und antwortet innerhalb eines Monats.",
            "Verfolgen Sie den Status Ihrer Anfrage auf derselben Seite.",
          ],
          when: "accounts",
        },
        {
          type: "p",
          text: "Schreiben Sie an die E-Mail-Adresse der Apotheke (unten auf jeder Seite), um eine Kopie oder die Löschung Ihrer Daten zu verlangen. Wir antworten innerhalb eines Monats.",
          when: "!accounts",
        },
        {
          type: "warn",
          text: "Manche Daten, etwa zu Arzneimitteln, müssen wir gesetzlich aufbewahren. Wir sagen Ihnen, was gelöscht und was aufbewahrt wird.",
        },
        {
          type: "p",
          text: "Alles Weitere in unserer [Datenschutzerklärung](/legal/privacy) und unserer [Cookie-Richtlinie](/legal/cookies).",
        },
      ],
    },
    "medicine-safety": {
      title: "Arzneimittel sicher anwenden",
      summary:
        "Lesen Sie die Packungsbeilage, fragen Sie Ihren Apotheker, und wissen Sie, wen Sie anrufen, wenn wir geschlossen haben.",
      keywords: [
        "arzneimittel",
        "medikament",
        "sicher",
        "packungsbeilage",
        "nebenwirkungen",
        "notfall",
        "bereitschaft",
        "nacht",
        "112",
        "vergiftung",
      ],
      blocks: [
        {
          type: "list",
          items: [
            "Lesen Sie immer die Packungsbeilage und die Warnhinweise auf der Produktseite.",
            "Nehmen Sie nicht mehr als die angegebene Dosis, und achten Sie auf Wechselwirkungen mit Arzneimitteln, die Sie bereits nehmen.",
            "Schwanger, stillend, für ein Kind oder bei einer chronischen Erkrankung? Fragen Sie zuerst Ihren Apotheker.",
          ],
        },
        { type: "h", text: "Wenn die Apotheke geschlossen ist" },
        {
          type: "statuses",
          items: [
            {
              label: "Apotheke im Bereitschaftsdienst: 0903 99 000",
              text: "Finden Sie die nächste geöffnete Apotheke.",
              tone: "info",
            },
            {
              label: "Notfall: 112",
              text: "Bei einem medizinischen Notfall, Tag und Nacht.",
              tone: "stop",
            },
            {
              label: "Giftnotruf: 070 245 245",
              text: "Wenn jemand versehentlich ein Produkt verschluckt hat.",
              tone: "progress",
            },
          ],
        },
      ],
    },
    "trusted-pharmacy": {
      title: "Eine legale Online-Apotheke erkennen",
      summary: "So prüfen Sie, ob eine Online-Apotheke, auch unsere, in Belgien registriert ist.",
      keywords: [
        "legal",
        "vertrauenswürdig",
        "fälschung",
        "fagg",
        "afmps",
        "famhp",
        "eu-logo",
        "registriert",
        "sichere website",
      ],
      blocks: [
        {
          type: "p",
          text: "Im Internet werden gefälschte Arzneimittel verkauft. In Belgien dürfen nur Apotheken, die bei der **FAGG** (der föderalen Arzneimittelagentur) registriert sind, Arzneimittel online verkaufen.",
        },
        {
          type: "steps",
          items: [
            "Suchen Sie die Angaben der Apotheke: Name, Adresse, verantwortlicher Apotheker und Zulassungsnummer. Unsere stehen unten auf jeder Seite.",
            "Suchen Sie das **gemeinsame EU-Logo** für Online-Apotheken.",
            "Klicken Sie auf das Logo: Es muss zum Eintrag der Apotheke auf der Liste der FAGG führen.",
          ],
        },
        {
          type: "warn",
          text: "Keine Angaben, viel zu niedrige Preise, oder verschreibungspflichtige Arzneimittel ohne Rezept? Bestellen Sie nicht.",
        },
      ],
    },
    contact: {
      title: "Die Apotheke kontaktieren",
      summary: "Rufen Sie unsere Apotheker während der Öffnungszeiten an oder schreiben Sie ihnen.",
      keywords: [
        "kontakt",
        "telefon",
        "anrufen",
        "e-mail",
        "frage",
        "hilfe",
        "beschwerde",
        "öffnungszeiten",
        "adresse",
      ],
      blocks: [
        {
          type: "p",
          text: "Telefonnummer, E-Mail-Adresse, Adresse und Öffnungszeiten der Apotheke stehen unten auf jeder Seite unter **Über diese Apotheke**.",
        },
        {
          type: "tip",
          text: "Nennen Sie Ihre Bestellnummer, wenn Ihre Frage eine Bestellung betrifft: Dann finden wir sie sofort.",
        },
        {
          type: "p",
          text: "Außerhalb der Öffnungszeiten: siehe [Arzneimittel sicher anwenden](/help/medicine-safety) für die Bereitschaftsapotheke und die Notrufnummern.",
        },
      ],
    },
  },
};
